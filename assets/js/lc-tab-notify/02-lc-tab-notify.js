/* assets/js/lc-tab-notify/02-lc-tab-notify.js — part 2 of lc-tab-notify.js */
    function refreshIcons() {
        var n = Math.max(1, effectiveCount());
        iconNormal = buildIcon(false, 0);
        iconAlert = buildIcon(true, n);
    }

    function setCount(n, opts) {
        opts = opts || {};
        n = Math.max(0, parseInt(n, 10) || 0);
        var prev = count;
        count = n;
        if (n > 0) {
            displayCount = n;
        }
        refreshIcons();

        if (!shouldBlink()) {
            stopBlink();
            render();
            return;
        }

        var shouldPulse = !!opts.pulse || (pollReady && n > prev);
        if (shouldPulse) {
            alertUntil = Date.now() + 45000;
        }

        startBlink(shouldPulse);
        render();
    }

    function pulse() {
        alertUntil = Date.now() + 45000;
        if (count <= 0) {
            displayCount = Math.max(1, displayCount);
        }
        startBlink(true);
        render();
        pollStats();
    }

    function pollStats() {
        var base = global.LC_BASE_URL;
        if (!base) {
            return;
        }
        fetch(base + '/api/dashboard-stats.php', { credentials: 'same-origin' })
            .then(function (r) { return r.json(); })
            .then(function (data) {
                if (!data || !data.success || !data.stats) {
                    return;
                }
                var s = data.stats;
                var total = (parseInt(s.unread, 10) || 0) + (parseInt(s.waiting, 10) || 0);
                setCount(total, { pulse: pollReady && total > lastPollCount });
                lastPollCount = total;
                pollReady = true;
            })
            .catch(function () { /* ignore */ });
    }

    function init(cfg) {
        cfg = cfg || {};
        if (cfg.label) {
            notifyLabel = cfg.label;
        }
        parseTitle();
        ensureFavicon();
        refreshIcons();
        if (iconNormal && faviconLink) {
            faviconLink.href = iconNormal;
        }

        document.addEventListener('visibilitychange', function () {
            if (shouldBlink()) {
                startBlink(true);
            }
        });

        // WS-only: one-shot hydrate. Live badge updates come from host pages via setCount/pulse.
        if (pollTimer) {
            clearInterval(pollTimer);
            pollTimer = null;
        }
        pollStats();
        document.addEventListener('visibilitychange', function () {
            if (document.visibilityState === 'visible') {
                pollStats();
            }
        });
    }

    global.LCTabNotify = {
        init: init,
        setCount: setCount,
        pulse: pulse
    };

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', function () { init(); });
    } else {
        init();
    }
})(typeof window !== 'undefined' ? window : this);
