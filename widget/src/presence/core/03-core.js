/* widget/src/presence/core/03-core.js — part 3 of core.js */
        /** Shared Left website ship (used by tab-closed + site-left). */
        function emitPresenceLeft(reason, opts) {
            opts = opts || {};
            if (siteLeaveSent && !opts.resend) return;
            var alreadySent = siteLeaveSent;
            siteLeaveSent = true;
            var url = lastSentUrl || window.location.href;
            reportEngagementPresence(true, true, {
                chat_open: 0,
                page_visible: 0,
                window_focused: 0,
                left_site: 1,
                left_reason: reason || 'left',
                force_status: 'left'
            });
            if (!alreadySent) {
                postPageEvent({
                    event: 'unload',
                    page_url: url,
                    duration_seconds: pageStaySeconds(),
                    left_reason: reason || 'left'
                }, true);
            }
        }
