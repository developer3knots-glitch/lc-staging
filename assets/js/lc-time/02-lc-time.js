/* assets/js/lc-time/02-lc-time.js — part 2 of lc-time.js */
    function ensureTick() {
        if (tickTimer !== null) {
            return;
        }
        // Refresh often enough that two open clients (admin + widget) don't
        // sit on neighboring minute labels for up to a full minute.
        tickTimer = setInterval(refreshAll, 15000);
        if (typeof document !== 'undefined' && document.addEventListener) {
            document.addEventListener('visibilitychange', function () {
                if (!document.hidden) {
                    refreshAll();
                }
            });
        }
    }

    function register(el) {
        if (!el || !el.getAttribute('data-timestamp')) {
            return;
        }
        registry.add(el);
        refreshElement(el);
        ensureTick();
    }

    function unregister(el) {
        registry.delete(el);
    }

    function scan(root) {
        var scope = root && root.querySelectorAll ? root : document;
        var nodes = scope.querySelectorAll ? scope.querySelectorAll('[data-timestamp]') : [];
        for (var i = 0; i < nodes.length; i++) {
            register(nodes[i]);
        }
    }

    function mount(el, timestamp, mode) {
        if (!el) {
            return;
        }
        var iso = toIso(timestamp);
        if (!iso) {
            return;
        }
        el.setAttribute('data-timestamp', iso);
        if (mode) {
            el.setAttribute('data-time-mode', mode);
        }
        register(el);
    }

    global.LCTime = {
        parseTimestamp: parseTimestamp,
        toIso: toIso,
        formatRelative: formatRelative,
        formatAbsolute: formatAbsolute,
        formatClock: formatClock,
        formatLocalTime: formatLocalTime,
        formatDateLabel: formatDateLabel,
        register: register,
        unregister: unregister,
        scan: scan,
        mount: mount,
        refreshAll: refreshAll
    };
})(typeof window !== 'undefined' ? window : this);
