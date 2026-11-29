/**
 * admin-chat/48b-realtime-bind-lifecycle.js — WS connected / disconnected
 */
    function bindAgentRtLifecycle(realtimeClient) {
realtimeClient.on('connected', function () {
            resetPollTimers();
            // Re-join open conversation after reconnect
            if (selectedId) syncRealtimeConversationChannel(selectedId);
            // Only re-hydrate inbox after a long disconnect (not every reconnect blip).
            if (Date.now() - inboxLoadedAt > 30000) scheduleInboxRefresh(800, true);
        });
        realtimeClient.on('disconnected', function () {
            resetPollTimers();
            // Wait for WS reconnect — do not start agent-poll
        });

        
    }
