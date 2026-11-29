/* widget/src/chat/routing/02-routing.js — part 2 of routing.js */
    function syncIdleWelcomeFromBrand() {
        var text = idleWelcomeText();
        var bubble = document.getElementById('lc-idle-bubble-text');
        var row = bubble ? bubble.closest('.lcw-idle-msg') : null;
        if (bubble) bubble.textContent = text;
        if (row) row.style.display = text ? '' : 'none';
        if ((parseInt(conversationId, 10) || 0) > 0 || !chatComposerActive()) return;
        if (text) {
            var preview = document.querySelector('#lc-panel-messages [data-idle-preview="1"]');
            if (!preview || (preview.textContent || '').trim() !== text) {
                showIdleWelcomePreview();
            }
            return;
        }
        clearIdleWelcomePreview();
    }

    function clearIdleWelcomePreview() {
        var box = document.getElementById('lc-panel-messages');
        if (!box) return;
        box.querySelectorAll('[data-idle-preview="1"]').forEach(function (el) {
            el.remove();
        });
        if (!box.querySelector('.lcw-msg, .lcw-msg-row, .lcw-msg-wrap, .lcw-join-event')) {
            box.querySelectorAll('.lcw-date-divider').forEach(function (el) {
                el.remove();
            });
            lastDateLabel = '';
        }
    }

    function showIdleWelcomePreview() {
        var text = idleWelcomeText();
        if (!text) return;
        clearIdleWelcomePreview();
        // Preview only - no conversation / ticket until visitor sends a message
        appendMessage({
            sender_type: 'system',
            message: text,
            created_at: new Date().toISOString(),
            _idlePreview: true
        });
    }

    function normalizeBubbleText(text) {
        return String(text || '')
            .replace(/\u2014/g, '-')
            .replace(/\u2013/g, '-')
            .replace(/\u2012/g, '-')
            .replace(/\u2026/g, '...')
            .replace(/\u00A0/g, ' ')
            .replace(/\u2018|\u2019/g, "'")
            .replace(/\u201C|\u201D/g, '"')
            .replace(/\u00B7/g, '|')
            .replace(/\u2192/g, '->')
            .replace(/\uFFFD/g, '')
            .trim();
    }

    function dropExtraMessageNodes(msgId) {
        var id = String(msgId || '');
        if (!id || id.indexOf('"') !== -1) return;
        var nodes = document.querySelectorAll('#lc-panel-messages [data-msg-id="' + id + '"]');
        for (var i = 1; i < nodes.length; i++) {
            if (nodes[i].parentNode) nodes[i].parentNode.removeChild(nodes[i]);
        }
    }

    function adoptTempVisitorBubble(m) {
        var mid = parseInt(m && m.id, 10) || 0;
        if (mid < 1 || (m.sender_type || '') !== 'visitor') return false;
        var text = normalizeBubbleText(m.message);
        if (!text) return false;
        var already = document.querySelector('#lc-panel-messages [data-msg-id="' + mid + '"]');
        var temps = document.querySelectorAll('#lc-panel-messages [data-msg-id^="temp_"]');
        for (var i = 0; i < temps.length; i++) {
            var el = temps[i];
            var body = el.querySelector('.lcw-msg-body');
            if (!body || normalizeBubbleText(body.textContent) !== text) continue;
            if (already && already !== el) {
                el.remove();
                return true;
            }
            el.setAttribute('data-msg-id', String(mid));
            el.classList.remove('lcw-msg-pending', 'lcw-msg-failed');
            el.removeAttribute('data-retrying');
            try {
                updateVisitorTicks(String(mid), m.delivery_status || (m.is_read ? 'read' : (m.is_delivered ? 'delivered' : 'sent')));
            } catch (eTicks) {}
            dropExtraMessageNodes(mid);
            return true;
        }
        return false;
    }

    function syncPrechatGateUi() {
        var statusCard = document.getElementById('lc-prechat-status');
        if (statusCard) {
            // Online status card only with prechat form — never as a standalone gate.
            var showStatus = !!prechatFormEnabled;
            statusCard.hidden = !showStatus;
            statusCard.style.display = showStatus ? '' : 'none';
        }
        var directStart = document.getElementById('lc-direct-chat-start');
        if (directStart && directStart.parentNode) {
            directStart.parentNode.removeChild(directStart);
        }
    }

    function showDirectEntryWithTicketOption() {
        // Direct chat: skip status card / start button — go straight to idle compose.
        // Ticket resume stays in the 3-dot head menu.
        syncPrechatGateUi();
        showIdleChatReady();
    }

    function ensureDirectChatStartButton() {
        syncPrechatGateUi();
    }

    function chatComposerActive() {
        var compose = document.getElementById('lc-panel-compose');
        if (!compose) return false;
        var display = compose.style.display;
        return display !== 'none' && !isIdleLandingVisible();
    }

    function showIdleChatReady(options) {
        options = options || {};
        var keepResume = !!options.keepResume;
        var keepResumeId = keepResume ? (pendingResumeConvId || serverLiveConversationId || getStoredConversationId() || null) : null;
        if (keepResumeId || bootHoldForChat || chatInitInFlight) {
            if (keepResumeId) {
                pendingResumeConvId = keepResumeId;
                bootHoldForChat = true;
                initChat({ resumeConversationId: keepResumeId });
            }
            return;
        }
        if (agentsAreOffline() && !(parseInt(conversationId, 10) > 0)) {
            showAwayForm();
            return;
        }
        // Never yank the visitor back to Let's chat after they already entered chat UI
        if (!options.force && (conversationId || chatInitInFlight || chatComposerActive())) {
            return;
        }
        if (!options.force && entryRouted && !isIdleLandingVisible()) {
            return;
        }
        chatClosed = false;
        leaveCloseSent = false;
        conversationId = null;
        chatToken = '';
        lastMsgId = 0;
        lastDateLabel = '';
        currentReference = '';
        if (pollTimer) {
            clearInterval(pollTimer);
            pollTimer = null;
        }
        if (!keepResume) {
            pendingResumeConvId = null;
            persistConversationId(null);
            persistChatToken('');
        } else if (keepResumeId) {
            pendingResumeConvId = keepResumeId;
            // Keep session id so refresh still knows the same-day ticket
            persistConversationId(keepResumeId);
        }
        try { chatStore().removeItem(LAST_MSG_KEY); } catch (e) {}
        var box = document.getElementById('lc-panel-messages');
        if (box) box.innerHTML = '';
        var refWrap = document.getElementById('lc-panel-ref');
        if (refWrap) refWrap.hidden = true;
        setWaitingState(false);
        showIdleIntro();
    }
