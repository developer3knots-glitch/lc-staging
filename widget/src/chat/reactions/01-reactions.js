/* widget/src/chat/reactions/01-reactions.js — part 1 of reactions.js */
/**
 * chat/reactions.js — Message reactions UI + send
 */
    function emojiAllowed(emoji) {
        if (!emoji || /[<>&"']/.test(emoji)) return false;
        if (window.LCEmoji && window.LCEmoji.has(emoji)) return true;
        try {
            return /\p{Extended_Pictographic}/u.test(emoji);
        } catch (e) {
            return false;
        }
    }

    function reactFace(emoji) {
        return '<span class="lcw-react-native">' + emoji + '</span>';
    }

    function ensureEmojiLib(done) {
        if (window.LCEmoji) {
            done();
            return;
        }
        var existing = document.querySelector('script[data-lc-emoji]');
        if (existing) {
            existing.addEventListener('load', function () { done(); });
            return;
        }
        var script = document.createElement('script');
        script.src = siteUrl + '/assets/js/lc-emoji.js?v=2';
        script.async = true;
        script.setAttribute('data-lc-emoji', '1');
        script.onload = function () { done(); };
        document.head.appendChild(script);
    }

    function groupWidgetReactions(list) {
        var groups = {};
        var order = [];
        (list || []).forEach(function (r) {
            var emoji = r && emojiAllowed(r.emoji) ? r.emoji : '';
            if (!emoji) return;
            if (!groups[emoji]) {
                groups[emoji] = { emoji: emoji, count: 0, mine: false };
                order.push(emoji);
            }
            groups[emoji].count += 1;
            if (r.reactor_type === 'visitor') groups[emoji].mine = true;
        });
        return order.map(function (emoji) { return groups[emoji]; });
    }

    function widgetCanReact(node) {
        if (!node) return false;
        if (node.classList.contains('lcw-visitor-wrap') || node.classList.contains('lcw-visitor')) return false;
        return node.classList.contains('lcw-agent-row') || !!node.querySelector('.lcw-msg.lcw-agent');
    }

    function widgetReactionHtml(reactions, allowAdd) {
        var groups = groupWidgetReactions(reactions);
        if (!groups.length && !allowAdd) return '';
        var chips = '';
        groups.forEach(function (g) {
            var cls = 'lcw-react-chip' + (g.mine ? ' is-mine' : '');
            var count = g.count > 1 ? '<span>' + g.count + '</span>' : '';
            if (allowAdd) {
                chips += '<button type="button" class="' + cls + '" data-emoji="' + g.emoji + '">' + reactFace(g.emoji) + count + '</button>';
            } else {
                chips += '<span class="' + cls + '">' + reactFace(g.emoji) + count + '</span>';
            }
        });
        return (allowAdd ? '<button type="button" class="lcw-react-add" aria-label="React">' + REACT_ADD_ICON + '</button>' : '') +
            '<div class="lcw-reacts"' + (groups.length ? '' : ' hidden') + '>' + chips + '</div>';
    }

    function paintWidgetReactions(messageId, reactions) {
        var id = parseInt(messageId, 10) || 0;
        if (id < 1) return;
        var node = document.querySelector('#lc-panel-messages [data-msg-id="' + id + '"]');
        if (!node || node.classList.contains('lcw-system') || node.classList.contains('lcw-join-event')) return;
        var allow = widgetCanReact(node);
        var html = widgetReactionHtml(reactions, allow);
        if (!html) {
            var oldAdd = node.querySelector('.lcw-react-add');
            var oldHost = node.querySelector('.lcw-reacts');
            if (oldAdd) oldAdd.remove();
            if (oldHost) oldHost.remove();
            return;
        }
        var host = node.querySelector('.lcw-reacts');
        var addBtn = node.querySelector('.lcw-react-add');
        if (!host) {
            var wrap = node.querySelector('.lcw-msg-wrap') || node;
            wrap.insertAdjacentHTML('beforeend', html);
            return;
        }
        if (allow && !addBtn) {
            host.insertAdjacentHTML('beforebegin', '<button type="button" class="lcw-react-add" aria-label="React">' + REACT_ADD_ICON + '</button>');
        }
        if (!allow && addBtn) addBtn.remove();
        var next = document.createElement('div');
        next.innerHTML = html;
        var nextHost = next.querySelector('.lcw-reacts');
        if (nextHost) host.replaceWith(nextHost);
    }

    function applyWidgetReactionSnapshot(rows) {
        var byId = {};
        (rows || []).forEach(function (r) {
            var id = parseInt(r.message_id, 10) || 0;
            if (!id) return;
            if (!byId[id]) byId[id] = [];
            byId[id].push(r);
        });
        var box = document.getElementById('lc-panel-messages');
        if (!box) return;
        box.querySelectorAll('[data-msg-id]').forEach(function (node) {
            var id = parseInt(node.getAttribute('data-msg-id'), 10) || 0;
            if (id > 0 && node.querySelector('.lcw-msg') && !node.classList.contains('lcw-system')) {
                paintWidgetReactions(id, byId[id] || []);
            }
        });
    }

    function closeWidgetReactPicker() {
        var picker = document.getElementById('lcw-react-picker');
        if (!picker) return;
        picker.hidden = true;
        picker._msgId = 0;
    }

    function placeEmojiPicker(picker) {
        var panel = document.getElementById('lc-panel');
        var compose = document.getElementById('lc-panel-compose');
        if (panel && picker.parentNode !== panel) panel.appendChild(picker);
        var bottom = 78;
        if (compose) bottom = compose.offsetHeight + 10;
        picker.style.left = '10px';
        picker.style.right = '10px';
        picker.style.top = 'auto';
        picker.style.width = 'auto';
        picker.style.height = '268px';
        picker.style.bottom = bottom + 'px';
    }

    function openWidgetReactPicker(anchor, messageId) {
        var root = document.getElementById('lc-widget-root');
        if (!root) return;
        ensureEmojiLib(function () {
            if (!window.LCEmoji) return;
            var picker = document.getElementById('lcw-react-picker');
            if (!picker) {
                picker = document.createElement('div');
                picker.id = 'lcw-react-picker';
                picker.className = 'lcw-react-picker is-emoji-panel';
                picker.hidden = true;
                picker.innerHTML = window.LCEmoji.shell('lcw-emoji-btn');
                (document.getElementById('lc-panel') || root).appendChild(picker);
                window.LCEmoji.bind(picker, 'lcw-emoji-btn');
                picker.addEventListener('click', function (ev) {
                    var btn = ev.target.closest('[data-emoji]');
                    if (!btn || !picker._msgId) return;
                    ev.preventDefault();
                    ev.stopPropagation();
                    sendWidgetReaction(picker._msgId, btn.getAttribute('data-emoji') || '');
                    closeWidgetReactPicker();
                });
            }
            picker._msgId = messageId;
            picker.hidden = false;
            placeEmojiPicker(picker);
        });
    }

    function readWidgetReactionRows(node) {
        var rows = [];
        if (!node) return rows;
        node.querySelectorAll('.lcw-react-chip').forEach(function (chip) {
            var emoji = chip.getAttribute('data-emoji') || '';
            if (!emoji) return;
            var countEl = chip.querySelector('span:not(.lcw-react-native)');
            var count = countEl ? (parseInt(countEl.textContent, 10) || 1) : 1;
            var mine = chip.classList.contains('is-mine');
            var others = mine ? Math.max(0, count - 1) : count;
            var i;
            for (i = 0; i < others; i++) rows.push({ emoji: emoji, reactor_type: 'agent', reactor_id: 0 });
            if (mine) rows.push({ emoji: emoji, reactor_type: 'visitor', reactor_id: 1 });
        });
        return rows;
    }
