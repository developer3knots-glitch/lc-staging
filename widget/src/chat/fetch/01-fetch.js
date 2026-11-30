/* widget/src/chat/fetch/01-fetch.js — part 1 of fetch.js */
/**
 * chat/fetch.js — Fetch / poll chat history + token refresh
 */
    function resumeChatOnLoad() {
        clearSiteNavigation();
        if (isDocumentReload()) {
            clearReloadNavigation();
        }
        lastMsgId = 0;

        // Do NOT initChat here — settings_only must confirm IP/visitor first.
        // Blind resume from sessionStorage caused "Thanks for chatting" on new IPs.
        var storedId = parseInt(getStoredConversationId(), 10) || 0;
        if (storedId > 0 && !conversationId) {
            pendingResumeConvId = storedId;
        }
    }

    function messagesNeedHistoryReload() {
        var box = document.getElementById('lc-panel-messages');
        if (!box) return true;
        return !box.querySelector('[data-msg-id]');
    }

    function pollMessages(isHistoryLoad, done) {
        // Fresh new-chat session: never HTTP-load prior ticket history.
        if (typeof shouldBlockLegacyHistoryLoad === 'function' && shouldBlockLegacyHistoryLoad()) {
            if (typeof done === 'function') done();
            return;
        }
        if (!conversationId) {
            if (typeof done === 'function') done();
            return;
        }
        var convAtStart = parseInt(conversationId, 10) || 0;
        var gen = ++pollGen;
        var hasBubbles = !messagesNeedHistoryReload();

        // WS-only: block ALL visitor-poll except empty-transcript one-shot seed.
        if (blockHttpMessageSync() || (isVisitorWsLive() && !window.__lcForcePollOnce)) {
            if (!(isHistoryLoad && !hasBubbles)) {
                if (typeof done === 'function') done();
                return;
            }
        }

        // If transcript is empty, always do a floor history load.
        // IMPORTANT: do NOT convert history→incremental when bubbles exist — that
        // skips gap-fill (missed WS messages between painted ids never arrive).
        if (!isHistoryLoad && !hasBubbles) {
            isHistoryLoad = true;
        }

        if (!isHistoryLoad && lastMsgId >= 100000000) {
            isHistoryLoad = true;
            lastMsgId = 0;
        }

        // Incremental: poll after contiguous painted id (not lastMsgId — that can
        // sit on the visitor's own newest bubble and skip unpainted agent msgs).
        if (!isHistoryLoad) {
            syncCursorFromDom();
            var afterPainted = contiguousPollAfterId();
            if (afterPainted > 0) {
                lastMsgId = afterPainted;
            }
        }
        var fetchLastId = isHistoryLoad ? 0 : lastMsgId;
        var viewing = isVisitorActivelyViewingChat() ? '1' : '0';
        var pollToken = chatToken || (typeof getStoredChatToken === 'function' ? getStoredChatToken() : '') || '';

        fetch(siteUrl + '/api/visitor-poll.php?conversation_id=' + conversationId +
            '&last_id=' + fetchLastId +
            '&visitor_uid=' + encodeURIComponent(visitorUid) +
            '&chat_token=' + encodeURIComponent(pollToken) +
            '&viewing=' + viewing +
            ((fullHistoryMode) ? '&full_history=1' : '') +
            (currentReference ? '&ticket_ref=' + encodeURIComponent(currentReference) : ''), {
                headers: apiHeaders()
            })
            .then(function (r) {
                return r.json().then(function (data) {
                    data = data || {};
                    data._httpOk = r.ok;
                    return data;
                });
            })
            .then(function (data) {
                if ((parseInt(conversationId, 10) || 0) !== convAtStart) return;
                if (isHistoryLoad && gen !== pollGen) return;
                if (!data || !data.success) {
                    hideChatLoading();
                    // Soft-closed with bubbles already painted — stop. Empty panel must still retry.
                    if (chatClosed && lastClosedBy !== 'visitor' && !messagesNeedHistoryReload()) {
                        return;
                    }
                    // Auth/network miss — keep retrying history so transcript appears (active or soft-closed)
                    if (conversationId && messagesNeedHistoryReload() && lastClosedBy !== 'visitor') {
                        if (historyRetryTimer) clearTimeout(historyRetryTimer);
                        historyRetryTimer = setTimeout(function () {
                            historyRetryTimer = null;
                            if (conversationId && messagesNeedHistoryReload() && lastClosedBy !== 'visitor') {
                                lastMsgId = 0;
                                pollMessages(true);
                            }
                        }, 1200);
                    }
                    return;
                }

                var serverCursor = parseInt(data.message_cursor, 10) || 0;
                if (!isHistoryLoad && serverCursor > 0 && lastMsgId > serverCursor) {
                    lastMsgId = 0;
                    persistLastMsgId(0);
                    try { chatStore().removeItem(LAST_MSG_KEY); } catch (eClr) {}
                    pollMessages(true, done);
                    done = null;
                    return;
                }
                // Server has messages beyond what DOM shows (skipped agent bubbles)
                if (!isHistoryLoad && serverCursor > 0 && serverCursor > maxDomMessageId()) {
                    scheduleGapFill();
                }

                if (data.ticket_display_enabled !== undefined) {
                    applyTicketFeatureFlags(data.ticket_display_enabled, data.ticket_resume_enabled);
                }
                if (data.reference && ticketDisplayEnabled) {
                    updateWidgetReference(data.reference);
                }
                applyTranscriptPollState(data);

                if (data.agents_online !== undefined) {
                    agentsOnline = data.agents_online;
                    setBubbleOnline(agentsOnline > 0);
                }
                if (chatClosed && data.status && data.status !== 'closed') {
                    var pollReopen = data.reopened_by === 'visitor' || !!data.resumed;
                    if (lastClosedBy === 'visitor' && !pollReopen) {
                        showEndedState('visitor');
                    } else if (pollReopen) {
                        markChatContinuedFromClosed({
                            status: data.status,
                            agent: data.agent || null
                        }, {
                            fromVisitorAction: true
                        });
                    }
                } else if (!resumeDraft && data.status !== 'closed' && !chatClosed) {
                    applyAgentConnectionState(data);
                }

                if (data.receipts && data.receipts.length) {
                    applyReceipts(data.receipts);
                } else if (data.last_visitor_delivery_status && lastMsgId) {
                    appendMessage({
                        id: lastMsgId,
                        sender_type: 'visitor',
                        delivery_status: data.last_visitor_delivery_status,
                        is_read: data.last_visitor_read
                    }, { updateRead: true });
                } else if (data.last_visitor_read !== undefined && lastMsgId) {
                    appendMessage({ id: lastMsgId, sender_type: 'visitor', is_read: data.last_visitor_read }, { updateRead: true });
                }
