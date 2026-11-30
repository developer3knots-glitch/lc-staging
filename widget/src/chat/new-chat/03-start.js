/**
 * chat/new-chat/03-start.js — Start new chat / fresh composer (WS-only session)
 */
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
        fullHistoryMode = false;
        resumeDraft = false;
        hideEndedState();
        hideIdleIntro();
        paintFreshNewChatTranscript();
        showChatView();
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
            setTimeout(function () {
                try { input.focus(); } catch (eFocus) {}
            }, 40);
        }
        var sendBtn = document.getElementById('lc-send');
        if (sendBtn) sendBtn.disabled = false;
    }

    function resetNewChatSessionState() {
        stopVisitorReopenWatch();
        visitorCloseEpoch += 1;
        forceNewChat = true;
        // Raise close floor so late prior-ticket close/join cannot re-lock Thanks.
        ignoreClosedBelowMsgId = Math.max(ignoreClosedBelowMsgId || 0, lastMsgId || 0);
        ignoreClosedStatusUntil = Date.now() + 20000;
        visitorCloseGraceUntil = 0;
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
        proactiveInviteInFlight = false;
        fullHistoryMode = false;
        ticketResumeAwaitingAgent = false;
        pendingHistoryWipe = false;
        lastMsgId = 0;
        lastDateLabel = '';
        currentAgent = { name: '', avatar: null };
        currentReference = '';
        resumeDraft = false;
        updateHeaderAgent(null);
        persistConversationId(null);
        persistChatToken('');
        try { chatStore().removeItem(LAST_MSG_KEY); } catch (eClear) {}
        try { hideIdleIntro(); } catch (eIdle) {}
    }

    function startNewChat() {
        resetNewChatSessionState();
        var refWrap = document.getElementById('lc-panel-ref');
        var endedRef = document.getElementById('lc-ended-ref');
        if (refWrap) refWrap.hidden = true;
        if (endedRef) endedRef.hidden = true;
        hideTicketResumePanel(true);
        resetTranscriptSentState();
        setWaitingState(false);
        wipeNewChatTranscript();
        var msgEl = document.getElementById('lc-prechat-message');
        if (msgEl) msgEl.value = '';
        showPrechatError('');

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
