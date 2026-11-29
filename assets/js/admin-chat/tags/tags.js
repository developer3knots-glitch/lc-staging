/**
 * admin-chat/30-tags.js — Chat tags
 */
    function renderChatTags(tags) {
        currentTags = Array.isArray(tags) ? tags : [];
        if (!chatTagsEl) return;
        if (!currentTags.length) {
            chatTagsEl.innerHTML = '';
            return;
        }
        chatTagsEl.innerHTML = currentTags.map(function (t) {
            return '<span class="lc-chat-tag-chip" data-id="' + t.id + '">' + esc(t.tag) +
                ' <button type="button" data-remove-tag="' + t.id + '" aria-label="Remove tag">&times;</button></span>';
        }).join('');
    }

    function loadChatTags(conversationId) {
        if (!conversationId) {
            renderChatTags([]);
            return;
        }
        fetch(base + '/api/agent-tags.php?conversation_id=' + encodeURIComponent(conversationId), { credentials: 'same-origin' })
            .then(function (r) { return r.json(); })
            .then(function (data) {
                if (data && data.success) renderChatTags(data.tags || []);
            })
            .catch(function () {});
    }
