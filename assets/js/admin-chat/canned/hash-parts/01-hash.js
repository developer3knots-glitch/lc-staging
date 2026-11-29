/* assets/js/admin-chat/canned/hash-parts/01-hash.js — part 1 of hash.js.splitting */
/**
 * admin-chat/33-canned-hash.js — Canned # shortcut picker
 */
    function closeCannedHashPicker() {
        if (!cannedHashPicker) return;
        cannedHashPicker.hidden = true;
        cannedHashPicker.removeAttribute('style');
        if (cannedHashSearch) cannedHashSearch.value = '';
        if (cannedHashList) cannedHashList.innerHTML = '';
        cannedHashActiveIdx = -1;
        cannedHashOpening = false;
    }

    function positionCannedHashPicker() {
        if (!cannedHashPicker) return;
        var compose = document.getElementById('lc-chat-compose');
        if (!compose) return;
        var r = compose.getBoundingClientRect();
        var left = Math.max(12, Math.round(r.left + 12));
        var width = Math.min(300, Math.max(240, window.innerWidth - 24));
        var maxRight = window.innerWidth - 12;
        if (left + width > maxRight) width = Math.max(240, maxRight - left);
        cannedHashPicker.style.position = 'fixed';
        cannedHashPicker.style.left = left + 'px';
        cannedHashPicker.style.width = width + 'px';
        cannedHashPicker.style.right = 'auto';
        cannedHashPicker.style.bottom = Math.max(8, Math.round(window.innerHeight - r.top + 8)) + 'px';
        cannedHashPicker.style.top = 'auto';
        cannedHashPicker.style.zIndex = '400';
    }

    function cannedQuery(raw) {
        return String(raw || '').trim().toLowerCase().replace(/^#+/, '');
    }

    function cannedShortcutText(r) {
        return String((r && (r.shortcut || r.title)) || '').trim().toLowerCase().replace(/^#+/, '');
    }

    /**
     * Rank a canned reply against a shortcut query.
     * 1 exact title/shortcut, 2 title starts with query, 3 a title word starts with query,
     * 4 title contains the query (2+ letters), 5 message body contains it (3+ letters).
     * 0 = no match. null = empty query (show the full list).
     */

    function cannedMatchRank(r, rawQuery) {
        var q = cannedQuery(rawQuery);
        if (!q) return null;
        var shortcut = cannedShortcutText(r);
        var title = String((r && r.title) || '').trim().toLowerCase();
        var message = String((r && r.message) || '').toLowerCase();
        if (shortcut === q || title === q) return 1;
        if ((shortcut && shortcut.indexOf(q) === 0) || (title && title.indexOf(q) === 0)) return 2;
        var words = title.split(/[^a-z0-9]+/).filter(Boolean);
        for (var i = 0; i < words.length; i++) {
            if (words[i].indexOf(q) === 0) return 3;
        }
        if (q.length >= 2 && title.indexOf(q) !== -1) return 4;
        if (q.length >= 3 && message.indexOf(q) !== -1) return 5;
        return 0;
    }

    function cannedMatches(query) {
        var q = cannedQuery(query);
        var rows = [];
        cannedRepliesCache.forEach(function (r, idx) {
            if (!r) return;
            var rank = cannedMatchRank(r, q);
            if (rank === 0) return;
            rows.push({
                idx: idx,
                rank: rank == null ? 9 : rank,
                title: String(r.title || '')
            });
        });
        rows.sort(function (a, b) {
            if (a.rank !== b.rank) return a.rank - b.rank;
            return a.title.localeCompare(b.title, undefined, { sensitivity: 'base' });
        });
        return rows;
    }

    function cannedNoMatchText(q) {
        if (q.length < 3) {
            return 'No shortcut starts with “' + esc(q) + '”. Type 3 or more letters to search the message text.';
        }
        return 'No replies match “' + esc(q) + '”.';
    }

    function composerHashToken() {
        if (!replyInput) return null;
        var val = String(replyInput.value || '');
        var pos = typeof replyInput.selectionStart === 'number' ? replyInput.selectionStart : val.length;
        var upto = val.slice(0, pos);
        var hash = upto.lastIndexOf('#');
        if (hash < 0) return null;
        var token = upto.slice(hash + 1);
        if (/\s/.test(token)) return null;
        return { start: hash, query: token };
    }

    function cannedShortcutRows(query) {
        var q = cannedQuery(query);
        var rows = [];
        cannedRepliesCache.forEach(function (r, idx) {
            if (!r) return;
            var labels = (r.shortcuts && r.shortcuts.length) ? r.shortcuts : [r.title || ''];
            labels.forEach(function (label) {
                var name = String(label || '').replace(/^#+/, '').trim();
                if (!name) return;
                var low = name.toLowerCase();
                if (q && low.indexOf(q) !== 0) return;
                rows.push({
                    idx: idx,
                    label: name,
                    exact: q && low === q ? 0 : 1,
                    message: String(r.message || '')
                });
            });
        });
        rows.sort(function (a, b) {
            if (a.exact !== b.exact) return a.exact - b.exact;
            return a.label.localeCompare(b.label, undefined, { sensitivity: 'base' });
        });
        return rows;
    }

    function renderCannedHashList(query) {
        if (!cannedHashList) return;
        var q = cannedQuery(query);
        if (!cannedRepliesCache.length) {
            cannedHashList.innerHTML = '<div class="lc-canned-hash-empty">No shortcuts yet. Use + New.</div>';
            cannedHashActiveIdx = -1;
            return;
        }
        var matches = cannedShortcutRows(q);
        if (!matches.length) {
            cannedHashList.innerHTML = '<div class="lc-canned-hash-empty">No shortcut starts with “' + esc(q) + '”.</div>';
            cannedHashActiveIdx = -1;
            return;
        }
        var html = '';
        matches.forEach(function (row, i) {
            var preview = esc(String(row.message || '').replace(/\s+/g, ' ').slice(0, 180));
            html += '<button type="button" class="lc-canned-hash-item" role="option" data-row="' + i + '" data-idx="' + row.idx + '">'
                + '<span class="lc-canned-hash-label">' + esc(row.label) + '</span>'
                + '<i class="ti ti-chevron-right lc-canned-hash-chev" aria-hidden="true"></i>'
                + '<span class="lc-canned-hash-preview">' + preview + '</span>'
                + '</button>';
        });
        cannedHashList.innerHTML = html;
        setCannedHashActiveByRow(0);
    }

    function setCannedHashActiveByRow(row) {
        if (!cannedHashList) return;
        var buttons = cannedHashList.querySelectorAll('.lc-canned-hash-item');
        cannedHashActiveIdx = -1;
        buttons.forEach(function (btn, i) {
            var on = i === row;
            btn.classList.toggle('is-active', on);
            if (on) {
                cannedHashActiveIdx = i;
                try { btn.scrollIntoView({ block: 'nearest' }); } catch (e) {}
            }
        });
    }

    function moveCannedHashActive(delta) {
        if (!cannedHashList) return;
        var buttons = cannedHashList.querySelectorAll('.lc-canned-hash-item');
        if (!buttons.length) return;
        var cur = cannedHashActiveIdx < 0 ? 0 : cannedHashActiveIdx;
        var next = Math.max(0, Math.min(buttons.length - 1, cur + delta));
        setCannedHashActiveByRow(next);
    }

    function applyCannedShortcut(message) {
        if (!replyInput || !message) return;
        var token = composerHashToken();
        var val = String(replyInput.value || '');
        var pos = typeof replyInput.selectionStart === 'number' ? replyInput.selectionStart : val.length;
        if (token) {
            replyInput.value = val.slice(0, token.start) + message + val.slice(pos);
            var caret = token.start + String(message).length;
            try { replyInput.setSelectionRange(caret, caret); } catch (e) {}
        } else {
            replyInput.value = message;
        }
        try { replyInput.dispatchEvent(new Event('input', { bubbles: true })); } catch (e2) {}
        closeCannedHashPicker();
        replyInput.focus();
    }
