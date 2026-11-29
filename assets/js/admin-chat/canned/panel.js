/**
 * admin-chat/32-canned-panel.js — Canned replies panel
 */
    function applyCannedReply(message) {
        if (!replyInput || !message) return;
        replyInput.value = message;
        try {
            replyInput.dispatchEvent(new Event('input', { bubbles: true }));
        } catch (e) {}
        replyInput.focus();
        var len = replyInput.value.length;
        try {
            replyInput.setSelectionRange(len, len);
        } catch (e2) {}
        closeCannedPanel();
        closeCannedHashPicker();
    }

    function closeCannedPanel() {
        if (cannedPanel) cannedPanel.hidden = true;
        if (cannedToggle) cannedToggle.setAttribute('aria-expanded', 'false');
        if (cannedSearchLive) cannedSearchLive.value = '';
        if (cannedListLive) cannedListLive.innerHTML = '';
    }

    function openCannedPanel() {
        if (!cannedPanel) return;
        closeCannedHashPicker();
        cannedPanel.hidden = false;
        if (cannedToggle) cannedToggle.setAttribute('aria-expanded', 'true');
        if (cannedSearchLive) cannedSearchLive.value = '';
        // Only search field until user types — no full list dump
        renderCannedListLive('');
        loadCanned();
        if (cannedSearchLive) {
            setTimeout(function () { cannedSearchLive.focus(); }, 0);
        }
    }

    function toggleCannedPanel() {
        if (!cannedPanel) return;
        if (cannedPanel.hidden) openCannedPanel();
        else closeCannedPanel();
    }

    function renderCannedListLive(query) {
        if (!cannedListLive) return;
        var q = String(query || '').trim().toLowerCase();
        // Empty search → hide all replies (search-only UX)
        if (!q) {
            cannedListLive.innerHTML = cannedRepliesCache.length
                ? '<div class="lc-chat-canned-empty">Type to search replies…</div>'
                : '<div class="lc-chat-canned-empty">No canned replies yet — add some in Canned Replies</div>';
            return;
        }
        var matches = cannedMatches(q);
        if (!matches.length) {
            cannedListLive.innerHTML = '<div class="lc-chat-canned-empty">' + cannedNoMatchText(q) + '</div>';
            return;
        }
        var html = '';
        matches.forEach(function (row) {
            var r = cannedRepliesCache[row.idx];
            var title = esc(r.title || 'Reply');
            var preview = esc(String(r.message || '').replace(/\s+/g, ' ').slice(0, 90));
            html += '<button type="button" class="lc-chat-canned-item" role="option" data-idx="' + row.idx + '">'
                + '<strong>' + title + '</strong>'
                + '<span>' + preview + (String(r.message || '').length > 90 ? '…' : '') + '</span>'
                + '</button>';
        });
        cannedListLive.innerHTML = html;
    }

    function loadCanned() {
        if (cannedLoaded) return;
        fetch(base + '/api/canned-list.php', { credentials: 'same-origin' })
            .then(function (r) { return r.json(); })
            .then(function (data) {
                if (!data.success) return;
                cannedLoaded = true;
                cannedRepliesCache = data.replies || [];
                if (cannedSelect) {
                    while (cannedSelect.options.length > 1) {
                        cannedSelect.remove(1);
                    }
                    cannedRepliesCache.forEach(function (r) {
                        var opt = document.createElement('option');
                        opt.value = r.message;
                        opt.textContent = r.title;
                        cannedSelect.appendChild(opt);
                    });
                }
                if (cannedPanel && !cannedPanel.hidden) {
                    renderCannedListLive(cannedSearchLive ? cannedSearchLive.value : '');
                }
                if (cannedHashPicker && !cannedHashPicker.hidden) {
                    var tokenNow = composerHashToken();
                    renderCannedHashList(tokenNow ? tokenNow.query : '');
                }
            });
    }
