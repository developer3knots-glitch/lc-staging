/* widget/src/chat/panel/04-panel.js — part 4 of panel.js */
    function initChat(options) {
        options = options || {};
        if (chatInitInFlight || proactiveInviteInFlight) {
            return;
        }
        chatInitInFlight = true;
        var resumeConvId = options.resumeConversationId || null;
        if (resumeConvId) {
            showChatLoading('Loading chat...', 'Waiting for chat to load');
        }
        fetch(siteUrl + '/api/widget-init.php', {
            method: 'POST',
            headers: apiHeaders({ 'Content-Type': 'application/json' }),
            body: JSON.stringify({
                visitor_uid: visitorUid,
                brand_key: brandKey,
                name: storedVisitorName(),
                email: storedVisitorEmail(),
                page_url: window.location.href,
                website_url: '',
                public_ipv4: publicIpv4,
                chat_token: getStoredChatToken() || chatToken || '',
                resume_conversation_id: resumeConvId
            })
        })
        .then(function (r) { return r.json(); })
        .then(function (data) {
            chatInitInFlight = false;
            if (!data.success) {
                if (isWidgetIpBlockedError(data)) {
                    hideWidgetForBlockedIp();
                    return;
                }
                hideChatLoading();
                handleInitFailure(data.error || 'Could not connect');
                return;
            }
            handleChatStarted(data, options);
        })
        .catch(function () {
            chatInitInFlight = false;
            hideChatLoading();
            handleInitFailure('Connection error. Please try again.');
        });
    }
