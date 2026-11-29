/**
 * admin-chat/15-inbox-typing-sticky.js — Inbox sticky visitor draft / typing
 */
    var visitorTypingMap = {};
    var visitorTypingTimers = {};
    /** Sticky visitor draft until field empty / send — pause must NOT hide on agent. */
    var stickyVisitorDraft = {};
    // Last visitor message text per chat — used to ignore late typing echoes after send
    // (those were re-showing the sent draft and causing sticky blink).
    var lastVisitorSentSticky = {};

    function noteVisitorSentForSticky(conversationId, sentText) {
        var id = parseInt(conversationId, 10) || 0;
        if (id < 1) return;
        var sent = String(sentText || '').replace(/^[ \t]+|[ \t]+$/g, '');
        if (!sent) return;
        lastVisitorSentSticky[id] = { text: sent, at: Date.now() };
    }

    function isStaleTypingDraft(conversationId, draftText) {
        var id = parseInt(conversationId, 10) || 0;
        var last = lastVisitorSentSticky[id];
        if (!last || !last.text) return false;
        if ((Date.now() - last.at) > 2500) return false;
        var d = String(draftText || '').replace(/^[ \t]+|[ \t]+$/g, '');
        if (!d) return false;
        var s = last.text;
        // Exact sent text, or a shorter prefix echo of it. Longer new drafts are allowed.
        return d === s || (d.length < s.length && s.indexOf(d) === 0);
    }

    function visitorIsTypingInList(conversationId) {
        var id = parseInt(conversationId, 10) || 0;
        return !!(visitorTypingMap[id] || (stickyVisitorDraft[id] && stickyVisitorDraft[id].draft));
    }

    function clearStickyVisitorDraft(conversationId, sentText) {
        var id = parseInt(conversationId, 10) || 0;
        if (id < 1) return;
        var keep = stickyVisitorDraft[id] || null;
        var sent = String(sentText || '').replace(/^[ \t]+|[ \t]+$/g, '');
        if (sent) noteVisitorSentForSticky(id, sent);
        // Race fix: a late message.new clear must NOT wipe a newer draft the visitor
        // already typed after send (that caused blink while field still had text).
        if (keep && keep.draft && sent) {
            var draft = String(keep.draft).replace(/^[ \t]+|[ \t]+$/g, '');
            if (draft && draft !== sent && sent.indexOf(draft) !== 0 && draft.indexOf(sent) !== 0) {
                applyStickyVisitorDraft(id, keep.name, keep.draft);
                return;
            }
        }
        delete stickyVisitorDraft[id];
        setVisitorSidebarTyping(id, false);
        if (selectedId && id === selectedId) setPeerTypingVisible(false);
    }

    function applyStickyVisitorDraft(conversationId, name, draft) {
        var id = parseInt(conversationId, 10) || 0;
        if (id < 1) return;
        var text = String(draft || '');
        if (text.replace(/\s/g, '') === '') return;
        if (isStaleTypingDraft(id, text)) return;
        stickyVisitorDraft[id] = {
            name: String(name || 'Visitor').trim() || 'Visitor',
            draft: text,
            at: Date.now()
        };
        setVisitorSidebarTyping(id, true);
        if (selectedId && id === selectedId) {
            setPeerTypingVisible(true, stickyVisitorDraft[id].name, text);
        }
    }

    function itemPreviewHtml(c) {
        c = c || {};
        var html = '';
        if (c.brand_name) {
            html += '<span class="lc-chat-item-brand-tag">' + esc(c.brand_name) + '</span> ';
        }
        if (visitorIsTypingInList(c.id)) {
            var liveId = parseInt(c.id, 10) || 0;
            var liveSticky = stickyVisitorDraft[liveId];
            var liveText = liveSticky && liveSticky.draft
                ? String(liveSticky.draft).replace(/\s+/g, ' ').replace(/^\s+|\s+$/g, '')
                : '';
            if (liveText.length > 90) liveText = liveText.slice(0, 90) + '\u2026';
            html += '<span class="lc-chat-item-typing">' + (liveText ? esc(liveText) : 'typing...') + '</span>';
        } else {
            html += esc(c.last_message || ' - ');
        }
        return html;
    }

    function refreshSidebarTyping(conversationId) {
        var id = parseInt(conversationId, 10) || 0;
        if (!listEl || id < 1) return;
        var el = listEl.querySelector('.lc-chat-item[data-id="' + id + '"]');
        if (!el) return;
        var row = null;
        (lastConversations || []).forEach(function (c) {
            if ((parseInt(c.id, 10) || 0) === id) row = c;
        });
        var preview = el.querySelector('.lc-chat-item-preview');
        if (preview) {
            preview.innerHTML = itemPreviewHtml(row || { id: id });
        }
        el.classList.toggle('is-typing', visitorIsTypingInList(id));
    }

    function setVisitorSidebarTyping(conversationId, isTyping) {
        var id = parseInt(conversationId, 10) || 0;
        if (id < 1) return;
        if (visitorTypingTimers[id]) {
            clearTimeout(visitorTypingTimers[id]);
            visitorTypingTimers[id] = null;
        }
        if (isTyping) {
            visitorTypingMap[id] = true;
        } else {
            visitorTypingMap[id] = false;
        }
        refreshSidebarTyping(id);
    }
