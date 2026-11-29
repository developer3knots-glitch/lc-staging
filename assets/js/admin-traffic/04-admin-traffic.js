/**
 * assets/js/admin-traffic/04-admin-traffic.js — split from admin-traffic.js
 */
    function tickVisitTimers() {
        if (bodyEl) {
            bodyEl.querySelectorAll('.lc-traffic-time[data-visitor-id]').forEach(function (el) {
                var row = findVisitor(parseInt(el.getAttribute('data-visitor-id'), 10) || 0);
                if (!row) return;
                el.textContent = formatSiteTime(rowTimeSeconds(row));
            });
        }
        if (openMetaId) {
            var open = findVisitor(openMetaId);
            var meta = document.getElementById('lc-traffic-meta-time');
            if (open && meta) meta.textContent = formatSiteTime(rowTimeSeconds(open));
        }
    }

    function setVisitors(visitors, keepPage) {
        allVisitors = visitors || [];
        allVisitors.forEach(stampVisitTimer);
        if (!keepPage || resetPageOnNextLoad) {
            currentPage = 1;
        }
        resetPageOnNextLoad = false;
        paintPage();
    }

    function setCounts(counts) {
        counts = counts || {};
        root.querySelectorAll('[data-count]').forEach(function (el) {
            var key = el.getAttribute('data-count');
            el.textContent = String(counts[key] != null ? counts[key] : 0);
        });
    }

    function setTab(tab) {
        activeTab = tab || 'all';
        tabs.forEach(function (btn) {
            var on = btn.getAttribute('data-traffic-tab') === activeTab;
            btn.classList.toggle('is-active', on);
            btn.setAttribute('aria-selected', on ? 'true' : 'false');
        });
    }

    function buildUrl() {
        var url = base + '/api/agent-traffic.php?tab=' + encodeURIComponent(activeTab);
        if (searchQ) url += '&q=' + encodeURIComponent(searchQ);
        if (brandSelect && brandSelect.value && brandSelect.value !== '0') {
            url += '&brand=' + encodeURIComponent(brandSelect.value);
        }
        if (countrySelect && countrySelect.value) {
            url += '&country=' + encodeURIComponent(countrySelect.value);
        }
        return url;
    }

    function load(options) {
        options = options || {};
        if (options.resetPage) resetPageOnNextLoad = true;
        if (loading) {
            pendingLoad = true;
            return;
        }
        loading = true;
        if (refreshBtn) refreshBtn.classList.add('is-spinning');
        fetch(buildUrl(), { credentials: 'same-origin' })
            .then(function (r) { return r.json(); })
            .then(function (data) {
                if (!data || !data.success) throw new Error((data && data.error) || 'Failed');
                var visitors = data.visitors || [];
                var counts = data.counts || {};
                if (activeTab === 'all') {
                    visitors = mergeAllWithDeparted(visitors);
                    counts = Object.assign({}, counts, { all: visitors.length });
                }
                setCounts(counts);
                setVisitors(visitors, !resetPageOnNextLoad);
            })
            .catch(function () {
                if (bodyEl && !bodyEl.querySelector('tr[data-status]')) {
                    bodyEl.innerHTML = '<tr><td colspan="9">Could not load traffic. Retrying…</td></tr>';
                }
            })
            .finally(function () {
                loading = false;
                if (refreshBtn) refreshBtn.classList.remove('is-spinning');
                if (pendingLoad) {
                    pendingLoad = false;
                    load();
                }
            });
    }

    function loadSoon() {
        if (loadDebounce) clearTimeout(loadDebounce);
        loadDebounce = setTimeout(function () {
            loadDebounce = null;
            load();
        }, 80);
    }

    function stopSchedule() {
        if (timer) {
            clearInterval(timer);
            timer = null;
        }
    }

    function schedule() {
        // WS-only: never start an HTTP poll interval for traffic.
        stopSchedule();
    }

    function initTrafficRealtime() {
        var cfg = window.LC_REALTIME || {};
        stopSchedule();
        if (cfg.mode !== 'ws' || !cfg.wsUrl || !window.LCRealtime) {
            load(); // one-shot hydrate only
            return;
        }
        fetch(base + '/api/realtime-token.php', { credentials: 'same-origin' })
            .then(function (r) { return r.json(); })
            .then(function (data) {
                if (!data || !data.success || !data.token) {
                    load(); // one-shot hydrate only
                    return;
                }
                if (realtimeClient && realtimeClient.disconnect) {
                    realtimeClient.disconnect();
                }
                realtimeClient = window.LCRealtime.create({
                    mode: 'ws',
                    wsUrl: cfg.wsUrl,
                    token: data.token,
                    fallbackPoll: function () { /* WS-only — no poll */ }
                });
                realtimeClient.on('connected', function () {
                    stopSchedule();
                    load(); // one-shot after reconnect
                });
                realtimeClient.on('disconnected', function () {
                    stopSchedule(); // no poll while down
                });
                realtimeClient.on('traffic.changed', function () {
                    loadSoon();
                });
                realtimeClient.on('inbox.changed', function () {
                    loadSoon();
                });
                realtimeClient.on('conversation.updated', function () {
                    loadSoon();
                });
                realtimeClient.connect();
            })
            .catch(function () {
                load(); // one-shot hydrate only
            });
    }
