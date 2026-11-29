/* widget/src/screens/05-screens.js — part 5 of 04-screens.js */
    var catchupSyncTimer = null;
    var catchupInFlight = false;
    var catchupDirty = false;
    var safetySyncTimer = null;
    var liveSyncTimer = null;
    var wsCatchupTimer = null;

    /** HTTP catch-up — blocked entirely while WS is up (WS-only test). */
    function forceMessageCatchup() {
        if (!conversationId) return;
        if (blockHttpMessageSync()) return;
        if (isVisitorWsLive() && isVisitorWsDeliveryProven() && !window.__lcForcePollOnce) return;
        catchupDirty = true;
        if (catchupSyncTimer) clearTimeout(catchupSyncTimer);
        catchupSyncTimer = setTimeout(function () {
            catchupSyncTimer = null;
            runCatchupSync(false);
        }, 40);
    }

    function scheduleCatchupSync() {
        if (blockHttpMessageSync()) return;
        if (isVisitorWsLive() && isVisitorWsDeliveryProven()) return;
        if (!conversationId) return;
        catchupDirty = true;
        if (catchupSyncTimer) clearTimeout(catchupSyncTimer);
        catchupSyncTimer = setTimeout(function () {
            catchupSyncTimer = null;
            runCatchupSync(false);
        }, 50);
    }

    function runCatchupSync() {
        if (blockHttpMessageSync()) return;
        if (isVisitorWsLive() && isVisitorWsDeliveryProven()) return;
        if (!conversationId) return;
        if (catchupInFlight) {
            catchupDirty = true;
            return;
        }
        catchupDirty = false;
        catchupInFlight = true;
        syncCursorFromDom();
        pollMessages(false, function () {
            catchupInFlight = false;
            var domMax = maxDomMessageId();
            if (domMax > 0 && lastMsgId > domMax + 2) {
                syncCursorFromDom();
            }
            if (catchupDirty) {
                runCatchupSync();
            }
        });
    }

    /** WS-only: no HTTP message poll loops. Live path = message.new + WS replay. */
    function startLiveMessageSync() {
        stopLiveMessageSync();
        stopWsSafetyCatchup();
        stopSafetySync();
        stopVisitorLongPoll();
        if (!conversationId) return;
        ensureVisitorConvChannel();
        // Never start visitor-poll intervals/catch-up HTTP. Empty panel may still
        // one-shot seed via pollMessages(true) from the open-chat path only.
        startWsSafetyCatchup();
        if (LC_WS_ONLY) return;
        if (isVisitorWsLive()) return;
        if (messagesNeedHistoryReload()) {
            lastMsgId = 0;
            pollMessages(true);
        } else {
            scheduleCatchupSync();
        }
    }

    function stopLiveMessageSync() {
        if (liveSyncTimer) {
            clearInterval(liveSyncTimer);
            liveSyncTimer = null;
        }
    }

    /**
     * While chat WS is up: ZERO visitor-poll / long-poll.
     * Only keep channel subscriptions warm + ping for ACK/retransmit.
     */
    function startWsSafetyCatchup() {
        stopWsSafetyCatchup();
        if (!conversationId) return;
        stopVisitorLongPoll();
        ensureVisitorConvChannel();
        if (window.__lcWsCatchupVisHandler) {
            document.removeEventListener('visibilitychange', window.__lcWsCatchupVisHandler);
            window.__lcWsCatchupVisHandler = null;
        }
        wsCatchupTimer = setInterval(function () {
            if (!conversationId) {
                stopWsSafetyCatchup();
                return;
            }
            if (!isVisitorWsLive()) {
                stopWsSafetyCatchup();
                startLiveMessageSync();
                return;
            }
            ensureVisitorConvChannel();
            try {
                if (realtimeClient && typeof realtimeClient.ping === 'function') {
                    realtimeClient.ping();
                }
            } catch (ePing) {}
        }, 15000);
    }

    /** Extra catch-up only while WS is down — one-shot, no interval. */
    function startSafetySyncWhileDisconnected() {
        stopSafetySync();
        if (!conversationId || chatClosed) return;
        if (realtimeClient && realtimeClient.isConnected && realtimeClient.isConnected()) {
            return;
        }
        scheduleCatchupSync();
    }

    function stopWsSafetyCatchup() {
        if (wsCatchupTimer) {
            clearInterval(wsCatchupTimer);
            wsCatchupTimer = null;
        }
        if (window.__lcWsCatchupVisHandler) {
            document.removeEventListener('visibilitychange', window.__lcWsCatchupVisHandler);
            window.__lcWsCatchupVisHandler = null;
        }
    }

    function stopSafetySync() {
        if (safetySyncTimer) {
            clearInterval(safetySyncTimer);
            safetySyncTimer = null;
        }
    }

    /**
     * SSE disabled on this stack — Chrome hits net::ERR_HTTP2_PROTOCOL_ERROR on
     * /lc-realtime/sse (HTTP/2 forbids Connection headers; nginx upgrade location
     * also breaks EventSource). WebSocket is the only live pipe.
     */

    function stopVisitorLongPoll() {
        visitorWaitActive = false;
        visitorWaitGen += 1;
        if (visitorWaitRetryTimer) {
            clearTimeout(visitorWaitRetryTimer);
            visitorWaitRetryTimer = null;
        }
        if (visitorWaitAbort) {
            try { visitorWaitAbort.abort(); } catch (eA) {}
            visitorWaitAbort = null;
        }
    }

    function scheduleVisitorLongPoll(delayMs) {
        if (visitorWaitRetryTimer) clearTimeout(visitorWaitRetryTimer);
        // Allow startVisitorLongPoll to re-arm after a completed wait cycle
        visitorWaitActive = false;
        visitorWaitRetryTimer = setTimeout(function () {
            visitorWaitRetryTimer = null;
            startVisitorLongPoll();
        }, Math.max(50, delayMs || 400));
    }
