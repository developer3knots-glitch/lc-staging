/**
 * admin-chat/24-reactions.js — Message reactions
 */
    var REACT_ADD_ICON = '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="9.2" cy="10.2" r="1" fill="currentColor"/><circle cx="14.8" cy="10.2" r="1" fill="currentColor"/><path fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" d="M8.8 13.4c.8 1.2 1.9 1.8 3.2 1.8s2.4-.6 3.2-1.8"/></svg>';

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
        return '<span class="lc-react-native">' + emoji + '</span>';
    }

    function groupAgentReactions(list) {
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
            if (r.reactor_type === 'agent' && (parseInt(r.reactor_id, 10) || 0) === myAgentId) {
                groups[emoji].mine = true;
            }
        });
        return order.map(function (emoji) { return groups[emoji]; });
    }

    function reactionBarHtml(reactions, canReact) {
        var groups = groupAgentReactions(reactions);
        if (!groups.length && !canReact) return '';
        var html = '<div class="lc-reacts">';
        groups.forEach(function (g) {
            var cls = 'lc-react-chip' + (g.mine ? ' is-mine' : '');
            var count = g.count > 1 ? '<span>' + g.count + '</span>' : '';
            if (canReact) {
                html += '<button type="button" class="' + cls + '" data-emoji="' + g.emoji + '">' + reactFace(g.emoji) + count + '</button>';
            } else {
                html += '<span class="' + cls + '">' + reactFace(g.emoji) + count + '</span>';
            }
        });
        if (canReact) {
            html += '<button type="button" class="lc-react-add" aria-label="React">' + REACT_ADD_ICON + '</button>';
        }
        html += '</div>';
        return html;
    }

    function paintAgentReactions(el, reactions) {
        if (!el || el.classList.contains('system')) return;
        var canReact = iAmChatAssignee && el.classList.contains('visitor') && !el.hasAttribute('data-history');
        var html = reactionBarHtml(reactions, canReact);
        var host = el.querySelector('.lc-reacts');
        if (!html) {
            if (host) host.remove();
            return;
        }
        if (!host) {
            el.insertAdjacentHTML('beforeend', html);
            return;
        }
        if (host.outerHTML === html) return;
        host.outerHTML = html;
    }

    /** Re-bind +/− react UI after assign/reopen (poll is WS-only after first load). */
    function refreshVisitorReactionBars() {
        if (!messagesEl) return;
        messagesEl.querySelectorAll('.lc-msg.visitor[data-id]:not([data-history])').forEach(function (el) {
            paintAgentReactions(el, readAgentReactionRows(el));
        });
    }

    function setAgentReactCapability(c) {
        var assignedId = parseInt(c && c.agent_id, 10) || 0;
        var status = String((c && c.status) || '').toLowerCase();
        var next = assignedId > 0 && assignedId === myAgentId
            && status !== 'closed'
            && (status === 'active' || status === 'waiting');
        if (next === iAmChatAssignee) {
            if (next) refreshVisitorReactionBars();
            return next;
        }
        iAmChatAssignee = next;
        refreshVisitorReactionBars();
        return next;
    }

    function applyReactionSnapshot(rows) {
        if (!messagesEl || !rows) return;
        var byId = {};
        rows.forEach(function (r) {
            var id = parseInt(r.message_id, 10) || 0;
            if (!id) return;
            if (!byId[id]) byId[id] = [];
            byId[id].push(r);
        });
        messagesEl.querySelectorAll('.lc-msg.visitor[data-id], .lc-msg.agent[data-id]').forEach(function (el) {
            var id = parseInt(el.getAttribute('data-id'), 10) || 0;
            if (id > 0) paintAgentReactions(el, byId[id] || []);
        });
    }

    function readAgentReactionRows(el) {
        var rows = [];
        if (!el) return rows;
        el.querySelectorAll('.lc-react-chip').forEach(function (chip) {
            var emoji = chip.getAttribute('data-emoji') || '';
            if (!emoji) return;
            var countEl = chip.querySelector('span:not(.lc-react-native)');
            var count = countEl ? (parseInt(countEl.textContent, 10) || 1) : 1;
            var mine = chip.classList.contains('is-mine');
            var others = mine ? Math.max(0, count - 1) : count;
            var i;
            for (i = 0; i < others; i++) rows.push({ emoji: emoji, reactor_type: 'visitor', reactor_id: 0 });
            if (mine) rows.push({ emoji: emoji, reactor_type: 'agent', reactor_id: myAgentId });
        });
        return rows;
    }

    function sendMessageReaction(msgEl, emoji) {
        if (!iAmChatAssignee || !msgEl || !msgEl.classList.contains('visitor') || !selectedId) return;
        emoji = String(emoji || '');
        if (!emojiAllowed(emoji)) return;
        var messageId = parseInt(msgEl.getAttribute('data-id'), 10) || 0;
        if (messageId < 1) return;
        var convId = selectedId;
        var next = [];
        var hadMine = false;
        readAgentReactionRows(msgEl).forEach(function (row) {
            if (row.reactor_type === 'agent' && (parseInt(row.reactor_id, 10) || 0) === myAgentId) {
                hadMine = true;
                if (row.emoji !== emoji) next.push({ emoji: emoji, reactor_type: 'agent', reactor_id: myAgentId });
                return;
            }
            next.push(row);
        });
        if (!hadMine) next.push({ emoji: emoji, reactor_type: 'agent', reactor_id: myAgentId });
        paintAgentReactions(msgEl, next);
        fetch(base + '/api/agent-react.php', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'same-origin',
            body: JSON.stringify({
                conversation_id: convId,
                message_id: messageId,
                emoji: emoji
            })
        }).then(function (r) { return r.json(); }).then(function (data) {
            if (selectedId !== convId || !data || !data.success) return;
            var node = messagesEl && messagesEl.querySelector('.lc-msg[data-id="' + messageId + '"]');
            if (node) paintAgentReactions(node, data.reactions || []);
        }).catch(function () {});
    }

    function closeReactPicker() {
        var picker = document.getElementById('lc-react-picker');
        if (!picker) return;
        picker.hidden = true;
        picker._msg = null;
    }

    function openReactPicker(anchor, msgEl) {
        var picker = document.getElementById('lc-react-picker');
        if (!picker) {
            picker = document.createElement('div');
            picker.id = 'lc-react-picker';
            picker.className = 'lc-react-picker is-emoji-panel';
            picker.hidden = true;
            picker.innerHTML = window.LCEmoji ? window.LCEmoji.shell('lc-emoji-btn') : '';
            document.body.appendChild(picker);
            if (window.LCEmoji) window.LCEmoji.bind(picker, 'lc-emoji-btn');
            picker.addEventListener('click', function (ev) {
                var btn = ev.target.closest('[data-emoji]');
                if (!btn || !picker._msg) return;
                ev.preventDefault();
                ev.stopPropagation();
                sendMessageReaction(picker._msg, btn.getAttribute('data-emoji') || '');
                closeReactPicker();
            });
        }
        picker._msg = msgEl;
        picker.hidden = false;
        var rect = anchor.getBoundingClientRect();
        var width = 320;
        var height = 300;
        var left = Math.min(window.innerWidth - width - 12, Math.max(12, rect.left - 8));
        var top = rect.top - height - 8;
        if (top < 12) top = Math.min(window.innerHeight - height - 12, rect.bottom + 8);
        picker.style.left = left + 'px';
        picker.style.top = top + 'px';
    }
