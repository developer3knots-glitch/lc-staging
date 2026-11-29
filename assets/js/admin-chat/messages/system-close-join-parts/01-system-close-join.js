/* assets/js/admin-chat/messages/system-close-join-parts/01-system-close-join.js — part 1 of system-close-join.js.splitting */
/**
 * admin-chat/20-system-close-join.js — Close / join / reopen system lines
 */
    function isInactivityNotice(m) {
        var t = String((m && (m.message || m.body)) || '');
        if (!t) return false;
        return /will close soon due to inactivity/i.test(t)
            || /are you still there/i.test(t)
            || /closed automatically due to inactivity/i.test(t);
    }

    function isCloseSystemMessage(m) {
        if (!m || (m.sender_type && m.sender_type !== 'system')) {
            if (m && m.sender_type && m.sender_type !== 'system') return false;
        }
        var t = String((m && (m.message || m.body)) || '');
        if (!t) return false;
        return /chat closed automatically due to inactivity/i.test(t)
            || /^chat closed by agent/i.test(t)
            || /closed the chat\.?$/i.test(t)
            || /ip blocked — chat moved to history/i.test(t)
            // Visitor self-close: "{Name} closed the live chat." / "Visitor closed the live chat."
            || /closed the live chat/i.test(t)
            || /left the page — chat closed/i.test(t);
    }

    function closeReasonFromSystemMessage(m) {
        var t = String((m && (m.message || m.body)) || '');
        if (/inactivity/i.test(t)) return 'inactivity';
        if (/left the page/i.test(t)) return 'leave';
        if (/closed the live chat/i.test(t)) return 'visitor';
        if (/chat closed by agent/i.test(t) || /closed the chat\.?$/i.test(t)) return 'agent';
        return 'agent';
    }

    function isAgentRejoinSystemMessage(m) {
        if (!m) return false;
        var t = String(m.message || m.body || '');
        return /re-?joined the (?:chat|conversation)/i.test(t);
    }

    function isAgentJoinSystemMessage(m) {
        if (!m || isAgentRejoinSystemMessage(m)) return false;
        var t = String(m.message || m.body || '');
        return /joined the (?:chat|conversation)/i.test(t);
    }

    /** Join/rejoin unlocks the composer only when it is newer than the close already applied. */

    function isLiveAgentJoinMessage(cid, msg) {
        if (!isAgentRejoinSystemMessage(msg) && !isAgentJoinSystemMessage(msg)) return false;
        var mid = parseInt(msg && msg.id, 10) || 0;
        var below = parseInt(ignoreClosedBelowByCid[cid], 10) || 0;
        if (mid > 0 && below > 0 && mid <= below) return false;
        return true;
    }

    function seedOpenThreadWatermark(cid) {
        cid = parseInt(cid, 10) || 0;
        if (!cid || !messagesEl || selectedId !== cid) return;
        var nodes = messagesEl.querySelectorAll('.lc-msg[data-id]');
        var joinId = 0;
        var closeId = 0;
        for (var i = 0; i < nodes.length; i++) {
            var id = parseInt(nodes[i].getAttribute('data-id'), 10) || 0;
            if (id < 1) continue;
            var t = String(nodes[i].textContent || '');
            if (/joined the (?:chat|conversation)/i.test(t) && id > joinId) joinId = id;
            if (/closed the (?:chat|live chat)|chat closed by agent/i.test(t) && id > closeId) closeId = id;
        }
        if (joinId > closeId && joinId > 0) {
            noteAdminThreadReopened(cid, joinId);
        }
    }

    function isContinueSystemMessage(m) {
        if (!m || isAgentRejoinSystemMessage(m)) return false;
        var t = String(m.message || m.body || '');
        return /continued this conversation/i.test(t)
            || /resumed this conversation/i.test(t);
    }

    function applyCloseFromRealtimeMessage(cid, msg) {
        cid = parseInt(cid, 10) || 0;
        if (!cid || !msg || !isCloseSystemMessage(msg)) return false;
        if (isStaleAdminClose(cid, {
            message_id: msg.id,
            message: msg
        })) {
            return false;
        }
        var reason = closeReasonFromSystemMessage(msg);
        var closeMid = parseInt(msg.id, 10) || 0;
        if (closeMid > 0) {
            ignoreClosedBelowByCid[cid] = Math.max(
                parseInt(ignoreClosedBelowByCid[cid], 10) || 0,
                closeMid
            );
        }
        ignoreClosedStatusUntilByCid[cid] = 0;
        if (reason === 'visitor') {
            playNotifyEvent('chat_closed', 'close:' + cid);
        } else if (reason === 'leave') {
            if (window.LCNotifyLeft) {
                window.LCNotifyLeft({
                    conversation_id: cid,
                    presence: 'left'
                });
            } else {
                playNotifyEvent('visitor_left', 'left:' + cid);
            }
        }
        applyConversationClosedLocally(cid, reason);
        return true;
    }

    // Pure WS: never HTTP-reconcile closed status via agent-poll.
    // Close / conversation.updated frames own this path.

    function reconcileSelectedClosedStatus() {
        return;
    }

    function noteAdminThreadReopened(cid, msgId) {
        cid = parseInt(cid, 10) || 0;
        if (!cid) return;
        var mid = parseInt(msgId, 10) || 0;
        var prev = parseInt(ignoreClosedBelowByCid[cid], 10) || 0;
        ignoreClosedBelowByCid[cid] = Math.max(prev, mid);
        ignoreClosedStatusUntilByCid[cid] = Date.now() + 20000;
    }

    function isStaleAdminClose(cid, payload) {
        cid = parseInt(cid, 10) || 0;
        if (!cid) return false;
        payload = payload || {};
        var mid = parseInt(payload.message_id, 10)
            || parseInt(payload.message && payload.message.id, 10)
            || 0;
        var below = parseInt(ignoreClosedBelowByCid[cid], 10) || 0;
        if (mid > 0 && mid <= below) {
            return true;
        }
        // Status-only retry after reopen/continue — no new close message id
        if (mid < 1 && Date.now() < (ignoreClosedStatusUntilByCid[cid] || 0)) {
            var rowSt = conversationRowStatus(cid);
            if (rowSt === 'active' || rowSt === 'waiting') {
                return true;
            }
        }
        return false;
    }
