/**
 * assets/js/admin-core/06-admin-core.js — split from admin-core.js
 */
        function initRealtime() {
            var cfg = window.LC_REALTIME || {};
            // Chats page owns the live socket. This poll still catches a missed land or leave.
            if (window.LC_CHAT_PAGE) {
                startPollFallback(POLL_MS);
                return;
            }
            if (cfg.mode !== 'ws' || !cfg.wsUrl || !window.LCRealtime) {
                startPollFallback(POLL_MS);
                return;
            }
            fetch(base + '/api/realtime-token.php', { credentials: 'same-origin' })
                .then(function (r) { return r.json(); })
                .then(function (data) {
                    if (!data || !data.success || !data.token) {
                        startPollFallback(POLL_MS);
                        return;
                    }
                    if (data.realtime) window.LC_REALTIME = data.realtime;
                    cfg = window.LC_REALTIME || cfg;
                    if (landRt && landRt.disconnect) {
                        try { landRt.disconnect(); } catch (eD) {}
                    }
                    landRt = window.LCRealtime.create({
                        mode: 'ws',
                        wsUrl: cfg.wsUrl,
                        token: data.token,
                        fallbackPoll: function () { /* unused — land push uses WS only while connected */ }
                    });
                    landRt.on('traffic.changed', function (payload) {
                        handleTrafficEvent(payload || {});
                    });
                    landRt.on('chat.transferred', function (payload) {
                        notifyChatTransfer(payload || {});
                    });
                    landRt.on('message.new', function (payload) {
                        notifyVisitorMessage(payload || {});
                    });
                    landRt.on('conversation.updated', function (payload) {
                        notifyConversationUpdate(payload || {});
                    });
                    landRt.on('disconnected', function () {
                        stopPollFallback();
                        startPollFallback(POLL_MS);
                    });
                    landRt.on('connected', function () {
                        // Pure WS while connected — no agent-traffic HTTP poll.
                        stopPollFallback();
                        // Seed known set once so a later disconnect→poll doesn't spam everyone already on site
                        if (knownOnSite === null) {
                            seedKnownOnSite();
                        }
                    });
                    landRt.connect();
                })
                .catch(function () {
                    startPollFallback(POLL_MS);
                });
        }

        function stopPollFallback() {
            if (pollTimer) {
                clearInterval(pollTimer);
                pollTimer = null;
            }
        }

        function startPollFallback(ms) {
            // WS-only: never poll agent-traffic for land/leave detection.
            stopPollFallback();
            if (knownOnSite === null) {
                seedKnownOnSite(); // one-shot seed only
            }
        }

        function seedKnownOnSite() {
            fetch(base + '/api/agent-traffic.php?tab=all', { credentials: 'same-origin' })
                .then(function (r) { return r.json(); })
                .then(function (data) {
                    if (!data || !data.success || knownOnSite !== null) return;
                    var onSite = {};
                    (data.visitors || []).forEach(function (v) {
                        var status = String(v.status || '').toLowerCase();
                        if (status === 'left') return;
                        var id = String(v.visitor_id || v.visitor_uid || '');
                        if (id) onSite[id] = v;
                    });
                    knownOnSite = onSite;
                })
                .catch(function () {
                    if (knownOnSite === null) knownOnSite = {};
                });
        }

        function pollOnSiteLand() {
            fetch(base + '/api/agent-traffic.php?tab=all', { credentials: 'same-origin' })
                .then(function (r) { return r.json(); })
                .then(function (data) {
                    if (!data || !data.success) return;
                    var list = data.visitors || [];
                    var onSite = {};
                    list.forEach(function (v) {
                        var status = String(v.status || '').toLowerCase();
                        if (status === 'left') return;
                        var id = String(v.visitor_id || v.visitor_uid || '');
                        if (!id) return;
                        onSite[id] = v;
                    });
                    if (knownOnSite === null) {
                        knownOnSite = onSite;
                        return;
                    }
                    Object.keys(knownOnSite).forEach(function (id) {
                        if (!onSite[id]) {
                            var prev = knownOnSite[id] || {};
                            notifyLeft({
                                visitor_id: prev.visitor_id || id,
                                visitor_uid: prev.visitor_uid || '',
                                name: prev.name,
                                ip: prev.ip,
                                page_path: prev.page_path || prev.page_url || ''
                            });
                        }
                    });
                    Object.keys(onSite).forEach(function (id) {
                        if (!knownOnSite[id]) {
                            var v = onSite[id];
                            notifyLand({
                                presence: 'browsing',
                                notify: true,
                                visitor_id: v.visitor_id,
                                visitor_uid: v.visitor_uid,
                                name: v.name,
                                ip: v.ip,
                                page_path: v.page_path || v.page_url,
                                returning: !!v.returning
                            }, 'poll');
                        }
                    });
                    knownOnSite = onSite;
                })
                .catch(function () { /* ignore */ });
        }

        loadSeenMap();
        registerNotifySW();
        subscribeWebPush();
        if (!bannerDismissed() && permissionState() !== 'granted') {
            showPermissionBanner();
        }

        document.addEventListener('click', function () {
            if (window.LCNotifySound && window.LCNotifySound.unlock) {
                window.LCNotifySound.unlock();
            }
        }, { once: true });

        // Re-show sticky alert opportunity when tab becomes visible again
        document.addEventListener('visibilitychange', function () {
            if (!document.hidden && permissionState() === 'granted') {
                hidePermissionBanner();
            }
        });

        initRealtime();
    })();
})();

/* Sidebar icon rail: fixed tooltips (not clipped by overflow) */
(function () {

    function ready(fn) {
        if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fn);
        else fn();
    }

    ready(function () {
        var sidebar = document.getElementById('lc-sidebar');
        if (!sidebar || !sidebar.classList.contains('lc-sidebar-rail')) return;

        var tip = document.getElementById('lc-sidebar-float-tip');
        if (!tip) {
            tip = document.createElement('div');
            tip.id = 'lc-sidebar-float-tip';
            tip.setAttribute('role', 'tooltip');
            document.body.appendChild(tip);
        }

        function isMobile() {
            return window.matchMedia && window.matchMedia('(max-width: 900px)').matches;
        }

        function hide() {
            tip.classList.remove('is-on');
            tip.textContent = '';
        }
