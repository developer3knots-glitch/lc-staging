/* widget/src/screens/01-screens.js — part 1 of 04-screens.js */
/* LC widget module: 04-screens.js — Resume, prechat, idle, settings sync helpers */
        if (!conversationId) {
            openTicketResumeFromEnded();
            return;
        }
        visitorCloseEpoch += 1;
        resumeDraft = true;
        resumeDraftSend = false;
        chatClosed = false;
        lastClosedBy = '';
        leaveCloseSent = false;
        isWaitingForAgent = false;
        hideEndedState();
        resumeDraft = true;
        showChatView();
        setWaitingState(false);
        setComposeEnabled(true);
        var waitBar = document.getElementById('lc-waiting-bar');
        if (waitBar) waitBar.classList.remove('is-visible');
        updateHeaderAgent(null);
        var role = document.getElementById('lc-panel-agent-role');
        if (role) {
            role.hidden = false;
            role.textContent = (parseInt(agentsOnline, 10) || 0) > 0 ? 'Online now' : 'Leave a message';
        }
        var input = document.getElementById('lc-input');
        if (input) {
            input.disabled = false;
            input.placeholder = 'Write a message...';
            setTimeout(function () {
                try { input.focus(); } catch (eFocus) {}
            }, 40);
        }
        var box = document.getElementById('lc-panel-messages');
        var hasThread = box && box.querySelector('.lcw-msg, .lcw-msg-row, .lcw-msg-wrap, .lcw-join-event');
        if (!hasThread) {
            pollMessages(true);
        } else {
            try { box.scrollTop = box.scrollHeight; } catch (eScroll) {}
        }
    }

    function resumeSameChat() {
        showResumeComposer();
    }
    function openTicketResumeFromEnded() {
        if (!ticketResumeEnabled) {
            return;
        }
        hideEndedState();
        openTicketResumeEntry();
        var refCode = document.getElementById('lc-ended-ref-code');
        var refInput = document.getElementById('lc-ticket-ref');
        if (refCode && refInput && refCode.textContent && refCode.textContent !== ' - ') {
            refInput.value = refCode.textContent.trim();
        }
    }

    function submitTicketResumeForm(e) {
        e.preventDefault();
        if (!ticketResumeEnabled) {
            showTicketResumeError('Ticket resume is not available.');
            return;
        }
        var ticketRef = (document.getElementById('lc-ticket-ref').value || '').trim();
        var email = (document.getElementById('lc-ticket-email').value || '').trim();
        var submitBtn = document.getElementById('lc-ticket-resume-submit');
        if (!ticketRef || !email) {
            showTicketResumeError('Please enter your ticket reference and email.');
            return;
        }

        showTicketResumeError('');
        var honeypot = readHoneypotField('lc-ticket-honeypot');
        if (submitBtn) submitBtn.classList.add('is-loading');

        fetch(siteUrl + '/api/visitor-resume-ticket.php', {
            method: 'POST',
            headers: apiHeaders({ 'Content-Type': 'application/json' }),
            body: JSON.stringify({
                visitor_uid: visitorUid,
                brand_key: brandKey,
                ticket_reference: ticketRef,
                email: email,
                page_url: window.location.href,
                lc_hp: honeypot
            })
        })
        .then(function (r) { return r.json(); })
        .then(function (data) {
            if (submitBtn) submitBtn.classList.remove('is-loading');
            if (!data.success) {
                showTicketResumeError(data.error || 'Unable to resume this conversation.');
                return;
            }
            serverVisitorEmail = email;
            fullHistoryMode = false;
            handleChatStarted(data, { keepMessages: false, resumedByTicket: true });
        })
        .catch(function () {
            if (submitBtn) submitBtn.classList.remove('is-loading');
            showTicketResumeError('Connection error. Please try again.');
        });
    }

    function storedVisitorName() {
        return serverVisitorName;
    }

    function storedVisitorEmail() {
        return serverVisitorEmail;
    }

    /** Required name, email, or phone already known — skip the form on the next chat. */
    function visitorHasKnownIdentity() {
        if (serverIdentityComplete) return true;
        var fields = (prechatConfig().fields || []);
        var needs = false;
        for (var i = 0; i < fields.length; i++) {
            var field = fields[i];
            if (!field || !field.enabled || !field.required) continue;
            if (field.type !== 'name' && field.type !== 'email' && field.type !== 'phone') continue;
            needs = true;
            if (field.type === 'name' && !String(serverVisitorName || '').trim()) return false;
            if (field.type === 'email') {
                var em = String(serverVisitorEmail || '').trim();
                if (em.indexOf('@') < 1) return false;
            }
            if (field.type === 'phone' && String(serverVisitorPhone || '').replace(/\D/g, '').length < 7) return false;
        }
        return needs;
    }

    /** Single entry paint for a fresh chat (idle compose or prechat — never both). */
    function paintFreshChatEntry() {
        if ((parseInt(agentsOnline, 10) || 0) < 1) {
            showAwayForm();
            return;
        }
        if (prechatFormEnabled && !visitorHasKnownIdentity()) {
            showPrechatForm(true);
            return;
        }
        showIdleChatReady({ force: true });
        beginChatFromIdle();
    }

    function awayMessageText() {
        return String((settings && settings.offline_message) || '').trim()
            || 'We are away right now. Leave a message and we will get back to you.';
    }

    function readAwayThanksId() {
        try {
            return parseInt(sessionStorage.getItem(AWAY_THANKS_KEY) || '0', 10) || 0;
        } catch (e) {
            return 0;
        }
    }

    function defaultPrechatConfig() {
        return {
            title: 'Start a conversation',
            subtitle: 'Tell us a little about yourself - our team will take it from here.',
            button: 'Start conversation',
            fields: [
                { id: 'name', type: 'name', enabled: true, required: true, label: 'Full name', placeholder: 'John Smith', options: [] },
                { id: 'email', type: 'email', enabled: true, required: true, label: 'Work email', placeholder: 'you@company.com', options: [] },
                { id: 'phone', type: 'phone', enabled: false, required: false, label: 'Phone', placeholder: '+1 555 0100', options: [] },
                { id: 'message', type: 'message', enabled: true, required: true, label: 'How can we help?', placeholder: 'Describe your question or request...', options: [] }
            ]
        };
    }

    function prechatConfig() {
        var cfg = prechatFormConfig;
        if (!cfg || !cfg.fields || !cfg.fields.length) return defaultPrechatConfig();
        return cfg;
    }

    function prechatButtonLabel() {
        if (awayFormMode) return 'Send message';
        return String(prechatConfig().button || 'Start conversation');
    }

    function paintPrechatChrome() {
        if (awayFormMode) return;
        var cfg = prechatConfig();
        var title = document.querySelector('#lc-prechat-start-panel .lcw-form-title');
        var sub = document.querySelector('#lc-prechat-start-panel .lcw-form-subtitle');
        var btnLabel = document.querySelector('#lc-prechat-submit .lcw-btn-label');
        if (title) title.textContent = cfg.title || 'Start a conversation';
        if (sub) sub.textContent = cfg.subtitle || '';
        if (btnLabel && !(document.getElementById('lc-prechat-submit') || {}).classList.contains('is-loading')) {
            btnLabel.textContent = prechatButtonLabel();
        }
    }
