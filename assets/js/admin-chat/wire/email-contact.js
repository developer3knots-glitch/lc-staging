/**
 * admin-chat/wire/email-contact.js — Email transcript + contact field events
 * (Must run after contact/fields.js + email/transcript.js.)
 */
    if (emailTranscriptBtn) emailTranscriptBtn.addEventListener('click', openEmailPanel);
    if (detailsEmailChatBtn) detailsEmailChatBtn.addEventListener('click', openEmailPanel);
    if (detailsContactSaveBtn) detailsContactSaveBtn.addEventListener('click', saveVisitorContact);
    [detailsNameInput, detailsEmailInput, detailsPhoneInput].forEach(function (el) {
        if (!el) return;
        el.addEventListener('input', function () {
            contactFieldsDirty = true;
        });
        el.addEventListener('keydown', function (e) {
            if (e.key === 'Enter') {
                e.preventDefault();
                saveVisitorContact();
            }
        });
    });
    if (emailPanelClose) emailPanelClose.addEventListener('click', closeEmailPanel);
    if (emailTranscriptSend) {
        emailTranscriptSend.addEventListener('click', function (e) {
            e.preventDefault();
            e.stopPropagation();
            sendChatTranscriptEmail();
        });
    }
    if (emailTranscriptTo) {
        emailTranscriptTo.addEventListener('keydown', function (e) {
            if (e.key === 'Enter') {
                e.preventDefault();
                e.stopPropagation();
                sendChatTranscriptEmail();
            }
        });
    }
    if (emailPanel) {
        emailPanel.addEventListener('click', function (e) { e.stopPropagation(); });
    }
