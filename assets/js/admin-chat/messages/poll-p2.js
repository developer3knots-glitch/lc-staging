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
     * Inbox HTTP is boot/tab/search/reconnect only — never from WS event handlers.
     * Returning / reopen / messages must upsert locally (zero delay, zero poll).
     */

    function scheduleInboxRefresh(delayMs, force) {
        // While WS is healthy, ignore deferred inbox HTTP entirely (no polling, no lag).
        if (typeof isRealtimeWsLive === 'function' && isRealtimeWsLive()) {
            if (!force) return;
            // force + WS live: only allow long-reconnect hydrate (caller checks age).
            if ((Date.now() - (inboxLoadedAt || 0)) < 25000) return;
        }
        if (inboxRefreshTimer) clearTimeout(inboxRefreshTimer);
        inboxRefreshTimer = setTimeout(function () {
            inboxRefreshTimer = null;
            loadConversations(!!force);
        }, typeof delayMs === 'number' ? delayMs : 2000);
    }
