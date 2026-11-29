/**
 * admin-chat/wire/inbox-compose.js — Inbox tabs/list + compose input events
 * (Must run after boot/thread-shell + compose helpers exist.)
 */
    window.addEventListener('resize', function () {
        autoResizeReplyInput();
    });
    window.addEventListener('beforeunload', function () {
        if (selectedId) saveReplyDraft(selectedId);
    });

    document.querySelectorAll('.lc-chat-tab').forEach(function (tab) {
        tab.addEventListener('click', function () {
            document.querySelectorAll('.lc-chat-tab').forEach(function (t) { t.classList.remove('active'); });
            tab.classList.add('active');
            currentTab = tab.dataset.tab;
            inboxStableIds = [];
            syncBrowserState(selectedId, currentTab);
            loadConversations(true);
        });
    });

    if (listEl) {
        listEl.addEventListener('mousedown', function (e) {
            if (!e.target.closest('.lc-chat-item')) {
                return;
            }
            inboxClickLock = true;
            if (inboxClickLockTimer) {
                clearTimeout(inboxClickLockTimer);
            }
            inboxClickLockTimer = setTimeout(function () {
                inboxClickLock = false;
            }, 450);
        });

        listEl.addEventListener('click', function (e) {
            var closeBtn = e.target.closest('.lc-chat-item-close');
            if (closeBtn && listEl.contains(closeBtn)) {
                e.preventDefault();
                e.stopPropagation();
                inboxClickLock = false;
                if (inboxClickLockTimer) {
                    clearTimeout(inboxClickLockTimer);
                    inboxClickLockTimer = null;
                }
                closeConversationById(parseInt(closeBtn.getAttribute('data-close-id'), 10) || 0);
                return;
            }
            var item = e.target.closest('.lc-chat-item');
            if (item) {
                inboxClickLock = false;
                if (inboxClickLockTimer) {
                    clearTimeout(inboxClickLockTimer);
                    inboxClickLockTimer = null;
                }
                openConversation(parseInt(item.dataset.id, 10));
            }
        });
    }

    var sendReplyBtn = document.getElementById('lc-send-reply');
    if (sendReplyBtn) {
        sendReplyBtn.addEventListener('click', function (e) {
            e.preventDefault();
            sendReply();
        });
    }
    if (replyInput) {
        replyInput.addEventListener('keydown', function (e) {
            if (e.key === '#' || (e.shiftKey && (e.key === '3' || e.code === 'Digit3'))) {
                setTimeout(maybeOpenCannedFromHashInput, 0);
            }
            var pickerOpen = cannedHashPicker && !cannedHashPicker.hidden;
            if (pickerOpen && e.key === 'ArrowDown') {
                e.preventDefault();
                moveCannedHashActive(1);
                return;
            }
            if (pickerOpen && e.key === 'ArrowUp') {
                e.preventDefault();
                moveCannedHashActive(-1);
                return;
            }
            if (pickerOpen && e.key === 'Escape') {
                e.preventDefault();
                closeCannedHashPicker();
                return;
            }
            if ((e.key === 'Backspace' || e.key === 'Delete')
                && pickerOpen
                && !(String(replyInput.value || '').trim())) {
                e.preventDefault();
                closeCannedHashPicker();
                return;
            }
            if (e.key !== 'Enter' || e.shiftKey) return;
            if (e.repeat) return;
            e.preventDefault();
            if (pickerOpen) {
                if (cannedHashActiveIdx >= 0) applyCannedHashActive();
                return;
            }
            sendReply();
        });
        replyInput.addEventListener('keyup', function (e) {
            if (e.key !== '#' && !(e.shiftKey && (e.key === '3' || e.code === 'Digit3'))) return;
            if (e.ctrlKey || e.metaKey || e.altKey) return;
            openCannedFromHashShortcut();
        });
        replyInput.addEventListener('input', function () {
            saveReplyDraft(selectedId);
            onAgentComposeActivity();
            maybeOpenCannedFromHashInput();
        });
        replyInput.addEventListener('paste', function () {
            setTimeout(onAgentComposeActivity, 0);
        });
    }
