/**
 * admin-chat/40-send-reply.js — Send reply
 */
    function sendReply() {
        if (pendingAttachments.length) {
            sendPendingAttachment();
            return;
        }
        var msg = replyInput.value.trim();
        if (!msg || !selectedId) return;

        if (composeMode === 'note') {
            clearReplyDraft(selectedId);
            replyInput.value = '';
            autoResizeReplyInput();
            var noteConvId = selectedId;
            var tempNoteId = 'temp_note_' + Date.now();
            var tempNote = {
                id: tempNoteId,
                conversation_id: noteConvId,
                agent_id: myAgentId,
                agent_name: 'You',
                note: msg,
                created_at: new Date().toISOString(),
                time_label: 'just now'
            };
            appendInlineNote(tempNote);
            appendConversationNote(tempNote);

            fetch(base + '/api/agent-notes.php', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'same-origin',
                body: JSON.stringify({ conversation_id: noteConvId, note: msg })
            }).then(function (r) { return r.json(); }).then(function (data) {
                if (selectedId !== noteConvId) return;
                if (data && data.success && data.note) {
                    // Prefer reconcile (covers WS-already-painted real id) over blind temp rename
                    appendInlineNote(data.note);
                    appendConversationNote(data.note);
                    // Drop orphan temp if WS already added the real bubble
                    var orphan = messagesEl ? messagesEl.querySelector('.lc-msg.is-note[data-note-id="' + tempNoteId + '"]') : null;
                    if (orphan) orphan.remove();
                    var railOrphan = notesListEl ? notesListEl.querySelector('.lc-rail-note[data-id="' + tempNoteId + '"]') : null;
                    if (railOrphan) railOrphan.remove();
                } else {
                    try { sessionStorage.setItem(replyDraftKey(noteConvId), msg); } catch (e) {}
                    if (replyInput && selectedId === noteConvId && !String(replyInput.value || '').length) {
                        replyInput.value = msg;
                        autoResizeReplyInput();
                    }
                    alert((data && data.error) || 'Unable to save note');
                }
            }).catch(function () {
                try { sessionStorage.setItem(replyDraftKey(noteConvId), msg); } catch (e) {}
                if (replyInput && selectedId === noteConvId && !String(replyInput.value || '').length) {
                    replyInput.value = msg;
                    autoResizeReplyInput();
                }
                alert('Unable to save note. Please check your connection.');
            });
            return;
        }

        stopOwnTyping();
        clearReplyDraft(selectedId);
        replyInput.value = '';
        autoResizeReplyInput();

        var sendConvId = selectedId;
        var tempId = 'temp_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7);
        agentSendInFlight += 1;
        var sendBtn = document.getElementById('lc-send-reply');
        // Keep compose enabled so Enter×N pipelines instantly

        // Optimistic paint — don't wait for HTTP/poll
        if (messagesEl) {
            messagesEl.insertAdjacentHTML('beforeend', renderMessage({
                id: tempId,
                sender_type: 'agent',
                message: msg,
                created_at: new Date().toISOString(),
                delivery_status: 'sent'
            }));
            if (window.LCTime) window.LCTime.scan(messagesEl);
            stickToBottom = true;
            scrollMessagesToBottom(true);
        }

        fetch(base + '/api/agent-send.php', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'same-origin',
            body: JSON.stringify({ conversation_id: sendConvId, message: msg })
        }).then(function (r) { return r.json(); }).then(function (data) {
            var tempEl = messagesEl ? messagesEl.querySelector('[data-id="' + tempId + '"]') : null;
            if (!data || !data.success) {
                if (tempEl) tempEl.remove();
                try { sessionStorage.setItem(replyDraftKey(sendConvId), msg); } catch (e) {}
                if (replyInput && selectedId === sendConvId && !String(replyInput.value || '').length) {
                    replyInput.value = msg;
                    autoResizeReplyInput();
                }
                if (selectedId === sendConvId) alert((data && data.error) || 'Unable to send message');
                return;
            }
            if (selectedId !== sendConvId) return;
            if (data.success) {
                var mid = parseInt(data.message_id, 10) || 0;
                if (mid > 0 && messagesEl) {
                    // Drop any duplicate bubble already painted by WS with this id
                    var existing = messagesEl.querySelector('.lc-msg[data-id="' + mid + '"]');
                    if (existing && tempEl && existing !== tempEl) {
                        tempEl.remove();
                        tempEl = null;
                    }
                }
                if (tempEl && mid > 0) {
                    tempEl.setAttribute('data-id', String(mid));
                    if (mid > lastMsgId) lastMsgId = mid;
                    flushPendingReceiptForId(mid);
                } else if (!tempEl && mid > 0) {
                    if (mid > lastMsgId) lastMsgId = mid;
                    flushPendingReceiptForId(mid);
                } else if (!tempEl) {
                    pollMessages();
                }
                scheduleReceiptSyncBursts();
                // Local inbox patch only — WS fans out to peers; no agent-conversations hit.
                bumpConversationActivity(sendConvId, msg);
                return;
            }
        }).catch(function () {
            var tempEl = messagesEl ? messagesEl.querySelector('[data-id="' + tempId + '"]') : null;
            if (tempEl) tempEl.remove();
            try { sessionStorage.setItem(replyDraftKey(sendConvId), msg); } catch (e) {}
            if (replyInput && selectedId === sendConvId && !String(replyInput.value || '').length) {
                replyInput.value = msg;
                autoResizeReplyInput();
            }
            if (selectedId === sendConvId) alert('Unable to send message');
        }).finally(function () {
            agentSendInFlight = Math.max(0, agentSendInFlight - 1);
            if (sendBtn && selectedId === sendConvId) {
                if (replyInput && !replyInput.disabled) {
                    sendBtn.disabled = false;
                }
            }
        });
    }

    function autoResizeReplyInput() {
        if (!replyInput) return;
        try {
            replyInput.style.height = 'auto';
            var style = window.getComputedStyle(replyInput);
            var maxPx = parseFloat(style.maxHeight);
            var minPx = parseFloat(style.minHeight);
            if (!isFinite(maxPx) || maxPx <= 0) maxPx = 240;
            if (!isFinite(minPx) || minPx < 0) minPx = 0;
            var next = Math.max(replyInput.scrollHeight, minPx);
            replyInput.style.height = Math.min(next, maxPx) + 'px';
        } catch (e) {}
    }
