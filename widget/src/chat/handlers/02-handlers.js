/* widget/src/chat/handlers/02-handlers.js — part 2 of handlers.js */
        client.on('connected', function () {
            onVisitorRealtimeConnected(client);
        });
        // Already online when we bind late — connected event will not re-fire
        if (client.isConnected && client.isConnected()) {
            onVisitorRealtimeConnected(client);
        }
        client.on('disconnected', function () {
            resetVisitorPollTimers();
            stopWsSafetyCatchup();
            startSafetySyncWhileDisconnected();
            startLiveMessageSync();
        });
        client.on('message.reaction', function (payload) {
            if (!sameConversation(payload && payload.conversation_id)) return;
            paintWidgetReactions(payload && payload.message_id, payload && payload.reactions);
        });
        client.on('message.new', handleVisitorMessageNew);
        client.on('visitor.message_result', handleVisitorMessageResult);
        client.on('ws.probe', function (payload) {
            window.__lcLastWsProbeAt = Date.now();
            window.__lcLastWsProbe = payload || null;
        });
        client.on('chat.closed', handleVisitorChatClosed);
        client.on('chat.invite', function (payload) {
            acceptProactiveInvite(payload || {});
        });
        client.on('conversation.updated', handleVisitorConversationUpdated);
        // Backup path — some frames only surface on the generic 'event' emitter
        client.on('event', function (msg) {
            if (!msg || !msg.event) return;
            if (msg.event === 'ws.probe') {
                window.__lcLastWsProbeAt = Date.now();
                window.__lcLastWsProbe = msg.data || null;
                return;
            }
            if (msg.event === 'message.new') {
                handleVisitorMessageNew(msg.data || {});
                return;
            }
            if (msg.event === 'chat.closed') {
                handleVisitorChatClosed(msg.data || {});
                return;
            }
            if (msg.event === 'chat.invite') {
                acceptProactiveInvite(msg.data || {});
                return;
            }
            if (msg.event === 'conversation.updated') {
                handleVisitorConversationUpdated(msg.data || {});
            }
        });
        client.on('typing', function (payload) {
            if (!sameConversation(payload && payload.conversation_id)) return;
            if ((payload.role || '') === 'agent') {
                // Typing indicator only — never open/maximize the panel.
                setPeerTypingVisible(!!payload.typing, payload.name || '');
            }
        });
        client.on('message.receipts', function (payload) {
            if (!sameConversation(payload && payload.conversation_id)) return;
            if (payload && payload.for && payload.for !== 'visitor') return;
            if (payload && payload.up_to) markOwnTicksUpTo(payload.up_to, 'read');
            if (payload && payload.receipts) {
                applyReceipts(payload.receipts);
            }
        });
        bindTeamPresenceHandlers(client);
        ensureBrandPresenceChannel(client);
    }

    function ensureVisitorCloseLine(text, id) {
        var line = String(text || '').replace(/\s+/g, ' ').trim();
        if (!line) return;
        var box = document.getElementById('lc-panel-messages');
        if (!box) return;
        var nodes = box.querySelectorAll('.lcw-msg.lcw-system, .lcw-join-event');
        if (nodes.length) {
            var lastTxt = String(nodes[nodes.length - 1].textContent || '').replace(/\s+/g, ' ').trim();
            // A rejoin above this close is the previous event. The new close still has to land under it.
            if (lastTxt === line || lastTxt.indexOf(line) !== -1) return;
        }
        var mid = parseInt(id, 10) || 0;
        if (mid > 0 && document.querySelector('#lc-panel-messages [data-msg-id="' + mid + '"]')) return;
        try {
            var row = {
                sender_type: 'system',
                message: line
            };
            if (mid > 0) row.id = mid;
            appendMessage(row, { suppressAgentState: true, forceScroll: true });
        } catch (eLine) {}
    }

    function agentCloseLineText(payload) {
        payload = payload || {};
        var fromMsg = payload.message && (payload.message.message || payload.message.body);
        if (fromMsg && String(fromMsg).replace(/\s/g, '') !== '') {
            return String(fromMsg);
        }
        var who = String(payload.agent_name || (payload.agent && payload.agent.name) || '').trim() || 'Agent';
        return who + ' closed the chat.';
    }

    function handleVisitorChatClosed(payload) {
        payload = payload || {};
        if (!payload.status) payload.status = 'closed';
        if (!payload.closed_by) payload.closed_by = 'agent';
        var line = agentCloseLineText(payload);
        if ((!payload.message || !(payload.message.message || payload.message.body)) && (parseInt(payload.message_id, 10) || 0) > 0) {
            payload.message = {
                id: parseInt(payload.message_id, 10),
                sender_type: 'system',
                message: line,
                created_at: new Date().toISOString()
            };
        }
        handleVisitorConversationUpdated(payload);
    }

    function handleVisitorConversationUpdated(payload) {
        if (typeof shouldBlockLegacyChatFrame === 'function' && shouldBlockLegacyChatFrame(payload)) {
            return;
        }
        if (forceNewChat && (parseInt(conversationId, 10) || 0) < 1) {
            return;
        }
        if (!sameConversation(payload && payload.conversation_id)) {
            var pCid = parseInt(payload && payload.conversation_id, 10) || 0;
            var myCidLive = parseInt(conversationId, 10) || 0;
            var isCloseFrame = String(payload && payload.status || '').toLowerCase() === 'closed';
            // Agent/visitor close for the OPEN thread: allow missing cid on some hops.
            if (isCloseFrame && myCidLive > 0 && (pCid < 1 || pCid === myCidLive)) {
                // fall through — this is our live chat closing
            } else if (forceNewChat || myCidLive > 0) {
                // Live/new thread: never adopt another ticket.
                return;
            } else {
                // Allow close frames that carry visitor_uid even if cid briefly drifted.
                var pUid = payload && payload.visitor_uid ? String(payload.visitor_uid) : '';
                var myUid = visitorUid ? String(visitorUid) : '';
                if (!(isCloseFrame && pUid && myUid && pUid === myUid)) {
                    return;
                }
                if (pCid > 0) {
                    conversationId = pCid;
                    try { persistConversationId(pCid); } catch (eCidClose) {}
                }
            }
        }
        if (payload && payload.status === 'closed') {
            // Already left this thread (Start new chat) — never flash ended over the new session
            if (forceNewChat || !conversationId) return;
            // Resume is the closed transcript + composer until they send.
            if (resumeDraft) return;
            var closeMidGate = parseInt(payload.message_id, 10)
                || parseInt(payload.message && payload.message.id, 10)
                || 0;
            // History-seed defer must not swallow a FRESH agent close (new msg id).
            if (deferHistoryCloseLines
                && (closeMidGate < 1 || closeMidGate <= (ignoreClosedBelowMsgId || 0))) {
                return;
            }
            // Drop a repeat of a close we already passed (rejoin/resume). An open
            // thread must still lock the moment a NEW close arrives.
            if (isStaleVisitorClosePayload(payload)) {
                return;
            }
            // Paint close line from this frame when message.new was missed (WS-only).
            var closeMid = parseInt(payload.message_id, 10)
                || parseInt(payload.message && payload.message.id, 10)
                || 0;
            if (closeMid > 0 && payload.message) {
                try {
                    applyRealtimeMessage({
                        conversation_id: payload.conversation_id || conversationId,
                        message_id: closeMid,
                        message: payload.message,
                        visitor_uid: payload.visitor_uid
                    });
                } catch (eClosePaint) {}
            }
            if (lastClosedBy === 'visitor' || (payload && payload.closed_by === 'visitor')) {
                stopLiveMessageSync();
                stopSafetySync();
                showEndedState('visitor');
            } else {
                lastAgentCloseLine = agentCloseLineText(payload);
                lastAgentCloseMsgId = parseInt(payload.message_id, 10)
                    || parseInt(payload.message && payload.message.id, 10)
                    || 0;
                if (lastAgentCloseMsgId > 0) {
                    ignoreClosedBelowMsgId = Math.max(ignoreClosedBelowMsgId || 0, lastAgentCloseMsgId);
                    try { advanceLastMsgId(lastAgentCloseMsgId); } catch (eAdv) {}
                }
                showEndedState(payload.closed_by || 'agent', lastAgentCloseLine);
                startLiveMessageSync();
                try { ensureVisitorConvChannel(); } catch (eSubAgClose) {}
            }
            return;
        }
        if (payload && (payload.status === 'active' || payload.status === 'waiting')) {
            if (resumeDraft) {
                startLiveMessageSync();
                return;
            }
            var visitorSelfEnded = chatClosed && lastClosedBy === 'visitor';
            var visitorReopened = payload.reopened_by === 'visitor' || !!payload.resumed;
