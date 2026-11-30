/* widget/src/chat/routing/04-routing.js — part 4 of routing.js */
        fetch(siteUrl + '/api/widget-init.php', {
            method: 'POST',
            headers: apiHeaders({ 'Content-Type': 'application/json' }),
            body: JSON.stringify({
                visitor_uid: visitorUid,
                brand_key: brandKey,
                name: name,
                email: email,
                phone: phone,
                initial_message: message,
                prechat_submit: 1,
                prechat_fields: filled.fields,
                page_url: window.location.href,
                lc_hp: honeypot,
                public_ipv4: publicIpv4,
                chat_token: getStoredChatToken() || chatToken || '',
                resume_conversation_id: (forceNewChat || awayFormMode) ? 0 : (pendingResumeConvId || 0),
                force_new: (forceNewChat || awayFormMode) ? 1 : 0
            })
        })
        .then(function (r) { return r.json(); })
        .then(function (data) {
            chatInitInFlight = false;
            btn.disabled = false;
            btn.classList.remove('is-loading');
            if (btnLabel) btnLabel.textContent = prechatButtonLabel();
            if (!data.success) {
                showPrechatError(data.error || 'Could not start chat. Please try again.');
                return;
            }
            pendingResumeConvId = null;
            var freshNewPre = !!forceNewChat;
            forceNewChat = false;
            if (visitorHasKnownIdentity()) serverIdentityComplete = true;
            hideTeaser(true);
            // Only the intentional Away leave-a-message path shows Thanks.
            // If agents_online raced to 0 but a waiting chat was created, go Connecting
            // so the agent can assign and the visitor sees join with 0 delay over WS.
            var onlineNow = (parseInt(data.agents_online, 10) || 0) > 0;
            var wasAwayLeave = !!awayFormMode;
            if (wasAwayLeave && !onlineNow) {
                var savedId = parseInt(data.conversation_id, 10) || 0;
                if (savedId > 0) {
                    persistConversationId(savedId);
                    try { sessionStorage.setItem(AWAY_THANKS_KEY, String(savedId)); } catch (eAway) {}
                }
                if (data.chat_token) persistChatToken(data.chat_token);
                showAwayThanks();
                return;
            }
            awayFormMode = false;
            var awayPanel = document.getElementById('lc-panel-prechat');
            if (awayPanel) awayPanel.classList.remove('is-away');
            try { sessionStorage.removeItem(AWAY_THANKS_KEY); } catch (eThanksClr) {}
            showChatView();
            handleChatStarted(data, { keepMessages: false, freshNewChat: freshNewPre });
        })
        .catch(function () {
            chatInitInFlight = false;
            btn.disabled = false;
            btn.classList.remove('is-loading');
            if (btnLabel) btnLabel.textContent = prechatButtonLabel();
            showPrechatError('Connection error. Please try again.');
        });
    }

    function widgetSiteLabel() {
        return (settings && settings.site_name) ? settings.site_name : 'this site';
    }

    function isConfirmOpen() {
        var closeEl = document.getElementById('lc-close-confirm');
        var minEl = document.getElementById('lc-minimize-confirm');
        return (closeEl && !closeEl.hidden) || (minEl && !minEl.hidden);
    }

    function hideCloseConfirm() {
        hideHeadMenu();
        var el = document.getElementById('lc-close-confirm');
        if (el) {
            el.hidden = true;
        }
    }

    function showCloseConfirm() {
        if (!conversationId) {
            minimizePanel();
            return;
        }
        if (chatClosed && lastClosedBy === 'visitor') {
            showEndedState('visitor');
            return;
        }
        if (chatClosed) {
            minimizePanel();
            return;
        }
        hideMinimizeConfirm();
        var el = document.getElementById('lc-close-confirm');
        if (el) {
            el.hidden = false;
        }
    }

    function bindConfirmSheets() {
        var closeYes = document.getElementById('lc-close-confirm-yes');
        var closeDismiss = document.getElementById('lc-close-confirm-dismiss');

        if (closeYes) {
            closeYes.addEventListener('click', function () {
                hideCloseConfirm();
                endChat();
            });
        }
        if (closeDismiss) {
            closeDismiss.addEventListener('click', hideCloseConfirm);
        }

        var closeOverlay = document.getElementById('lc-close-confirm');
        if (closeOverlay) {
            closeOverlay.addEventListener('click', function (e) {
                if (e.target === closeOverlay) {
                    closeOverlay.hidden = true;
                }
            });
        }

        // Minimize confirm + panel logic lives in presence/minimized.js
        if (typeof bindMinimizeConfirmSheets === 'function') {
            bindMinimizeConfirmSheets();
        }
    }
