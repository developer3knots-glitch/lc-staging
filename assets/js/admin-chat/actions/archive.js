/**
 * admin-chat/actions/archive.js — Assign success helpers + archive
 * (Inbox/compose DOM events live in wire/inbox-compose.js)
 */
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
