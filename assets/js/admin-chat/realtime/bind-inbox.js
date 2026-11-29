/**
 * admin-chat/48d-realtime-bind-inbox.js — WS inbox.changed
 */
    function bindAgentRtInbox(realtimeClient) {
realtimeClient.on('inbox.changed', function (payload) {
            var cid = parseInt(payload && payload.conversation_id, 10) || 0;
            var msg = payload && payload.message;
            if (payload && (payload.transferred || payload.taken_over)) {
                scheduleInboxRefresh(400, true);
                return;
            }
            // Assign / join / reopen: HTTP only when the row is missing from local inbox.
            var inboxStatus = String(payload && payload.status || '').toLowerCase();
            var inboxAgent = parseInt(payload && payload.agent_id, 10) || 0;
            if (cid && (inboxStatus === 'active' || inboxStatus === 'waiting'
                    || (inboxAgent > 0 && inboxAgent === myAgentId))) {
                var known = false;
                if (lastConversations && lastConversations.length) {
                    for (var ki = 0; ki < lastConversations.length; ki++) {
                        if ((parseInt(lastConversations[ki].id, 10) || 0) === cid) {
                            known = true;
                            break;
                        }
                    }
                }
                if (!known) {
                    scheduleInboxRefresh(400, true);
                }
            }
            // conversation.updated close is mirrored as inbox.changed — often with
            // status=closed and no message body. Must lock UI even without a bubble.
            if (cid && payload && String(payload.status || '') === 'closed') {
                if (isStaleAdminClose(cid, payload)) {
                    return;
                }
                if (msg && msg.id && selectedId === cid) {
                    appendLiveMessage(msg);
                }
                var inboxCloseMid = parseInt(payload.message_id, 10)
                    || parseInt(msg && msg.id, 10)
                    || 0;
                if (inboxCloseMid > 0) {
                    ignoreClosedBelowByCid[cid] = Math.max(
                        parseInt(ignoreClosedBelowByCid[cid], 10) || 0,
                        inboxCloseMid
                    );
                }
                ignoreClosedStatusUntilByCid[cid] = 0;
                if (String(payload.closed_by || '') === 'visitor') {
                    playNotifyEvent('chat_closed', 'close:' + cid);
                }
                applyConversationClosedLocally(cid, payload.closed_by || 'agent');
                return;
            }
            if (cid && (inboxStatus === 'active' || inboxStatus === 'waiting')) {
                noteAdminThreadReopened(cid, payload.message_id || (msg && msg.id) || 0);
            }
            if (cid && msg && msg.sender_type === 'visitor') {
                noteVisitorMessaging(cid, payload.visitor_presence);
            }
            if (selectedId && cid === selectedId) {
                if (msg && msg.id) {
                    appendLiveMessage(msg);
                    if (msg.sender_type === 'visitor') {
                        markPriorAgentTicksRead(parseInt(msg.id, 10) || 0);
                    }
                }
                clearLocalUnread(cid);
                if (msg && isLiveAgentJoinMessage(cid, msg)) {
                    applyAgentRejoinLocally(cid, msg);
                    return;
                }
                if (applyCloseFromRealtimeMessage(cid, msg)) return;
                if (msg && isContinueSystemMessage(msg)) {
                    applyConversationWaitingLocally(cid, {
                        force: true,
                        fromReopen: true,
                        message_id: msg.id || 0
                    });
                } else if (msg && msg.sender_type === 'visitor'
                    && (uiLooksClosedForSelected() || conversationRowStatus(cid) === 'closed')) {
                    applyConversationWaitingLocally(cid, {
                        force: true,
                        fromVisitorMessage: true,
                        message_id: msg.id || 0,
                        last_message: msg.message || '',
                        last_message_at: msg.created_at || undefined
                    });
                }
                return;
            }
            if (applyCloseFromRealtimeMessage(cid, msg)) return;
            // Preview/status only — unread is owned by message.new (avoids double +N new).
            if (cid) {
                patchInboxRowActivity(cid, msg, { countUnread: false });
            }
        });

        
    }
