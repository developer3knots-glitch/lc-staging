/* widget/src/dom/04-dom.js — part 4 of 03-widget-dom.js */
    function handleInitFailure(errorMsg) {
        if (isWidgetIpBlockedError(errorMsg)) {
            hideWidgetForBlockedIp();
            return;
        }
        conversationId = null;
        chatToken = '';
        lastMsgId = 0;
        pendingResumeConvId = null;
        waitingForResumeTranscript = false;
        bootHoldForChat = false;
        bootHistorySettled = true;
        persistConversationId(null);
        persistChatToken('');
        setWaitingState(false);
        if (pollTimer) {
            clearInterval(pollTimer);
            pollTimer = null;
        }
        if (prechatFormEnabled) {
            showPrechatForm(true);
            if (errorMsg && errorMsg !== 'Pre-chat form required') {
                showPrechatError(errorMsg);
            }
            markWidgetViewReady();
            return;
        }
        showChatView();
        updateStatus('Could not connect', false);
        if (errorMsg) {
            appendMessage({ sender_type: 'system', message: errorMsg });
        }
        markWidgetViewReady();
    }

    function isWidgetIpBlockedError(msgOrData) {
        if (msgOrData && typeof msgOrData === 'object') {
            if (msgOrData.blocked || msgOrData.ip_blocked) return true;
            msgOrData = msgOrData.error || '';
        }
        var msg = String(msgOrData || '');
        return /access restricted/i.test(msg) || /ip.*(block|banned)/i.test(msg);
    }

    function hideWidgetForBlockedIp() {
        try {
            if (pollTimer) {
                clearInterval(pollTimer);
                pollTimer = null;
            }
            if (typeof settingsSyncTimer !== 'undefined' && settingsSyncTimer) {
                clearInterval(settingsSyncTimer);
                settingsSyncTimer = null;
            }
            conversationId = null;
            chatToken = '';
            persistConversationId(null);
            persistChatToken('');
            var root = document.getElementById('lc-root');
            if (root && root.parentNode) {
                root.parentNode.removeChild(root);
            }
            var bubble = document.getElementById('lc-bubble');
            if (bubble && bubble.parentNode) {
                bubble.parentNode.removeChild(bubble);
            }
        } catch (eHide) {}
    }

    function readHoneypotField(id) {
        var el = document.getElementById(id);
        if (!el) return '';
        // Autofill often fills honeypots; only treat as bot if a real user typed there.
        if (el.getAttribute('data-lc-user-typed') !== '1') {
            el.value = '';
            return '';
        }
        return (el.value || '').trim();
    }

    function clearHoneypotFields() {
        ['lc-prechat-honeypot', 'lc-ticket-honeypot', 'lc-honeypot'].forEach(function (id) {
            var el = document.getElementById(id);
            if (!el) return;
            el.value = '';
            el.removeAttribute('data-lc-user-typed');
            try { el.setAttribute('readonly', 'readonly'); } catch (eRo) {}
        });
    }

    function hardenHoneypotFields() {
        ['lc-prechat-honeypot', 'lc-ticket-honeypot', 'lc-honeypot'].forEach(function (id) {
            var el = document.getElementById(id);
            if (!el || el.getAttribute('data-lc-hp-ready') === '1') return;
            el.setAttribute('data-lc-hp-ready', '1');
            el.value = '';
            el.setAttribute('readonly', 'readonly');
            el.addEventListener('focus', function () {
                // Real bots sometimes focus; humans almost never. Keep empty on focus.
                try { el.blur(); } catch (eBlur) {}
            });
            el.addEventListener('input', function () {
                el.setAttribute('data-lc-user-typed', '1');
            });
            el.addEventListener('change', function () {
                // Delayed autofill — wipe unless we already saw a genuine input event.
                if (el.getAttribute('data-lc-user-typed') !== '1') {
                    el.value = '';
                }
            });
        });
        // Autofill is async — wipe only autofilled honeypots (never mark as user-typed).
        [50, 300, 1000, 2500].forEach(function (ms) {
            setTimeout(function () {
                ['lc-prechat-honeypot', 'lc-ticket-honeypot', 'lc-honeypot'].forEach(function (id) {
                    var el = document.getElementById(id);
                    if (!el || el.getAttribute('data-lc-user-typed') === '1') return;
                    el.value = '';
                });
            }, ms);
        });
    }

    function disablePrechatAutofill() {
        var form = document.getElementById('lc-prechat-form');
        if (form) {
            form.setAttribute('autocomplete', 'off');
            form.setAttribute('data-lpignore', 'true');
            form.setAttribute('data-1p-ignore', 'true');
        }
        var prechatHost = document.getElementById('lc-prechat-fields');
        if (prechatHost) {
            prechatHost.querySelectorAll('input, textarea, select').forEach(function (el) {
                el.setAttribute('autocomplete', 'off');
                el.setAttribute('data-lpignore', 'true');
                el.setAttribute('data-1p-ignore', 'true');
                el.setAttribute('data-bwignore', 'true');
                el.setAttribute('data-form-type', 'other');
            });
        }
        hardenHoneypotFields();
    }

    function showTicketResumeError(msg) {
        var el = document.getElementById('lc-ticket-resume-error');
        if (!el) return;
        if (msg) {
            el.textContent = msg;
            el.style.display = 'block';
        } else {
            el.textContent = '';
            el.style.display = 'none';
        }
    }

    function showTicketResumePanel() {
        if (!ticketResumeEnabled) {
            return;
        }
        clearHoneypotFields();
        var startPanel = document.getElementById('lc-prechat-start-panel');
        var ticketPanel = document.getElementById('lc-ticket-resume-panel');
        if (startPanel) startPanel.style.display = 'none';
        if (ticketPanel) ticketPanel.hidden = false;
        var directStart = document.getElementById('lc-direct-chat-start');
        if (directStart) directStart.style.display = 'none';
        var refEl = document.getElementById('lc-ticket-ref');
        if (refEl) {
            setTimeout(function () { refEl.focus(); }, 30);
        }
        var emailEl = document.getElementById('lc-ticket-email');
        if (emailEl) {
            emailEl.value = storedVisitorEmail() || emailEl.value || '';
        }
        showTicketResumeError('');
    }

    function hideTicketResumePanel(cancelOnly) {
        var startPanel = document.getElementById('lc-prechat-start-panel');
        var ticketPanel = document.getElementById('lc-ticket-resume-panel');
        var prechat = document.getElementById('lc-panel-prechat');
        if (ticketPanel) ticketPanel.hidden = true;
        showTicketResumeError('');
        if (!prechatFormEnabled) {
            if (cancelOnly) {
                if (prechat) prechat.style.display = 'none';
                showIdleChatReady();
            }
            return;
        }
        if (startPanel) startPanel.style.display = '';
    }
