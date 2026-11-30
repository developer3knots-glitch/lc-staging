/* widget/src/presence/core/01-core.js — part 1 of core.js */
/* LC widget module: presence/core.js — shared page tracker + presence transport
 *
 * Sibling events in this folder:
 *   active.js | tab-change.js | tab-closed.js | site-left.js
 *   wire.js (boot) | minimized.js (complete minimize UI + presence)
 *   boot-ui.js
 */
        var lastSentUrl = '';
        var currentEnteredAt = Date.now();
        var leaveSentForUrl = '';
        siteLeaveSent = false;
        var sameSiteLeaveHandled = false;
        var externalLeavePending = false;
        var presenceTimer = null;
        var lastPresenceKey = '';
        var pendingPresenceFields = null;
        var presenceFlushTimer = null;
        var windowFocused = typeof document.hasFocus === 'function' ? document.hasFocus() : true;
        var windowBlurTimer = null;
        var lastReportedStatus = '';
        var presenceRetryAttempt = 0;

        clearPendingPresence = function () {
            pendingPresenceFields = null;
            presenceRetryAttempt = 0;
            if (presenceFlushTimer) {
                clearTimeout(presenceFlushTimer);
                presenceFlushTimer = null;
            }
        };

        function engagementFields() {
            return {
                chat_open: isChatPanelOpen() ? 1 : 0,
                page_visible: (typeof document !== 'undefined' && document.visibilityState === 'hidden') ? 0 : 1,
                window_focused: windowFocused ? 1 : 0
            };
        }

        function buildPayload(extra) {
            var engagement = engagementFields();
            var data = {
                visitor_uid: visitorUid,
                brand_key: brandKey,
                page_url: window.location.href,
                page_title: document.title || '',
                referrer: document.referrer || '',
                website_url: '',
                public_ipv4: publicIpv4,
                client_ts: Date.now(),
                chat_open: engagement.chat_open,
                page_visible: engagement.page_visible
            };
            if (extra) {
                for (var key in extra) {
                    if (Object.prototype.hasOwnProperty.call(extra, key)) {
                        data[key] = extra[key];
                    }
                }
            }
            return data;
        }

        function postPageEvent(extra, useBeacon) {
            var endpoint = siteUrl + '/api/visitor-pageview.php';
            var body = JSON.stringify(buildPayload(extra));
            if (useBeacon) {
                try {
                    fetch(endpoint, {
                        method: 'POST',
                        headers: apiHeaders({ 'Content-Type': 'application/json' }),
                        body: body,
                        keepalive: true
                    }).catch(function () {});
                } catch (err) {}
                if (navigator.sendBeacon) {
                    try {
                        navigator.sendBeacon(endpoint, new Blob([body], { type: 'text/plain' }));
                    } catch (err2) {}
                }
                return;
            }
            fetch(endpoint, {
                method: 'POST',
                headers: apiHeaders({ 'Content-Type': 'application/json' }),
                body: body,
                keepalive: true
            }).then(function (r) { return r.json(); }).then(function (data) {
                if (data && data.success) {
                    var prevUid = visitorUid;
                    applyVisitorIdentityFromResponse(data);
                    if (data.visitor_uid_rotated || (data.visitor_uid && data.visitor_uid !== prevUid)) {
                        entryRouted = false;
                        beginNewConversationFlow();
                    }
                }
            }).catch(function () {});
        }

        function pageStaySeconds() {
            return Math.max(1, Math.round((Date.now() - currentEnteredAt) / 1000));
        }

        function sendLeave(url, useBeacon) {
            if (!url || leaveSentForUrl === url) return;
            leaveSentForUrl = url;
            postPageEvent({
                event: 'leave',
                page_url: url,
                duration_seconds: pageStaySeconds()
            }, useBeacon);
        }

        function sendStay(useBeacon) {
            if (siteLeaveSent) return;
            var url = lastSentUrl || window.location.href;
            if (!url) return;
            postPageEvent({
                event: 'ping',
                page_url: url,
                duration_seconds: pageStaySeconds()
            }, !!useBeacon);
        }

        /** Same-site hop: page leave ping only — never Left website. */
        function handleSameSitePageLeave() {
            if (sameSiteLeaveHandled) return;
            sameSiteLeaveHandled = true;
            var navUrl = lastSentUrl || window.location.href;
            if (navUrl && leaveSentForUrl !== navUrl) {
                leaveSentForUrl = navUrl;
                postPageEvent({
                    event: 'leave',
                    page_url: navUrl,
                    duration_seconds: pageStaySeconds()
                }, true);
            }
        }

        function recordView() {
            var url = window.location.href;
            if (url === lastSentUrl) return;

            if (lastSentUrl) {
                sendLeave(lastSentUrl, true);
            }

            lastSentUrl = url;
            leaveSentForUrl = '';
            siteLeaveSent = false;
            externalLeavePending = false;
            currentEnteredAt = Date.now();
            postPageEvent({ event: 'view' }, false);
        }

        function hookHistory() {
            var pushState = history.pushState;
            var replaceState = history.replaceState;
            history.pushState = function () {
                pushState.apply(history, arguments);
                recordView();
            };
            history.replaceState = function () {
                replaceState.apply(history, arguments);
                recordView();
            };
            window.addEventListener('popstate', recordView);
        }

        function nextPresenceTs() {
            return Date.now();
        }

        /**
         * Map fields → one of: active | minimized | away | left.
         * Tab hide wins over Minimized (launcher + background tab → Tab), same as PHP.
         */
        function localPresencePayload(fields, ts) {
            fields = fields || engagementFields();
            var tabHidden = !fields.page_visible;
            var force = String(fields.force_status || '').toLowerCase();
            var leftReason = String(fields.left_reason || '').toLowerCase();
            var status = 'active';
            var label = 'Active';
