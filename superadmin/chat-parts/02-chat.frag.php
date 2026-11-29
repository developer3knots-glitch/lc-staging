    function formatTime(iso) {
        if (!iso) return '';
        try {
            var d = new Date(iso);
            if (isNaN(d.getTime())) return '';
            return d.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
        } catch (e) { return ''; }
    }

    function attachmentHtml(att) {
        if (!att || !att.url) return '';
        var name = esc(att.name || 'Attachment');
        if (att.kind === 'image') {
            return '<a class="sa-chat-attach sa-chat-attach-img" href="' + esc(att.url) + '" target="_blank" rel="noopener">' +
                '<img src="' + esc(att.url) + '" alt="' + name + '"></a>';
        }
        return '<a class="sa-chat-attach" href="' + esc(att.url) + '" target="_blank" rel="noopener">' +
            '<i class="ti ti-paperclip"></i> ' + name + '</a>';
    }

    function renderMessages(messages, visitorName) {
        if (!messages || !messages.length) {
            bodyEl.innerHTML = '<div class="sa-chat-empty">No messages in this conversation.</div>';
            return;
        }
        var html = '';
        messages.forEach(function (m) {
            var type = m.sender_type || 'system';
            if (type === 'system') {
                html += '<div class="sa-chat-msg system">' + esc(m.message || '') + '</div>';
                return;
            }
            var who = type === 'agent' ? esc(m.agent_name || 'Agent') : esc(visitorName || 'Visitor');
            var text = m.message ? '<div class="sa-chat-text">' + esc(m.message).replace(/\n/g, '<br>') + '</div>' : '';
            var att = m.attachment ? attachmentHtml(m.attachment) : '';
            html += '<div class="sa-chat-msg ' + esc(type) + '">' +
                '<div class="sa-chat-who">' + who + '</div>' +
                text + att +
                '<div class="sa-chat-time">' + esc(formatTime(m.created_at)) + '</div>' +
                '</div>';
        });
        bodyEl.innerHTML = html;
        bodyEl.scrollTop = bodyEl.scrollHeight;
    }

    function setActiveItem(id) {
        if (!items) return;
        items.querySelectorAll('.sa-inbox-item').forEach(function (el) {
            el.classList.toggle('is-active', parseInt(el.getAttribute('data-id'), 10) === id);
        });
    }

    function loadChat(id, push) {
        if (!id) return;
        currentId = id;
        setActiveItem(id);
        thread.classList.remove('is-empty');
        root.classList.add('is-thread-open');
        nameEl.textContent = 'Loading…';
        metaEl.textContent = 'Fetching conversation';
        footEl.textContent = 'Monitoring view — replies disabled';
        bodyEl.innerHTML = '<div class="sa-chat-loading"><i class="ti ti-loader-2"></i> Loading conversation…</div>';

        if (push) {
            var url = new URL(window.location.href);
            url.searchParams.set('user', userId);
            url.searchParams.set('id', String(id));
            history.pushState({ id: id }, '', url.toString());
        }

        fetch(apiBase + '?conversation_id=' + encodeURIComponent(id), { credentials: 'same-origin' })
            .then(function (r) { return r.json(); })
            .then(function (data) {
                if (!data || !data.success) {
                    bodyEl.innerHTML = '<div class="sa-chat-empty">' + esc((data && data.error) || 'Failed to load chat.') + '</div>';
                    return;
                }
                var c = data.conversation || {};
                var vName = c.visitor_name || 'Visitor';
                nameEl.textContent = vName + ' · #' + (c.id || id);
                metaEl.textContent = [
                    c.brand_name || '',
                    c.status ? (c.status.charAt(0).toUpperCase() + c.status.slice(1)) : '',
                    c.agent_name ? ('Agent: ' + c.agent_name) : ''
                ].filter(Boolean).join(' · ');
                footEl.textContent = (data.messages || []).length + ' messages · read-only';
                renderMessages(data.messages, vName);
            })
            .catch(function () {
                bodyEl.innerHTML = '<div class="sa-chat-empty">Failed to load chat.</div>';
            });
    }

    if (items) {
        items.addEventListener('click', function (e) {
            var btn = e.target.closest('.sa-inbox-item');
            if (!btn) return;
            var id = parseInt(btn.getAttribute('data-id'), 10);
            if (!id || id === currentId) {
                root.classList.add('is-thread-open');
                return;
            }
            loadChat(id, true);
        });
    }

    if (search) {
        search.addEventListener('input', function () {
            var q = (search.value || '').toLowerCase().trim();
            items.querySelectorAll('.sa-inbox-item').forEach(function (el) {
                var hay = el.getAttribute('data-search') || '';
                el.hidden = q !== '' && hay.indexOf(q) === -1;
            });
        });
    }

    if (backMobile) {
        backMobile.addEventListener('click', function () {
            root.classList.remove('is-thread-open');
        });
    }

    window.addEventListener('popstate', function (e) {
        var id = (e.state && e.state.id) || parseInt(new URL(window.location.href).searchParams.get('id') || '0', 10);
        if (id) loadChat(id, false);
    });

    if (currentId > 0) {
        loadChat(currentId, false);
        root.classList.add('is-thread-open');
    }
})();
</script>

<?php require __DIR__ . '/includes/footer.php'; ?>
