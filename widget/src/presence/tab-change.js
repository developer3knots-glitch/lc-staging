/* LC widget module: presence/tab-change.js — EVENT: Tab change
 * Switched to another browser tab or window.
 * Agent status: away / label "Tab"
 *
 * Works with panel open OR minimized (launcher-only) — tab hide still reports Tab.
 * Back on tab restores Active (panel open) or Minimized (launcher) via active.js.
 */
        function emitPresenceTabChange(forceSend) {
            // Never paint Tab after Left website — unload/close owns the stamp.
            if (siteLeaveSent) return;
            reportEngagementPresence(false, forceSend !== false, {
                chat_open: isChatPanelOpen() ? 1 : 0,
                page_visible: 0,
                window_focused: 0,
                force_status: 'away'
            });
        }

        // visibility hidden → Tab change; visible → handled in active.js (back on tab)
        document.addEventListener('visibilitychange', function () {
            if (document.visibilityState === 'visible') {
                emitPresenceBackOnTab();
                if (conversationId && !chatClosed) {
                    if (!blockHttpMessageSync()) scheduleCatchupSync();
                    if (!(realtimeClient && realtimeClient.isConnected && realtimeClient.isConnected())) {
                        loadRealtimeScript(function () { initVisitorRealtime(); });
                    }
                }
                return;
            }
            emitPresenceTabChange(true);
        });

        // Alt-tab / other window without visibilitychange (side-by-side)
        window.addEventListener('blur', function () {
            windowFocused = false;
            if (windowBlurTimer) clearTimeout(windowBlurTimer);
            windowBlurTimer = setTimeout(function () {
                windowBlurTimer = null;
                if (document.visibilityState === 'hidden') return;
                if (typeof document.hasFocus === 'function' && document.hasFocus()) return;
                emitPresenceTabChange(true);
            }, 180);
        });
