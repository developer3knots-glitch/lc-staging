/**
 * admin-chat/48g-realtime-bind-conversation.js — WS conversation.updated
 */
    function bindAgentRtConversation(realtimeClient) {
realtimeClient.on('conversation.updated', function (payload) {
            var cid = parseInt(payload && payload.conversation_id, 10) || 0;
            if (payload && (payload.transferred || payload.taken_over)) {
                // Local patch only — never HTTP-refresh inbox on WS frames.
                upsertInboxRowFromRealtime(payload);
            }
            if (payload && payload.status === 'closed' && cid) {
                if (isStaleAdminClose(cid, payload)) {
                    return;
                }
                // Paint close system line when bundled on the status frame
                if (selectedId && cid === selectedId && payload.message && payload.message.id) {
                    appendLiveMessage(payload.message);
                }
                var closeMid = parseInt(payload.message_id, 10)
                    || parseInt(payload.message && payload.message.id, 10)
                    || 0;
                if (closeMid > 0) {
                    ignoreClosedBelowByCid[cid] = Math.max(
                        parseInt(ignoreClosedBelowByCid[cid], 10) || 0,
                        closeMid
                    );
                }
                ignoreClosedStatusUntilByCid[cid] = 0;
                // Only lock the thread that actually closed — never the newly selected/current chat
                if (selectedId && cid !== selectedId) {
                    syncConversationListStatus({ id: cid, status: 'closed', agent_id: 0 });
                    return;
                }
                var closedBy = String(payload.closed_by || '');
                if (closedBy === 'inactivity') {
                    applyConversationClosedLocally(cid, 'inactivity');
                    return;
                }
                if (closedBy === 'visitor') {
                    playNotifyEvent('chat_closed', 'close:' + cid);
                } else if (closedBy === 'leave') {
                    if (window.LCNotifyLeft) {
                        window.LCNotifyLeft({
                            visitor_id: payload.visitor_id || '',
                            conversation_id: cid,
                            name: payload.name || '',
                            presence: 'left'
                        });
                    } else {
                        playNotifyEvent('visitor_left', 'left:' + cid);
                    }
                }
                applyConversationClosedLocally(cid, payload.closed_by || 'agent');
                return;
            }
            if (payload && (payload.status === 'waiting' || payload.reopened_by === 'visitor') && cid) {
                var prevWait = conversationRowStatus(cid);
                var visitorResume = payload.reopened_by === 'visitor' || payload.resumed === true || payload.resumed === 1 || payload.resumed === '1';
                var liveAssignedWait = prevWait === 'active'
                    && selectedId === cid
                    && currentAssignedAgentId === myAgentId
                    && myAgentId > 0
                    && !uiLooksClosedForSelected();
                // Stale waiting after Assign — keep the live assignee UI.
                // Visitor Resume publishes reopened_by=visitor while the old assignee id
                // is still in memory; that must show Assign, not keep the Open bar.
                if (!visitorResume && (prevWait === 'active' || (selectedId === cid && currentAssignedAgentId === myAgentId && myAgentId > 0))) {
                    noteAdminThreadReopened(cid, payload.message_id || (payload.message && payload.message.id) || 0);
                    return;
                }
                if (visitorResume && liveAssignedWait) {
                    noteAdminThreadReopened(cid, payload.message_id || (payload.message && payload.message.id) || 0);
                    return;
                }
                // After visitor close, ignore plain waiting frames (no reopened_by).
                // Those were flipping Closed → Unassigned while visitor already saw ended.
                // Exception: row already purged from All — still allow waiting so returning lands.
                if (payload.status === 'waiting' && !visitorResume
                    && (prevWait === 'closed' || (selectedId === cid && uiLooksClosedForSelected()))) {
                    return;
                }
                if (visitorResume) {
                    playNotifyEvent('chat_continued', 'cont:' + cid);
                }
                applyConversationWaitingLocally(cid, {
                    force: true,
                    fromReopen: visitorResume,
                    message_id: payload.message_id || (payload.message && payload.message.id) || 0
                });
                if (!inboxHasConversation(cid)) {
                    upsertInboxRowFromRealtime(payload);
                }
                return;
            }
            if (selectedId && cid === selectedId) {
                var newAgent = parseInt(payload && payload.agent_id, 10) || 0;
                if (newAgent > 0 && newAgent !== myAgentId && currentAssignedAgentId === myAgentId) {
                    var taker = (payload.agent && payload.agent.name) || 'Another agent';
                    alert(taker + ' took over this chat. You are now in Supervise Mode.');
                }
                if (payload && payload.status === 'active' && newAgent > 0) {
                    syncConversationListStatus({ id: cid, status: 'active', agent_id: newAgent });
                    noteAdminThreadReopened(cid, payload.message_id || (payload.message && payload.message.id) || 0);
                    if (payload.message && payload.message.id) {
                        try { appendLiveMessage(payload.message); } catch (eRejoinWs) {}
                    }
                    if (newAgent === myAgentId) {
                        currentAssignedAgentId = newAgent;
                        setUnassignedMode(false);
                        setReopenBarVisible(false);
                        if (replyInput) {
                            replyInput.disabled = false;
                            replyInput.placeholder = 'Type a message...';
                        }
                        var sendActiveBtn = document.getElementById('lc-send-reply');
                        if (sendActiveBtn) sendActiveBtn.disabled = false;
                        updateChatActions({
                            id: cid,
                            status: 'active',
                            agent_id: newAgent
                        }, true);
                    }
                } else if (payload && payload.status === 'waiting' && newAgent === 0) {
                    // Only show Assign again if we are not already the active assignee
                    // and the thread is not already visitor-closed.
                    if (currentAssignedAgentId !== myAgentId || conversationRowStatus(cid) !== 'active') {
                        applyConversationWaitingLocally(cid, {
                            force: true,
                            fromReopen: payload.reopened_by === 'visitor',
                            message_id: payload.message_id || (payload.message && payload.message.id) || 0
                        });
                    }
                }
            } else if (payload && payload.status === 'active' && cid) {
                var reopenAgent = parseInt(payload.agent_id, 10) || 0;
                syncConversationListStatus({
                    id: cid,
                    status: 'active',
                    agent_id: reopenAgent,
                    agent: payload.agent || undefined
                });
                noteAdminThreadReopened(cid, payload.message_id || (payload.message && payload.message.id) || 0);
            }
            // WS owns live patches — never HTTP-refresh inbox on every conversation.updated.
        });
        // Join the open chat before auth returns, so the first frame is not missed.
        if (selectedId) syncRealtimeConversationChannel(selectedId);
        
    }
