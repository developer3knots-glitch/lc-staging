/**
 * chat/agent-reopen/01-unlock.js — Leave Thanks when agent reopens over WS
 *
 * Product: visitor Thanks stays until Resume / New chat OR agent rejoin/message.
 * No polling — unlock only from live WS frames AFTER the visitor close.
 */
    function isAgentReopenMessage(msg) {
        if (!msg) return false;
        if (msg.sender_type === 'agent') return true;
        if (typeof isAgentJoinMessage === 'function' && isAgentJoinMessage(msg)) return true;
        if (typeof isAgentRejoinMessage === 'function' && isAgentRejoinMessage(msg)) return true;
        var t = String(msg.message || '');
        return /reopened this chat/i.test(t) || /re-?joined the (?:chat|conversation)/i.test(t);
    }

    function agentPayloadMeansReopen(payload) {
        if (!payload) return false;
        // Bare status=active + agent_id is NOT reopen — that races visitor close
        // (assignee still set while Thanks is showing) and steals the ended screen.
        var by = String(payload.reopened_by || '').toLowerCase();
        if (by === 'agent' || by === 'assign') return true;
        if (payload.proactive) return true;
        return isAgentReopenMessage(payload.message);
    }

    function agentReopenFrameIsFresh(data) {
        var mid = parseInt(data && (data.message_id || (data.message && data.message.id)), 10) || 0;
        // Replay / older join must not leave Thanks.
        if (mid > 0 && mid <= (ignoreClosedBelowMsgId || 0)) return false;
        // Status-only during visitor-close grace → keep Thanks.
        if (mid < 1 && Date.now() < (visitorCloseGraceUntil || 0)) return false;
        return true;
    }

    /** Unlock Thanks for agent reopen; returns true if unlocked (or already open). */
    function unlockThanksForAgentReopen(data, opts) {
        opts = opts || {};
        if (!isVisitorEndedScreen()) return true;
        if (typeof isFreshNewChatSession === 'function' && isFreshNewChatSession()) {
            return false;
        }
        if (!agentReopenFrameIsFresh(data)) return false;
        markChatContinuedFromClosed(data || { status: 'active' }, {
            fromAgentReopen: true,
            fromVisitorAction: false
        });
        try {
            ensureChatMaximized({ silenceFlow: true, focusComposeOnOpen: !!opts.focusCompose });
        } catch (eMax) {}
        return !isVisitorEndedScreen();
    }
