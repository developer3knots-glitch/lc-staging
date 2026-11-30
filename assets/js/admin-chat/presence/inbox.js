/**
 * admin-chat/10-presence-inbox.js — Presence inbox merge / apply
 */
    function mergeFresherVisitorPresence(rows, previous) {
        var local = {};
        (previous || []).forEach(function (row) {
            var id = parseInt(row && row.id, 10) || 0;
            if (id && row.visitor_presence) local[id] = row.visitor_presence;
        });
        return (rows || []).map(function (row) {
            var id = parseInt(row && row.id, 10) || 0;
            var kept = preferVisitorPresence(local[id], row && row.visitor_presence);
            if (!kept) return row;
            var serverNorm = normalizeVisitorPresence(row && row.visitor_presence);
            if (serverNorm && presenceStamp(serverNorm) === presenceStamp(kept) && presenceMeansLeft(serverNorm) === presenceMeansLeft(kept) && String(serverNorm.status || '') === String(kept.status || '')) {
                return row;
            }
            var next = Object.assign({}, row, { visitor_presence: kept });
            if (!presenceMeansLeft(kept)) next.visitor_left_site_at = null;
            return next;
        });
    }

    /** A live non-left status must beat a stored Left, even if its clock is behind. */

    function liftPresenceOverLeft(presence, conversationId) {
        presence = normalizeVisitorPresence(presence);
        if (!presence || presenceMeansLeft(presence)) return presence;
        var prev = null;
        var cid = parseInt(conversationId, 10) || 0;
        for (var i = 0; i < (lastConversations || []).length; i++) {
            if ((parseInt(lastConversations[i].id, 10) || 0) === cid) {
                prev = normalizeVisitorPresence(lastConversations[i].visitor_presence);
                break;
            }
        }
        presence.left_site = false;
        if (presence.status === 'left') {
            presence.status = 'active';
            presence.label = 'Active';
        }
        var floor = presenceStamp(prev);
        if (selectedId === cid && livePresenceTs > floor) floor = livePresenceTs;
        if (presenceStamp(presence) <= floor) presence.presence_ts = floor + 1;
        return presence;
    }

    function applyVisitorPresenceToInbox(conversationId, presence) {
        conversationId = parseInt(conversationId, 10) || 0;
        presence = normalizeVisitorPresence(presence);
        if (!conversationId || !presence || !lastConversations || !lastConversations.length) return;
        var changed = false;
        for (var i = 0; i < lastConversations.length; i++) {
            if ((parseInt(lastConversations[i].id, 10) || 0) === conversationId) {
                var prevPresence = normalizeVisitorPresence(lastConversations[i].visitor_presence);
                var incomingLeft = presenceMeansLeft(presence);
                if (prevPresence && incomingLeft && !presenceMeansLeft(prevPresence) && presenceStamp(presence) <= presenceStamp(prevPresence)) {
                    return;
                }
                if (!incomingLeft && prevPresence && presenceMeansLeft(prevPresence) && presenceStamp(presence) <= presenceStamp(prevPresence)) {
                    presence.presence_ts = presenceStamp(prevPresence) + 1;
                    presence.left_site = false;
                }
                var clearedLeft = !incomingLeft && !!(lastConversations[i].visitor_left_site_at || (prevPresence && presenceMeansLeft(prevPresence)));
                lastConversations[i].visitor_presence = presence;
                if (!incomingLeft) lastConversations[i].visitor_left_site_at = null;
                if (clearedLeft && selectedId === conversationId) {
                    setText('lc-details-time-on-site', formatTimeOnSite(lastConversations[i]));
                }
                changed = true;
                // Only closed + not-browsing may leave All. Live/selected never purged.
                if (typeof inboxRowMayPurge === 'function' && inboxRowMayPurge(lastConversations[i], currentTab)) {
                    lastConversations = lastConversations.filter(function (row) {
                        return (parseInt(row.id, 10) || 0) !== conversationId;
                    });
                    paintConversationList(filterConversations(lastConversations));
                    return;
                }
                break;
            }
        }
        if (!changed) return;
        var el = listEl ? listEl.querySelector('.lc-chat-item[data-id="' + conversationId + '"]') : null;
        if (el) {
            var foot = el.querySelector('.lc-chat-item-foot');
            if (foot && el.dataset.status === 'closed') {
                // Closed rows show CLOSED only — never let presence eat/replace that chip
                // (was the ON CHAT + CLOSED double-badge bug).
                foot.querySelectorAll('.lc-badge-presence, .lc-badge-active, .lc-badge-waiting').forEach(function (b) {
                    b.remove();
                });
                if (!foot.querySelector('.lc-badge-closed')) {
                    foot.insertAdjacentHTML('beforeend', '<span class="lc-badge lc-badge-closed">closed</span>');
                }
                return;
            }
            if (foot && el.dataset.status === 'waiting') {
                if (!presenceMeansLeft(presence)) {
                    var stalePresence = foot.querySelector('.lc-badge-presence');
                    if (stalePresence) stalePresence.remove();
                }
                var waitingChip = foot.querySelector('.lc-badge-waiting');
                if (!waitingChip) {
                    var replaced = foot.querySelector('.lc-badge-presence, .lc-badge-active');
                    if (replaced) {
                        replaced.className = 'lc-badge lc-badge-waiting';
                        replaced.textContent = 'Incoming';
                    } else {
                        foot.insertAdjacentHTML('beforeend', '<span class="lc-badge lc-badge-waiting">Incoming</span>');
                    }
                }
                return;
            }
            if (foot) {
                var old = foot.querySelector('.lc-badge-presence, .lc-badge-active, .lc-badge-waiting, .lc-badge-closed');
                var badgeCls = 'lc-badge lc-badge-presence is-' + presence.status;
                var label = presence.status === 'minimized' ? 'Minimized'
                    : (presence.status === 'away' ? 'Tab'
                    : (presence.status === 'left' ? 'Left site' : 'Active'));
                if (old) {
                    old.className = badgeCls;
                    old.textContent = label;
                } else {
                    foot.insertAdjacentHTML('afterbegin', '<span class="' + badgeCls + '">' + esc(label) + '</span>');
                }
            }
        }
    }

    function noteVisitorMessaging(conversationId, hinted) {
        conversationId = parseInt(conversationId, 10) || 0;
        if (!conversationId) return;
        var hintedNorm = normalizeVisitorPresence(hinted);
        var presence = (hintedNorm && !presenceMeansLeft(hintedNorm)) ? hintedNorm : {
            status: 'active',
            label: 'Active',
            widget_open: true,
            page_visible: true,
            window_focused: true,
            left_site: false,
            from_status: '',
            presence_ts: 0
        };
        presence.left_site = false;
        if (presence.status === 'left') {
            presence.status = 'active';
            presence.label = 'Active';
        }
        var floor = Date.now();
        if (livePresenceTs > floor) floor = livePresenceTs;
        for (var i = 0; i < (lastConversations || []).length; i++) {
            if ((parseInt(lastConversations[i].id, 10) || 0) !== conversationId) continue;
            var prevTs = presenceStamp(lastConversations[i].visitor_presence);
            if (prevTs > floor) floor = prevTs;
            break;
        }
        if (!presence.presence_ts || presence.presence_ts <= floor) {
            presence.presence_ts = floor + 1;
        }
        applyVisitorPresenceToInbox(conversationId, presence);
        if (selectedId === conversationId) {
            setVisitorPresenceBadge(presence, { source: 'ws', force: true });
        }
    }

    /**
     * agent-poll / inbox engagement. Trust status over a stale left_site_at column —
     * last_seen > left clears left_site in engagement while the column may still be set.
     */

    function applyPolledVisitorPresence(conv) {
        if (!conv) return;
        var presence = normalizeVisitorPresence(conv.visitor_presence);
        if (!presence) {
            setVisitorPresenceBadge(conv, { source: 'poll' });
            return;
        }
        if (!presenceMeansLeft(presence)) {
            var cid = parseInt(conv.id, 10) || selectedId || 0;
            // Active/Tab/Minimized are WS-only (DB widget_open lags → false Minimized).
            var wsLive = realtimeClient && typeof realtimeClient.isConnected === 'function'
                && realtimeClient.isConnected();
            if (wsLive) return;
            presence = liftPresenceOverLeft(presence, cid);
            if (cid) applyVisitorPresenceToInbox(cid, presence);
            var st = String(presence.status || '').toLowerCase();
            var forcePaint = livePresenceSource !== 'ws' && (
                lastPresenceStatusKey === 'left'
                || (st === 'minimized' && lastPresenceStatusKey !== 'minimized')
                || (st === 'active' && lastPresenceStatusKey === 'minimized')
            );
            setVisitorPresenceBadge(presence, { source: 'poll', force: forcePaint });
            return;
        }
        setVisitorPresenceBadge(conv, { source: 'poll' });
    }
