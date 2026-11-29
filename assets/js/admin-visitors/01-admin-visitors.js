/**
 * assets/js/admin-visitors/01-admin-visitors.js — split from admin-visitors.js
 */
(function () {
    var root = document.getElementById('lc-visitors');
    if (!root) return;

    var base = window.LC_BASE_URL || '';
    var bodyEl = document.getElementById('lc-visitors-body');
    var emptyEl = document.getElementById('lc-visitors-empty');
    var searchInput = document.getElementById('lc-visitors-q');
    var brandSelect = document.getElementById('lc-visitors-brand');
    var refreshBtn = document.getElementById('lc-visitors-refresh');
    var statIps = document.getElementById('lc-visitors-stat-ips');
    var statClicks = document.getElementById('lc-visitors-stat-clicks');
    var statToday = document.getElementById('lc-visitors-stat-today');
    var statAvg = document.getElementById('lc-visitors-stat-avg');
    var statGclid = document.getElementById('lc-visitors-stat-gclid');
    var statGclidChat = document.getElementById('lc-visitors-stat-gclid-chat');
    var feedTitle = document.getElementById('lc-vis-feed-title');
    var feedSub = document.getElementById('lc-vis-feed-sub');
    var emptyTitle = document.getElementById('lc-visitors-empty-title');
    var emptySub = document.getElementById('lc-visitors-empty-sub');
    var tableEl = root.querySelector('.lc-visitors-table');
    var chartEl = document.getElementById('lc-vis-chart');
    var chartNote = document.getElementById('lc-vis-chart-note');
    var pagesEl = document.getElementById('lc-vis-pages');
    var countriesEl = document.getElementById('lc-vis-countries');
    var fromInput = document.getElementById('lc-visitors-from');
    var toInput = document.getElementById('lc-visitors-to');
    var range = '7d';
    var view = 'all';
    var searchQ = '';
    var searchTimer = null;
    var seenIds = {};
    var rowByVisitor = {};
    var openVisitorId = 0;
    var openMetaToken = 0;
    var lastSig = '';
    var pollTimer = null;

    function esc(value) {
        return String(value == null ? '' : value)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    function timeHtml(iso) {
        if (!iso) return '—';
        var label = window.LCTime ? window.LCTime.formatRelative(iso) : iso;
        return '<span class="lc-time" data-timestamp="' + esc(iso) + '">' + esc(label) + '</span>';
    }

    function absTimeHtml(iso) {
        if (!iso) return '—';
        var label = window.LCTime && window.LCTime.formatClock ? window.LCTime.formatClock(iso) : iso;
        return '<span class="lc-time lc-vis-when" data-timestamp="' + esc(iso) + '" data-time-mode="clock">' + esc(label) + '</span>';
    }

    function colorFor(text) {
        var hues = [168, 200, 262, 24, 340];
        var n = 0;
        text = String(text || 'V');
        for (var i = 0; i < text.length; i++) n = (n + text.charCodeAt(i)) % hues.length;
        return 'hsl(' + hues[n] + ' 42% 36%)';
    }

    function buildUrl(ip) {
        var url = base + '/api/agent-visitors.php';
        var parts = [];
        if (ip) parts.push('ip=' + encodeURIComponent(ip));
        if (fromInput && toInput && fromInput.value && toInput.value) {
            parts.push('from=' + encodeURIComponent(fromInput.value));
            parts.push('to=' + encodeURIComponent(toInput.value));
        } else {
            parts.push('range=' + encodeURIComponent(range));
        }
        if (searchQ) parts.push('q=' + encodeURIComponent(searchQ));
        if (brandSelect && brandSelect.value && brandSelect.value !== '0') {
            parts.push('brand=' + encodeURIComponent(brandSelect.value));
        }
        if (view === 'gclid' || view === 'gclid_chat') parts.push('view=' + encodeURIComponent(view));
        return parts.length ? url + '?' + parts.join('&') : url;
    }

    function localYmd(date) {
        var m = String(date.getMonth() + 1).padStart(2, '0');
        var d = String(date.getDate()).padStart(2, '0');
        return date.getFullYear() + '-' + m + '-' + d;
    }

    function shiftDays(days) {
        var date = new Date();
        date.setHours(12, 0, 0, 0);
        date.setDate(date.getDate() + days);
        return localYmd(date);
    }

    function setDates(from, to) {
        if (fromInput) fromInput.value = from || '';
        if (toInput) toInput.value = to || '';
    }

    function rangeNote() {
        if (fromInput && toInput && fromInput.value && toInput.value) {
            if (fromInput.value === toInput.value) return 'Selected day, by hour';
            return fromInput.value + ' to ' + toInput.value;
        }
        if (range === 'all') return 'Last 14 days';
        return 'Selected range';
    }

    function paintRanks(el, items, emptyText) {
        if (!el) return;
        if (!items.length) {
            el.innerHTML = '<p class="lc-vis-empty">' + esc(emptyText) + '</p>';
            return;
        }
        var max = 1;
        items.forEach(function (item) { if (item.clicks > max) max = item.clicks; });
        el.innerHTML = items.map(function (item) {
            var width = Math.max(6, Math.round((item.clicks / max) * 100));
            return '<div class="lc-vis-rank">' +
                '<div class="lc-vis-rank-copy"><strong>' + esc(item.label || '—') + '</strong>' +
                (item.path ? '<span>' + esc(item.path) + '</span>' : '') +
                '</div>' +
                '<span class="lc-vis-rank-track"><i style="width:' + width + '%"></i></span>' +
                '<b>' + esc(item.clicks) + '</b></div>';
        }).join('');
    }

    function paintReport(report) {
        report = report || {};
        if (chartNote) chartNote.textContent = rangeNote();
        var series = report.series || [];
        if (!chartEl) return;
        if (!series.length) {
            chartEl.innerHTML = '<p class="lc-vis-empty">No clicks in this range.</p>';
        } else {
            var max = 1;
            series.forEach(function (point) { if (point.clicks > max) max = point.clicks; });
            chartEl.innerHTML = series.map(function (point) {
                var height = point.clicks > 0 ? Math.max(8, Math.round((point.clicks / max) * 100)) : 3;
                return '<div class="lc-vis-bar" title="' + esc(point.label) + ': ' + esc(point.clicks) + '">' +
                    '<span style="height:' + height + '%"></span>' +
                    '<small>' + esc(point.tick || '') + '</small></div>';
            }).join('');
        }
        paintRanks(pagesEl, report.pages || [], 'No pages yet.');
        paintRanks(countriesEl, report.countries || [], 'No countries yet.');
    }

    function formatDur(sec) {
        sec = Math.max(0, parseInt(sec, 10) || 0);
        if (sec < 60) return sec + 's';
        if (sec < 3600) return Math.floor(sec / 60) + 'm ' + (sec % 60) + 's';
        return Math.floor(sec / 3600) + 'h ' + Math.floor((sec % 3600) / 60) + 'm';
    }

    function syncDurations(rows) {
        if (!bodyEl) return;
        var now = Date.now();
        rows.forEach(function (row) {
            var cell = bodyEl.querySelector('tr[data-id="' + String(row.id).replace(/"/g, '') + '"] .lc-vis-dur');
            if (!cell) return;
            var live = !!row.duration_live;
            cell.setAttribute('data-sec', row.duration_seconds == null ? '' : String(row.duration_seconds));
            cell.setAttribute('data-live', live ? '1' : '0');
            cell.setAttribute('data-at', String(now));
            cell.classList.toggle('is-live', live);
            cell.textContent = row.duration_label || '—';
        });
    }

    function tickDurations() {
        if (!bodyEl) return;
        var now = Date.now();
        bodyEl.querySelectorAll('.lc-vis-dur[data-live="1"]').forEach(function (cell) {
            var base = parseInt(cell.getAttribute('data-sec'), 10);
            if (isNaN(base)) return;
            var at = parseInt(cell.getAttribute('data-at'), 10) || now;
            cell.textContent = formatDur(base + Math.max(0, Math.round((now - at) / 1000)));
        });
    }
