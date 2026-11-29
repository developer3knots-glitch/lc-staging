/**
 * admin-chat/19-inbox-paint-p2.js — Inbox HTML paint (part 2)
 */
    function syncConversationItemEl(el, c) {
        var active = c.id == selectedId;
        var status = String(c.status || '');
        el.classList.toggle('active', active);
        el.classList.toggle('is-waiting', status === 'waiting');
        el.dataset.status = status;
        el.dataset.sig = conversationItemSignature(c);

        var name = c.visitor_name || 'Visitor';
        var strong = el.querySelector('.lc-chat-item-top strong');
        if (strong) {
            strong.textContent = name;
        }
        var av = el.querySelector('.lc-chat-item-av');
        if (av) {
            av.textContent = visitorInitials(name);
            av.style.background = avatarColor(name);
        }

        var preview = el.querySelector('.lc-chat-item-preview');
        if (preview) {
            preview.innerHTML = itemPreviewHtml(c);
        }
        el.classList.toggle('is-typing', visitorIsTypingInList(c.id));

        // Keep status badge in sync (ACTIVE / ON CHAT → closed on visitor/agent close)
        var foot = el.querySelector('.lc-chat-item-foot');
        if (status === 'closed') {
            var closeBtn = el.querySelector('.lc-chat-item-close');
            if (closeBtn) closeBtn.remove();
            if (foot) {
                foot.querySelectorAll('.lc-badge-presence, .lc-badge-active, .lc-badge-waiting').forEach(function (b) {
                    b.remove();
                });
                var closedChip = foot.querySelector('.lc-badge-closed');
                if (closedChip) {
                    closedChip.className = 'lc-badge lc-badge-closed';
                    closedChip.textContent = 'closed';
                } else {
                    foot.insertAdjacentHTML('beforeend', '<span class="lc-badge lc-badge-closed">closed</span>');
                }
            }
        } else {
            var chip = null;
            el.querySelectorAll('.lc-badge').forEach(function (b) {
                if (b.classList.contains('lc-badge-active')
                    || b.classList.contains('lc-badge-waiting')
                    || b.classList.contains('lc-badge-closed')
                    || b.classList.contains('lc-badge-presence')) {
                    chip = b;
                }
            });
            if (chip && status) {
                if (status === 'waiting') {
                    chip.className = 'lc-badge lc-badge-waiting';
                    chip.textContent = 'Incoming chat';
                } else if (chip.classList.contains('lc-badge-presence')) {
                    // Keep live presence chip for active chats (matches renderConversationItem)
                } else {
                    chip.className = 'lc-badge lc-badge-active';
                    chip.textContent = status;
                }
            }
        }

        var rel = relativeTime(c.last_message_at || c.started_at);
        var timeEl = el.querySelector('.lc-chat-item-time');
        if (rel) {
            if (timeEl) {
                timeEl.textContent = rel;
            } else {
                var top = el.querySelector('.lc-chat-item-top');
                if (top) {
                    top.insertAdjacentHTML('beforeend', '<span class="lc-chat-item-time">' + esc(rel) + '</span>');
                }
            }
        } else if (timeEl) {
            timeEl.remove();
        }
    }

    function paintConversationList(conversations) {
        if (inboxClickLock) {
            return;
        }
        var loadingEl = document.getElementById('lc-list-loading');
        if (loadingEl) {
            loadingEl.remove();
        }
        if (!conversations.length) {
            listEl.dataset.inboxOrder = '';
            listEl.dataset.paintKey = '';
            if (inboxSearch) {
                listEl.innerHTML = '<div class="lc-chat-inbox-empty"><i class="ti ti-search-off"></i><p>No matches</p><span>Try another search term</span></div>';
            } else {
                listEl.innerHTML = '<div class="lc-chat-inbox-empty"><i class="ti ti-inbox-off"></i><p>No conversations</p><span>New chats will appear here</span></div>';
            }
            return;
        }

        var paintKey = currentTab + '#' + inboxListPaintKey(conversations);
        if (listEl.dataset.paintKey === paintKey && listEl.querySelector('.lc-chat-item[data-id]')) {
            return;
        }

        var orderKey = currentTab + ':' + inboxOrderKey(conversations);
        if (listEl.dataset.inboxOrder === orderKey && listEl.querySelector('.lc-chat-item[data-id]')) {
            var missing = false;
            conversations.forEach(function (c) {
                var el = listEl.querySelector('.lc-chat-item[data-id="' + c.id + '"]');
                if (!el) {
                    missing = true;
                    return;
                }
                var sig = conversationItemSignature(c);
                if (el.dataset.sig === sig) {
                    syncConversationItemEl(el, c);
                    return;
                }
                var holder = document.createElement('div');
                holder.innerHTML = renderConversationItem(c);
                if (holder.firstChild) el.replaceWith(holder.firstChild);
            });
            if (!missing) {
                listEl.dataset.paintKey = paintKey;
                return;
            }
        }

        listEl.classList.add('is-quiet');
        listEl.innerHTML = buildInboxHtml(conversations);
        listEl.dataset.inboxOrder = orderKey;
        listEl.dataset.paintKey = paintKey;
    }
