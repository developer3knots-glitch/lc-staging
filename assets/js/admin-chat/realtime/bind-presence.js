/**
 * admin-chat/48f-realtime-bind-presence.js — WS visitor.presence / traffic / transfer
 */
    function bindAgentRtPresence(realtimeClient) {
realtimeClient.on('visitor.presence', function (payload) {
            var cid = parseInt(payload && payload.conversation_id, 10) || 0;
            if (!cid) return;
            var presence = payload && (payload.visitor_presence || payload);
            presence = normalizeVisitorPresence(presence) || presence;
            if (presence && !presenceMeansLeft(presence)) {
                presence = liftPresenceOverLeft(presence, cid);
            }
            if (presence) wsPresenceByCid[cid] = presence;
            if (presence && String(presence.status || '').toLowerCase() === 'left') {
                if (window.LCNotifyLeft) {
                    window.LCNotifyLeft({
                        visitor_id: payload.visitor_id || presence.visitor_id || '',
                        conversation_id: cid,
                        name: payload.name || presence.name || '',
                        presence: 'left'
                    });
                } else {
                    playNotifyEvent('visitor_left', 'left:' + cid);
                }
            }
            // Pure WS paint — no HTTP reconcile (0 delay).
            applyVisitorPresenceToInbox(cid, presence);
            if (selectedId && cid === selectedId) {
                // Never force past presence_ts — older Active must not stomp Minimized.
                setVisitorPresenceBadge(presence, { source: 'ws' });
                // Reopen bar only while CLOSED. Waiting/unassigned owns Assign UI alone.
                if (conversationRowStatus(cid) === 'closed') {
                    setReopenBarVisible(visitorIsBrowsing(presence) && !currentIpBlocked);
                    if (replyInput) {
                        var phNow = String(replyInput.placeholder || '');
                        // Don't overwrite agent/inactivity close copy with "visitor ended".
                        if (visitorIsBrowsing(presence)) {
                            replyInput.placeholder = 'Visitor is browsing — open this chat';
                        } else if (!/chat closed by agent|due to inactivity|visitor left/i.test(phNow)) {
                            replyInput.placeholder = 'Chat closed - visitor ended this conversation';
                        }
                    }
                } else if (conversationRowStatus(cid) === 'waiting') {
                    // Resume already queued this chat. Presence must not leave the Open bar up.
                    currentAssignedAgentId = 0;
                    setReopenBarVisible(false);
                    setUnassignedMode(true);
                    if (replyInput) {
                        replyInput.disabled = true;
                        replyInput.placeholder = 'Assign to yourself to reply';
                    }
                    var waitSend = document.getElementById('lc-send-reply');
                    if (waitSend) waitSend.disabled = true;
                } else {
                    syncOpenAssignBar(cid);
                }
            }
        });
        realtimeClient.on('traffic.changed', function (payload) {
            payload = payload || {};
            var presence = String(payload.presence || '').toLowerCase();
            if (presence === 'queued' || payload.is_incoming || payload.status === 'waiting') {
                if (window.LCNotifyIncoming) {
                    window.LCNotifyIncoming(payload);
                }
                return;
            }
            if (presence === 'left') {
                if (window.LCNotifyLeft) {
                    window.LCNotifyLeft(payload);
                } else if (window.LCNotifyLand) {
                    window.LCNotifyLand(Object.assign({}, payload, { notify: true, presence: 'left' }), 'ws');
                }
                return;
            }
            if (presence === 'chatting') {
                return;
            }
            if (window.LCNotifyLand) {
                window.LCNotifyLand(payload, 'ws');
            }
        });
        realtimeClient.on('chat.transferred', function (payload) {
            var target = parseInt(payload && payload.target_agent_id, 10) || 0;
            if (target && myAgentId && target !== myAgentId) return;
            if (window.LCTransferNotify) {
                window.LCTransferNotify(payload || {});
            }
            var cid = parseInt(payload && payload.conversation_id, 10) || 0;
            if (cid) {
                upsertInboxRowFromRealtime(Object.assign({}, payload || {}, {
                    conversation_id: cid,
                    status: 'active'
                }));
            }
        });
        
    }
