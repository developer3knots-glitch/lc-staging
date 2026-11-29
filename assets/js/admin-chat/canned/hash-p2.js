/**
 * admin-chat/33-canned-hash-p2.js — Canned # shortcut picker (part 2)
 */
    function syncCannedHashFromComposer() {
        if (cannedHashOpening) return;
        if (!replyInput || replyInput.disabled || !cannedHashPicker) return;
        var token = composerHashToken();
        if (!token) {
            if (!cannedHashPicker.hidden) closeCannedHashPicker();
            return;
        }
        if (cannedHashPicker.hidden) openCannedHashPicker();
        else renderCannedHashList(token.query);
    }

    function openCannedFromHashShortcut() {
        syncCannedHashFromComposer();
    }

    function maybeOpenCannedFromHashInput() {
        syncCannedHashFromComposer();
    }
