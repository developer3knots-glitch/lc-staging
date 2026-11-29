/**
 * admin-chat/34-canned-create.js — Create canned reply
 */
    document.getElementById('lc-close-chat').addEventListener('click', function () {
        closeConversationById(selectedId);
    });

    if (cannedSelect) {
        cannedSelect.addEventListener('change', function () {
            if (cannedSelect.value) {
                applyCannedReply(cannedSelect.value);
                cannedSelect.value = '';
            }
        });
    }

    if (cannedToggle) {
        cannedToggle.addEventListener('click', function (e) {
            e.preventDefault();
            e.stopPropagation();
            toggleCannedPanel();
        });
    }

    if (cannedSearchLive) {
        cannedSearchLive.addEventListener('input', function () {
            renderCannedListLive(cannedSearchLive.value);
        });
        cannedSearchLive.addEventListener('keydown', function (e) {
            if (e.key === 'Escape') {
                e.preventDefault();
                closeCannedPanel();
                if (replyInput) replyInput.focus();
            }
        });
    }

    if (cannedListLive) {
        cannedListLive.addEventListener('click', function (e) {
            var btn = e.target.closest('.lc-chat-canned-item');
            if (!btn) return;
            e.preventDefault();
            var idx = parseInt(btn.getAttribute('data-idx'), 10);
            var row = cannedRepliesCache[idx];
            if (row && row.message) {
                applyCannedReply(row.message);
            }
        });
    }

    if (cannedHashSearch) {
        cannedHashSearch.addEventListener('input', function () {
            renderCannedHashList(cannedHashSearch.value);
        });
        cannedHashSearch.addEventListener('keydown', function (e) {
            if (e.key === 'Escape') {
                e.preventDefault();
                closeCannedHashPicker();
                if (replyInput) replyInput.focus();
                return;
            }
            // Empty search + Backspace (composer already empty after #) → close picker
            if ((e.key === 'Backspace' || e.key === 'Delete')
                && !(String(cannedHashSearch.value || ''))
                && !(replyInput && String(replyInput.value || '').trim())) {
                e.preventDefault();
                closeCannedHashPicker();
                if (replyInput) replyInput.focus();
                return;
            }
            if (e.key === 'ArrowDown') {
                e.preventDefault();
                moveCannedHashActive(1);
                return;
            }
            if (e.key === 'ArrowUp') {
                e.preventDefault();
                moveCannedHashActive(-1);
                return;
            }
            if (e.key === 'Enter') {
                e.preventDefault();
                applyCannedHashActive();
            }
        });
    }

    if (cannedHashList) {
        cannedHashList.addEventListener('click', function (e) {
            var btn = e.target.closest('.lc-canned-hash-item');
            if (!btn) return;
            e.preventDefault();
            if (e.target.closest('.lc-canned-hash-chev')) {
                btn.classList.toggle('is-preview');
                return;
            }
            var row = cannedRepliesCache[parseInt(btn.getAttribute('data-idx'), 10)];
            if (row && row.message) applyCannedShortcut(row.message);
        });
        cannedHashList.addEventListener('mousemove', function (e) {
            var btn = e.target.closest('.lc-canned-hash-item');
            if (!btn) return;
            setCannedHashActiveByRow(parseInt(btn.getAttribute('data-row'), 10) || 0);
        });
    }

    var cannedCreate = document.getElementById('lc-canned-create');
    var cannedCreateMessage = document.getElementById('lc-canned-create-message');
    var cannedCreateShortcut = document.getElementById('lc-canned-create-shortcut');
    var cannedCreateChips = document.getElementById('lc-canned-shortcut-chips');
    var cannedCreateError = document.getElementById('lc-canned-create-error');
    var cannedVisHint = document.getElementById('lc-canned-vis-hint');
    var cannedCreateVisibility = 'shared';
    var cannedCreateShortcuts = [];

    function renderCannedCreateChips() {
        if (!cannedCreateChips) return;
        cannedCreateChips.innerHTML = cannedCreateShortcuts.map(function (name, i) {
            return '<span class="lc-canned-chip">#' + esc(name)
                + '<button type="button" data-chip="' + i + '" aria-label="Remove shortcut">&times;</button></span>';
        }).join('');
    }

    function setCannedCreateVisibility(next) {
        cannedCreateVisibility = next === 'private' ? 'private' : 'shared';
        document.querySelectorAll('.lc-canned-vis-btn').forEach(function (btn) {
            btn.classList.toggle('is-active', btn.getAttribute('data-visibility') === cannedCreateVisibility);
        });
        if (cannedVisHint) {
            cannedVisHint.textContent = cannedCreateVisibility === 'private'
                ? 'Only you will have access to this canned response'
                : 'All group members will have access to this canned response';
        }
    }

    function openCannedCreate() {
        if (!cannedCreate) return;
        cannedCreateShortcuts = [];
        renderCannedCreateChips();
        if (cannedCreateMessage) {
            cannedCreateMessage.value = '';
            cannedCreateMessage.classList.remove('is-invalid');
        }
        if (cannedCreateShortcut) cannedCreateShortcut.value = '';
        if (cannedCreateError) {
            cannedCreateError.hidden = true;
            cannedCreateError.textContent = 'Enter your response.';
        }
        setCannedCreateVisibility('shared');
        cannedCreate.hidden = false;
        if (cannedCreateMessage) cannedCreateMessage.focus();
    }

    function closeCannedCreate() {
        if (cannedCreate) cannedCreate.hidden = true;
        if (replyInput) replyInput.focus();
    }

    function addCannedCreateShortcut(raw) {
        var name = String(raw || '').replace(/^#+/, '').trim();
        if (!name) return;
        var low = name.toLowerCase();
        if (cannedCreateShortcuts.some(function (s) { return s.toLowerCase() === low; })) return;
        if (cannedCreateShortcuts.length >= 12) return;
        cannedCreateShortcuts.push(name);
        renderCannedCreateChips();
    }
