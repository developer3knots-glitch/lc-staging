/* widget/src/screens/07-screens.js — part 7 of 04-screens.js */
    /** Chat panel open = can receive. Read only while this tab is in the foreground. */
    function isVisitorActivelyViewingChat() {
        if (!isChatPanelOpen() || chatClosed) return false;
        try {
            if (document.visibilityState === 'hidden') return false;
        } catch (eVis) {}
        return true;
    }

    function stopAckHeartbeat() {
        if (ackHeartbeatTimer) {
            clearInterval(ackHeartbeatTimer);
            ackHeartbeatTimer = null;
        }
    }

    function bindAckVisibility() {
        if (ackVisibilityBound) return;
        ackVisibilityBound = true;
        document.addEventListener('visibilitychange', function () {
            if (!conversationId || chatClosed) return;
            if (document.visibilityState === 'visible' && isOpen) {
                startAckHeartbeat();
                ackAgentMessagesSeen();
            } else if (document.visibilityState === 'hidden') {
                stopAckHeartbeat();
                if (conversationId && !chatClosed) {
                    ackAgentMessagesSeen(true);
                }
            }
        });
        // Clicking back to the visitor window should flush read ticks immediately
        window.addEventListener('focus', function () {
            if (!conversationId || chatClosed || !isOpen) return;
            ackAgentMessagesSeen();
        });
    }

    function startAckHeartbeat() {
        stopAckHeartbeat();
        bindAckVisibility();
        if (!conversationId || !isOpen || chatClosed) return;
        // Event-driven ack only (open / focus / visibility) — no interval poll
        ackAgentMessagesSeen(!isVisitorActivelyViewingChat());
    }

    /** Prefer WS client_event so Node can bridge to PHP without poll spam. */
    function publishVisitorReceiptAck(viewing, messageId) {
        if (!realtimeClient || typeof realtimeClient.publishClientEvent !== 'function') {
            return false;
        }
        if (!realtimeClient.isConnected || !realtimeClient.isConnected()) {
            return false;
        }
        try {
            var mid = parseInt(messageId, 10) || 0;
            var payload = {
                conversation_id: parseInt(conversationId, 10) || 0,
                visitor_uid: visitorUid || '',
                chat_token: chatToken || getStoredChatToken() || '',
                viewing: viewing ? 1 : 0
            };
            // message_id lets Node paint optimistic agent ticks immediately (WS-only).
            if (mid > 0) payload.message_id = mid;
            return !!realtimeClient.publishClientEvent('visitor.receipt_ack', payload);
        } catch (ePub) {
            return false;
        }
    }

    /**
     * Tell server visitor got / saw agent messages.
     * @param {boolean} [deliveredOnly] - true = double grey ticks only (not blue read)
     * @param {number|boolean} [forceOrMessageId] - true = bypass short dedupe; number = message id
     * WS-only while socket is live: Node bridges visitor.receipt_ack → PHP.
     * HTTP visitor-ack.php is fallback only when WS is down.
     */
    function ackAgentMessagesSeen(deliveredOnly, forceOrMessageId) {
        if (!conversationId || chatClosed) return;
        var viewing = 0;
        if (!deliveredOnly && isVisitorActivelyViewingChat()) {
            viewing = 1;
        } else if (!deliveredOnly && !isOpen) {
            viewing = 0;
        }
        var force = forceOrMessageId === true;
        var messageId = (typeof forceOrMessageId === 'number') ? forceOrMessageId
            : (parseInt(forceOrMessageId, 10) || 0);
        if (messageId > 0) force = true;
        var ackSig = String(conversationId) + ':' + viewing + ':' + (messageId || lastReceiptAckPaintMid || 0);
        var nowAck = Date.now();
        // Keep ack snappy for Sent→Seen; still coalesce identical bursts.
        // Never suppress a new message_id — that left agent ticks stuck on Sent.
        if (!force && window.__lcLastAckSig === ackSig && (nowAck - (window.__lcLastAckAt || 0)) < 400) {
            return;
        }
        // Prefer WS bridge (Node optimistic receipts + PHP when LC_VISITOR_ACK_URL is set).
        var viaWs = false;
        try { viaWs = publishVisitorReceiptAck(viewing, messageId); } catch (eWsAck) { viaWs = false; }
        if (viaWs && (LC_WS_ONLY || isVisitorWsLive())) {
            window.__lcLastAckSig = ackSig;
            window.__lcLastAckAt = nowAck;
            return;
        }
        if (ackReceiptInFlight) {
            ackReceiptQueued = true;
            ackReceiptQueuedDeliveredOnly = !!deliveredOnly || viewing !== 1;
            return;
        }
        if (ackReceiptTimer) clearTimeout(ackReceiptTimer);
        var viewingToSend = viewing;
        ackReceiptTimer = setTimeout(function () {
            ackReceiptTimer = null;
            if (!conversationId || chatClosed) return;
            // HTTP fallback only when WS bridge unavailable.
            if (publishVisitorReceiptAck(viewingToSend) && (LC_WS_ONLY || isVisitorWsLive())) {
                window.__lcLastAckSig = String(conversationId) + ':' + viewingToSend;
                window.__lcLastAckAt = Date.now();
                return;
            }
            if (ackReceiptInFlight) {
                ackReceiptQueued = true;
                ackReceiptQueuedDeliveredOnly = viewingToSend !== 1;
                return;
            }
            if (viewingToSend === 1 && !isVisitorActivelyViewingChat()) {
                viewingToSend = 0;
            }
            ackReceiptInFlight = true;
            ackReceiptQueued = false;
            window.__lcLastAckSig = String(conversationId) + ':' + viewingToSend;
            window.__lcLastAckAt = Date.now();
            fetch(siteUrl + '/api/visitor-ack.php', {
                method: 'POST',
                headers: Object.assign({ 'Content-Type': 'application/json' }, apiHeaders()),
                credentials: 'omit',
                body: JSON.stringify({
                    conversation_id: conversationId,
                    visitor_uid: visitorUid,
                    chat_token: chatToken || getStoredChatToken() || '',
                    viewing: viewingToSend
                })
            })
                .then(function (r) { return r.json(); })
                .then(function (data) {
                    if (data && data.success && data.receipts && data.receipts.length) {
                        applyReceipts(data.receipts);
                    }
                })
                .catch(function () {})
                .then(function () {
                    ackReceiptInFlight = false;
                    if (ackReceiptQueued) {
                        var againDeliveredOnly = !!ackReceiptQueuedDeliveredOnly;
                        ackReceiptQueued = false;
                        ackReceiptQueuedDeliveredOnly = false;
                        ackAgentMessagesSeen(againDeliveredOnly);
                    }
                });
        }, 120);
    }

    function applyRealtimeMessage(payload) {
        if (!payload) return false;
        var myCid = parseInt(conversationId, 10) || 0;
        var cid = parseInt(payload.conversation_id, 10) || 0;
        var payloadVisitor = payload && payload.visitor_uid
            ? String(payload.visitor_uid)
            : '';
        var myVisitor = visitorUid ? String(visitorUid) : '';
        var msgPeek = payload && payload.message;
        var isAgentPeek = !!(msgPeek && msgPeek.sender_type === 'agent');
        // Adopt conversation from live frame if widget lost it OR admin/thread
        // id drifted (resume/merge). Dropping here = silent miss while Node
        // still reports visitorDelivered>0.
        if (cid > 0 && cid !== myCid) {
            var sameVisitor = payloadVisitor !== '' && myVisitor !== '' && payloadVisitor === myVisitor;
            if (myCid < 1 || isAgentPeek || sameVisitor) {
                conversationId = cid;
                myCid = cid;
                try { persistConversationId(cid); } catch (eCid) {}
                try { ensureVisitorConvChannel(); } catch (eSub) {}
            } else {
                return false;
            }
        } else if (myCid < 1 && cid > 0) {
            conversationId = cid;
            myCid = cid;
            try { persistConversationId(cid); } catch (eCid2) {}
        }
        if (myCid < 1) return false;
