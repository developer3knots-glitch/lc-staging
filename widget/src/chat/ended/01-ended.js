/* widget/src/chat/ended/01-ended.js — part 1 of ended.js */
/**
 * chat/ended.js — Chat ended / reopen / continue-from-closed
 */
    function isVisitorSelfCloseReason(reason) {
        var r = String(reason || '').toLowerCase();
        return r === 'visitor' || r === 'self' || r === 'visitor_close';
    }

    function detectClosedByFromMessages() {
        var box = document.getElementById('lc-panel-messages');
        if (!box) return lastClosedBy || '';
        // Join events are separate nodes (.lcw-join-event), not always .lcw-system
        var nodes = box.querySelectorAll('.lcw-msg.lcw-system, .lcw-join-event');
        for (var i = nodes.length - 1; i >= 0; i--) {
            var txt = (nodes[i].textContent || '').trim();
            // Newest join/rejoin/continue means the thread is live again — do not
            // fall through to an older "Chat closed by agent" line.
            if (/re-?joined the (?:chat|conversation)/i.test(txt)
                || /joined the (?:chat|conversation)/i.test(txt)
                || /continued this conversation/i.test(txt)
                || /returned\. Previous conversation/i.test(txt)
                || /Visitor returned/i.test(txt)
                || /reopened this chat/i.test(txt)) {
                return '';
            }
            if (/will close soon due to inactivity|Are you still there/i.test(txt)) {
                continue;
            }
            if (/left the (?:chat|conversation)/i.test(txt)) {
                continue;
            }
            if (/chat closed by agent/i.test(txt) || /closed the chat\.?$/i.test(txt)) return 'agent';
            if (/closed automatically due to inactivity/i.test(txt)) return 'inactivity';
            if (/left the page/i.test(txt)) return 'leave';
            // "{Name} closed the live chat." OR "Visitor closed the live chat."
            if (/closed the live chat/i.test(txt)) return 'visitor';
        }
        return lastClosedBy || '';
    }

    function dropCloseLinesParkedAfterJoin() {
        var box = document.getElementById('lc-panel-messages');
        if (!box) return;
        var nodes = box.querySelectorAll('.lcw-msg.lcw-system, .lcw-join-event');
        var joinIndex = -1;
        var i;
        for (i = nodes.length - 1; i >= 0; i--) {
            var txt = String(nodes[i].textContent || '').replace(/\s+/g, ' ').trim();
            if (/re-?joined the (?:chat|conversation)|joined the (?:chat|conversation)/i.test(txt)) {
                joinIndex = i;
                break;
            }
        }
        if (joinIndex < 0) return;
        var joinId = parseInt(nodes[joinIndex].getAttribute('data-msg-id'), 10) || 0;
        for (i = nodes.length - 1; i > joinIndex; i--) {
            var closeId = parseInt(nodes[i].getAttribute('data-msg-id'), 10) || 0;
            // A later real close (higher id) belongs under the rejoin.
            if (closeId > 0 && joinId > 0 && closeId > joinId) continue;
            var closeTxt = String(nodes[i].textContent || '').replace(/\s+/g, ' ').trim();
            if (isTranscriptCloseSystemMessage(closeTxt) && nodes[i].parentNode) {
                nodes[i].parentNode.removeChild(nodes[i]);
            }
        }
    }

    function noteVisitorThreadReopened(msgId) {
        var mid = parseInt(msgId, 10) || 0;
        var floor = Math.max(lastMsgId || 0, mid, ignoreClosedBelowMsgId || 0);
        ignoreClosedBelowMsgId = floor;
        ignoreClosedStatusUntil = Date.now() + 20000;
        resumeGraceUntil = Date.now() + 20000;
    }

    function isStaleVisitorClosePayload(payload) {
        payload = payload || {};
        var mid = parseInt(payload.message_id, 10)
            || parseInt(payload.message && payload.message.id, 10)
            || 0;
        if (mid > 0 && mid <= (ignoreClosedBelowMsgId || 0)) {
            return true;
        }
        // Status-only / retry close with no id after we already continued/rejoined.
        // Agent close with closed_by=agent must still apply even during reopen grace
        // when the message object is present without a numeric id yet.
        if (mid < 1 && !chatClosed && Date.now() < (ignoreClosedStatusUntil || 0)) {
            var by = String(payload.closed_by || '').toLowerCase();
            if (by === 'agent' || by === 'inactivity' || by === 'leave') {
                return false;
            }
            return true;
        }
        return false;
    }

    function showEndedState(reason, closeLine) {
        hideChatLoading();
        // Start a new chat is a blank composer until the first message.
        // A late close from the previous ticket must not restore Thanks.
        if (forceNewChat) {
            return;
        }
        // Resume is already on the closed transcript. Don't snap back to Thanks.
        if (resumeDraft) return;
        var explicit = String(reason || '').toLowerCase();
        var endedPanel = document.getElementById('lc-panel-ended');
        var endedVisible = !!(endedPanel && endedPanel.style.display === 'flex');
        // Visitor already chose Thanks. Late agent/close frames must not swap in the transcript.
        if (chatClosed && lastClosedBy === 'visitor' && explicit && !isVisitorSelfCloseReason(explicit)) {
            if (!endedVisible) {
                explicit = 'visitor';
                reason = 'visitor';
            } else {
                return;
            }
        }
        var detected = detectClosedByFromMessages();
        reason = reason || detected || 'remote';
        // Explicit reason wins. Never let an older "Visitor closed…" line in the
        // transcript rewrite an agent close into Thanks (or drop the close line).
        if (isVisitorSelfCloseReason(explicit)) {
            reason = 'visitor';
        } else if (explicit === 'agent' || explicit === 'inactivity' || explicit === 'leave' || explicit === 'remote') {
            reason = explicit;
        } else if (!isVisitorSelfCloseReason(reason) && detected === 'visitor') {
            reason = 'visitor';
        } else if (!isVisitorSelfCloseReason(explicit) && (detected === 'agent' || detected === 'inactivity')) {
            reason = detected;
        }
        if (isVisitorSelfCloseReason(reason)) {
            lastClosedBy = 'visitor';
        } else {
            lastClosedBy = reason || 'agent';
        }
        var visitorEnded = isVisitorSelfCloseReason(reason);

        document.getElementById('lc-panel').classList.remove('lcw-mode-prechat', 'lcw-mode-idle');
        document.getElementById('lc-panel').classList.add('lcw-chat-active');
        hideEmojiPicker();
        if (typeof hideCloseConfirm === 'function') hideCloseConfirm();
        if (typeof hideMinimizeConfirm === 'function') hideMinimizeConfirm();
        chatClosed = true;
        resumeGraceUntil = 0;
        // Floor includes the close line id so stale join replays cannot reopen.
        ignoreClosedBelowMsgId = Math.max(
            ignoreClosedBelowMsgId || 0,
            lastMsgId || 0,
            lastAgentCloseMsgId || 0
        );
        ignoreClosedStatusUntil = 0;
        clearPendingAttachment();
        stopOwnTyping();
        setPeerTypingVisible(false);
        stopLiveMessageSync();
        stopSafetySync();
        stopWsSafetyCatchup();
        stopVisitorLongPoll();
        if (visitorEnded) {
            stopVisitorSse();
        }
        leaveCloseSent = true;
        setWaitingState(false);
        // Soft-close and hard-end: never keep the previous assignee in the header.
        // (History replay of old agent bubbles was re-sticking Isabelle while Unassigned.)
        updateHeaderAgent(null);
        currentAgent = { name: '', avatar: null };
        if (pollTimer) {
            clearInterval(pollTimer);
            pollTimer = null;
        }

        document.getElementById('lc-panel-prechat').style.display = 'none';
        hideIdleIntro();

        if (visitorEnded) {
            // Thanks screen — Resume / Email / Start new
            visitorCloseGraceUntil = Date.now() + 15000;
            if (conversationId) {
                persistConversationId(conversationId);
                persistChatToken(chatToken || '');
            }
            setComposeEnabled(false);
            setCloseChatVisible(false);
            document.getElementById('lc-panel-messages').style.display = 'none';
            document.getElementById('lc-panel-compose').style.display = 'none';
            document.getElementById('lc-panel-head').style.display = 'none';
            document.getElementById('lc-panel-toolbar').style.display = 'flex';
            document.getElementById('lc-panel-ended').style.display = 'flex';
            document.getElementById('lc-toolbar-brand').textContent = settings.site_name || 'LiveChat';
            var emailInput = document.getElementById('lc-email-transcript-input');
            if (emailInput && !emailInput.value) {
                emailInput.value = storedVisitorEmail() || '';
            }
            var emailPanel = document.getElementById('lc-email-transcript-panel');
            if (emailPanel) emailPanel.hidden = true;
            var endedEl = document.getElementById('lc-panel-ended');
            if (endedEl) endedEl.classList.remove('lcw-ended-email-open');
            setEmailTranscriptStatus('', false, 'ended');
            if (currentReference) {
                updateWidgetReference(currentReference);
            }
            syncTicketFeatureUi();
            updateEndedResumeButton();
            syncTranscriptSentUi('ended');
            syncTranscriptEndedUi();
            startVisitorReopenWatch();
            return;
        }
