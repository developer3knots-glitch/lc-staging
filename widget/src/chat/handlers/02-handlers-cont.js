            var agentReopened = typeof agentPayloadMeansReopen === 'function'
                ? agentPayloadMeansReopen(payload)
                : (payload.reopened_by === 'agent' || payload.reopened_by === 'assign' || !!payload.proactive);
            if (agentReopened && typeof agentReopenFrameIsFresh === 'function'
                && !agentReopenFrameIsFresh(payload)) {
                agentReopened = false;
            }
            // Thanks until Resume/New chat — OR fresh explicit agent reopen over WS.
            if (visitorSelfEnded && !visitorReopened && !agentReopened) {
                showEndedState('visitor');
                return;
            }
            if (chatClosed) {
                markChatContinuedFromClosed({
                    status: payload.status,
                    agent: payload.agent,
                    message_id: payload.message_id || (payload.message && payload.message.id) || 0
                }, {
                    fromVisitorAction: visitorReopened,
                    fromAgentReopen: agentReopened
                });
            } else if (payload.status === 'waiting') {

