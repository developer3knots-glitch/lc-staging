/**
 * admin-chat/36-drafts.js — Reply drafts
 */
    function replyDraftKey(convId) {
        return 'lcAgentDraft:' + String(myAgentId || 0) + ':' + String(parseInt(convId, 10) || 0);
    }

    function saveReplyDraft(convId) {
        convId = parseInt(convId, 10) || 0;
        if (!convId || !replyInput) return;
        try {
            var text = String(replyInput.value || '');
            if (!text) sessionStorage.removeItem(replyDraftKey(convId));
            else sessionStorage.setItem(replyDraftKey(convId), text);
        } catch (e) {}
    }

    function clearReplyDraft(convId) {
        convId = parseInt(convId, 10) || 0;
        if (!convId) return;
        try { sessionStorage.removeItem(replyDraftKey(convId)); } catch (e) {}
    }

    function restoreReplyDraft(convId) {
        if (!replyInput) return;
        convId = parseInt(convId, 10) || 0;
        var text = '';
        if (convId) {
            try { text = String(sessionStorage.getItem(replyDraftKey(convId)) || ''); } catch (e) {}
        }
        replyInput.value = text;
        autoResizeReplyInput();
    }

    function focusReplyField() {
        if (!replyInput || replyInput.disabled) return;
        var active = document.activeElement;
        if (active && active !== replyInput && active !== document.body && active !== document.documentElement) {
            var tag = (active.tagName || '').toLowerCase();
            if (tag === 'input' || tag === 'textarea' || tag === 'select' || active.isContentEditable) return;
        }
        try {
            replyInput.focus({ preventScroll: true });
        } catch (e) {
            try { replyInput.focus(); } catch (e2) {}
        }
        var len = String(replyInput.value || '').length;
        try { replyInput.setSelectionRange(len, len); } catch (e3) {}
    }
