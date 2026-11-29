/**
 * admin-chat/23-scroll.js — Messages scroll helpers
 */
    function isMessagesNearBottom(threshold) {
        if (!messagesEl) return true;
        var gap = messagesEl.scrollHeight - messagesEl.scrollTop - messagesEl.clientHeight;
        return gap <= (threshold == null ? 100 : threshold);
    }

    function scrollMessagesToBottom(force) {
        if (!messagesEl) return;
        if (force || stickToBottom || isMessagesNearBottom()) {
            messagesEl.scrollTop = messagesEl.scrollHeight;
            stickToBottom = true;
        }
    }

    function onMessagesScroll() {
        if (!messagesEl) return;
        // User reading history - do not yank to bottom on poll
        stickToBottom = isMessagesNearBottom(120);
    }
