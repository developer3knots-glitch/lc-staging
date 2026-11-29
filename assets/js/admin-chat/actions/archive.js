/**
 * admin-chat/41-assign-archive.js — Assign to me + archive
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

    document.getElementById('lc-send-reply').addEventListener('click', function (e) {
        e.preventDefault();
        sendReply();
    });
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

    function applyAssignSuccess(convId, agentId) {
        var aid = parseInt(agentId || myAgentId, 10) || myAgentId;
        syncConversationListStatus({
            id: convId,
            status: 'active',
            agent_id: aid
        });
        noteAdminThreadReopened(convId, 0);
        currentAssignedAgentId = aid;
        setUnassignedMode(false);
        // Assign pulls the row out of Waiting — leave that empty tab so the chat stays visible
        if (currentTab === 'waiting') {
            currentTab = 'active';
            document.querySelectorAll('.lc-chat-tab').forEach(function (t) {
                t.classList.toggle('active', t.dataset.tab === 'active');
            });
            syncBrowserState(selectedId || convId, currentTab);
        }
        if (replyInput) {
            replyInput.disabled = false;
            replyInput.placeholder = 'Type a message...';
            setTimeout(function () { replyInput.focus(); }, 200);
        }
        var sendBtn = document.getElementById('lc-send-reply');
        if (sendBtn) sendBtn.disabled = false;
        pollMessages();
        loadConversations(true);
    }

    function verifyAssignedToMe(convId) {
        return fetch(base + '/api/agent-poll.php?conversation_id=' + encodeURIComponent(convId) + '&last_id=0', {
            credentials: 'same-origin',
            headers: { 'Accept': 'application/json' }
        }).then(function (r) {
            return r.text().then(function (text) {
                var data = null;
                try { data = text ? JSON.parse(text) : null; } catch (e1) { data = null; }
                return data;
            });
        }).then(function (data) {
            if (!data || data.success === false) return null;
            var conv = data.conversation || {};
            var aid = parseInt(data.assigned_agent_id || conv.agent_id || 0, 10) || 0;
            var st = String(conv.status || data.status || '').toLowerCase();
            if ((data.is_assigned || aid === myAgentId) && st === 'active') {
                return { agent_id: aid || myAgentId, status: 'active' };
            }
            return null;
        }).catch(function () { return null; });
    }
