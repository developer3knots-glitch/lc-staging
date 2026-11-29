/* assets/js/admin-chat/compose/emoji-parts/01-emoji.js — part 1 of emoji.js.splitting */
/**
 * admin-chat/45-compose-emoji.js — Compose emoji picker
 */
    var cannedHashNew = document.getElementById('lc-canned-hash-new');
    if (cannedHashNew) {
        cannedHashNew.addEventListener('click', function (e) {
            e.preventDefault();
            e.stopPropagation();
            openCannedCreate();
        });
    }
    document.querySelectorAll('.lc-canned-vis-btn').forEach(function (btn) {
        btn.addEventListener('click', function () {
            setCannedCreateVisibility(btn.getAttribute('data-visibility'));
        });
    });
    if (cannedCreateChips) {
        cannedCreateChips.addEventListener('click', function (e) {
            var btn = e.target.closest('[data-chip]');
            if (!btn) return;
            cannedCreateShortcuts.splice(parseInt(btn.getAttribute('data-chip'), 10), 1);
            renderCannedCreateChips();
        });
    }
    if (cannedCreateShortcut) {
        cannedCreateShortcut.addEventListener('keydown', function (e) {
            if (e.key !== 'Enter') return;
            e.preventDefault();
            addCannedCreateShortcut(cannedCreateShortcut.value);
            cannedCreateShortcut.value = '';
        });
    }
    ['lc-canned-create-close', 'lc-canned-create-cancel', 'lc-canned-create-backdrop'].forEach(function (id) {
        var el = document.getElementById(id);
        if (el) el.addEventListener('click', function (e) {
            e.preventDefault();
            closeCannedCreate();
        });
    });
    var cannedCreateSave = document.getElementById('lc-canned-create-save');
    if (cannedCreateSave) cannedCreateSave.addEventListener('click', saveCannedCreate);

    if (cannedHashClose) {
        cannedHashClose.addEventListener('click', function (e) {
            e.preventDefault();
            closeCannedHashPicker();
            if (replyInput) replyInput.focus();
        });
    }

    document.addEventListener('click', function (e) {
        if (cannedPanel && !cannedPanel.hidden) {
            var bar = document.querySelector('.lc-chat-canned-bar');
            if (!(bar && bar.contains(e.target))) closeCannedPanel();
        }
        if (cannedHashPicker && !cannedHashPicker.hidden) {
            if (!cannedHashPicker.contains(e.target) && e.target !== replyInput) {
                closeCannedHashPicker();
            }
        }
    });

    if (moreBtn) {
        moreBtn.addEventListener('click', function (e) {
            e.stopPropagation();
            if (transferPanel && !transferPanel.hidden) {
                closeTransferPanel();
            }
            toggleMoreMenu();
        });
    }

    if (blockIpBtn) {
        blockIpBtn.addEventListener('click', function (e) {
            e.stopPropagation();
            closeMoreMenu();
            onBlockIpClick();
        });
    }

    if (transferBtn) {
        transferBtn.addEventListener('click', function (e) {
            e.stopPropagation();
            closeMoreMenu();
            if (transferPanel && !transferPanel.hidden) {
                closeTransferPanel();
            } else {
                openTransferPanel();
            }
        });
    }
    if (transferCloseBtn) {
        transferCloseBtn.addEventListener('click', function (e) {
            e.stopPropagation();
            closeTransferPanel();
        });
    }
    if (transferAgentsEl) {
        transferAgentsEl.addEventListener('click', function (e) {
            var btn = e.target.closest('.lc-transfer-agent');
            if (!btn) return;
            selectedTransferAgentId = parseInt(btn.dataset.id, 10) || 0;
            transferAgentsEl.querySelectorAll('.lc-transfer-agent').forEach(function (el) {
                el.classList.toggle('is-selected', el === btn);
            });
            if (transferSubmitBtn) transferSubmitBtn.disabled = !selectedTransferAgentId;
        });
    }
    if (transferSubmitBtn) {
        transferSubmitBtn.addEventListener('click', submitTransfer);
    }
    document.addEventListener('click', function (e) {
        if (moreWrap && moreMenu && !moreMenu.hidden && !moreWrap.contains(e.target)) {
            closeMoreMenu();
        }
        if (!transferPanel || transferPanel.hidden || !moreWrap) return;
        if (!moreWrap.contains(e.target)) closeTransferPanel();
    });
    document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') {
            if (moreMenu && !moreMenu.hidden) {
                closeMoreMenu();
            }
            if (transferPanel && !transferPanel.hidden) {
                closeTransferPanel();
            }
            if (emailPanel && !emailPanel.hidden) {
                closeEmailPanel();
            }
        }
    });

    var inboxSearchEl = document.getElementById('lc-inbox-search');
    var inboxSearchTimer = null;
    if (inboxSearchEl) {
        inboxSearchEl.addEventListener('input', function () {
            inboxSearch = inboxSearchEl.value.trim();
            if (inboxSearchTimer) {
                clearTimeout(inboxSearchTimer);
            }
            inboxSearchTimer = setTimeout(function () {
                // 2+ chars → server search (all statuses, name/email/phone/ticket)
                // empty → reload normal inbox for current tab
                if (inboxSearch.length >= 2 || inboxSearch.length === 0) {
                    loadConversations(true);
                } else {
                    paintConversationList(filterConversations(lastConversations));
                }
            }, 280);
        });
    }

    var journeyToggle = document.getElementById('lc-journey-toggle');
    var journeyTrackWrap = document.getElementById('lc-journey-track-wrap');
    if (journeyToggle && journeyTrackWrap) {
        journeyToggle.addEventListener('click', function () {
            var willOpen = journeyTrackWrap.hidden;
            journeyTrackWrap.hidden = !willOpen;
            journeyToggle.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
            journeyToggle.classList.toggle('is-open', willOpen);
            if (willOpen) {
                scrollJourneyToEnd();
            }
        });
    }

    var ipModalCancel = document.getElementById('lc-ip-modal-cancel');
    var ipModalOk = document.getElementById('lc-ip-modal-ok');
    var ipModalBackdrop = document.getElementById('lc-ip-modal-backdrop');
    if (ipModalCancel) {
        ipModalCancel.addEventListener('click', hideIpModal);
    }
    if (ipModalBackdrop) {
        ipModalBackdrop.addEventListener('click', hideIpModal);
    }
    if (ipModalOk) {
        ipModalOk.addEventListener('click', function () {
            if (typeof ipModalOkHandler === 'function') {
                ipModalOkHandler();
            } else {
                hideIpModal();
            }
        });
    }
    document.addEventListener('keydown', function (e) {
        var modal = document.getElementById('lc-ip-modal');
        if (e.key === 'Escape' && modal && !modal.hidden) {
            hideIpModal();
        }
    });

    if (chatRefCopyBtn) {
        chatRefCopyBtn.addEventListener('click', copyChatReference);
    }

    var emojiBtn = document.getElementById('lc-compose-emoji');
    var emojiPicker = document.getElementById('lc-compose-emoji-picker');
