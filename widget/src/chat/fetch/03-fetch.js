/* widget/src/chat/fetch/03-fetch.js — part 3 of fetch.js */
    function refreshChatToken() {
        var cid = parseInt(conversationId, 10) || 0;
        if (cid < 1) {
            return Promise.resolve('');
        }
        return fetch(siteUrl + '/api/widget-init.php', {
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
                resume_conversation_id: cid
            })
        })
            .then(function (r) { return r.json(); })
            .then(function (data) {
                if (!data || !data.success || !data.chat_token) {
                    return '';
                }
                if (data.conversation_id) {
                    conversationId = parseInt(data.conversation_id, 10) || conversationId;
                    persistConversationId(conversationId);
                }
                chatToken = data.chat_token;
                persistChatToken(chatToken);
                if (data.visitor_uid) {
                    adoptVisitorUid(data.visitor_uid, !!data.visitor_uid_rotated);
                }
                return chatToken;
            })
            .catch(function () { return ''; });
    }
