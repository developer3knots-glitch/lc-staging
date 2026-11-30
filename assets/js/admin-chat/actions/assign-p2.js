/**
 * admin-chat/29-assign-actions-p2.js — Assign / takeover / reopen / actions (part 2)
 */
    function takeoverSelectedChat() {
        if (!selectedId) return;
        if (!confirm('Take over this chat? You will chat directly with the customer.')) return;
        if (takeoverBtn) takeoverBtn.disabled = true;
        if (superviseTakeoverBtn) superviseTakeoverBtn.disabled = true;
        fetch(base + '/api/agent-takeover.php', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'same-origin',
            body: JSON.stringify({ conversation_id: selectedId })
        }).then(function (r) { return r.json(); }).then(function (data) {
            if (takeoverBtn) takeoverBtn.disabled = false;
            if (superviseTakeoverBtn) superviseTakeoverBtn.disabled = false;
            if (!data || !data.success) {
                alert((data && data.error) || 'Could not take over chat');
                return;
            }
            isSupervising = false;
            chatTransferredAway = false;
            currentAssignedAgentId = myAgentId;
            if (superviseBar) superviseBar.hidden = true;
            setTakeoverMenuVisible(false);
            setComposeMode('reply');
            if (typeof syncSuperviseComposeClass === 'function') syncSuperviseComposeClass();
            if (replyInput) {
                replyInput.disabled = false;
                replyInput.placeholder = 'Type a message...';
                replyInput.focus();
            }
            var sendBtn = document.getElementById('lc-send-reply');
            if (sendBtn) sendBtn.disabled = false;
            pollMessages();
            loadConversations(true);
        }).catch(function () {
            if (takeoverBtn) takeoverBtn.disabled = false;
            if (superviseTakeoverBtn) superviseTakeoverBtn.disabled = false;
            alert('Could not take over chat');
        });
    }

    function visitorIsBrowsing(presenceOrConv) {
        if (!presenceOrConv) return false;
        var raw = presenceOrConv.visitor_presence ? presenceOrConv.visitor_presence : presenceOrConv;
        var presence = normalizeVisitorPresence(raw);
        if (!presence || presence.left_site) return false;
        return presence.status === 'active'
            || presence.status === 'minimized'
            || presence.status === 'away';
    }

    function selectedVisitorIsBrowsing(cid) {
        cid = parseInt(cid, 10) || 0;
        for (var i = 0; i < (lastConversations || []).length; i++) {
            if ((parseInt(lastConversations[i].id, 10) || 0) === cid) {
                return visitorIsBrowsing(lastConversations[i]);
            }
        }
        return false;
    }

    function setReopenBarVisible(on) {
        var bar = document.getElementById('lc-reopen-bar');
        var compose = document.getElementById('lc-chat-compose');
        if (on) {
            // Closed+browsing only — never show beside Assign / unassigned bar.
            if (unassignedBar) {
                unassignedBar.hidden = true;
                unassignedBar.classList.remove('is-on');
            }
            if (acceptBtn) {
                acceptBtn.style.display = 'none';
                acceptBtn.hidden = true;
                acceptBtn.setAttribute('aria-hidden', 'true');
            }
            if (composeBox) composeBox.classList.remove('is-hidden-for-unassigned');
            document.body.classList.remove('lc-chat-is-unassigned');
        }
        if (bar) {
            bar.hidden = !on;
            bar.classList.toggle('is-on', !!on);
        }
        if (compose) compose.classList.toggle('is-hidden-for-reopen', !!on);
    }

    function reopenSelectedChat() {
        if (!selectedId) return;
        var btn = document.getElementById('lc-reopen-chat');
        if (btn) btn.disabled = true;
        var reopenCid = selectedId;
        fetch(base + '/api/agent-reopen.php', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'same-origin',
            body: JSON.stringify({ conversation_id: reopenCid })
        }).then(function (r) { return r.json(); }).then(function (data) {
            if (btn) btn.disabled = false;
            if (!data || data.success === false) {
                alert((data && data.error) || 'Could not reopen chat');
                return;
            }
            if (selectedId !== reopenCid) return;
            var agentId = parseInt(data.agent_id || myAgentId, 10) || myAgentId;
            var agentName = String(data.agent_name || (data.agent && data.agent.name) || '').trim();
            setReopenBarVisible(false);
            setUnassignedMode(false);
            isSupervising = false;
            chatTransferredAway = false;
            if (superviseBar) superviseBar.hidden = true;
            if (typeof syncSuperviseComposeClass === 'function') syncSuperviseComposeClass();
            setTakeoverMenuVisible(false);
            noteAdminThreadReopened(data.message_id || (data.message && data.message.id) || 0);
            syncConversationListStatus({
                id: reopenCid,
                status: 'active',
                agent_id: agentId,
                agent_name: agentName || undefined,
                agent: data.agent || undefined
            });
            currentAssignedAgentId = agentId;
            if (data.message && (data.message.id || data.message_id)) {
                try { appendLiveMessage(data.message); } catch (eJoin) {}
            }
            var row = null;
            (lastConversations || []).forEach(function (c) {
                if ((parseInt(c.id, 10) || 0) === reopenCid) row = c;
            });
            updateChatActions(row || {
                id: reopenCid,
                status: 'active',
                agent_id: agentId,
                agent_name: agentName
            }, true);
            if (replyInput) {
                replyInput.disabled = false;
                replyInput.placeholder = 'Type a message…';
                try { replyInput.focus(); } catch (eF) {}
            }
            var sendBtn = document.getElementById('lc-send-reply');
            if (sendBtn) sendBtn.disabled = false;
            needsFullHistory = false;
            // Line and inbox row come from this write response plus conversation.updated.
            // Do not agent-poll — that was the HTTP reload after every rejoin.
        }).catch(function () {
            if (btn) btn.disabled = false;
            alert('Could not reopen chat');
        });
    }
