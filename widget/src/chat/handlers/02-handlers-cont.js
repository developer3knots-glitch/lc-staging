            var agentReopened = typeof agentPayloadMeansReopen === 'function'
                ? agentPayloadMeansReopen(payload)
                : (payload.reopened_by === 'agent' || payload.reopened_by === 'assign' || !!payload.proactive);
            // Thanks until Resume/New chat — OR agent reopen/rejoin over WS.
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

