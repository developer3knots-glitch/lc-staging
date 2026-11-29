/* assets/js/admin-chat/messages/poll-parts/01-poll.js — part 1 of poll.js.splitting */
/**
 * admin-chat/39-poll-messages.js — Poll / history messages
 */
    function pollMessages(opts) {
        opts = opts || {};
        if (!selectedId) return;
        // Agent poll is dead. Only one-shot open-chat / forced history may hit HTTP.
        // No catch-up, gap-fill, reconnect, or timer path.
        var allowHttp = !!(opts.force || opts._forceHttp || needsFullHistory);
        if (!allowHttp) {
            return;
        }
        var conversationId = selectedId;
        var isFirstLoadReq = needsFullHistory;
        var full = isFirstLoadReq ? 1 : 0;
        fetch(base + '/api/agent-poll.php?conversation_id=' + conversationId + '&last_id=' + lastMsgId + '&full=' + full, { credentials: 'same-origin', cache: 'no-store' })
            .then(function (r) { return r.json(); })
            .then(function (data) {
                if (selectedId !== conversationId) {
                    return;
                }
                if (!data.success) {
                    if (data.error === 'Forbidden') {
                        selectedId = 0;
                        syncBrowserState(0, currentTab);
                        setChatThreadOpen(false);
                        messagesEl.innerHTML = '';
                        lastMsgId = 0;
                        needsFullHistory = false;
                        chatTransferredAway = false;
                        showDetailsPanel(false);
                        loadConversations(true);
                    }
                    return;
                }
                var c = data.conversation;
                var isFirstLoad = isFirstLoadReq;
                if (c) {
                    syncConversationListStatus(c);
                    clearLocalUnread(conversationId);
                    if (typeof c.ip_blocked === 'boolean') {
                        markConversationBlocked(conversationId, c.ip_blocked);
                    }
                }
                if (data.notes && Array.isArray(data.notes)) {
                    renderConversationNotes(data.notes);
                }

                function paintFirstLoadFrame() {
                    var html = '';
                    if (data.prior_threads && data.prior_threads.length) {
                        html += buildPriorThreadsHtml(data.prior_threads, c);
                    }
                    var feedItems = [];
                    (data.messages || []).forEach(function (m) {
                        feedItems.push({ type: 'msg', item: m, ts: m.created_at || '' });
                        if (m.id > lastMsgId) {
                            lastMsgId = m.id;
                        }
                    });
                    (data.notes || []).forEach(function (n) {
                        feedItems.push({ type: 'note', item: n, ts: n.created_at || '' });
                    });
                    feedItems.sort(function (a, b) {
                        var ta = 0;
                        if (a.ts) {
                            var isoA = window.LCTime && window.LCTime.toIso ? window.LCTime.toIso(a.ts) : '';
                            ta = isoA ? new Date(isoA).getTime() : new Date(a.ts).getTime();
                        }
                        var tb = 0;
                        if (b.ts) {
                            var isoB = window.LCTime && window.LCTime.toIso ? window.LCTime.toIso(b.ts) : '';
                            tb = isoB ? new Date(isoB).getTime() : new Date(b.ts).getTime();
                        }
                        return (isNaN(ta) ? 0 : ta) - (isNaN(tb) ? 0 : tb);
                    });
                    var incomingPresenceIds = {};
                    feedItems.forEach(function (entry) {
                        if (entry.type === 'note') {
                            html += renderInlineNote(entry.item);
                        } else {
                            var paintedId = parseInt(entry.item && entry.item.id, 10) || 0;
                            if (paintedId > 0) incomingPresenceIds[paintedId] = true;
                            html += renderMessage(entry.item);
                        }
                    });
                    var unsavedPresence = keepUnsavedPresenceLogs(incomingPresenceIds);
                    messagesEl.innerHTML = html;
                    restoreUnsavedPresenceLogs(unsavedPresence);
                    needsFullHistory = false;
                    loadPriorThreads(selectedId);
                    // Never jump lastMsgId to message_cursor — that skips unpainted rows
                    // (supervisor then never sees attending-agent replies via poll).
                    lastMsgId = maxPaintedMessageId() || lastMsgId;
                    if (data.receipts) applyReceipts(data.receipts);
                    if (data.reactions) applyReactionSnapshot(data.reactions);
                    if (window.LCTime) window.LCTime.scan(messagesEl);
                    // Land on current chat (bottom), not with scrollIntoView (causes page jump)
                    stickToBottom = true;
                    scrollMessagesToBottom(true);
                    scheduleMessageGapFill(data.message_cursor, opts);
                }

                function paintIncremental() {
                    var added = 0;
                    var playSound = false;
                    var sawClose = false;
                    var sawContinueOrVisitor = false;
                    (data.messages || []).forEach(function (m) {
                        var mid = parseInt(m.id, 10) || 0;
                        if (mid < 1) return;
                        if (isCloseSystemMessage(m)) {
                            sawClose = true;
                        }
                        if (isContinueSystemMessage(m) || (m.sender_type === 'visitor')) {
                            sawContinueOrVisitor = true;
                        }
                        if (messagesEl.querySelector('.lc-msg[data-id="' + mid + '"]')) {
                            if (mid > lastMsgId) lastMsgId = mid;
                            return;
                        }
                        // Paint anything not in DOM — do not require mid > lastMsgId
                        // (a bad cursor bump used to permanently skip agent bubbles).
                        if (m.sender_type === 'system' && absorbPresenceLog(m.message, mid)) {
                            syncBadgeFromPresenceLog(m.message, conversationId);
                            if (mid > lastMsgId) lastMsgId = mid;
                            return;
                        }
                        if (m.sender_type === 'agent') {
                            var beforeAgent = messagesEl.querySelector('.lc-msg[data-id="' + mid + '"]');
                            appendLiveMessage(m);
                            if (!beforeAgent && messagesEl.querySelector('.lc-msg[data-id="' + mid + '"]')) {
                                added += 1;
                            }
                        } else {
                            messagesEl.insertAdjacentHTML('beforeend', renderMessage(m));
                            if (mid > lastMsgId) lastMsgId = mid;
                            added += 1;
                            if (m.sender_type === 'system' && isPresenceLogText(m.message)) {
                                syncBadgeFromPresenceLog(m.message, conversationId);
                            }
                            if (m.sender_type === 'visitor') {
                                playSound = true;
                                // HTTP poll path — WS message.new is not required to clear Left
                                noteVisitorMessaging(conversationId);
                            }
                        }
                        if (mid > lastMsgId) lastMsgId = mid;
                    });
                    // Also render any incremental notes inline (reconciles temp "You" bubbles)
                    (data.notes || []).forEach(function (n) {
                        appendInlineNote(n);
                    });
                    if (data.receipts) applyReceipts(data.receipts);
                    if (data.reactions) applyReactionSnapshot(data.reactions);
                    if (window.LCTime) window.LCTime.scan(messagesEl);
                    // Only stick to bottom for new messages when agent is already near bottom
                    if (added > 0) {
                        scrollMessagesToBottom(false);
                    }
                    if (playSound && !recentContinue(conversationId)) {
                        playIncomingSound('message_here', 'open-msg:' + conversationId + ':' + lastMsgId);
                        setPeerTypingVisible(false);
                    }
                    // Never re-lock from a stale close bubble if visitor already continued
                    if (sawClose && !sawContinueOrVisitor && c && c.status === 'closed') {
                        applyConversationClosedLocally(conversationId, 'inactivity');
                    }
                    lastMsgId = Math.max(lastMsgId, maxPaintedMessageId());
                    scheduleMessageGapFill(data.message_cursor, opts);
                }

                if (!c) {
                    if (isFirstLoad) {
                        paintFirstLoadFrame();
                    }
                    return;
                }
