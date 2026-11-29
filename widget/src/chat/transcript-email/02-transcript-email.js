/* widget/src/chat/transcript-email/02-transcript-email.js — part 2 of transcript-email.js */
        var toolbarMenuPop = document.getElementById('lc-toolbar-menu-pop');
        if (toolbarMenuPop) {
            toolbarMenuPop.addEventListener('click', function (e) {
                e.stopPropagation();
            });
        }

        var toolbarResume = document.getElementById('lc-toolbar-menu-resume-ticket');
        if (toolbarResume) {
            toolbarResume.addEventListener('click', function () {
                openTicketResumeEntry();
            });
        }
    }

    function emailExportIds(which) {
        if (which === 'menu') {
            return {
                panel: 'lc-transcript-sheet',
                input: 'lc-menu-transcript-input',
                send: 'lc-menu-transcript-send',
                status: 'lc-menu-transcript-status',
                sendLabel: 'Request transcript'
            };
        }
        return {
            panel: 'lc-email-transcript-panel',
            input: 'lc-email-transcript-input',
            send: 'lc-email-transcript-send',
            status: 'lc-email-transcript-status',
            sendLabel: 'Send to email'
        };
    }

    function setEmailTranscriptStatus(msg, isError, which) {
        var ids = emailExportIds(which);
        var el = document.getElementById(ids.status);
        if (!el) return;
        if (!msg) {
            el.hidden = true;
            el.textContent = '';
            el.classList.remove('is-error', 'is-ok');
            return;
        }
        el.hidden = false;
        el.textContent = msg;
        el.classList.toggle('is-error', !!isError);
        el.classList.toggle('is-ok', !isError);
    }

    function toggleEmailTranscriptPanel(which) {
        var ids = emailExportIds(which);
        var panel = document.getElementById(ids.panel);
        if (!panel) return;
        var open = panel.hidden;
        panel.hidden = !open;
        var ended = document.getElementById('lc-panel-ended');
        if (ended) ended.classList.toggle('lcw-ended-email-open', open);
        if (open) {
            var input = document.getElementById(ids.input);
            if (input && !input.value) {
                input.value = storedVisitorEmail() || '';
            }
            setEmailTranscriptStatus('', false, which);
            setTimeout(function () {
                if (panel.scrollIntoView) panel.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
                var actions = document.querySelector('.lcw-ended-actions');
                if (actions && actions.scrollIntoView) actions.scrollIntoView({ block: 'end', behavior: 'smooth' });
                if (input) input.focus();
            }, 40);
        }
    }

    function isValidTranscriptEmail(email) {
        return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || '').trim());
    }

    function syncTranscriptEmailFromInputs() {
        var ids = ['lc-menu-transcript-input', 'lc-email-transcript-input'];
        for (var i = 0; i < ids.length; i++) {
            var el = document.getElementById(ids[i]);
            if (!el) continue;
            var v = (el.value || '').trim();
            if (isValidTranscriptEmail(v)) {
                transcriptEmailForClose = v.toLowerCase();
                serverVisitorEmail = transcriptEmailForClose || serverVisitorEmail;
                return;
            }
        }
    }

    function bindTranscriptEmailInputs() {
        ['lc-menu-transcript-input', 'lc-email-transcript-input'].forEach(function (id) {
            var el = document.getElementById(id);
            if (!el) return;
            el.addEventListener('input', syncTranscriptEmailFromInputs);
            el.addEventListener('change', syncTranscriptEmailFromInputs);
        });
    }

    function syncTranscriptEndedUi() {
        var endedInput = document.getElementById('lc-email-transcript-input');
        if (endedInput && transcriptEmailForClose && !endedInput.value) {
            endedInput.value = transcriptEmailForClose;
        }
        if (isTranscriptDeferredThisSession()) {
            setTranscriptControlsDisabled(true, 'scheduled');
            setEmailTranscriptStatus('Transcript will be emailed to ' + transcriptEmailForClose + '.', false, 'ended');
            return;
        }
        if (isTranscriptSentThisSession()) {
            setTranscriptControlsDisabled(true, 'sent');
            setEmailTranscriptStatus('Transcript sent to ' + transcriptEmailForClose + '.', false, 'ended');
        }
    }

    function isTranscriptSentThisSession() {
        return !!(transcriptSentConvId && conversationId && transcriptSentConvId === conversationId);
    }

    function isTranscriptDeferredThisSession() {
        return !!(transcriptDeferredConvId && conversationId && transcriptDeferredConvId === conversationId);
    }

    function setTranscriptControlsDisabled(disabled, mode) {
        mode = mode || (disabled ? 'sent' : '');
        var endedSend = document.getElementById('lc-email-transcript-send');
        var menuSend = document.getElementById('lc-menu-transcript-send');
        var menuItem = document.getElementById('lc-menu-send-transcript');
        [endedSend, menuSend].forEach(function (btn) {
            if (!btn) return;
            btn.disabled = !!disabled;
            btn.setAttribute('aria-disabled', disabled ? 'true' : 'false');
            if (!disabled) {
                btn.textContent = btn.id === 'lc-email-transcript-send' ? 'Send to email' : 'Request transcript';
            } else if (mode === 'scheduled') {
                btn.textContent = 'Scheduled';
            } else {
                btn.textContent = 'Sent to email';
            }
        });
        if (menuItem) {
            menuItem.disabled = !!disabled;
            menuItem.setAttribute('aria-disabled', disabled ? 'true' : 'false');
        }
    }

    function markTranscriptSent() {
        transcriptSentConvId = conversationId;
        transcriptDeferredConvId = null;
        setTranscriptControlsDisabled(true, 'sent');
    }

    function markTranscriptDeferred(email) {
        transcriptDeferredConvId = conversationId;
        transcriptSentConvId = null;
        transcriptEmailForClose = (email || transcriptEmailForClose || '').toLowerCase();
        setTranscriptControlsDisabled(true, 'scheduled');
    }

    function resetTranscriptSentState() {
        transcriptSentConvId = null;
        transcriptDeferredConvId = null;
        transcriptEmailForClose = '';
        setTranscriptControlsDisabled(false);
    }

    function syncTranscriptSentUi(which) {
        if (isTranscriptDeferredThisSession()) {
            setTranscriptControlsDisabled(true, 'scheduled');
            if (which) {
                setEmailTranscriptStatus('Transcript will be emailed when this chat ends.', false, which);
            }
            return;
        }
        if (!isTranscriptSentThisSession()) {
            return;
        }
        setTranscriptControlsDisabled(true, 'sent');
        if (which) {
            setEmailTranscriptStatus('Transcript already sent for this chat.', false, which);
        }
    }
