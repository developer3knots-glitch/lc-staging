/**
 * admin-chat/18-inbox-unread.js — Inbox unread + activity patch
 */
    /** @returns {boolean} true if this message id was already counted for unread */

    function markInboxUnreadSeen(conversationId, messageId) {
        var cid = parseInt(conversationId, 10) || 0;
        var mid = parseInt(messageId, 10) || 0;
        if (!cid || !mid) return false;
        if (!inboxUnreadSeenByCid[cid]) inboxUnreadSeenByCid[cid] = {};
        if (inboxUnreadSeenByCid[cid][mid]) return true;
        inboxUnreadSeenByCid[cid][mid] = true;
        return false;
    }

    function patchInboxRowActivity(conversationId, messagePayload, opts) {
        opts = opts || {};
        var id = parseInt(conversationId, 10) || 0;
        if (!id) return false;
        var found = false;
        var msg = messagePayload || {};
        var text = String(msg.message || msg.body || '').trim();
        var sender = String(msg.sender_type || '');
        var mid = parseInt(msg.id, 10) || parseInt(msg.message_id, 10) || 0;
        // inbox.changed often mirrors message.new — preview/time only unless countUnread:true
        var countUnread = opts.countUnread !== false;
        lastConversations = (lastConversations || []).map(function (row) {
            if ((parseInt(row.id, 10) || 0) !== id) return row;
            found = true;
            var next = Object.assign({}, row);
            if (text) {
                next.last_message = text.slice(0, 200);
            }
            if (countUnread && sender === 'visitor' && id !== selectedId) {
                // Same message.id from dual publish + ping replay must not inflate "N new".
                var already = mid > 0 ? markInboxUnreadSeen(id, mid) : false;
                if (!already) {
                    next.unread = (parseInt(next.unread, 10) || 0) + 1;
                }
            }
            // Update preview/time fields but do NOT reshuffle list order
            if (msg.created_at) {
                next.last_message_at = msg.created_at;
            }
            return next;
        });
        if (!found) return false;
        paintConversationList(filterConversations(lastConversations));
        return true;
    }

    function pruneInboxStableIds() {
        var alive = {};
        (lastConversations || []).forEach(function (row) {
            var id = parseInt(row.id, 10) || 0;
            if (id > 0) alive[id] = true;
        });
        inboxStableIds = (inboxStableIds || []).filter(function (id) {
            return !!alive[parseInt(id, 10) || 0];
        });
    }

    function clearLocalUnread(conversationId) {
        var id = parseInt(conversationId, 10) || 0;
        if (!id) return;
        if (inboxUnreadSeenByCid[id]) {
            delete inboxUnreadSeenByCid[id];
        }
        var changed = false;
        lastConversations = (lastConversations || []).map(function (row) {
            if (parseInt(row.id, 10) !== id) return row;
            if (!(parseInt(row.unread, 10) > 0)) return row;
            changed = true;
            return Object.assign({}, row, { unread: 0 });
        });
        if (changed) {
            paintConversationList(filterConversations(lastConversations));
        }
    }

    function syncConversationListStatus(c) {
        if (!c || !c.id) return;
        var id = parseInt(c.id, 10);
        if (!id) return;
        var status = String(c.status || '');
        if (!status) return;
        var found = false;
        var beforeKey = inboxListPaintKey(lastConversations);
        lastConversations = (lastConversations || []).map(function (row) {
            if (parseInt(row.id, 10) !== id) return row;
            found = true;
            var next = Object.assign({}, row, { status: status });
            if (c.agent_name) next.agent_name = c.agent_name;
            if (c.agent_id !== undefined && c.agent_id !== null) next.agent_id = c.agent_id;
            if (c.visitor_ip) next.visitor_ip = c.visitor_ip;
            if (c.visitor_email !== undefined) next.visitor_email = c.visitor_email;
            if (c.visitor_phone !== undefined) next.visitor_phone = c.visitor_phone;
            if (c.visitor_id) next.visitor_id = c.visitor_id;
            if (c.last_message) next.last_message = c.last_message;
            if (c.last_message_at) next.last_message_at = c.last_message_at;
            // Open chat is being viewed — don't keep stale unread badge
            if (selectedId && id === selectedId) {
                next.unread = 0;
            } else if (c.unread !== undefined) {
                next.unread = c.unread;
            }
            return next;
        });
        if (!found) {
            // Only seed if this chat matches currentTab (or if user is searching)
            if (inboxSearch || conversationMatchesTab(c, currentTab)) {
                var seeded = Object.assign({}, c);
                if (selectedId && id === selectedId) seeded.unread = 0;
                lastConversations = applyStableInboxOrder([seeded].concat(lastConversations || []));
            }
        } else {
            var kept = null;
            for (var ki = 0; ki < lastConversations.length; ki++) {
                if ((parseInt(lastConversations[ki].id, 10) || 0) === id) {
                    kept = lastConversations[ki];
                    break;
                }
            }
            // If it was found but its status/agent changed so it no longer matches currentTab, remove it from list
            if (!inboxSearch && kept && !conversationMatchesTab(kept, currentTab)) {
                lastConversations = (lastConversations || []).filter(function (row) {
                    return (parseInt(row.id, 10) || 0) !== id;
                });
            } else {
                lastConversations = applyStableInboxOrder(lastConversations);
            }
        }
        var afterKey = inboxListPaintKey(lastConversations);
        if (beforeKey === afterKey) {
            // Same order + content — update relative time only, avoid blink
            var el = listEl ? listEl.querySelector('.lc-chat-item[data-id="' + id + '"]') : null;
            var row = null;
            for (var i = 0; i < lastConversations.length; i++) {
                if ((parseInt(lastConversations[i].id, 10) || 0) === id) {
                    row = lastConversations[i];
                    break;
                }
            }
            if (el && row) {
                syncConversationItemEl(el, row);
            }
            return;
        }
        paintConversationList(filterConversations(lastConversations));
    }

    function bumpConversationActivity(conversationId, messageText) {
        var id = parseInt(conversationId, 10) || 0;
        if (!id) return;
        var nowIso = new Date().toISOString();
        var found = false;
        lastConversations = (lastConversations || []).map(function (row) {
            if ((parseInt(row.id, 10) || 0) !== id) return row;
            found = true;
            var next = Object.assign({}, row, {
                last_message_at: nowIso,
                unread: selectedId === id ? 0 : row.unread
            });
            if (messageText) {
                next.last_message = String(messageText).slice(0, 200);
            }
            return next;
        });
        if (!found) return;
        // Stay in place — only preview/unread change
        paintConversationList(filterConversations(lastConversations));
    }

    function activityStamp(ts) {
        return String(ts || '')
            .replace('T', ' ')
            .replace(/\.\d+Z?$/i, '')
            .replace(/Z$/i, '')
            .slice(0, 19);
    }
