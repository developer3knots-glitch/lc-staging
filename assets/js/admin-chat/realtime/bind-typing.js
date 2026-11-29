/**
 * admin-chat/48e-realtime-bind-typing.js — WS typing / reaction / receipts / notes
 */
    function bindAgentRtTyping(realtimeClient) {
        realtimeClient.on('typing', handleVisitorTypingPayload);
        // Backup path — some frames only surface on the generic event emitter
        realtimeClient.on('event', function (msg) {
            if (!msg || msg.event !== 'typing') return;
            handleVisitorTypingPayload(msg.data || {});
        });
        realtimeClient.on('message.reaction', function (payload) {
            var cid = parseInt(payload && payload.conversation_id, 10) || 0;
            var mid = parseInt(payload && payload.message_id, 10) || 0;
            if (!selectedId || cid !== selectedId || mid < 1 || !messagesEl) return;
            var node = messagesEl.querySelector('.lc-msg[data-id="' + mid + '"]');
            if (node) paintAgentReactions(node, payload.reactions || []);
        });
        realtimeClient.on('message.receipts', function (payload) {
            var cid = parseInt(payload && payload.conversation_id, 10) || 0;
            if (!selectedId || cid !== selectedId) return;
            if (payload && payload.for && payload.for !== 'agent') return;
            if (payload && payload.receipts && payload.receipts.length) {
                lastAgentReceipts = payload.receipts;
                applyReceipts(payload.receipts);
            }
        });
        realtimeClient.on('conversation.note', handleStaffNotePayload);
        realtimeClient.on('staff.note', handleStaffNotePayload);
        
    }
