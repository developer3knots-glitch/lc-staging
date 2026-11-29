/**
 * admin-chat/44-close-conversation.js — Close conversation
 */
    if (emailTranscriptBtn) emailTranscriptBtn.addEventListener('click', openEmailPanel);
    if (detailsEmailChatBtn) detailsEmailChatBtn.addEventListener('click', openEmailPanel);
    if (detailsContactSaveBtn) detailsContactSaveBtn.addEventListener('click', saveVisitorContact);
    [detailsNameInput, detailsEmailInput, detailsPhoneInput].forEach(function (el) {
        if (!el) return;
        el.addEventListener('input', function () {
            contactFieldsDirty = true;
        });
        el.addEventListener('keydown', function (e) {
            if (e.key === 'Enter') {
                e.preventDefault();
                saveVisitorContact();
            }
        });
    });
    if (emailPanelClose) emailPanelClose.addEventListener('click', closeEmailPanel);
    if (emailTranscriptSend) {
        emailTranscriptSend.addEventListener('click', function (e) {
            e.preventDefault();
            e.stopPropagation();
            sendChatTranscriptEmail();
        });
    }
    if (emailTranscriptTo) {
        emailTranscriptTo.addEventListener('keydown', function (e) {
            if (e.key === 'Enter') {
                e.preventDefault();
                e.stopPropagation();
                sendChatTranscriptEmail();
            }
        });
    }
    if (emailPanel) {
        emailPanel.addEventListener('click', function (e) { e.stopPropagation(); });
    }

    function ensureAllTabForClosedThread(convId) {
        convId = parseInt(convId, 10) || 0;
        if (currentTab === 'all') {
            if (convId) syncBrowserState(convId, 'all');
            return;
        }
        currentTab = 'all';
        document.querySelectorAll('.lc-chat-tab').forEach(function (t) {
            t.classList.toggle('active', t.dataset.tab === 'all');
        });
        syncBrowserState(convId || selectedId, 'all');
    }

    function paintAgentCloseLine(data, convId) {
        convId = parseInt(convId, 10) || 0;
        if (!convId || selectedId !== convId || !messagesEl) return;
        var msg = (data && data.message) || null;
        var mid = parseInt((msg && msg.id) || (data && data.message_id) || 0, 10) || 0;
        if (mid < 1) return;
        var body = (msg && (msg.message || msg.body)) || '';
        if (!body) return;
        if (messagesEl.querySelector('.lc-msg[data-id="' + mid + '"], [data-id="' + mid + '"]')) {
            return;
        }
        try {
            appendLiveMessage({
                id: mid,
                sender_type: 'system',
                message: body,
                created_at: (msg && msg.created_at) || new Date().toISOString()
            });
        } catch (ePaintClose) {}
    }

    function finalizeAgentCloseUi(convId, data) {
        convId = parseInt(convId, 10) || 0;
        if (!convId) return;
        // Keep the same chat selected — never flash empty "Select a chat".
        selectedId = convId;
        ensureAllTabForClosedThread(convId);
        setChatThreadOpen(true);
        paintAgentCloseLine(data || {}, convId);
        applyConversationClosedLocally(convId, (data && data.closed_by) || 'agent');
        document.querySelectorAll('.lc-chat-item').forEach(function (el) {
            el.classList.toggle('active', parseInt(el.dataset.id, 10) === convId);
        });
        // Local closed paint is enough — do not HTTP-refresh inbox on every close.
    }

    function closeConversationById(conversationId) {
        var id = parseInt(conversationId, 10) || 0;
        if (!id) return;
        var isSupervisedChat = false;
        if (lastConversations && lastConversations.length) {
            for (var ci = 0; ci < lastConversations.length; ci++) {
                if ((parseInt(lastConversations[ci].id, 10) || 0) === id) {
                    var cRow = lastConversations[ci];
                    var cAid = parseInt(cRow.agent_id || 0, 10);
                    if (cRow.status === 'active' && cAid > 0 && cAid !== myAgentId && (cRow.is_supervising || id === selectedId)) {
                        isSupervisedChat = true;
                    }
                    break;
                }
            }
        }
        var confirmMsg = isSupervisedChat ? 'Stop supervising this chat?' : 'Close this chat?';
        if (!confirm(confirmMsg)) return;
        closeTransferPanel();
        closeMoreMenu();
        fetch(base + '/api/agent-close.php', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'same-origin',
            body: JSON.stringify({ conversation_id: id })
        }).then(function (r) { return r.json(); }).then(function (data) {
            if (data && data.success === false) {
                alert(data.error || 'Could not close chat');
                return;
            }
            if (data && data.unsupervised) {
                loadConversations(true);
                return;
            }
            finalizeAgentCloseUi(id, data);
        }).catch(function () {
            alert('Could not close chat');
        });
    }
