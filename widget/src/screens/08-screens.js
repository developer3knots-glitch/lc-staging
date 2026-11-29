/* widget/src/screens/08-screens.js — part 8 of 04-screens.js */
        // Full message object (normal WS publish)
        if (payload.message && (payload.message.id || payload.message_id)) {
            var m = payload.message;
            if (!m.id && payload.message_id) {
                m = Object.assign({}, m, { id: payload.message_id });
            }
            var mid = parseInt(m.id, 10) || 0;
            // Reject only true non-ids. Do NOT use 1e8 cap — some installs have high ids.
            if (mid < 1) {
                return false;
            }
            if (payload.hidden_from_visitor || isAdminOnlySystemMessage(m)) {
                advanceLastMsgId(mid);
                return true;
            }
            // Ensure transcript container is visible before paint — never over visitor ended screen
            var msgBox = document.getElementById('lc-panel-messages');
            if (msgBox && (msgBox.style.display === 'none' || msgBox.hidden)) {
                if (isVisitorEndedScreen()) {
                    return false;
                }
                try { showChatView(); } catch (eShow) {}
            }
            var exists = !!document.querySelector('#lc-panel-messages [data-msg-id="' + mid + '"]');
            if (!exists) {
                var isNewIncoming = m.sender_type !== 'visitor';
                try {
                    // adopts matching temp_* visitor bubbles — no remove+repaint duplicate
                    appendMessage(m);
                } catch (err) {
                    return false;
                }
                if (document.querySelector('#lc-panel-messages [data-msg-id="' + mid + '"]')) {
                    advanceLastMsgId(mid);
                } else {
                    return false;
                }
                if (isNewIncoming) {
                    setPeerTypingVisible(false);
                    var openedNow = false;
                    if (m.sender_type === 'agent') {
                        notifyIncomingAgentMessage(m);
                    } else {
                        playNotifySound();
                    }
                    if (!isOpen) {
                        // Agent messages always maximize a minimized widget.
                        if (m.sender_type === 'agent' || autoOpenOnMessage) {
                            ensureChatMaximized({
                                silenceFlow: true,
                                focusComposeOnOpen: m.sender_type === 'agent'
                            });
                            openedNow = true;
                        } else {
                            var badge = document.getElementById('lc-bubble-badge');
                            if (badge) badge.style.display = 'flex';
                        }
                    }
                    if (m.sender_type === 'agent' && !openedNow) {
                        focusVisitorCompose();
                    }
                    if (m.sender_type === 'agent') {
                        var ackMid = parseInt(m.id || mid, 10) || 0;
                        ackAgentMessagesSeen(!isVisitorActivelyViewingChat(), ackMid || true);
                    }
                }
            } else {
                // Retransmit / duplicate frame — already painted; skip receipt HTTP
                // (ackVisitorMessagePainted still clears Node retransmit).
                advanceLastMsgId(mid);
            }
            return true;
        }

        // message_id only — must NOT claim success (that blocked emergency poll while WS up)
        var onlyId = parseInt(payload.message_id, 10) || 0;
        if (onlyId > 0) {
            if (document.querySelector('#lc-panel-messages [data-msg-id="' + onlyId + '"]')) {
                advanceLastMsgId(onlyId);
                return true;
            }
            return false;
        }
        return false;
    }

    function ackVisitorMessagePainted(messageId) {
        var mid = parseInt(messageId, 10) || 0;
        if (mid < 1) return;
        var viewing = isVisitorActivelyViewingChat() ? 1 : 0;
        try {
            if (realtimeClient && typeof realtimeClient.publishClientEvent === 'function') {
                realtimeClient.publishClientEvent('message.ack', {
                    message_id: mid,
                    conversation_id: parseInt(conversationId, 10) || 0,
                    viewing: viewing
                });
            }
        } catch (eAck) {}
        // One receipt hop per message id — retransmit frames must not spam visitor-ack.
        if (mid <= lastReceiptAckPaintMid) return;
        lastReceiptAckPaintMid = mid;
        try {
            // Pass mid so Node can emit message.receipts on staff:conv immediately (WS-only).
            ackAgentMessagesSeen(!viewing, mid);
        } catch (eRec) {}
    }
