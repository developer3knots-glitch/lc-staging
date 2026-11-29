/**
 * admin-chat/42-contact-fields-p2.js — Visitor contact fields (part 2)
 */
    function saveVisitorContact() {
        if (!selectedId) return;
        if (!isAdmin && currentAssignedAgentId !== myAgentId) {
            setContactStatus('Only the assigned agent or admin can update contact details', true);
            return;
        }
        var name = detailsNameInput ? detailsNameInput.value.trim() : '';
        var email = detailsEmailInput ? detailsEmailInput.value.trim() : '';
        var phone = detailsPhoneInput ? detailsPhoneInput.value.trim() : '';
        if (!name) {
            setContactStatus('Name is required', true);
            if (detailsNameInput) detailsNameInput.focus();
            return;
        }
        if (detailsContactSaveBtn) detailsContactSaveBtn.disabled = true;
        setContactStatus('Saving...', false);
        fetch(base + '/api/agent-update-visitor.php', {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                conversation_id: selectedId,
                name: name,
                email: email,
                phone: phone
            })
        }).then(function (r) { return r.json(); }).then(function (data) {
            if (detailsContactSaveBtn) detailsContactSaveBtn.disabled = false;
            if (!data || !data.success) {
                setContactStatus((data && data.error) || 'Unable to save', true);
                return;
            }
            currentVisitorName = (data.name || '').trim();
            currentVisitorEmail = (data.email || '').trim();
            currentVisitorPhone = (data.phone || '').trim();
            contactFieldsDirty = false;
            populateContactFields(true);
            applySavedContactToList(currentVisitorName, currentVisitorEmail, currentVisitorPhone);
            var displayName = currentVisitorName || 'Unnamed customer';
            setText('lc-details-name', displayName);
            updateHeaderAvatar(displayName);
            if (visitorNameEl) visitorNameEl.textContent = displayName;
            if (emailTranscriptTo && currentVisitorEmail) {
                emailTranscriptTo.value = currentVisitorEmail;
            }
            setContactStatus('Saved', false);
            setTimeout(function () {
                if (detailsContactStatus && detailsContactStatus.textContent === 'Saved') {
                    setContactStatus('', false);
                }
            }, 2200);
        }).catch(function () {
            if (detailsContactSaveBtn) detailsContactSaveBtn.disabled = false;
            setContactStatus('Connection error', true);
        });
    }
