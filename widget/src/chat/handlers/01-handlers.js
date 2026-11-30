/* widget/src/chat/handlers/01-handlers.js — part 1 of handlers.js */
/**
 * chat/handlers.js — WS chat event handlers (message.new, closed, invite, …)
 */
    function handleVisitorMessageNew(payload) {
        try {
            // Fresh new-chat session: never adopt prior-ticket close/history frames.
            if (typeof shouldBlockLegacyChatFrame === 'function' && shouldBlockLegacyChatFrame(payload)) {
                return;
            }
            if (forceNewChat && (parseInt(conversationId, 10) || 0) < 1) {
                return;
            }
            window.__lcLastWsMessageAt = Date.now();
            window.__lcLastWsMessagePayload = payload || null;
            try {
                window.__lcWsInbox = window.__lcWsInbox || [];
                window.__lcWsInbox.push({
                    at: window.__lcLastWsMessageAt,
                    cid: payload && payload.conversation_id,
                    mid: (payload && payload.message && payload.message.id) || (payload && payload.message_id) || 0,
                    text: payload && payload.message ? String(payload.message.message || '').slice(0, 80) : ''
                });
                if (window.__lcWsInbox.length > 30) window.__lcWsInbox = window.__lcWsInbox.slice(-30);
            } catch (eLog) {}

            var payloadCid = parseInt(payload && payload.conversation_id, 10) || 0;
            var myCidNow = parseInt(conversationId, 10) || 0;
            var msg = payload && payload.message;
            var isAgent = !!(msg && msg.sender_type === 'agent');
            var msgText = String((msg && msg.message) || '');
            var isCloseLine = !!(msg && msg.sender_type === 'system' && isAgentCloseSystemMessage(msgText));
            var isVisitorCloseLine = !!(msg && msg.sender_type === 'system' && /closed the live chat/i.test(msgText)
                && !/chat closed by agent/i.test(msgText));
            var isJoinOrReopen = !!(msg && msg.sender_type === 'system' && !isCloseLine && (
                isAgentJoinMessage(msg)
                || /reopened this chat/i.test(msgText)
            ));
            // Hard isolate threads: never paint/adopt another conversation's frames.
            if (payloadCid > 0 && myCidNow > 0 && payloadCid !== myCidNow) {
                return;
            }
            if (payloadCid > 0 && myCidNow < 1 && !forceNewChat) {
                conversationId = payloadCid;
                try { persistConversationId(payloadCid); } catch (eP) {}
                try { ensureVisitorConvChannel(); } catch (eSub2) {}
            }
            var mid = parseInt(msg && msg.id, 10) || parseInt(payload && payload.message_id, 10) || 0;
            // Stale join replay (pre-session watermark) while still Connecting — drop.
            // Real Assign publishes a new join id after the visitor's hi.
            if (isJoinOrReopen && isWaitingForAgent && mid > 0
                && mid <= (ignoreClosedBelowMsgId || 0)) {
                return;
            }
            var alreadyPainted = mid > 0 && !!document.querySelector('#lc-panel-messages [data-msg-id="' + mid + '"]');
            // Presence / ops lines are agent-only. They must never reopen a closed chat.
            if (msg && isAdminOnlySystemMessage(msg)) {
                return;
            }
            // Thanks screen: visitor close reinforces; only FRESH agent/join unlocks.
            if (isVisitorEndedScreen()) {
                if (isVisitorCloseLine) {
                    showEndedState('visitor');
                    return;
                }
                if ((isAgent || isJoinOrReopen)
                    && !(alreadyPainted && isJoinOrReopen)
                    && !(mid > 0 && mid <= (ignoreClosedBelowMsgId || 0))) {
                    unlockThanksForAgentReopen({
                        status: 'active',
                        agent: (msg && msg.agent_name)
                            ? { name: msg.agent_name, avatar: msg.agent_avatar }
                            : (payload && payload.agent) || null,
                        message_id: mid
                    }, { focusCompose: true });
                } else {
                    return;
                }
            }
            if (isJoinOrReopen && chatClosed) {
                // Stale join/rejoin replay must NEVER wipe a soft-close / Thanks.
                // (Was: markChatContinued → dropTranscriptCloseLines → close line flash.)
                var closeFloor = Math.max(ignoreClosedBelowMsgId || 0, lastAgentCloseMsgId || 0);
                if (alreadyPainted || mid < 1 || mid <= closeFloor) {
                    if (lastClosedBy === 'visitor') {
                        showEndedState('visitor');
                    } else if (lastClosedBy) {
                        showEndedState(lastClosedBy, lastAgentCloseLine);
                        try {
                            ensureVisitorCloseLine(lastAgentCloseLine, lastAgentCloseMsgId);
                        } catch (eKeepClose) {}
                    }
                    return;
                }
                markChatContinuedFromClosed({
                    status: 'active',
                    agent: (msg && msg.agent_name)
                        ? { name: msg.agent_name, avatar: msg.agent_avatar }
                        : (payload && payload.agent) || null,
                    message_id: mid
                }, { fromAgentReopen: true });
            } else if (!alreadyPainted && isJoinOrReopen) {
                try { showChatView(); } catch (eSv) {}
                if (mid > 0) noteVisitorThreadReopened(mid);
            } else if (!alreadyPainted && isAgent && !chatClosed) {
                try { showChatView(); } catch (eSv2) {}
            }
            // Minimized widget: only NEW agent messages maximize (not ack/replay dupes).
            if (isAgent && !isOpen && !alreadyPainted) {
                try {
                    ensureChatMaximized({ silenceFlow: true, focusComposeOnOpen: true });
                } catch (eMax) {}
            }
            var painted = applyRealtimeMessage(payload);
            var inDom = mid > 0 && !!document.querySelector('#lc-panel-messages [data-msg-id="' + mid + '"]');
            // WS-only: the close line itself is the runtime lock. Do not wait for
            // a later history reload. Watermark only blocks an older replayed id.
            if (isVisitorCloseLine) {
                // A replayed close from before Resume / Start new must not put Thanks back.
                if (!resumeDraft && !deferHistoryCloseLines && !isStaleVisitorClosePayload({ message_id: mid, status: 'closed', closed_by: 'visitor' })) {
                    showEndedState('visitor');
                }
            } else if (isCloseLine) {
                if (!(mid > 0 && mid <= (ignoreClosedBelowMsgId || 0))) {
                    lastAgentCloseLine = msgText;
                    lastAgentCloseMsgId = mid;
                    if (mid > 0) {
                        ignoreClosedBelowMsgId = Math.max(ignoreClosedBelowMsgId || 0, mid);
                        try { advanceLastMsgId(mid); } catch (eAdvClose) {}
                    }
                    // Force soft-close UI even if conversation.updated was missed.
                    showEndedState('agent', msgText);
                }
            }
            if (painted && isAgent && inDom) {
                window.__lcWsAgentPainted = true;
            }
            // Frame arrived but bubble missing — one emergency history merge
            if (mid > 0 && !inDom && !isVisitorEndedScreen()) {
                if (msg && msg.id) {
                    try {
                        showChatView();
                        appendMessage(msg);
                    } catch (eAp) {}
                    inDom = !!document.querySelector('#lc-panel-messages [data-msg-id="' + mid + '"]');
                }
            }
            if (inDom && mid > 0) {
                // Tell Node the browser actually got + painted this frame
                ackVisitorMessagePainted(mid);
                stopVisitorLongPoll();
            } else if (isWaitingForAgent && !resumeDraft) {
                // Missed Assign frame: ask the socket to replay it. No visitor-poll.
                try {
                    if (realtimeClient && typeof realtimeClient.ping === 'function') realtimeClient.ping();
                } catch (eJoinPing) {}
            } else if (!blockHttpMessageSync()) {
                // Emergency HTTP only when WS-only test is off
                window.__lcForcePollOnce = true;
                try {
                    pollMessages(true);
                } finally {
                    window.__lcForcePollOnce = false;
                }
            }
        } catch (e) {
            if (!blockHttpMessageSync()) {
                window.__lcForcePollOnce = true;
                try { pollMessages(true); } finally { window.__lcForcePollOnce = false; }
            }
        }
    }

    function bindVisitorRealtimeHandlers(client) {
        if (!client) return;
        // Idempotent — early-return reconnect paths used to skip bind and leave a
        // live socket with zero message.new listeners (poll became the only path).
        if (client._lcVisitorHandlersBound) {
            if (client.isConnected && client.isConnected()) {
                ensureVisitorConvChannel();
            }
            return;
        }
        client._lcVisitorHandlersBound = true;
