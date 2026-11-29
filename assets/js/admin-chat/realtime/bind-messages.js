/**
 * admin-chat/48c-realtime-bind-messages.js — WS message.new / staff.message
 */
    function bindAgentRtMessages(realtimeClient) {
realtimeClient.on('message.new', function (payload) {
            var cid = parseInt(payload && payload.conversation_id, 10) || 0;
            var msg = payload && payload.message;
            if (cid && msg && msg.sender_type === 'system' && isPresenceLogText(msg.message)) {
                syncBadgeFromPresenceLog(msg.message, cid);
            }
            if (cid && msg && msg.sender_type === 'visitor') {
                // Message means draft was sent — clear sticky, but keep a newer draft.
                clearStickyVisitorDraft(cid, msg.message || '');
                noteVisitorMessaging(cid, payload && payload.visitor_presence);
            }
            if (handleStaffMessagePayload(payload)) {
                if (msg && msg.sender_type === 'visitor') {
                    if (uiLooksClosedForSelected() || conversationRowStatus(cid) === 'closed') {
                        applyConversationWaitingLocally(cid, {
                            force: true,
                            fromVisitorMessage: true,
                            last_message: msg.message || '',
                            last_message_at: msg.created_at || undefined
                        });
                    }
                } else if (msg && isLiveAgentJoinMessage(cid, msg)) {
                    applyAgentRejoinLocally(cid, msg);
                } else if (msg && isContinueSystemMessage(msg)) {
                    applyConversationWaitingLocally(cid, { force: true, fromReopen: true });
                } else {
                    applyCloseFromRealtimeMessage(cid, msg);
                }
                return;
            }
            if (cid && msg && isLiveAgentJoinMessage(cid, msg)) {
                applyAgentRejoinLocally(cid, msg);
            } else if (cid && msg && (isContinueSystemMessage(msg) || (msg.sender_type === 'visitor' && conversationRowStatus(cid) === 'closed'))) {
                applyConversationWaitingLocally(cid, {
                    force: true,
                    fromReopen: !!isContinueSystemMessage(msg),
                    fromVisitorMessage: msg.sender_type === 'visitor',
                    last_message: msg.message || undefined,
                    last_message_at: msg.created_at || undefined
                });
            } else {
                applyCloseFromRealtimeMessage(cid, msg);
            }
            if (cid && patchInboxRowActivity(cid, msg)) {
                if (msg && (isPresenceLogText(msg.message) || isInactivityNotice(msg))) {
                    return;
                }
                if (!(msg && msg.sender_type === 'visitor' && recentContinue(cid))) {
                    var otherEvent = (msg && isContinueSystemMessage(msg))
                        ? 'chat_continued'
                        : (cid === selectedId ? 'message_here' : 'message_other');
                    var otherKey = otherEvent === 'chat_continued'
                        ? ('cont:' + cid)
                        : ('msg:' + (msg && msg.id ? msg.id : cid));
                    playIncomingSound(otherEvent, otherKey);
                }
                return;
            }
            // Incomplete frame: local handlers already cover list — no inbox HTTP.
        });
        // Proven staff-room path (same as notes) — supervisors get agent replies here
        realtimeClient.on('staff.message', function (payload) {
            var cid = parseInt(payload && payload.conversation_id, 10) || 0;
            var msg = payload && payload.message;
            handleStaffMessagePayload(payload);
            // Close system lines often arrive only on staff.message (peers_only / nowait
            // races). Apply closed UI even when message.new already painted the bubble.
            if (msg && isLiveAgentJoinMessage(cid, msg)) {
                applyAgentRejoinLocally(cid, msg);
                return;
            }
            if (applyCloseFromRealtimeMessage(cid, msg)) return;
            if (msg && isContinueSystemMessage(msg) && cid) {
                applyConversationWaitingLocally(cid, {
                    force: true,
                    fromReopen: true,
                    message_id: msg.id || 0
                });
            }
        });
        
    }
