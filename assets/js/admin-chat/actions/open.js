/**
 * admin-chat/37-open-conversation.js — Open conversation
 */
    var openingConversationId = 0;
    var openingConversationAt = 0;

    function openConversation(id) {
        id = parseInt(id, 10) || 0;
        if (!id) return;
        var threadReady = !!(messagesEl && messagesEl.childElementCount > 0 && !needsFullHistory);
        if (id === selectedId && threadReady) {
            setChatThreadOpen(true);
            document.querySelectorAll('.lc-chat-item').forEach(function (el) {
                el.classList.toggle('active', parseInt(el.dataset.id, 10) === id);
            });
            return;
        }
        // A second click while this chat is still loading must not wipe the pane.
        if (id === openingConversationId && needsFullHistory && (Date.now() - openingConversationAt) < 900) {
            setChatThreadOpen(true);
            return;
        }
        openingConversationId = id;
        openingConversationAt = Date.now();
        var previousId = selectedId;
        var previousBlocked = !!currentIpBlocked;
        if (!previousBlocked && previousId && lastConversations && lastConversations.length) {
            for (var pi = 0; pi < lastConversations.length; pi++) {
                if ((parseInt(lastConversations[pi].id, 10) || 0) === previousId) {
                    previousBlocked = !!lastConversations[pi].ip_blocked;
                    break;
                }
            }
        }
        if (id !== previousId) {
            lastDetailsMapKey = '';
            var mapFrame = document.getElementById('lc-details-map');
            var mapWrap = document.getElementById('lc-details-map-wrap');
            if (mapFrame) {
                mapFrame.removeAttribute('data-map-key');
                mapFrame.removeAttribute('src');
            }
            if (mapWrap) mapWrap.hidden = true;
        }
        lastDetailsMapConvId = id;
        clearPendingAttachment();
        if (id !== previousId && typeof closeEmailPanel === 'function') { try { closeEmailPanel(); } catch (e) {} }
        stopOwnTyping();
        setPeerTypingVisible(false);
        selectedId = id;
        iAmChatAssignee = false;
        if (lastConversations && lastConversations.length) {
            for (var ri = 0; ri < lastConversations.length; ri++) {
                if ((parseInt(lastConversations[ri].id, 10) || 0) !== id) continue;
                if (typeof setAgentReactCapability === 'function') {
                    setAgentReactCapability(lastConversations[ri]);
                } else {
                    var rowAgent = parseInt(lastConversations[ri].agent_id, 10) || 0;
                    iAmChatAssignee = rowAgent > 0 && rowAgent === myAgentId && lastConversations[ri].status !== 'closed';
                }
                break;
            }
        }
        syncBrowserState(id, currentTab);
        // Re-seed from last WS frame so supervise/re-open never flashes Minimized.
        var seedPresence = wsPresenceByCid[id]
            ? normalizeVisitorPresence(wsPresenceByCid[id])
            : null;
        setVisitorPresenceBadge(null, { force: true });
        livePresenceTs = 0;
        livePresenceSource = '';
        lastPresenceStatusKey = '';
        agentSawWidgetOpen = null;
        syncRealtimeConversationChannel(id);
        if (seedPresence) setVisitorPresenceBadge(seedPresence, { source: 'ws', force: true });
        lastMsgId = 0;
        needsFullHistory = true;
        stickToBottom = true;
        pendingReceiptsById = {};
        lastAgentReceipts = null;
        maxKnownReadAgentMsgId = 0;
        maxKnownDeliveredAgentMsgId = 0;
        clearReceiptSyncBursts();
        messagesEl.innerHTML = '';
        setChatThreadOpen(true);
        lastJourneyId = 0;
        chatTransferredAway = false;
        closeTransferPanel();
        closeMoreMenu();
        transferAgentsLoaded = false;
        if (previousId && previousId !== id) {
            saveReplyDraft(previousId);
        }
        if (replyInput) {
            replyInput.placeholder = 'Type a message...';
            replyInput.disabled = false;
            restoreReplyDraft(id);
        }
        setComposeMode('reply');
        currentReference = '';
        currentVisitorIp = '';
        currentIpBlocked = false;
        if (chatRefEl) chatRefEl.hidden = true;
        if (transferRefEl) transferRefEl.hidden = true;
        setVisitorMeta('', false);
        if (visitorDetailsEl) visitorDetailsEl.innerHTML = '';
        showDetailsPanel(true);
        setText('lc-details-name', 'Loading...');
        currentVisitorEmail = '';
        currentVisitorPhone = '';
        currentVisitorName = '';
        contactFieldsDirty = false;
        populateContactFields(true);
        setText('lc-details-visitor-kind', '-');
        setVisitorKindBadge(null);
        setTransferBadge(null);
        setText('lc-details-ip', ' - ');
        setText('lc-details-country', ' - ');
        setText('lc-details-brand', ' - ');
        setText('lc-details-agent', ' - ');
        setText('lc-details-ticket', ' - ');
        updateBlockIpMenu();
        if (journeyEl) journeyEl.style.display = 'none';
        if (journeyListEl) journeyListEl.innerHTML = '';
        journeyViewsRaw = [];
        var journeyTrackWrap = document.getElementById('lc-journey-track-wrap');
        var journeyToggle = document.getElementById('lc-journey-toggle');
        if (journeyTrackWrap) journeyTrackWrap.hidden = true;
        if (journeyToggle) {
            journeyToggle.setAttribute('aria-expanded', 'false');
            journeyToggle.classList.remove('is-open');
        }
        loadCanned();
        loadPageJourney(true);
        loadConversationNotes(id);
        clearLocalUnread(id);
        // Seed Returning/New / blocked from inbox row immediately (before poll returns)
        if (lastConversations && lastConversations.length) {
            for (var si = 0; si < lastConversations.length; si++) {
                if ((parseInt(lastConversations[si].id, 10) || 0) === id) {
                    var sRow = lastConversations[si];
                    setVisitorKindBadge(sRow);
                    setTransferBadge(sRow);
                    var sAid = parseInt(sRow.agent_id || 0, 10);
                    if (isAdmin || (sAid > 0 && sAid === myAgentId)) {
                        setContactFieldsReadOnly(false);
                    } else if (sRow.status === 'active' && sAid > 0 && sAid !== myAgentId) {
                        setContactFieldsReadOnly(true, 'View only (Supervise mode)');
                    } else if (sRow.status === 'waiting' || !sAid) {
                        setContactFieldsReadOnly(true, 'Assign to yourself to edit');
                    }
                    if (sRow.ip_blocked) {
                        currentIpBlocked = true;
                        updateBlockIpMenu();
                    }
                    break;
                }
            }
        }
        pollMessages();
        scheduleReceiptSyncBursts();
        updateHeaderAvatar(visitorNameEl.textContent);
        document.querySelectorAll('.lc-chat-item').forEach(function (el) {
            el.classList.toggle('active', parseInt(el.dataset.id, 10) === id);
        });
        // Re-paint list so New / N new badges drop for the open chat
        if (lastConversations && lastConversations.length) {
            paintConversationList(filterConversations(lastConversations));
        }
        // Leaving a blocked chat → History (gone from inbox)
        if (previousId && previousId !== id && previousBlocked) {
            archiveBlockedConversation(previousId);
        }
        setTimeout(function () {
            if ((parseInt(selectedId, 10) || 0) !== id) return;
            focusReplyField();
        }, 0);
    }
