/**
 * assets/js/admin-visitors/02-admin-visitors.js — split from admin-visitors.js
 */
    function render(rows) {
        if (!bodyEl) return;
        var sig = view + '|' + (fromInput ? fromInput.value : '') + '|' + (toInput ? toInput.value : '') + '|' +
            rows.map(function (row) { return String(row.id) + ':' + String(row.clicks); }).join('|');
        if (sig === lastSig) return;
        lastSig = sig;
        if (!rows.length) {
            bodyEl.innerHTML = '';
            if (emptyEl) emptyEl.hidden = false;
            var wrap = root.querySelector('.lc-traffic-table-wrap');
            if (wrap) wrap.hidden = true;
            return;
        }
        if (emptyEl) emptyEl.hidden = true;
        var wrapOn = root.querySelector('.lc-traffic-table-wrap');
        if (wrapOn) wrapOn.hidden = false;
        var hadRows = Object.keys(seenIds).length > 0;
        bodyEl.innerHTML = rows.map(function (row) {
            var name = row.name || 'Visitor';
            var fresh = hadRows && !seenIds[row.id];
            var page = row.page_title || row.page_path || 'Page';
            var selected = openVisitorId && (parseInt(row.visitor_id, 10) || 0) === openVisitorId;
            return '<tr class="lc-visitors-row' + (fresh ? ' is-new' : '') + (selected ? ' is-meta-open' : '') + '" data-id="' + esc(row.id) + '" data-visitor-id="' + esc(row.visitor_id || 0) + '" data-ip="' + esc(row.ip || '') + '">' +
                '<td><code class="lc-visitors-ip">' + esc(row.ip || '') + '</code></td>' +
                '<td><div class="lc-traffic-person">' +
                    '<span class="lc-traffic-av" style="background:' + colorFor(name) + '">' + esc(row.initials || 'V') + '</span>' +
                    '<div class="lc-traffic-person-text"><strong>' + esc(name) + '</strong>' +
                    (row.country ? '<span>' + esc(row.country) + '</span>' : '') +
                    '</div></div></td>' +
                '<td class="lc-vis-gclid-col">' + (row.gclid ? '<code class="lc-vis-gclid-code" title="' + esc(row.gclid) + '">' + esc(row.gclid) + '</code>' : '—') + '</td>' +
                '<td><strong class="lc-visitors-clicks-num">' + esc(row.clicks || 0) + '</strong></td>' +
                '<td><span class="lc-traffic-page" title="' + esc(row.page_url || '') + '">' + esc(page) + '</span></td>' +
                '<td class="lc-vis-dur' + (row.duration_live ? ' is-live' : '') + '" data-sec="' + esc(row.duration_seconds == null ? '' : row.duration_seconds) + '" data-live="' + (row.duration_live ? '1' : '0') + '" data-at="' + Date.now() + '">' + esc(row.duration_label || '—') + '</td>' +
                '<td>' + absTimeHtml(row.arrived_at || row.visited_at) + '</td>' +
                '<td>' + (row.duration_live ? '<span class="lc-vis-dur is-live">On site</span>' : absTimeHtml(row.left_at)) + '</td>' +
                '</tr>';
        }).join('');
        rows.forEach(function (row) {
            seenIds[row.id] = true;
            if (row.visitor_id) rowByVisitor[row.visitor_id] = row;
        });
        if (window.LCTime) window.LCTime.scan(bodyEl);
    }

    function load(quiet) {
        if (refreshBtn && !quiet) refreshBtn.classList.add('is-spinning');
        fetch(buildUrl(''), { credentials: 'same-origin' })
            .then(function (r) { return r.json(); })
            .then(function (data) {
                if (!data || !data.success) throw new Error('Failed');
                var stats = data.stats || {};
                if (statIps) statIps.textContent = String(stats.ips || 0);
                if (statClicks) statClicks.textContent = String(stats.clicks || 0);
                if (statToday) statToday.textContent = String(stats.today || 0);
                if (statAvg) statAvg.textContent = String(stats.avg || 0);
                if (statGclid) statGclid.textContent = String(stats.gclid || 0);
                if (statGclidChat) statGclidChat.textContent = String(stats.gclid_chat || 0);
                var gclidList = view === 'gclid' || view === 'gclid_chat';
                if (tableEl) tableEl.classList.toggle('is-gclid', gclidList);
                if (feedTitle) {
                    feedTitle.textContent = view === 'gclid'
                        ? 'GCLID visits, no chat'
                        : (view === 'gclid_chat' ? 'GCLID visits, chatted' : 'Latest visits');
                }
                if (feedSub) {
                    feedSub.textContent = view === 'gclid'
                        ? 'GCLID visitors with no chat at all. Anyone who has a chat is not on this list.'
                        : (view === 'gclid_chat'
                            ? 'Only a chat that happened during this visit. An older chat stays off this list.'
                            : 'Newest visit first. Duration is how long that visit stayed on the site. Clicks is that IP’s running total.');
                }
                if (emptyTitle) {
                    emptyTitle.textContent = view === 'gclid'
                        ? 'No GCLID visits without a chat'
                        : (view === 'gclid_chat' ? 'No GCLID visits with a chat' : 'No clicks in this range');
                }
                if (emptySub) {
                    emptySub.textContent = view === 'gclid'
                        ? 'This list is only GCLID visitors who never started a chat. Not one message.'
                        : (view === 'gclid_chat'
                            ? 'A visit appears here only when a chat was started during that visit.'
                            : 'When someone opens a page with your widget, the visit shows up here.');
                }
                paintReport(data.report || {});
                render(data.visitors || []);
                syncDurations(data.visitors || []);
            })
            .catch(function () {
                if (bodyEl && !lastSig) bodyEl.innerHTML = '<tr><td colspan="8">Could not load visitors.</td></tr>';
            })
            .finally(function () {
                if (refreshBtn && !quiet) refreshBtn.classList.remove('is-spinning');
            });
    }

    root.querySelectorAll('[data-view]').forEach(function (btn) {
        btn.addEventListener('click', function () {
            var nextView = btn.getAttribute('data-view') || 'all';
            view = (nextView === 'gclid' || nextView === 'gclid_chat') ? nextView : 'all';
            root.querySelectorAll('[data-view]').forEach(function (other) {
                var on = other === btn;
                other.classList.toggle('is-on', on);
                other.setAttribute('aria-selected', on ? 'true' : 'false');
            });
            seenIds = {};
            lastSig = '';
            load();
        });
    });

    root.querySelectorAll('[data-range]').forEach(function (btn) {
        btn.addEventListener('click', function () {
            range = btn.getAttribute('data-range') || '7d';
            root.querySelectorAll('[data-range]').forEach(function (other) {
                other.classList.toggle('is-on', other === btn);
            });
            var today = shiftDays(0);
            if (range === 'today') setDates(today, today);
            else if (range === '7d') setDates(shiftDays(-6), today);
            else if (range === '30d') setDates(shiftDays(-29), today);
            else setDates('', '');
            seenIds = {};
            lastSig = '';
            load();
        });
    });

    function onCustomDates() {
        if (!fromInput || !toInput || !fromInput.value || !toInput.value) return;
        root.querySelectorAll('[data-range]').forEach(function (btn) {
            btn.classList.remove('is-on');
        });
        range = 'custom';
        seenIds = {};
        lastSig = '';
        load();
    }

    if (fromInput) fromInput.addEventListener('change', onCustomDates);
    if (toInput) toInput.addEventListener('change', onCustomDates);

    if (searchInput) {
        searchInput.addEventListener('input', function () {
            if (searchTimer) clearTimeout(searchTimer);
            searchTimer = setTimeout(function () {
                searchQ = (searchInput.value || '').trim();
                seenIds = {};
                lastSig = '';
                load();
            }, 280);
        });
    }
    if (brandSelect) {
        brandSelect.addEventListener('change', function () {
            seenIds = {};
            lastSig = '';
            load();
        });
    }
    if (refreshBtn) {
        refreshBtn.addEventListener('click', function () {
            seenIds = {};
            lastSig = '';
            load();
        });
    }

    var archiveEl = document.getElementById('lc-vis-archive');
    var archiveBackdrop = document.getElementById('lc-vis-archive-backdrop');
    var archiveClose = document.getElementById('lc-vis-archive-close');
    var archiveTitle = document.getElementById('lc-vis-archive-title');
    var archiveSub = document.getElementById('lc-vis-archive-sub');
    var archiveTicket = document.getElementById('lc-vis-archive-ticket');
    var archiveLoading = document.getElementById('lc-vis-archive-loading');
    var archiveMessages = document.getElementById('lc-vis-archive-messages');
    var archiveEmpty = document.getElementById('lc-vis-archive-empty');
    var archiveError = document.getElementById('lc-vis-archive-error');
    var archiveFeed = document.getElementById('lc-vis-archive-feed');

    function setDetail(id, value) {
        var el = document.getElementById(id);
        if (!el) return;
