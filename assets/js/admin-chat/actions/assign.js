/**
 * admin-chat/29-assign-actions.js — Assign / takeover / reopen / actions
 */
    function canComposeChat(c, serverFlag) {
        if (!c) return false;
        if (c.status === 'closed') return false;
        if (c.ip_blocked || currentIpBlocked) return false;
        if (typeof serverFlag === 'boolean') {
            return serverFlag;
        }
        if (c.status === 'waiting') return false;
        if (!c.agent_id) return false;
        return parseInt(c.agent_id, 10) === myAgentId;
    }

    function canTransferChat(c) {
        if (!c || c.status !== 'active') return false;
        return parseInt(c.agent_id || 0, 10) === myAgentId;
    }

    function syncOpenAssignBar(cid) {
        cid = parseInt(cid, 10) || 0;
        if (!cid || selectedId !== cid) return;
        var st = conversationRowStatus(cid);
        var ag = conversationRowAgentId(cid);
        if (st === 'active' && ag === myAgentId && myAgentId > 0) {
            var reopenBarNow = document.getElementById('lc-reopen-bar');
            var reopenStuck = !!(reopenBarNow && !reopenBarNow.hidden);
            var assignStuck = !!(unassignedBar && !unassignedBar.hidden);
            if (!reopenStuck && !assignStuck && !uiLooksClosedForSelected()) return;
            currentAssignedAgentId = ag;
            setUnassignedMode(false);
            setReopenBarVisible(false);
            if (replyInput) {
                replyInput.disabled = false;
                if (composeMode !== 'note') replyInput.placeholder = 'Type a message...';
            }
            var sendBtn = document.getElementById('lc-send-reply');
            if (sendBtn) sendBtn.disabled = false;
        }
    }

    function setUnassignedMode(on) {
        if (on) {
            // Never stack with closed-chat "Visitor is browsing" reopen bar.
            var reopenBar = document.getElementById('lc-reopen-bar');
            var composeEl = document.getElementById('lc-chat-compose');
            if (reopenBar) {
                reopenBar.hidden = true;
                reopenBar.classList.remove('is-on');
            }
            if (composeEl) composeEl.classList.remove('is-hidden-for-reopen');
        }
        if (unassignedBar) {
            if (on) {
                unassignedBar.hidden = false;
                unassignedBar.classList.add('is-on');
            } else {
                unassignedBar.hidden = true;
                unassignedBar.classList.remove('is-on');
            }
        }
        if (acceptBtn) {
            if (on) {
                acceptBtn.style.display = 'inline-flex';
                acceptBtn.hidden = false;
                acceptBtn.removeAttribute('aria-hidden');
            } else {
                acceptBtn.style.display = 'none';
                acceptBtn.hidden = true;
                acceptBtn.setAttribute('aria-hidden', 'true');
            }
        }
        if (composeBox) {
            if (on) composeBox.classList.add('is-hidden-for-unassigned');
            else composeBox.classList.remove('is-hidden-for-unassigned');
        }
        document.body.classList.toggle('lc-chat-is-unassigned', !!on);
    }

    function syncSuperviseComposeClass() {
        if (composeBox) composeBox.classList.toggle('is-supervise-mode', !!isSupervising);
    }

    function setComposeMode(mode) {
        composeMode = (mode === 'note') ? 'note' : 'reply';
        if (modeTabReply) {
            modeTabReply.classList.toggle('is-active', composeMode === 'reply');
            modeTabReply.setAttribute('aria-selected', composeMode === 'reply' ? 'true' : 'false');
        }
        if (modeTabNote) {
            modeTabNote.classList.toggle('is-active', composeMode === 'note');
            modeTabNote.setAttribute('aria-selected', composeMode === 'note' ? 'true' : 'false');
        }
        if (composeBox) {
            composeBox.classList.toggle('is-note-mode', composeMode === 'note');
            syncSuperviseComposeClass();
        }
        // Switching to Note must clear visitor "typing…" immediately
        if (composeMode === 'note') {
            stopOwnTyping();
        }
        var sendBtn = document.getElementById('lc-send-reply');
        if (composeMode === 'note') {
            if (replyInput && !replyInput.disabled) {
                replyInput.placeholder = isSupervising
                    ? 'Write an internal note (customer will not see this)...'
                    : 'Write an internal note (only agents can see this)...';
            }
            if (sendBtn) {
                sendBtn.title = 'Send internal note';
            }
        } else {
            if (replyInput && !replyInput.disabled) {
                replyInput.placeholder = 'Type a message...';
            }
            if (sendBtn) {
                sendBtn.title = 'Send message';
            }
        }
    }

    if (modeTabReply) {
        modeTabReply.addEventListener('click', function () {
            if (isSupervising) {
                takeoverSelectedChat();
                return;
            }
            setComposeMode('reply');
            if (replyInput) replyInput.focus();
        });
    }

    if (modeTabNote) {
        modeTabNote.addEventListener('click', function () {
            setComposeMode('note');
            if (replyInput) replyInput.focus();
        });
    }

    if (superviseTakeoverBtn) {
        superviseTakeoverBtn.addEventListener('click', function () {
            closeSuperviseMenu();
            takeoverSelectedChat();
        });
    }
    if (superviseMenuToggle && superviseMenuPanel) {
        superviseMenuToggle.addEventListener('click', function (e) {
            e.stopPropagation();
            var open = superviseMenuPanel.hidden;
            superviseMenuPanel.hidden = !open;
            superviseMenuToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
        });
    }
    if (superviseMinimizeBtn) {
        superviseMinimizeBtn.addEventListener('click', function () {
            setSuperviseBarMinimized(true);
        });
    }
    if (superviseChip) {
        superviseChip.addEventListener('click', function () {
            setSuperviseBarMinimized(false);
        });
    }
    document.addEventListener('click', function (e) {
        if (!superviseMenuPanel || superviseMenuPanel.hidden) return;
        if (e.target.closest && e.target.closest('#lc-supervise-menu')) return;
        closeSuperviseMenu();
    });

    function setTakeoverMenuVisible(show) {
        if (!takeoverBtn) return;
        takeoverBtn.hidden = !show;
        takeoverBtn.style.display = show ? 'flex' : 'none';
    }
