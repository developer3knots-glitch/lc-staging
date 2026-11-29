            var agentReopened = payload.reopened_by === 'agent' || payload.reopened_by === 'assign' || !!payload.proactive;
            // Visitor close stays on Thanks until they press Resume or Start a new chat.
            if (visitorSelfEnded && !visitorReopened) {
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

