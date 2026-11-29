/* widget/src/chat/panel/02-panel.js — part 2 of panel.js */
        fetch(siteUrl + '/api/visitor-close.php', {
            method: 'POST',
            headers: apiHeaders({ 'Content-Type': 'application/json' }),
            body: JSON.stringify({
                conversation_id: closingId,
                visitor_uid: visitorUid,
                chat_token: chatToken || getStoredChatToken() || '',
                closed_by: 'visitor'
            })
        })
        .then(function (r) { return r.json().catch(function () { return {}; }); })
        .then(function (data) {
            // Start new chat / resume already left this ended screen — do not flash it back
            if (closeEpoch !== visitorCloseEpoch || forceNewChat) return;
            if ((parseInt(conversationId, 10) || 0) !== closingId) return;
            lastClosedBy = 'visitor';
            showEndedState('visitor');
            if (data && data.success === false && !(data.already_closed)) {
                if (closeBtn) {
                    closeBtn.disabled = false;
                }
            }
        })
        .catch(function () {
            if (closeEpoch !== visitorCloseEpoch || forceNewChat) return;
            if ((parseInt(conversationId, 10) || 0) !== closingId) return;
            lastClosedBy = 'visitor';
            showEndedState('visitor');
        });
    }

    function showFreshComposer() {
        forceNewChat = true;
        entryRouted = true;
        chatClosed = false;
        lastClosedBy = '';
        conversationId = null;
        chatToken = '';
        serverLiveConversationId = 0;
        serverLiveConversationStatus = '';
        pendingResumeConvId = null;
        isWaitingForAgent = false;
        hideEndedState();
        hideIdleIntro();
        var draftOpen = chatComposerActive()
            && !document.querySelector('#lc-panel-messages .lcw-msg-row, #lc-panel-messages .lcw-msg-wrap, #lc-panel-messages .lcw-join-event');
        showChatView();
        if (!draftOpen) {
            var box = document.getElementById('lc-panel-messages');
            if (box) box.innerHTML = '';
            lastDateLabel = '';
            showIdleWelcomePreview();
        }
        setWaitingState(false);
        setComposeEnabled(true);
        setCloseChatVisible(false);
        updateHeaderAgent(null);
        var role = document.getElementById('lc-panel-agent-role');
        if (role) {
            role.hidden = false;
            role.textContent = (parseInt(agentsOnline, 10) || 0) > 0 ? 'Online now' : 'Leave a message';
        }
        updateStatus((parseInt(agentsOnline, 10) || 0) > 0 ? 'Team online' : 'Send a message to start', agentsOnline > 0);
        var input = document.getElementById('lc-input');
        if (input) {
            input.disabled = false;
            input.placeholder = 'Write a message...';
            if (!draftOpen) {
                setTimeout(function () {
                    try { input.focus(); } catch (eFocus) {}
                }, 40);
            }
        }
    }

    function startNewChat() {
        stopVisitorReopenWatch();
        // Invalidate in-flight visitor-close callbacks so ended UI cannot flash over new chat
        visitorCloseEpoch += 1;
        // Intentional new session — do not reopen today's closed thread.
        forceNewChat = true;
        // Intentional new session from ended screen — never leave a half-reset panel.
        hideEndedState();
        hideEmojiPicker();
        if (typeof hideCloseConfirm === 'function') hideCloseConfirm();
        if (typeof hideMinimizeConfirm === 'function') hideMinimizeConfirm();
        stopOwnTyping();
        setPeerTypingVisible(false);
        stopLiveMessageSync();
        stopSafetySync();
        stopWsSafetyCatchup();
        stopVisitorLongPoll();
        stopVisitorSse();
        if (pollTimer) {
            clearInterval(pollTimer);
            pollTimer = null;
        }
        if (realtimeClient && typeof realtimeClient.disconnect === 'function') {
            try { realtimeClient.disconnect(); } catch (eRt) {}
        }
        realtimeBoundConvId = 0;

        conversationId = null;
        chatToken = '';
        pendingResumeConvId = null;
        serverLiveConversationId = 0;
        serverLiveConversationStatus = '';
        chatClosed = false;
        leaveCloseSent = false;
        lastClosedBy = '';
        chatInitInFlight = false;
        fullHistoryMode = false;
        ticketResumeAwaitingAgent = false;
        pendingHistoryWipe = false;
        lastMsgId = 0;
        lastDateLabel = '';
        currentAgent = { name: '', avatar: null };
        currentReference = '';
        updateHeaderAgent(null);
        persistConversationId(null);
        persistChatToken('');
        try { chatStore().removeItem(LAST_MSG_KEY); } catch (eClear) {}

        var refWrap = document.getElementById('lc-panel-ref');
        var endedRef = document.getElementById('lc-ended-ref');
        if (refWrap) refWrap.hidden = true;
        if (endedRef) endedRef.hidden = true;
        hideTicketResumePanel(true);
        resetTranscriptSentState();
        setWaitingState(false);

        var msgBox = document.getElementById('lc-panel-messages');
        if (msgBox) msgBox.innerHTML = '';
        var msgEl = document.getElementById('lc-prechat-message');
        if (msgEl) msgEl.value = '';
        showPrechatError('');

        // Keep name/email from this session — "Start new chat" is not a new visitor.
        if (visitorHasKnownIdentity()) {
            serverIdentityComplete = true;
            entryRouted = true;
            forceNewChat = true;
            if ((parseInt(agentsOnline, 10) || 0) < 1) {
                showAwayForm();
                return;
            }
            showFreshComposer();
            return;
        }

        // Identity unknown: wait for one settings response, then paint once (no speculative form).
        entryRouted = false;
        updateStatus('Starting...', agentsOnline > 0);
        document.getElementById('lc-panel').classList.add('lcw-chat-active');
        document.getElementById('lc-panel').classList.remove('lcw-mode-prechat', 'lcw-mode-idle');
        document.getElementById('lc-panel-prechat').style.display = 'none';
        document.getElementById('lc-panel-ended').style.display = 'none';
        document.getElementById('lc-panel-messages').style.display = 'flex';
        document.getElementById('lc-panel-compose').style.display = 'none';
        document.getElementById('lc-panel-head').style.display = 'flex';
        document.getElementById('lc-panel-toolbar').style.display = 'none';
        setComposeEnabled(false);
        beginNewConversationFlow({ forceNew: true });
    }

    function requestBrowserGeo() {
        // Location comes from the visitor IP. Never prompt for browser GPS.
    }
