/**
 * admin-chat/02-prior-threads.js — Prior visitor threads
 */
    function prependPriorThreads(threads, conversation) {
        if (!messagesEl || !threads || !threads.length) return;
        var html = buildPriorThreadsHtml(threads, conversation || null);
        if (!html) return;
        var keepBottom = stickToBottom;
        var prevHeight = messagesEl.scrollHeight;
        messagesEl.insertAdjacentHTML('afterbegin', html);
        if (window.LCTime) window.LCTime.scan(messagesEl);
        if (keepBottom) {
            scrollMessagesToBottom(true);
        } else {
            messagesEl.scrollTop = Math.max(0, messagesEl.scrollHeight - prevHeight + messagesEl.scrollTop);
        }
    }

    function loadPriorThreads(conversationId) {
        if (!conversationId) return;
        priorHistoryLoadingId = conversationId;
        fetch(base + '/api/agent-poll.php?conversation_id=' + conversationId + '&last_id=0&prior=1', { credentials: 'same-origin' })
            .then(function (r) { return r.json(); })
            .then(function (data) {
                if (selectedId !== conversationId || priorHistoryLoadingId !== conversationId) return;
                if (!data || !data.success) return;
                // Older chats for this visitor stay in the transcript. Never swap
                // the open row — that jump cleared the thread and bounced the URL.
                prependPriorThreads(data.prior_threads || [], data.conversation || null);
            })
            .catch(function () {});
    }
