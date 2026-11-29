/**
 * admin-chat/49-wire-events.js — DOM event wiring + boot open
 */
    bindDetailsAccordions();
    try { closeCannedHashPicker(); } catch (eHashClose) {}
    try { setInboxReturnVisible(false); } catch (eRet) {}
    loadConversations(true);
    resetPollTimers();
    initAgentRealtime();

    if (messagesEl) {
        messagesEl.addEventListener('scroll', onMessagesScroll, { passive: true });
    }

    window.addEventListener('popstate', function (e) {
        var state = e.state || {};
        var popId = parseInt(state.conversationId, 10) || 0;
        if (!popId) {
            try {
                var params = new URLSearchParams(window.location.search);
                popId = parseInt(params.get('id'), 10) || 0;
            } catch (err) {}
        }
        var popTab = state.tab;
        if (!popTab) {
            try {
                popTab = (new URLSearchParams(window.location.search)).get('tab') || '';
            } catch (err) {}
        }
        if (popTab && popTab !== currentTab) {
            currentTab = popTab;
            document.querySelectorAll('.lc-chat-tab').forEach(function (t) {
                t.classList.toggle('active', t.dataset.tab === currentTab);
            });
            loadConversations(true);
        }
        if (popId > 0 && popId !== selectedId) {
            openConversation(popId);
        } else if (!popId && selectedId > 0) {
            selectedId = 0;
            setChatThreadOpen(false);
        }
    });

    var chatBackBtn = document.getElementById('lc-chat-back');
    if (chatBackBtn) {
        chatBackBtn.addEventListener('click', function () {
            if (typeof closeMoreMenu === 'function') closeMoreMenu();
            if (typeof closeTransferPanel === 'function') closeTransferPanel();
            var phone = window.matchMedia('(max-width: 900px)').matches;
            if (phone && selectedId > 0) {
                setChatThreadOpen(false);
                setInboxReturnVisible(true);
                return;
            }
            selectedId = 0;
            syncRealtimeConversationChannel(0);
            syncBrowserState(0, currentTab);
            setChatThreadOpen(false);
        });
    }

    var inboxReturnBtn = document.getElementById('lc-inbox-return');
    if (inboxReturnBtn) {
        inboxReturnBtn.addEventListener('click', function () {
            if (selectedId > 0) {
                setChatThreadOpen(true);
                focusReplyField();
            }
        });
    }

    if (messagesEl) {
        messagesEl.addEventListener('click', function (ev) {
            var addBtn = ev.target.closest('.lc-react-add');
            var chip = ev.target.closest('.lc-react-chip');
            if (addBtn) {
                ev.preventDefault();
                ev.stopPropagation();
                var msg = addBtn.closest('.lc-msg');
                if (!iAmChatAssignee || !msg || !msg.classList.contains('visitor') || msg.hasAttribute('data-history')) return;
                openReactPicker(addBtn, msg);
                return;
            }
            if (chip) {
                ev.preventDefault();
                ev.stopPropagation();
                var chipMsg = chip.closest('.lc-msg');
                if (!iAmChatAssignee || !chipMsg || !chipMsg.classList.contains('visitor') || chipMsg.hasAttribute('data-history')) return;
                sendMessageReaction(chipMsg, chip.getAttribute('data-emoji') || '');
            }
        });
    }
    document.addEventListener('click', function (ev) {
        if (ev.target.closest('#lc-react-picker') || ev.target.closest('.lc-react-add')) return;
        closeReactPicker();
    });

    if (selectedId) openConversation(selectedId);
