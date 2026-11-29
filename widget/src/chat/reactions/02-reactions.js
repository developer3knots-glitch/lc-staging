/* widget/src/chat/reactions/02-reactions.js — part 2 of reactions.js */
    function optimisticWidgetReaction(messageId, emoji) {
        var node = document.querySelector('#lc-panel-messages [data-msg-id="' + messageId + '"]');
        if (!node) return;
        var next = [];
        var hadMine = false;
        readWidgetReactionRows(node).forEach(function (row) {
            if (row.reactor_type === 'visitor') {
                hadMine = true;
                if (row.emoji !== emoji) next.push({ emoji: emoji, reactor_type: 'visitor', reactor_id: 1 });
                return;
            }
            next.push(row);
        });
        if (!hadMine) next.push({ emoji: emoji, reactor_type: 'visitor', reactor_id: 1 });
        paintWidgetReactions(messageId, next);
    }

    function sendWidgetReaction(messageId, emoji) {
        messageId = parseInt(messageId, 10) || 0;
        if (messageId < 1 || !conversationId || !window.LCEmoji || !window.LCEmoji.has(emoji)) return;
        var node = document.querySelector('#lc-panel-messages [data-msg-id="' + messageId + '"]');
        if (!widgetCanReact(node)) return;
        optimisticWidgetReaction(messageId, emoji);
        fetch(siteUrl + '/api/visitor-react.php', {
            method: 'POST',
            headers: apiHeaders({ 'Content-Type': 'application/json' }),
            body: JSON.stringify({
                conversation_id: conversationId,
                message_id: messageId,
                emoji: emoji,
                visitor_uid: visitorUid,
                chat_token: chatToken || '',
                brand_key: brandKey
            })
        }).then(function (r) { return r.json(); }).then(function (data) {
            if (!data || !data.success) return;
            paintWidgetReactions(messageId, data.reactions || []);
        }).catch(function () {});
    }

    function bindWidgetReactions() {
        var box = document.getElementById('lc-panel-messages');
        if (!box || box._lcReactBound) return;
        box._lcReactBound = true;
        box.addEventListener('click', function (ev) {
            var addBtn = ev.target.closest('.lcw-react-add');
            var chip = ev.target.closest('.lcw-react-chip');
            if (addBtn) {
                ev.preventDefault();
                ev.stopPropagation();
                var row = addBtn.closest('[data-msg-id]');
                var id = row ? (parseInt(row.getAttribute('data-msg-id'), 10) || 0) : 0;
                if (id > 0 && widgetCanReact(row)) openWidgetReactPicker(addBtn, id);
                return;
            }
            if (chip) {
                ev.preventDefault();
                ev.stopPropagation();
                var chipRow = chip.closest('[data-msg-id]');
                var chipId = chipRow ? (parseInt(chipRow.getAttribute('data-msg-id'), 10) || 0) : 0;
                if (chipId > 0 && widgetCanReact(chipRow)) sendWidgetReaction(chipId, chip.getAttribute('data-emoji') || '');
            }
        });
        document.addEventListener('click', function (ev) {
            if (ev.target.closest('#lcw-react-picker') || ev.target.closest('.lcw-react-add')) return;
            closeWidgetReactPicker();
        });
    }
