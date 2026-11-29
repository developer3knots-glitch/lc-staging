/* widget/src/chat/paint/02-paint.js — part 2 of paint.js */
    function isMessagesNearBottom(threshold) {
        var box = document.getElementById('lc-panel-messages');
        if (!box) return true;
        var pad = typeof threshold === 'number' ? threshold : 80;
        return (box.scrollHeight - box.scrollTop - box.clientHeight) <= pad;
    }

    function onMessagesScroll() {
        stickToBottom = isMessagesNearBottom(100);
    }

    function scrollMessagesToBottom(force) {
        var box = document.getElementById('lc-panel-messages');
        if (!box) return;
        if (force || stickToBottom || isMessagesNearBottom(80)) {
            box.scrollTop = box.scrollHeight;
            stickToBottom = true;
        }
    }

    function tickSvg(double) {
        if (double) {
            return '<svg class="lcw-tick-svg" viewBox="0 0 16 11" width="16" height="11" aria-hidden="true" focusable="false">' +
                '<path fill="currentColor" d="M11.071.653a.75.75 0 0 1 .076 1.057l-5.5 6.25a.75.75 0 0 1-1.106.027L1.4 4.95a.75.75 0 1 1 1.1-1.02l2.48 2.67L10.013.73A.75.75 0 0 1 11.07.653z"/>' +
                '<path fill="currentColor" d="M14.571.653a.75.75 0 0 1 .076 1.057l-5.5 6.25a.75.75 0 0 1-1.106.027l-.55-.53 1.06-1.2.04.04 4.92-5.59A.75.75 0 0 1 14.57.653z"/>' +
                '</svg>';
        }
        return '<svg class="lcw-tick-svg" viewBox="0 0 12 11" width="12" height="11" aria-hidden="true" focusable="false">' +
            '<path fill="currentColor" d="M11.071.653a.75.75 0 0 1 .076 1.057l-5.5 6.25a.75.75 0 0 1-1.106.027L1.4 4.95a.75.75 0 1 1 1.1-1.02l2.48 2.67L10.013.73A.75.75 0 0 1 11.07.653z"/>' +
            '</svg>';
    }

    function msgTicksHtml(status) {
        status = status || 'sent';
        if (status === 'pending') {
            return '<span class="lcw-msg-ticks is-pending" title="Sending..." aria-label="Sending">' +
                '<svg class="lcw-tick-svg lcw-tick-clock" viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><circle cx="6" cy="6" r="5" fill="none" stroke="currentColor" stroke-width="1.2"/><path fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" d="M6 3.2V6l1.8 1.4"/></svg></span>';
        }
        if (status === 'failed') {
            return '<button type="button" class="lcw-msg-retry">Retry</button>';
        }
        if (status === 'read') {
            return '<span class="lcw-msg-read-label" title="Read" aria-label="Read">Read</span>';
        }
        if (status === 'delivered') {
            return '<span class="lcw-msg-ticks is-delivered" title="Delivered" aria-label="Delivered">' + tickSvg(true) + '</span>';
        }
        return '<span class="lcw-msg-ticks is-sent" title="Sent" aria-label="Sent">' + tickSvg(false) + '</span>';
    }

    function updateVisitorTicks(msgKey, status) {
        var root = document.querySelector('#lc-panel-messages [data-msg-id="' + msgKey + '"]');
        if (!root) return;
        var html = msgTicksHtml(status);
        var slot = root.querySelector('.lcw-msg-status-out');
        if (slot) {
            slot.innerHTML = html;
            return;
        }
        var foot = root.querySelector('.lcw-msg-foot') || root.querySelector('.lcw-msg-meta');
        if (foot) {
            foot.querySelectorAll('.lcw-msg-ticks, .lcw-msg-read-label, .lcw-msg-read').forEach(function (el) {
                el.remove();
            });
        }
        var existing = root.querySelector('.lcw-msg-ticks, .lcw-msg-read-label, .lcw-msg-read');
        if (existing) {
            var wrap = document.createElement('div');
            wrap.innerHTML = html;
            if (wrap.firstChild) existing.replaceWith(wrap.firstChild);
            return;
        }
        if (foot) foot.insertAdjacentHTML('beforeend', html);
    }

    function isAdminOnlySystemMessage(m) {
        if (!m || m.sender_type !== 'system') return false;
        var t = String(m.message || '').replace(/\s+/g, ' ').trim();
        // Agent-only presence / ops lines — never paint in the visitor widget.
        if (/^Visitor minimized the chat \(still on website\)$/i.test(t)
            || /^Visitor maximized the chat$/i.test(t)
            || /^Visitor returned to the tab$/i.test(t)
            || /^Visitor returned to the window$/i.test(t)
            || /^Visitor is active in chat$/i.test(t)
            || /^Visitor switched tab$/i.test(t)
            || /^Visitor switched window$/i.test(t)
            || /^Visitor left the website$/i.test(t)
            || /^Visitor appears disconnected$/i.test(t)) {
            return true;
        }
        return /^Pre-chat details\b/.test(t)
            || /Merged\s+\d+\s+earlier chat/i.test(t)
            || /from the same visitor into this thread/i.test(t)
            || /returned\. Previous conversation is open again/i.test(t)
            || /Agent reopened this chat to follow up/i.test(t)
            || /IP blocked/i.test(t)
            || /visitor IP was blocked/i.test(t)
            || /moved to history after visitor IP/i.test(t)
            || /was contacted by an agent/i.test(t)
            || /transcript requested/i.test(t);
    }

    function markOwnTicksUpTo(upTo, status) {
        upTo = parseInt(upTo, 10) || 0;
        if (upTo < 1) return;
        var nodes = document.querySelectorAll('#lc-panel-messages .lcw-visitor-wrap[data-msg-id]');
        for (var i = 0; i < nodes.length; i++) {
            var id = parseInt(nodes[i].getAttribute('data-msg-id'), 10) || 0;
            if (id > 0 && id <= upTo) updateVisitorTicks(String(id), status || 'read');
        }
    }

    function applyReceipts(receipts) {
        if (!receipts || !receipts.length) return;
        receipts.forEach(function (r) {
            var status = r.delivery_status || (r.is_read ? 'read' : (r.is_delivered ? 'delivered' : 'sent'));
            updateVisitorTicks(String(r.id), status);
        });
    }

    function messageBodyHtml(m) {
        if (m && m.attachment) {
            var att = m.attachment;
            if (att.url && chatToken && att.url.indexOf('token=') === -1) {
                att = Object.assign({}, att, {
                    url: att.url + (att.url.indexOf('?') >= 0 ? '&' : '?') + 'token=' + encodeURIComponent(chatToken)
                });
            } else if (att.url && visitorUid && att.url.indexOf('token=') === -1 && att.url.indexOf('visitor_uid=') === -1) {
                att = Object.assign({}, att, {
                    url: att.url + (att.url.indexOf('?') >= 0 ? '&' : '?') + 'visitor_uid=' + encodeURIComponent(visitorUid)
                });
            }
            if (window.LCChatFiles) {
                return window.LCChatFiles.renderWidgetAttachmentHtml(att, m.message);
            }
            var name = esc(att.name || (att.kind === 'image' ? 'Image' : 'File'));
            var url = esc(att.url || '');
            var cap = m.message ? '<div class="lcw-chat-text">' + linkifyMessage(m.message) + '</div>' : '';
            if (att.kind === 'image' && att.url) {
                return cap + '<a class="lcw-attach-link" href="' + url + '" target="_blank" rel="noopener noreferrer">'
                    + '<img class="lcw-attach-img" src="' + url + '" alt="' + name + '"></a>';
            }
            return cap + '<a class="lcw-attach-link" href="' + url + '" target="_blank" rel="noopener noreferrer">' + name + '</a>';
        }
        return linkifyMessage(m && m.message ? m.message : '');
    }

    function hydrateMessageAttachment(m) {
        if (!m || !m.attachment || !m.id) return;
        var row = document.querySelector('#lc-panel-messages [data-msg-id="' + m.id + '"]');
        if (!row) return;
        var body = row.querySelector('.lcw-msg-body');
        if (!body) return;
        if (body.querySelector('.lcw-attach-link')) return;
        body.innerHTML = messageBodyHtml(m);
        row.classList.add('has-attachment');
        var bubble = row.querySelector('.lcw-msg');
        if (bubble) bubble.classList.add('has-attachment');
    }
