/**
 * admin-chat/42-contact-fields.js — Visitor contact fields
 */
    if (acceptBtn) acceptBtn.addEventListener('click', assignChatToMe);
    if (takeoverBtn) {
        takeoverBtn.addEventListener('click', function (e) {
            e.stopPropagation();
            closeMoreMenu();
            takeoverSelectedChat();
        });
    }
    if (assignToMeBtn) assignToMeBtn.addEventListener('click', assignChatToMe);
    if (archiveChatBtn) archiveChatBtn.addEventListener('click', archiveSelectedChat);
    var reopenChatBtn = document.getElementById('lc-reopen-chat');
    if (reopenChatBtn) reopenChatBtn.addEventListener('click', reopenSelectedChat);

    if (noteForm) {
        noteForm.addEventListener('submit', function (e) {
            e.preventDefault();
            if (!selectedId) return;
            var text = (noteInput ? noteInput.value : '').trim();
            if (!text) return;
            if (noteSubmitBtn) noteSubmitBtn.disabled = true;
            fetch(base + '/api/agent-notes.php', {
                method: 'POST',
                credentials: 'same-origin',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ conversation_id: selectedId, note: text })
            })
                .then(function (r) { return r.json(); })
                .then(function (data) {
                    if (noteSubmitBtn) noteSubmitBtn.disabled = false;
                    if (!data || !data.success) {
                        throw new Error((data && data.error) || 'Failed to save note');
                    }
                    if (noteInput) noteInput.value = '';
                    appendConversationNote(data.note);
                    appendInlineNote(data.note);
                })
                .catch(function (err) {
                    if (noteSubmitBtn) noteSubmitBtn.disabled = false;
                    alert(err && err.message ? err.message : 'Could not add note');
                });
        });
    }

    if (addTagBtn && addTagForm) {
        addTagBtn.addEventListener('click', function () {
            addTagForm.hidden = false;
            addTagBtn.hidden = true;
            if (addTagInput) {
                addTagInput.value = '';
                addTagInput.focus();
            }
        });
    }
    if (addTagCancel && addTagForm && addTagBtn) {
        addTagCancel.addEventListener('click', function () {
            addTagForm.hidden = true;
            addTagBtn.hidden = false;
        });
    }
    if (addTagForm) {
        addTagForm.addEventListener('submit', function (e) {
            e.preventDefault();
            if (!selectedId || !addTagInput) return;
            var tag = (addTagInput.value || '').trim();
            if (!tag) return;
            fetch(base + '/api/agent-tags.php', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'same-origin',
                body: JSON.stringify({ conversation_id: selectedId, tag: tag })
            }).then(function (r) { return r.json(); }).then(function (data) {
                if (!data || !data.success) {
                    alert((data && data.error) || 'Could not add tag');
                    return;
                }
                renderChatTags(data.tags || []);
                addTagForm.hidden = true;
                if (addTagBtn) addTagBtn.hidden = false;
                addTagInput.value = '';
            });
        });
    }
    if (chatTagsEl) {
        chatTagsEl.addEventListener('click', function (e) {
            var btn = e.target.closest('[data-remove-tag]');
            if (!btn || !selectedId) return;
            var tagId = parseInt(btn.getAttribute('data-remove-tag'), 10);
            if (!tagId) return;
            fetch(base + '/api/agent-tags.php', {
                method: 'DELETE',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'same-origin',
                body: JSON.stringify({ conversation_id: selectedId, tag_id: tagId })
            }).then(function (r) { return r.json(); }).then(function (data) {
                if (data && data.success) renderChatTags(data.tags || []);
            });
        });
    }

    var emailPanel = document.getElementById('lc-email-panel');
    var emailPanelClose = document.getElementById('lc-email-panel-close');
    var emailTranscriptBtn = document.getElementById('lc-email-transcript-btn');
    var emailTranscriptSend = document.getElementById('lc-email-transcript-send');
    var emailTranscriptTo = document.getElementById('lc-email-transcript-to');
    var emailPanelStatus = document.getElementById('lc-email-panel-status');
    var detailsNameInput = document.getElementById('lc-details-name-input');
    var detailsEmailInput = document.getElementById('lc-details-email-input');
    var detailsPhoneInput = document.getElementById('lc-details-phone-input');
    var detailsContactSaveBtn = document.getElementById('lc-details-contact-save');
    var detailsContactStatus = document.getElementById('lc-details-contact-status');

    function setContactFieldsReadOnly(readOnly, reason) {
        if (detailsNameInput) {
            detailsNameInput.readOnly = !!readOnly;
            detailsNameInput.classList.toggle('is-readonly', !!readOnly);
        }
        if (detailsEmailInput) {
            detailsEmailInput.readOnly = !!readOnly;
            detailsEmailInput.classList.toggle('is-readonly', !!readOnly);
        }
        if (detailsPhoneInput) {
            detailsPhoneInput.readOnly = !!readOnly;
            detailsPhoneInput.classList.toggle('is-readonly', !!readOnly);
        }
        if (detailsContactSaveBtn) {
            detailsContactSaveBtn.style.display = readOnly ? 'none' : 'inline-flex';
            detailsContactSaveBtn.disabled = !!readOnly;
        }
        var noteEl = document.getElementById('lc-details-contact-readonly-note');
        if (!noteEl && detailsContactSaveBtn && detailsContactSaveBtn.parentNode) {
            noteEl = document.createElement('div');
            noteEl.id = 'lc-details-contact-readonly-note';
            noteEl.className = 'lc-details-contact-readonly-note';
            detailsContactSaveBtn.parentNode.insertBefore(noteEl, detailsContactSaveBtn);
        }
        if (noteEl) {
            if (readOnly) {
                var noteHtml = '<i class="ti ti-lock"></i> <span>' + (reason || 'View only (Supervising)') + '</span>';
                noteEl.style.display = 'block';
                if (noteEl.dataset.noteHtml !== noteHtml) {
                    noteEl.dataset.noteHtml = noteHtml;
                    noteEl.innerHTML = noteHtml;
                }
            } else if (noteEl.style.display !== 'none') {
                noteEl.style.display = 'none';
                noteEl.dataset.noteHtml = '';
                noteEl.innerHTML = '';
            }
        }
    }

    function isContactFieldActive() {
        if (contactFieldsDirty) return true;
        var active = document.activeElement;
        return active === detailsNameInput || active === detailsEmailInput || active === detailsPhoneInput;
    }

    function populateContactFields(force) {
        if (!force && isContactFieldActive()) return;
        if (detailsNameInput) detailsNameInput.value = currentVisitorName || '';
        if (detailsEmailInput) detailsEmailInput.value = currentVisitorEmail || '';
        if (detailsPhoneInput) detailsPhoneInput.value = currentVisitorPhone || '';
        if (force) contactFieldsDirty = false;
    }

    function setContactStatus(msg, isError) {
        if (!detailsContactStatus) return;
        detailsContactStatus.textContent = msg || '';
        detailsContactStatus.classList.toggle('is-error', !!isError);
        detailsContactStatus.classList.toggle('is-ok', !!msg && !isError);
    }

    function applySavedContactToList(name, email, phone) {
        if (!selectedId) return;
        lastConversations = (lastConversations || []).map(function (row) {
            if (parseInt(row.id, 10) !== selectedId) return row;
            return Object.assign({}, row, {
                visitor_name: name,
                visitor_email: email,
                visitor_phone: phone
            });
        });
        paintConversationList(filterConversations(lastConversations));
    }
