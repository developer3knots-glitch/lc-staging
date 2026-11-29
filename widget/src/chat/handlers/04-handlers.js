/* widget/src/chat/handlers/04-handlers.js — part 4 of handlers.js */
        var payloadInit = {
            visitor_uid: visitorUid,
            brand_key: brandKey,
            name: storedVisitorName(),
            email: storedVisitorEmail(),
            page_url: window.location.href,
            website_url: '',
            public_ipv4: publicIpv4,
            chat_token: getStoredChatToken() || chatToken || '',
            resume_conversation_id: cid
        };
        fetch(siteUrl + '/api/widget-init.php', {
            method: 'POST',
            headers: apiHeaders({ 'Content-Type': 'application/json' }),
            body: JSON.stringify(payloadInit)
        })
            .then(function (r) { return r.json(); })
            .then(function (data) {
                proactiveInviteInFlight = false;
                chatInitInFlight = false;
                if (!data || !data.success) {
                    handleInitFailure((data && data.error) || 'Could not open chat.');
                    return;
                }
                hideTeaser(true);
                // Keep seeded bubbles; treat as resume so loading/status stay coherent
                handleChatStarted(data, {
                    keepMessages: true,
                    resumeConversationId: cid,
                    fromProactiveInvite: true
                });
                // Belt-and-suspenders: paint init messages if handle missed them
                if (Array.isArray(data.messages) && data.messages.length && messagesNeedHistoryReload()) {
                    data.messages.forEach(function (m) {
                        try { appendMessage(m, { suppressAgentState: true }); } catch (eM) {}
                    });
                }
                if (inviteAgent && !(data.agent && data.agent.name)) {
                    updateHeaderAgent(inviteAgent);
                    updateStatus('Chatting with ' + inviteAgent.name, true);
                    setWaitingState(false);
                }
                hideChatLoading();
                if (!silent) focusVisitorCompose({ delay: 160 });
                // Force one history catch-up over WS gaps
                try {
                    lastMsgId = 0;
                    pollMessages(true);
                } catch (ePoll) {}
                try { broadcastWidgetTabState('invite-join'); } catch (eInv2) {}
            })
            .catch(function () {
                proactiveInviteInFlight = false;
                chatInitInFlight = false;
                handleInitFailure('Connection error. Please try again.');
            });
    }

    function bindPresenceMessageFallback(client) {
        if (!client || client._lcMsgFallbackBound) return;
        client._lcMsgFallbackBound = true;
        client.on('connected', function () {
            ensureVisitorConvChannel();
        });
        client.on('message.new', function (payload) {
            try {
                handleVisitorMessageNew(payload || {});
            } catch (eMsg) {
                forceMessageCatchup();
            }
        });
        client.on('conversation.updated', function (payload) {
            try {
                handleVisitorConversationUpdated(payload || {});
            } catch (eUp) {}
        });
        client.on('message.reaction', function (payload) {
            if (!sameConversation(payload && payload.conversation_id)) return;
            paintWidgetReactions(payload && payload.message_id, payload && payload.reactions);
        });
        client.on('message.receipts', function (payload) {
            if (!sameConversation(payload && payload.conversation_id)) return;
            if (payload && payload.for && payload.for !== 'visitor') return;
            if (payload && payload.up_to) markOwnTicksUpTo(payload.up_to, 'read');
            if (payload && payload.receipts) {
                applyReceipts(payload.receipts);
            }
        });
        client.on('typing', function (payload) {
            if (!sameConversation(payload && payload.conversation_id)) return;
            if ((payload.role || '') === 'agent') {
                // Typing indicator only — never open/maximize the panel.
                setPeerTypingVisible(!!payload.typing, payload.name || '');
            }
        });
    }

    function loadChatMessages(isHistoryLoad) {
        pollMessages(!!isHistoryLoad);
    }
