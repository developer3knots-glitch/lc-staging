/**
 * admin-chat/39-poll-messages-p2.js — Poll / history messages (part 2)
 */
    var agentSendInFlight = 0;
    var inboxRefreshTimer = null;
    var inboxLoadInFlight = false;
    var inboxLoadQueued = false;
    var inboxLoadQueuedForce = false;
    var inboxLoadLastAt = 0;
    var INBOX_LOAD_MIN_MS = 2500;

    /**
     * Inbox HTTP is a rare fallback — while WS is live, local patches own the list.
     * Pass force=true only for: missing row, transfer/takeover, tab/search, long reconnect.
     */

    function scheduleInboxRefresh(delayMs, force) {
        if (!force && typeof isRealtimeWsLive === 'function' && isRealtimeWsLive()) {
            return;
        }
        if (inboxRefreshTimer) clearTimeout(inboxRefreshTimer);
        inboxRefreshTimer = setTimeout(function () {
            inboxRefreshTimer = null;
            loadConversations(!!force);
        }, typeof delayMs === 'number' ? delayMs : 2000);
    }
