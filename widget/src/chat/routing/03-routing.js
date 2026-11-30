/* widget/src/chat/routing/03-routing.js — part 3 of routing.js */
    function startDirectChat(options) {
        options = options || {};
        if ((parseInt(agentsOnline, 10) || 0) < 1 && !options.resumeConversationId && !conversationId) {
            showAwayForm();
            if (options.initialMessage) {
                var awayBox = document.getElementById('lc-prechat-message');
                if (awayBox) awayBox.value = String(options.initialMessage);
            }
            return;
        }
        if (prechatFormEnabled && !visitorHasKnownIdentity()) {
            showPrechatForm(true);
            return;
        }
        // No silent start - wait for first visitor message (or explicit resume)
        if (!options.initialMessage && !options.resumeConversationId) {
            if ((parseInt(agentsOnline, 10) || 0) < 1) {
                showAwayForm();
                return;
            }
            showIdleChatReady();
            return;
        }
        if ((parseInt(agentsOnline, 10) || 0) < 1 && !conversationId && !options.resumeConversationId) {
            showAwayForm();
            if (options.initialMessage) {
                var awayMsg = document.getElementById('lc-prechat-message');
                if (awayMsg) awayMsg.value = String(options.initialMessage);
            }
            return;
        }
        if (chatInitInFlight || proactiveInviteInFlight || conversationId) {
            return;
        }
        showChatView();
        entryRouted = true;
        chatClosed = false;
        var firstMsg = options.initialMessage ? String(options.initialMessage) : '';
        var tempId = '';
        if (firstMsg) {
            tempId = 'temp_' + Date.now();
            appendMessage({
                _tempId: tempId,
                sender_type: 'visitor',
                message: firstMsg,
                created_at: new Date().toISOString(),
                delivery_status: 'sent'
            });
        }
        updateStatus('Connecting to live agent...', agentsOnline > 0);
        setWaitingState(true);
        var payload = {
            visitor_uid: visitorUid,
            brand_key: brandKey,
            name: storedVisitorName(),
            email: storedVisitorEmail(),
            page_url: window.location.href,
            website_url: '',
            public_ipv4: publicIpv4,
            chat_token: getStoredChatToken() || chatToken || ''
        };
        if (firstMsg) {
            payload.initial_message = firstMsg;
        }
        if (forceNewChat) {
            payload.force_new = 1;
            // Never resume a closed ticket when visitor explicitly started a new chat
            delete payload.resume_conversation_id;
        } else if (options.resumeConversationId) {
            payload.resume_conversation_id = options.resumeConversationId;
        }
        chatInitInFlight = true;
        fetch(siteUrl + '/api/widget-init.php', {
            method: 'POST',
            headers: apiHeaders({ 'Content-Type': 'application/json' }),
            body: JSON.stringify(payload)
        })
        .then(function (r) { return r.json(); })
        .then(function (data) {
            chatInitInFlight = false;
            if (!data.success) {
                if (tempId) {
                    var pending = document.querySelector('#lc-panel-messages [data-msg-id="' + tempId + '"]');
                    if (pending) pending.remove();
                }
                if (data.error === 'Pre-chat form required') {
                    prechatFormEnabled = true;
                    setWaitingState(false);
                    showPrechatForm(true);
                    return;
                }
                handleInitFailure(data.error || 'Could not start chat.');
                return;
            }
            hideTeaser(true);
            clearIdleWelcomePreview();
            var freshNew = !!forceNewChat;
            forceNewChat = false;
            // Keep optimistic bubble; Connecting stays until agent joins
            handleChatStarted(data, { keepMessages: !!firstMsg, freshNewChat: freshNew });
            if (tempId && (data.status === 'waiting' || !data.agent)) {
                setWaitingState(true);
                updateStatus('Connecting to live agent...', agentsOnline > 0);
            }
        })
        .catch(function () {
            chatInitInFlight = false;
            if (tempId) {
                var pendingFail = document.querySelector('#lc-panel-messages [data-msg-id="' + tempId + '"]');
                if (pendingFail) pendingFail.remove();
            }
            handleInitFailure('Connection error. Please try again.');
        });
    }

    function showPrechatError(msg) {
        var el = document.getElementById('lc-prechat-error');
        el.textContent = msg;
        el.style.display = msg ? 'block' : 'none';
    }

    function submitPrechatForm() {
        var filled = readPrechatSubmission();
        var honeypot = readHoneypotField('lc-prechat-honeypot');
        var name = filled.name;
        var email = filled.email;
        var phone = filled.phone;
        var message = filled.message;

        showPrechatError('');
        if (filled.error) {
            showPrechatError(filled.error);
            return;
        }

        var btn = document.getElementById('lc-prechat-submit');
        var btnLabel = btn ? btn.querySelector('.lcw-btn-label') : null;
        btn.disabled = true;
        btn.classList.add('is-loading');
        if (btnLabel) btnLabel.textContent = awayFormMode ? 'Sending...' : 'Connecting...';

        if (name) serverVisitorName = name;
        if (email) serverVisitorEmail = email;
        if (phone) serverVisitorPhone = phone;

        if (chatInitInFlight || proactiveInviteInFlight) {
            btn.disabled = false;
            btn.classList.remove('is-loading');
            if (btnLabel) btnLabel.textContent = prechatButtonLabel();
            return;
        }
        chatInitInFlight = true;
