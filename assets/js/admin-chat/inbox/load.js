/**
 * admin-chat/27-load-conversations.js — Load inbox conversations
 */
    var inboxLoadedAt = 0;

    function loadConversations(force) {
        var now = Date.now();
        if (inboxLoadInFlight) {
            inboxLoadQueued = true;
            if (force) inboxLoadQueuedForce = true;
            return;
        }
        if (!force && inboxLoadLastAt && (now - inboxLoadLastAt) < INBOX_LOAD_MIN_MS) {
            scheduleInboxRefresh(INBOX_LOAD_MIN_MS - (now - inboxLoadLastAt) + 50, false);
            return;
        }
        // While WS is live, skip non-forced inbox HTTP (event storms used to look like polling).
        if (!force && typeof isRealtimeWsLive === 'function' && isRealtimeWsLive() && inboxLoadedAt > 0) {
            return;
        }
        inboxLoadInFlight = true;
        inboxLoadQueued = false;
        inboxLoadQueuedForce = false;
        inboxLoadLastAt = now;
        inboxLoadedAt = now;
        var url = base + '/api/agent-conversations.php?tab=' + encodeURIComponent(currentTab);
        if (selectedId) {
            url += '&selected_id=' + encodeURIComponent(selectedId);
        }
        if (inboxSearch.length >= 2) {
            url += '&q=' + encodeURIComponent(inboxSearch);
        }
        fetch(url, { credentials: 'same-origin' })
            .then(function (r) { return r.json(); })
            .then(function (data) {
                if (!data.success) return;
                var badge = document.getElementById('lc-waiting-badge');
                if (data.waiting_count > 0) {
                    badge.style.display = 'inline-flex';
                    badge.textContent = data.waiting_count + ' incoming';
                } else {
                    badge.style.display = 'none';
                }

                var unreadTotal = 0;
                var returningWaiting = 0;
                var returningName = '';
                (data.conversations || []).forEach(function (c) {
                    unreadTotal += parseInt(c.unread, 10) || 0;
                    if (isReturningVisitor(c) && c.status === 'waiting') {
                        returningWaiting += 1;
                        if (!returningName) {
                            returningName = c.visitor_name || 'Visitor';
                        }
                    }
                });
                var waiting = parseInt(data.waiting_count, 10) || 0;
                // New queue / returning visitor / unread (not first paint)
                if (inboxSoundReady) {
                    var continuedJustNow = false;
                    Object.keys(recentNotifyAt).forEach(function (k) {
                        if (k.indexOf('cont:') === 0 && (Date.now() - recentNotifyAt[k]) < 3000) {
                            continuedJustNow = true;
                        }
                    });
                    if (!continuedJustNow && (returningWaiting > lastReturningWaiting || waiting > lastInboxWaiting)) {
                        var incomingRow = null;
                        (data.conversations || []).forEach(function (c) {
                            if (!c || c.status !== 'waiting') return;
                            var rowId = parseInt(c.id, 10) || 0;
                            if (!incomingRow || rowId > (parseInt(incomingRow.id, 10) || 0)) {
                                incomingRow = c;
                            }
                        });
                        if (window.LCNotifyIncoming) {
                            var incomingNote = {
                                notify: true,
                                is_incoming: true,
                                conversation_id: incomingRow ? incomingRow.id : 0,
                                name: (incomingRow && incomingRow.visitor_name) || returningName || 'Visitor',
                                continued: false
                            };
                            if (incomingRow && (incomingRow.is_returning !== undefined || incomingRow.visitor_kind)) {
                                incomingNote.returning = isReturningVisitor(incomingRow);
                            } else if (!incomingRow && returningWaiting > lastReturningWaiting) {
                                incomingNote.returning = true;
                            }
                            window.LCNotifyIncoming(incomingNote);
                        } else if (returningWaiting > lastReturningWaiting) {
                            if (!window.LCNotifyEnabled || window.LCNotifyEnabled('chat_return')) {
                                playIncomingSound('chat_return', 'queue-return');
                                showReturningVisitorToast(returningName);
                            }
                        } else if (!window.LCNotifyEnabled || window.LCNotifyEnabled('chat_new')) {
                            playIncomingSound('chat_new', 'queue-new');
                        }
                    } else if (unreadTotal > lastInboxUnread && !(window.LC_INCOMING_AT && (Date.now() - window.LC_INCOMING_AT) < 4000)) {
                        playIncomingSound('message_other', 'inbox-unread');
                    }
                } else {
                    inboxSoundReady = true;
                }
                lastInboxWaiting = waiting;
                lastInboxUnread = unreadTotal;
                lastReturningWaiting = returningWaiting;

                var rawList = data.conversations || [];
                var previousRows = lastConversations || [];
                // Empty API must never erase local live / selected rows (race / SQL gate flicker).
                if (!rawList.length) {
                    var retained = previousRows.filter(function (c) {
                        if (!c) return false;
                        var id = parseInt(c.id, 10) || 0;
                        if (selectedId && id === selectedId) return true;
                        return conversationMatchesTab(c, currentTab);
                    });
                    lastConversations = retained;
                    if (!retained.length) {
                        inboxStableIds = [];
                    }
                    paintConversationList(filterConversations(lastConversations));
                    return;
                }
                // Re-attach local live rows missing from this payload (IP/SQL miss).
                var apiIds = {};
                rawList.forEach(function (row) {
                    var id = parseInt(row && row.id, 10) || 0;
                    if (id > 0) apiIds[id] = true;
                });
                previousRows.forEach(function (row) {
                    if (!row) return;
                    var id = parseInt(row.id, 10) || 0;
                    if (!id || apiIds[id]) return;
                    if (selectedId && id === selectedId) {
                        rawList.push(row);
                        return;
                    }
                    if (inboxStatusIsLive(row.status) && conversationMatchesTab(row, currentTab)) {
                        rawList.push(row);
                    }
                });
                // Dedupe + keep sticky positions (no bump-to-top on new messages)
                lastConversations = collapseInboxConversations(rawList);
                lastConversations = mergeFresherVisitorPresence(lastConversations, previousRows);
                // Open chat is being viewed — never keep unread/"N new" on that row
                if (selectedId) {
                    lastConversations = lastConversations.map(function (row) {
                        if (parseInt(row.id, 10) !== selectedId) return row;
                        if (!(parseInt(row.unread, 10) > 0)) return row;
                        return Object.assign({}, row, { unread: 0 });
                    });
                }
                // Blocked chats not currently open → History (leave inbox)
                (lastConversations || []).slice().forEach(function (row) {
                    if (!row || !row.ip_blocked) return;
                    var rid = parseInt(row.id, 10) || 0;
                    if (rid && (!selectedId || rid !== selectedId)) {
                        archiveBlockedConversation(rid);
                    }
                });
                paintConversationList(filterConversations(lastConversations));

                // Inbox backup — force-clear Left when engagement says visitor is back
                if (selectedId) {
                    for (var pi = 0; pi < lastConversations.length; pi++) {
                        if ((parseInt(lastConversations[pi].id, 10) || 0) === selectedId) {
                            if (lastConversations[pi].visitor_presence) {
                                applyPolledVisitorPresence(lastConversations[pi]);
                            }
                            syncOpenAssignBar(selectedId);
                            break;
                        }
                    }
                }

                // Keep the open chat mounted even if inbox hides IP duplicates.
                // Tearing it down here made the panel vanish after email/list refresh.
            })
            .catch(function () { /* ignore */ })
            .then(function () {
                inboxLoadInFlight = false;
                if (inboxLoadQueued) {
                    inboxLoadQueued = false;
                    var qForce = inboxLoadQueuedForce;
                    inboxLoadQueuedForce = false;
                    scheduleInboxRefresh(80, qForce);
                }
            });
    }
