/* widget/src/chat/transcript-email/03-transcript-email.js — part 3 of transcript-email.js */
    function applyTranscriptPollState(data) {
        if (!data || !conversationId) return;
        if (data.transcript_sent && data.transcript_email) {
            transcriptEmailForClose = String(data.transcript_email).toLowerCase();
            markTranscriptSent();
            return;
        }
        if (data.transcript_requested && data.transcript_email) {
            transcriptEmailForClose = String(data.transcript_email).toLowerCase();
            markTranscriptDeferred(transcriptEmailForClose);
            return;
        }
        if ((data.status === 'active' || data.status === 'waiting') && (isTranscriptDeferredThisSession() || isTranscriptSentThisSession())) {
            resetTranscriptSentState();
        }
    }

    function sendChatTranscriptEmail(forcedEmail, which, opts) {
        opts = opts || {};
        which = which || 'ended';
        var ids = emailExportIds(which);
        if (isTranscriptSentThisSession()) {
            syncTranscriptSentUi(which);
            return;
        }
        if (!conversationId) {
            setEmailTranscriptStatus('This chat is no longer available to export. Start a new conversation first.', true, which);
            return;
        }
        var input = document.getElementById(ids.input);
        var email = (typeof forcedEmail === 'string' && forcedEmail) ? forcedEmail.trim() : ((input && input.value) || '').trim();
        if (!email) {
            setEmailTranscriptStatus('Please enter your email address.', true, which);
            if (input) input.focus();
            return;
        }
        var sendBtn = document.getElementById(ids.send);
        if (sendBtn) {
            sendBtn.disabled = true;
            sendBtn.setAttribute('aria-disabled', 'true');
            sendBtn.textContent = 'Sending...';
        }
        setEmailTranscriptStatus(which === 'menu' ? 'Saving transcript request...' : 'Sending this chat...', false, which);

        fetch(siteUrl + '/api/visitor-email-transcript.php', {
            method: 'POST',
            headers: apiHeaders({ 'Content-Type': 'application/json' }),
            body: JSON.stringify({
                conversation_id: conversationId,
                visitor_uid: visitorUid,
                chat_token: chatToken,
                widget_loaded_at: widgetLoadedAt || Date.now(),
                lc_hp: readHoneypotField('lc-honeypot'),
                email: email,
                brand_key: brandKey
            })
        })
        .then(function (r) { return r.json(); })
        .then(function (data) {
            if (data && data.success) {
                serverVisitorEmail = String(data.email || email || serverVisitorEmail || '').trim();
                transcriptEmailForClose = (data.email || email || '').toLowerCase();
                if (input) input.value = data.email || email;
                if (data.deferred) {
                    markTranscriptDeferred(transcriptEmailForClose);
                    setEmailTranscriptStatus('Transcript will be emailed when this chat ends.', false, which);
                    showTranscriptConfirm(data.email || email, { deferred: true });
                } else {
                    markTranscriptSent();
                    setEmailTranscriptStatus('Transcript sent to your email.', false, which);
                    showTranscriptConfirm(data.email || email, { deferred: false });
                }
                return;
            }
            if (sendBtn) {
                sendBtn.disabled = false;
                sendBtn.setAttribute('aria-disabled', 'false');
                sendBtn.textContent = ids.sendLabel;
            }
            setEmailTranscriptStatus((data && data.error) || 'Could not send email.', true, which);
        })
        .catch(function () {
            if (sendBtn) {
                sendBtn.disabled = false;
                sendBtn.setAttribute('aria-disabled', 'false');
                sendBtn.textContent = ids.sendLabel;
            }
            setEmailTranscriptStatus('Connection error. Please try again.', true, which);
        });
    }
