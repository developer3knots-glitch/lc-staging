/**
 * admin-chat/41-assign-archive-p2.js — Assign to me + archive (part 2)
 */
    function assignChatToMe(e) {
        if (e) {
            try { e.preventDefault(); e.stopPropagation(); } catch (e0) {}
        }
        if (!selectedId) return;
        var convId = selectedId;
        var btn = assignToMeBtn;
        if (btn && btn.dataset.busy === '1') return;
        if (btn) {
            btn.dataset.busy = '1';
            btn.disabled = true;
        }
        if (acceptBtn) acceptBtn.disabled = true;
        fetch(base + '/api/agent-accept.php', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
            credentials: 'same-origin',
            body: JSON.stringify({ conversation_id: convId })
        }).then(function (r) {
            return r.text().then(function (text) {
                var data = null;
                try { data = text ? JSON.parse(text) : null; } catch (eParse) { data = null; }
                return { ok: r.ok, status: r.status, data: data, raw: (text || '').slice(0, 180) };
            });
        }).then(function (res) {
            if (selectedId !== convId) {
                if (btn) { btn.dataset.busy = '0'; btn.disabled = false; }
                if (acceptBtn) acceptBtn.disabled = false;
                return;
            }
            var data = res && res.data;
            if (data && data.success) {
                if (btn) { btn.dataset.busy = '0'; btn.disabled = false; }
                if (acceptBtn) acceptBtn.disabled = false;
                applyAssignSuccess(convId, data.agent_id || myAgentId);
                return;
            }
            // Server may have claimed already but returned HTML/empty — verify before alerting
            return verifyAssignedToMe(convId).then(function (ok) {
                if (btn) { btn.dataset.busy = '0'; btn.disabled = false; }
                if (acceptBtn) acceptBtn.disabled = false;
                if (ok) {
                    applyAssignSuccess(convId, ok.agent_id || myAgentId);
                    return;
                }
                var err = (data && data.error)
                    || ('Could not assign chat'
                        + (res && res.status ? ' (HTTP ' + res.status + ')' : '')
                        + (res && res.raw && !data ? ': ' + res.raw : ''));
                alert(err);
                pollMessages();
                loadConversations(true);
            });
        }).catch(function (err) {
            verifyAssignedToMe(convId).then(function (ok) {
                if (btn) { btn.dataset.busy = '0'; btn.disabled = false; }
                if (acceptBtn) acceptBtn.disabled = false;
                if (ok) {
                    applyAssignSuccess(convId, ok.agent_id || myAgentId);
                    return;
                }
                alert('Could not assign chat: ' + (err && err.message ? err.message : 'network error'));
                pollMessages();
                loadConversations(true);
            });
        });
    }

    function archiveSelectedChat(e) {
        if (e) {
            try { e.preventDefault(); e.stopPropagation(); } catch (e0) {}
        }
        if (!selectedId) return;
        if (!confirm('Close & archive this chat?')) return;
        var convId = selectedId;
        fetch(base + '/api/agent-close.php', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
            credentials: 'same-origin',
            body: JSON.stringify({ conversation_id: convId })
        }).then(function (r) {
            return r.text().then(function (text) {
                var data = null;
                try { data = text ? JSON.parse(text) : null; } catch (eParse) { data = null; }
                return { ok: r.ok, status: r.status, data: data, raw: (text || '').slice(0, 180) };
            });
        }).then(function (res) {
            if (selectedId !== convId) return;
            var data = res && res.data;
            if (!data || data.success === false) {
                var err = (data && data.error)
                    || ('Could not archive chat'
                        + (res && res.status ? ' (HTTP ' + res.status + ')' : ''));
                alert(err);
                pollMessages();
                loadConversations(true);
                return;
            }
            if (data.unsupervised) {
                loadConversations(true);
                return;
            }
            finalizeAgentCloseUi(convId, data);
        }).catch(function (err) {
            alert('Could not archive chat: ' + (err && err.message ? err.message : 'network error'));
            pollMessages();
            loadConversations(true);
        });
    }
