/**
 * admin-chat/35-block-ip.js — Block / unblock IP
 */
    var blockedArchiveInFlight = {};

    function markConversationBlocked(conversationId, blocked) {
        var id = parseInt(conversationId, 10) || 0;
        if (!id) return;
        lastConversations = (lastConversations || []).map(function (row) {
            if ((parseInt(row.id, 10) || 0) !== id) return row;
            return Object.assign({}, row, { ip_blocked: !!blocked });
        });
        paintConversationList(filterConversations(lastConversations));
    }

    function archiveBlockedConversation(conversationId) {
        var id = parseInt(conversationId, 10) || 0;
        if (!id || blockedArchiveInFlight[id]) return;
        blockedArchiveInFlight[id] = true;
        // Optimistically drop from live inbox
        lastConversations = (lastConversations || []).filter(function (row) {
            return (parseInt(row.id, 10) || 0) !== id;
        });
        pruneInboxStableIds();
        paintConversationList(filterConversations(lastConversations));
        fetch(base + '/api/agent-close.php', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'same-origin',
            body: JSON.stringify({ conversation_id: id, blocked_leave: true })
        }).then(function (r) { return r.json(); }).then(function () {
            delete blockedArchiveInFlight[id];
            loadConversations(true);
        }).catch(function () {
            delete blockedArchiveInFlight[id];
            loadConversations(true);
        });
    }

    function updateBlockIpMenu() {
        if (!blockIpBtn) return;
        var ip = currentVisitorIp || '';
        if (!ip) {
            blockIpBtn.hidden = true;
            return;
        }
        blockIpBtn.hidden = false;
        blockIpBtn.classList.toggle('is-blocked', !!currentIpBlocked);
        if (blockIpLabel) {
            blockIpLabel.textContent = currentIpBlocked ? 'Unblock IP' : 'Block IP';
        }
        var icon = blockIpBtn.querySelector('i');
        if (icon) {
            icon.className = currentIpBlocked ? 'ti ti-lock-open' : 'ti ti-ban';
        }
        blockIpBtn.title = currentIpBlocked
            ? 'Remove IP from block list'
            : 'Block this IP from chat widget';
    }

    function showIpModal(opts) {
        var modal = document.getElementById('lc-ip-modal');
        var titleEl = document.getElementById('lc-ip-modal-title');
        var msgEl = document.getElementById('lc-ip-modal-msg');
        var okBtn = document.getElementById('lc-ip-modal-ok');
        var iconEl = document.getElementById('lc-ip-modal-icon');
        if (!modal || !titleEl || !msgEl || !okBtn) {
            return;
        }
        titleEl.textContent = opts.title || 'Confirm';
        msgEl.textContent = opts.message || '';
        okBtn.textContent = opts.okLabel || 'OK';
        okBtn.className = 'lc-btn lc-btn-sm ' + (opts.mode === 'unblock' ? 'lc-btn-primary' : 'lc-btn-danger');
        if (iconEl) {
            iconEl.className = 'lc-ip-modal-icon' + (opts.mode === 'unblock' ? ' is-unblock' : '');
            iconEl.innerHTML = opts.mode === 'unblock'
                ? '<i class="ti ti-lock-open"></i>'
                : '<i class="ti ti-ban"></i>';
        }
        ipModalOkHandler = opts.onOk || null;
        modal.hidden = false;
        modal.setAttribute('aria-hidden', 'false');
        okBtn.focus();
    }

    function hideIpModal() {
        var modal = document.getElementById('lc-ip-modal');
        if (!modal) {
            return;
        }
        modal.hidden = true;
        modal.setAttribute('aria-hidden', 'true');
        ipModalOkHandler = null;
    }

    function onBlockIpClick() {
        if (!currentVisitorIp || !selectedId) {
            return;
        }
        if (currentIpBlocked) {
            showIpModal({
                title: 'Unblock IP address',
                message: 'Are you sure you want to unblock ' + currentVisitorIp + '? This visitor will be able to see the chat widget again on all your sites.',
                okLabel: 'OK, Unblock',
                mode: 'unblock',
                onOk: submitUnblockIp
            });
            return;
        }
        showIpModal({
            title: 'Block IP address',
            message: 'Are you sure you want to block ' + currentVisitorIp + '? The chat widget will be hidden for this IP on all your sites.',
            okLabel: 'OK, Block',
            mode: 'block',
            onOk: submitBlockIp
        });
    }

    function submitBlockIp() {
        var okBtn = document.getElementById('lc-ip-modal-ok');
        if (okBtn) {
            okBtn.disabled = true;
        }
        return fetch(base + '/api/agent-block-ip.php', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'same-origin',
            body: JSON.stringify({ conversation_id: selectedId, reason: 'Blocked from live chat #' + selectedId })
        })
            .then(function (r) { return r.json(); })
            .then(function (data) {
                if (okBtn) {
                    okBtn.disabled = false;
                }
                hideIpModal();
                if (!data.success) {
                    showIpModal({
                        title: 'Unable to block',
                        message: data.error || 'Unable to block this IP. Please try again.',
                        okLabel: 'OK',
                        mode: 'block',
                        onOk: hideIpModal
                    });
                    return;
                }
                currentIpBlocked = true;
                renderVisitorDetails(currentConversationMeta, true);
                markConversationBlocked(selectedId, true);
                updateBlockIpMenu();
                if (replyInput) {
                    replyInput.disabled = true;
                    replyInput.placeholder = 'IP blocked — messaging disabled';
                }
                var sendBtn = document.getElementById('lc-send-reply');
                if (sendBtn) sendBtn.disabled = true;
            })
            .catch(function () {
                if (okBtn) {
                    okBtn.disabled = false;
                }
                hideIpModal();
                showIpModal({
                    title: 'Unable to block',
                    message: 'Something went wrong. Please check your connection and try again.',
                    okLabel: 'OK',
                    mode: 'block',
                    onOk: hideIpModal
                });
            });
    }
