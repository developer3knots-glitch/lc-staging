/**
 * admin-chat/34-canned-create-p2.js — Create canned reply (part 2)
 */
    function saveCannedCreate() {
        var message = cannedCreateMessage ? String(cannedCreateMessage.value || '').trim() : '';
        if (cannedCreateShortcut && String(cannedCreateShortcut.value || '').trim()) {
            addCannedCreateShortcut(cannedCreateShortcut.value);
            cannedCreateShortcut.value = '';
        }
        if (!message) {
            if (cannedCreateMessage) cannedCreateMessage.classList.add('is-invalid');
            if (cannedCreateError) {
                cannedCreateError.textContent = 'Enter your response.';
                cannedCreateError.hidden = false;
            }
            return;
        }
        if (!cannedCreateShortcuts.length) {
            if (cannedCreateError) {
                cannedCreateError.textContent = 'Add a shortcut.';
                cannedCreateError.hidden = false;
            }
            if (cannedCreateShortcut) cannedCreateShortcut.focus();
            return;
        }
        if (cannedCreateError) cannedCreateError.hidden = true;
        if (cannedCreateMessage) cannedCreateMessage.classList.remove('is-invalid');
        var saveBtn = document.getElementById('lc-canned-create-save');
        if (saveBtn) saveBtn.disabled = true;
        fetch(base + '/api/canned-save.php', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'same-origin',
            body: JSON.stringify({
                message: message,
                visibility: cannedCreateVisibility,
                shortcuts: cannedCreateShortcuts
            })
        }).then(function (r) { return r.json(); }).then(function (data) {
            if (saveBtn) saveBtn.disabled = false;
            if (!data || !data.success || !data.reply) {
                if (cannedCreateError) {
                    cannedCreateError.textContent = (data && data.error) || 'Could not save canned response.';
                    cannedCreateError.hidden = false;
                }
                return;
            }
            cannedRepliesCache.push(data.reply);
            cannedLoaded = true;
            closeCannedCreate();
            if (cannedHashPicker && !cannedHashPicker.hidden) {
                var tokenNow = composerHashToken();
                renderCannedHashList(tokenNow ? tokenNow.query : '');
            }
        }).catch(function () {
            if (saveBtn) saveBtn.disabled = false;
            if (cannedCreateError) {
                cannedCreateError.textContent = 'Could not save canned response.';
                cannedCreateError.hidden = false;
            }
        });
    }
