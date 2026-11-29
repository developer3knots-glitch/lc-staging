/* widget/src/chat/handlers/03-handlers.js — part 3 of handlers.js */
                updateHeaderAgent(null);
                setWaitingState(true);
                updateStatus('Connecting to live agent...', agentsOnline > 0);
            }
            if (payload.status === 'active') {
                var activeAgentId = parseInt(payload.agent_id, 10) || 0;
                var activeAgent = (payload.agent && payload.agent.name) ? payload.agent : null;
                if (!activeAgent && payload.message && payload.message.agent_name) {
                    activeAgent = {
                        name: payload.message.agent_name,
                        avatar: payload.message.agent_avatar || null
                    };
                }
                if (activeAgent || activeAgentId > 0) {
                    setWaitingState(false);
                    if (activeAgent && activeAgent.name) {
                        updateHeaderAgent(activeAgent);
                        updateStatus('Chatting with ' + activeAgent.name, true);
                    } else {
                        var liveRole = document.getElementById('lc-panel-agent-role');
                        if (liveRole) {
                            liveRole.hidden = false;
                            liveRole.textContent = 'Live agent';
                        }
                        updateStatus('Chatting with an agent', true);
                    }
                } else if (payload.agent_id === 0 || payload.agent_id === '0') {
                    // Active with no assignee is still the queue. Keep Connecting visible.
                    updateHeaderAgent(null);
                    setWaitingState(true);
                    updateStatus('Connecting to live agent...', agentsOnline > 0);
                }
            }
            if (payload.proactive && !isOpen) {
                try { ensureChatMaximized({ silenceFlow: true, focusComposeOnOpen: true }); } catch (eProOpen) {}
            }
            // WS-only: join/reopen may ride on conversation.updated when message.new
            // was lost during a reconnect race after soft-close.
            var rejoinMid = parseInt(payload.message_id, 10)
                || parseInt(payload.message && payload.message.id, 10)
                || 0;
            if (rejoinMid > 0 && payload.message) {
                var joinPainted = false;
                try {
                    joinPainted = !!applyRealtimeMessage({
                        conversation_id: payload.conversation_id,
                        message_id: rejoinMid,
                        message: payload.message,
                        visitor_uid: payload.visitor_uid
                    });
                } catch (eJoinPaint) {}
                if (!joinPainted && !document.querySelector('#lc-panel-messages [data-msg-id="' + rejoinMid + '"]')) {
                    appendMessage({
                        id: rejoinMid,
                        sender_type: 'system',
                        message: payload.message.message || payload.message.body || '',
                        agent_name: payload.message.agent_name || (payload.agent && payload.agent.name) || '',
                        agent_avatar: payload.message.agent_avatar || (payload.agent && payload.agent.avatar) || null,
                        event: payload.message.event || ''
                    }, { forceScroll: true });
                }
            }
            startLiveMessageSync();
            return;
        }
        if (!resumeDraft && payload && payload.status === 'waiting' && payload.reopened_by === 'visitor') {
            markChatContinuedFromClosed({ status: 'waiting' }, { fromVisitorAction: true });
        }
    }

    function paintInviteTranscript(seedMsgs, greeting) {
        var list = (seedMsgs || []).slice().sort(function (a, b) {
            return (parseInt(a && a.id, 10) || 0) - (parseInt(b && b.id, 10) || 0);
        });
        if (greeting && greeting.message) {
            var gid = parseInt(greeting.id, 10) || 0;
            var have = false;
            for (var i = 0; i < list.length; i++) {
                if (gid > 0 && (parseInt(list[i].id, 10) || 0) === gid) {
                    have = true;
                    break;
                }
            }
            if (!have) list.push(greeting);
        }
        list.forEach(function (m) {
            try { appendMessage(m, { suppressAgentState: true, forceScroll: true }); } catch (eSeed) {}
        });
        var box = document.getElementById('lc-panel-messages');
        if (box) box.scrollTop = box.scrollHeight;
    }

    function acceptProactiveInvite(payload) {
        var cid = parseInt(payload && payload.conversation_id, 10) || 0;
        if (cid < 1) return;
        if (forceNewChat && (parseInt(conversationId, 10) || 0) < 1) return;
        if (proactiveInviteInFlight || chatInitInFlight) return;

        var inviteAgent = (payload && payload.agent && payload.agent.name) ? payload.agent : null;
        var seedMsgs = (payload && Array.isArray(payload.messages)) ? payload.messages : [];
        var silent = !!(payload && payload.silent);

        var current = parseInt(conversationId, 10) || 0;
        if (current === cid) {
            chatClosed = false;
            lastClosedBy = '';
            visitorCloseGraceUntil = 0;
            if (!silent && !isOpen) openPanel({ silenceFlow: true, focusComposeOnOpen: true });
            showChatView();
            if (inviteAgent) {
                updateHeaderAgent(inviteAgent);
                updateStatus('Chatting with ' + inviteAgent.name, true);
                setWaitingState(false);
            } else if (!isWaitingForAgent) {
                updateHeaderAgent(null);
                setWaitingState(true, { soft: false });
                updateStatus('Connecting to live agent...', agentsOnline > 0);
            }
            paintInviteTranscript(seedMsgs, payload && payload.greeting);
            if (!silent) playJoinChime();
            // Re-bind / catch join+welcome that may have published before presence heard invite
            if (typeof initVisitorRealtime === 'function') {
                loadRealtimeScript(function () { initVisitorRealtime(); });
            }
            if (typeof pollMessages === 'function') {
                try { pollMessages(true); } catch (eP) {}
            }
            if (!silent) focusVisitorCompose({ delay: 120 });
            try { broadcastWidgetTabState('invite-same'); } catch (eInv1) {}
            return;
        }

        // Allow invite even if another conversationId is in memory (closed/stale/waiting)
        proactiveInviteInFlight = true;
        chatInitInFlight = true;
        pendingResumeConvId = cid;
        serverLiveConversationId = cid;
        chatClosed = false;
        lastClosedBy = '';
        visitorCloseGraceUntil = 0;
        entryRouted = true;

        if (!silent && !isOpen) {
            openPanel({ silenceFlow: true, focusComposeOnOpen: true });
        }
        showChatView();
        // Paint immediately so visitor never sees blank Admin header
        if (inviteAgent) {
            updateHeaderAgent(inviteAgent);
            updateStatus('Chatting with ' + inviteAgent.name, true);
            setWaitingState(false);
        } else {
            updateHeaderAgent(null);
            setWaitingState(true, { soft: false });
            updateStatus('Connecting to live agent...', agentsOnline > 0);
        }
        if (!silent) showChatLoading('Connecting...', 'Agent is joining');
        paintInviteTranscript(seedMsgs, payload && payload.greeting);
        if (seedMsgs.length || (payload && payload.greeting)) {
            hideChatLoading();
        }
        if (!silent) playJoinChime();
