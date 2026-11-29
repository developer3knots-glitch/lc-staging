/**
 * admin-chat/43-email-transcript.js — Email transcript
 */
    var detailsEmailChatBtn = document.getElementById('lc-details-email-chat');

    function closeEmailPanel() {
        if (emailPanel) emailPanel.hidden = true;
        if (emailPanelStatus) {
            emailPanelStatus.hidden = true;
            emailPanelStatus.textContent = '';
            emailPanelStatus.classList.remove('is-error', 'is-ok');
        }
    }

    function setEmailPanelStatus(msg, isError) {
        if (!emailPanelStatus) return;
        if (!msg) {
            emailPanelStatus.hidden = true;
            emailPanelStatus.textContent = '';
            return;
        }
        emailPanelStatus.hidden = false;
        emailPanelStatus.textContent = msg;
        emailPanelStatus.classList.toggle('is-error', !!isError);
        emailPanelStatus.classList.toggle('is-ok', !isError);
    }

    function openEmailPanel() {
        if (!selectedId) return;
        if (transferPanel) transferPanel.hidden = true;
        if (transferBtn) transferBtn.setAttribute('aria-expanded', 'false');
        closeMoreMenu();
        if (emailTranscriptTo) {
            emailTranscriptTo.value = currentVisitorEmail || '';
        }
        var scopeCurrent = document.getElementById('lc-email-scope-current');
        if (scopeCurrent) scopeCurrent.checked = true;
        setEmailPanelStatus('');
        if (emailPanel) {
            emailPanel.hidden = false;
            if (emailTranscriptTo) emailTranscriptTo.focus();
        }
    }

    function sendChatTranscriptEmail() {
        var convId = selectedId;
        if (!convId) return;
        var email = (emailTranscriptTo && emailTranscriptTo.value || '').trim();
        if (!email) {
            setEmailPanelStatus('Enter the customer email address.', true);
            if (emailTranscriptTo) emailTranscriptTo.focus();
            return;
        }
        if (emailTranscriptSend) {
            emailTranscriptSend.disabled = true;
        }
        var scopeEl = document.querySelector('input[name="lc-email-scope"]:checked');
        var scope = (scopeEl && scopeEl.value === 'overall') ? 'overall' : 'current';
        setEmailPanelStatus(scope === 'overall' ? 'Sending overall history...' : 'Sending this chat...', false);
        fetch(base + '/api/agent-email-transcript.php', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'same-origin',
            body: JSON.stringify({ conversation_id: convId, email: email, scope: scope })
        }).then(function (r) { return r.json(); }).then(function (data) {
            if (emailTranscriptSend) emailTranscriptSend.disabled = false;
            if (data && data.success) {
                currentVisitorEmail = data.email || email;
                contactFieldsDirty = false;
                populateContactFields(true);
                var extra = (data.scope === 'overall' && data.chat_count > 1)
                    ? (' (' + data.chat_count + ' chats)')
                    : '';
                var hint = (data.hint || '').trim();
                setEmailPanelStatus('Sent to ' + currentVisitorEmail + extra + (hint ? (' - ' + hint) : ''), false);
                return;
            }
            setEmailPanelStatus((data && data.error) || 'Failed to send email.', true);
        }).catch(function () {
            if (emailTranscriptSend) emailTranscriptSend.disabled = false;
            setEmailPanelStatus('Connection error. Please try again.', true);
        });
    }
