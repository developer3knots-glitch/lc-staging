/**
 * admin-chat/31-notes.js — Conversation notes
 */
    function renderChatNoteItem(n) {
        var agentName = n.agent_name || 'Agent';
        var avColor = (typeof avatarColor === 'function' ? avatarColor(agentName) : '#64748b');
        var initials = esc(agentName.charAt(0).toUpperCase());
        var time = (n.created_at ? timeHtml(n.created_at) : '') || esc(n.time_label || 'just now');
        return (
            '<div class="lc-rail-note" data-id="' + esc(String(n.id || '')) + '">' +
                '<div class="lc-rail-note-head">' +
                    '<span class="lc-rail-note-av" style="background:' + avColor + '">' + initials + '</span>' +
                    '<strong class="lc-rail-note-agent">' + esc(agentName) + '</strong>' +
                    '<span class="lc-rail-note-time">' + time + '</span>' +
                '</div>' +
                '<div class="lc-rail-note-body">' + formatNoteHtml(n.note || '') + '</div>' +
            '</div>'
        );
    }

    function renderConversationNotes(notes) {
        if (!notesListEl) return;
        notes = notes || [];
        if (notesCountEl) {
            notesCountEl.textContent = String(notes.length);
        }
        if (!notes.length) {
            if (notesListEl.dataset.notesKey !== 'empty') {
                notesListEl.dataset.notesKey = 'empty';
                notesListEl.innerHTML = '<p class="lc-details-notes-empty" id="lc-details-notes-empty">No internal notes yet</p>';
            }
            return;
        }
        var notesHtml = notes.map(renderChatNoteItem).join('');
        if (notesListEl.dataset.notesKey === notesHtml) return;
        notesListEl.dataset.notesKey = notesHtml;
        notesListEl.innerHTML = notesHtml;
        notesListEl.scrollTop = notesListEl.scrollHeight;
    }

    function formatNoteHtml(text) {
        var safe = esc(String(text || '').replace(/\r\n/g, '\n'));
        safe = safe.replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>');
        safe = safe.replace(/(^|[\s>])\*([^*\n]+)\*/g, '$1<em>$2</em>');
        safe = safe.replace(/^(\s*)[-•]\s+/gm, '$1• ');
        return safe.replace(/\n/g, '<br>');
    }

    function renderInlineNote(n) {
        if (!n) return '';
        var agentName = n.agent_name || 'Agent';
        var timeStr = (n.created_at ? timeHtml(n.created_at) : '') || esc(n.time_label || 'just now');
        var html = '<div class="lc-msg is-note" data-note-id="' + esc(String(n.id || '')) + '">';
        html += '<div class="lc-msg-note-head">';
        html += '<span class="lc-msg-note-tag"><i class="ti ti-lock"></i> Internal Note</span>';
        html += '<span class="lc-meta-sep"></span>';
        html += '<span class="lc-msg-note-author">' + esc(agentName) + '</span>';
        html += '</div>';
        html += '<div class="lc-msg-body">' + formatNoteHtml(n.note || '') + '</div>';
        html += '<div class="lc-msg-foot"><span class="lc-msg-time">' + timeStr + '</span></div>';
        html += '</div>';
        return html;
    }

    function reconcileTempInlineNote(note) {
        if (!messagesEl || !note) return null;
        var want = String(note.note || '').trim();
        if (!want) return null;
        var temps = messagesEl.querySelectorAll('.lc-msg.is-note[data-note-id^="temp_note_"]');
        for (var i = 0; i < temps.length; i++) {
            var body = temps[i].querySelector('.lc-msg-body');
            var text = body ? (body.textContent || '').trim() : '';
            if (text !== want) continue;
            var realId = String(note.id || '');
            if (realId) temps[i].setAttribute('data-note-id', realId);
            var author = temps[i].querySelector('.lc-msg-note-author');
            if (author && note.agent_name) author.textContent = note.agent_name;
            return temps[i];
        }
        return null;
    }

    function appendInlineNote(note) {
        if (!messagesEl || !note) return;
        var noteIdStr = String(note.id || '');
        if (noteIdStr && messagesEl.querySelector('.lc-msg.is-note[data-note-id="' + noteIdStr + '"]')) {
            return;
        }
        // Optimistic "You" bubble still has temp_note_* id when WS/poll arrives with real id
        if (noteIdStr.indexOf('temp_note_') !== 0 && reconcileTempInlineNote(note)) {
            return;
        }
        messagesEl.insertAdjacentHTML('beforeend', renderInlineNote(note));
        if (window.LCTime) window.LCTime.scan(messagesEl);
        scrollMessagesToBottom(true);
    }

    function appendConversationNote(note) {
        if (!note) return;
        if (notesListEl) {
            var emptyEl = notesListEl.querySelector('.lc-details-notes-empty');
            if (emptyEl) emptyEl.remove();
            var noteIdStr = String(note.id || '');
            if (noteIdStr && notesListEl.querySelector('.lc-rail-note[data-id="' + noteIdStr + '"]')) {
                return;
            }
            // Upgrade optimistic rail note (temp id / "You") instead of duplicating
            if (noteIdStr.indexOf('temp_note_') !== 0) {
                var want = String(note.note || '').trim();
                var temps = notesListEl.querySelectorAll('.lc-rail-note[data-id^="temp_note_"]');
                for (var i = 0; i < temps.length; i++) {
                    var body = temps[i].querySelector('.lc-rail-note-body');
                    var text = body ? (body.textContent || '').trim() : '';
                    if (text !== want) continue;
                    temps[i].setAttribute('data-id', noteIdStr);
                    var agentEl = temps[i].querySelector('.lc-rail-note-agent');
                    if (agentEl && note.agent_name) agentEl.textContent = note.agent_name;
                    return;
                }
            }
            notesListEl.insertAdjacentHTML('beforeend', renderChatNoteItem(note));
            notesListEl.scrollTop = notesListEl.scrollHeight;
            var count = notesListEl.querySelectorAll('.lc-rail-note').length;
            if (notesCountEl) {
                notesCountEl.textContent = String(count);
            }
        }
    }

    function loadConversationNotes(conversationId) {
        if (!conversationId) {
            renderConversationNotes([]);
            return;
        }
        // Don't flash "0 / No notes" before the fetch settles.
        if (notesListEl) {
            notesListEl.dataset.notesKey = 'loading';
            notesListEl.innerHTML = '<p class="lc-details-notes-empty" id="lc-details-notes-empty">Loading notes…</p>';
        }
        if (notesCountEl) {
            notesCountEl.textContent = '…';
        }
        var reqId = conversationId;
        fetch(base + '/api/agent-notes.php?conversation_id=' + encodeURIComponent(conversationId), { credentials: 'same-origin' })
            .then(function (r) { return r.json(); })
            .then(function (data) {
                if (selectedId !== reqId) return;
                if (data && data.success && Array.isArray(data.notes)) {
                    renderConversationNotes(data.notes);
                } else if (notesListEl && notesListEl.dataset.notesKey === 'loading') {
                    renderConversationNotes([]);
                }
            })
            .catch(function () {
                if (selectedId === reqId && notesListEl && notesListEl.dataset.notesKey === 'loading') {
                    renderConversationNotes([]);
                }
            });
    }
