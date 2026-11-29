/**
 * admin-chat/48h-realtime-bind-all.js — wire all agent WS binders
 */
    function bindAgentRealtimeHandlers(realtimeClient) {
        bindAgentRtLifecycle(realtimeClient);
        bindAgentRtMessages(realtimeClient);
        bindAgentRtInbox(realtimeClient);
        bindAgentRtTyping(realtimeClient);
        bindAgentRtPresence(realtimeClient);
        bindAgentRtConversation(realtimeClient);
    }
