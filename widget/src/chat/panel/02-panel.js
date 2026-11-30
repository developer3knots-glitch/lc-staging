/* widget/src/chat/panel/02-panel.js — part 2 of panel.js */
        fetch(siteUrl + '/api/visitor-close.php', {
            method: 'POST',
            headers: apiHeaders({ 'Content-Type': 'application/json' }),
            body: JSON.stringify({
                conversation_id: closingId,
                visitor_uid: visitorUid,
                chat_token: chatToken || getStoredChatToken() || '',
                closed_by: 'visitor'
            })
        })
        .then(function (r) { return r.json().catch(function () { return {}; }); })
        .then(function (data) {
            // Start new chat / resume already left this ended screen — do not flash it back
            if (closeEpoch !== visitorCloseEpoch || forceNewChat) return;
            if ((parseInt(conversationId, 10) || 0) !== closingId) return;
            lastClosedBy = 'visitor';
            showEndedState('visitor');
            if (data && data.success === false && !(data.already_closed)) {
                if (closeBtn) {
                    closeBtn.disabled = false;
                }
            }
        })
        .catch(function () {
            if (closeEpoch !== visitorCloseEpoch || forceNewChat) return;
            if ((parseInt(conversationId, 10) || 0) !== closingId) return;
            lastClosedBy = 'visitor';
            showEndedState('visitor');
        });
    }

    // startNewChat / showFreshComposer → chat/new-chat/

    function requestBrowserGeo() {
        // Location comes from the visitor IP. Never prompt for browser GPS.
    }
