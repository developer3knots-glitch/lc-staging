/**
 * chat/new-chat/01-guards.js — Fresh new-chat session gates (WS legacy block)
 */
    function isFreshNewChatSession() {
        return !!forceNewChat && (parseInt(conversationId, 10) || 0) < 1;
    }

    /** Block old ticket close / history while visitor is on a fresh composer. */
    function shouldBlockLegacyChatFrame(payload) {
        if (!forceNewChat) return false;
        if (isFreshNewChatSession()) return true;
        var myCid = parseInt(conversationId, 10) || 0;
        var payloadCid = parseInt(payload && payload.conversation_id, 10) || 0;
        // Any frame for a different cid is prior-ticket noise during force-new.
        if (myCid > 0 && payloadCid > 0 && payloadCid !== myCid) return true;
        var msg = payload && payload.message;
        var text = String((msg && msg.message) || (payload && payload.message) || '');
        if (msg && msg.sender_type === 'system' && typeof isTranscriptCloseSystemMessage === 'function'
            && isTranscriptCloseSystemMessage(text)) {
            // Never paint prior-ticket close onto a force-new session.
            if (myCid < 1 || (payloadCid > 0 && payloadCid !== myCid)) return true;
        }
        if (payload && String(payload.status || '') === 'closed') {
            if (myCid < 1 || (payloadCid > 0 && payloadCid !== myCid)) return true;
        }
        return false;
    }

    function shouldBlockLegacyHistoryLoad() {
        return !!forceNewChat && (
            isFreshNewChatSession()
            || !!(typeof pendingHistoryWipe !== 'undefined' && pendingHistoryWipe)
        );
    }
