/**
 * assets/js/admin-core/02-admin-core.js — split from admin-core.js
 */

    if (toggle && app) {
        toggle.addEventListener('click', function () {
            app.classList.toggle('lc-sidebar-open');
        });
    }
    if (backdrop) backdrop.addEventListener('click', closeSidebar);
    document.querySelectorAll('.lc-nav-link').forEach(function (link) {
        link.addEventListener('click', closeSidebar);
    });

    if (window.LCTime) {
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', function () {
                window.LCTime.scan(document);
            });
        } else {
            window.LCTime.scan(document);
        }
    }

    /* ── Visitor land push (any admin page) ──
       Desktop/browser notification + toast + sound.
       Agent Online / Away / Offline status does NOT matter — only browser permission.
       Chat start NOT required.
       Reliability: WebSocket only while connected. Poll ONLY if WS is down. */
    (function initVisitorLandPush() {
        var base = window.LC_BASE_URL || '';
        var notifyBase = 'https://livechat.360cloud.site';
        var seenAt = {};
        var knownOnSite = null;
        var landRt = null;
        var pollTimer = null;
        var swReg = null;
        var DEDUPE_MS = 45000;
        var POLL_MS = 4000;
        var trafficUrl = notifyBase + '/admin/traffic.php';
        // sessionStorage is per-tab — 4 admin tabs = 4 notifications. localStorage is shared.
        var TAB_ID = '';
        try {
            TAB_ID = sessionStorage.getItem('lc_notify_tab_id') || '';
            if (!TAB_ID) {
                TAB_ID = String(Date.now()) + '-' + Math.random().toString(36).slice(2, 10);
                sessionStorage.setItem('lc_notify_tab_id', TAB_ID);
            }
        } catch (eTab) {
            TAB_ID = String(Date.now()) + '-x';
        }
        var notifyBus = null;
        try {
            if (typeof BroadcastChannel !== 'undefined') {
                notifyBus = new BroadcastChannel('lc-admin-notify');
                notifyBus.onmessage = function (ev) {
                    var msg = ev && ev.data;
                    if (!msg || msg.type !== 'claimed' || !msg.id) return;
                    var at = parseInt(msg.at, 10) || Date.now();
                    seenAt[String(msg.id)] = at;
                    saveSeenMap();
                };
            }
        } catch (eBus) {
            notifyBus = null;
        }

        function esc(s) {
            return String(s == null ? '' : s)
                .replace(/&/g, '&amp;')
                .replace(/</g, '&lt;')
                .replace(/>/g, '&gt;')
                .replace(/"/g, '&quot;');
        }

        function seenStoreKey() {
            var agentId = parseInt(window.LC_AGENT_ID, 10) || 0;
            return 'lc_land_seen_v2:' + agentId;
        }

        function loadSeenMap() {
            try {
                var raw = localStorage.getItem(seenStoreKey());
                if (!raw) {
                    // One-time migrate from old per-tab session map
                    raw = sessionStorage.getItem('lc_land_seen_v1');
                }
                if (!raw) return;
                var parsed = JSON.parse(raw);
                if (parsed && typeof parsed === 'object') seenAt = parsed;
            } catch (e) { /* ignore */ }
        }

        function saveSeenMap() {
            try {
                var now = Date.now();
                var trimmed = {};
                Object.keys(seenAt).forEach(function (k) {
                    if (k.slice(-4) === '#tab') {
                        var base = k.slice(0, -4);
                        if (trimmed[base]) trimmed[k] = seenAt[k];
                        return;
                    }
                    var at = parseInt(seenAt[k], 10) || 0;
                    if (at && (now - at) < 3600000) trimmed[k] = at;
                });
                seenAt = trimmed;
                localStorage.setItem(seenStoreKey(), JSON.stringify(seenAt));
            } catch (e) { /* ignore */ }
        }

        /**
         * Cross-tab claim: only ONE admin tab may fire sound/desktop push for this key.
         * Uses localStorage (shared across tabs). sessionStorage was per-tab → 4 sounds.
         * @return {boolean}
         */

        function canNotifyVisitor(id) {
            id = String(id || '');
            if (!id) return false;
            var now = Date.now();
            var tabKey = id + '#tab';
            loadSeenMap();
            var prevAt = parseInt(seenAt[id], 10) || 0;
            if (prevAt && (now - prevAt) < DEDUPE_MS) {
                return false;
            }
            seenAt[id] = now;
            seenAt[tabKey] = TAB_ID;
            try {
                localStorage.setItem(seenStoreKey(), JSON.stringify(seenAt));
                var winner = JSON.parse(localStorage.getItem(seenStoreKey()) || '{}');
                // Last writer of #tab wins — other tabs skip sound/push
                if (String(winner[tabKey] || '') !== TAB_ID) {
                    seenAt = winner;
                    return false;
                }
                seenAt = winner;
            } catch (eSet) {
                saveSeenMap();
            }
            try {
                if (notifyBus) {
                    notifyBus.postMessage({ type: 'claimed', id: id, at: now, tab: TAB_ID });
                }
            } catch (ePost) { /* ignore */ }
            return true;
        }

        // Shared helper for chats page (playNotifyEvent) and other modules
        window.LCNotifyClaim = function (dedupeKey, ttlMs) {
            var prevTtl = DEDUPE_MS;
            if (ttlMs > 0) DEDUPE_MS = Math.max(500, parseInt(ttlMs, 10) || prevTtl);
            var ok = canNotifyVisitor(dedupeKey);
            DEDUPE_MS = prevTtl;
            return ok;
        };

        function markKnown(id, row) {
            id = String(id || '');
            if (!id || !knownOnSite) return;
            knownOnSite[id] = row || true;
        }

        function unmarkKnown(id) {
            id = String(id || '');
            if (!id || !knownOnSite) return;
            delete knownOnSite[id];
        }

        function permissionState() {
            if (!window.Notification) return 'unsupported';
            return Notification.permission || 'default';
        }

        function hidePermissionBanner() {
            var el = document.getElementById('lc-notify-perm-banner');
            if (el) el.remove();
        }

        function loginGen() {
            return String(window.LC_LOGIN_GEN || '');
        }

        function bannerDismissed() {
            var gen = loginGen();
            if (!gen) return false;
            try {
                return localStorage.getItem('lc_notify_banner_for') === gen;
            } catch (e) {
                return false;
            }
        }
