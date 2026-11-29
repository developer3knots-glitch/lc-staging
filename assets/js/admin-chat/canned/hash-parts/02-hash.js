/* assets/js/admin-chat/canned/hash-parts/02-hash.js — part 2 of hash.js.splitting */
    function applyCannedHashActive() {
        if (!cannedHashList || cannedHashActiveIdx < 0) return;
        var btn = cannedHashList.querySelectorAll('.lc-canned-hash-item')[cannedHashActiveIdx];
        if (!btn) return;
        var row = cannedRepliesCache[parseInt(btn.getAttribute('data-idx'), 10)];
        if (row && row.message) applyCannedShortcut(row.message);
    }

    function openCannedHashPicker() {
        if (!cannedHashPicker || !replyInput || replyInput.disabled) return;
        closeCannedPanel();
        cannedHashPicker.hidden = false;
        positionCannedHashPicker();
        var token = composerHashToken();
        renderCannedHashList(token ? token.query : '');
        loadCanned();
        if (replyInput) replyInput.focus();
    }
