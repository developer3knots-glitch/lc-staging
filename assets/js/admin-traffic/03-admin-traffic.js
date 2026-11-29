/**
 * assets/js/admin-traffic/03-admin-traffic.js — split from admin-traffic.js
 */
    function updatePager() {
        var total = allVisitors.length;
        var pages = totalPages();
        if (currentPage > pages) currentPage = pages;
        if (currentPage < 1) currentPage = 1;

        if (!pagerEl) return;
        if (total < 1) {
            pagerEl.hidden = true;
            return;
        }
        pagerEl.hidden = false;
        var start = (currentPage - 1) * pageSize + 1;
        var end = Math.min(total, currentPage * pageSize);
        if (pagerMeta) {
            pagerMeta.textContent = 'Showing ' + start + '–' + end + ' of ' + total;
        }
        if (pagerPages) {
            pagerPages.textContent = currentPage + ' / ' + pages;
        }
        if (prevBtn) prevBtn.disabled = currentPage <= 1;
        if (nextBtn) nextBtn.disabled = currentPage >= pages;
    }

    function paintPage() {
        if (!bodyEl) return;
        if (!allVisitors.length) {
            bodyEl.innerHTML = '';
            if (tableWrap) tableWrap.hidden = true;
            if (emptyEl) emptyEl.hidden = false;
            updatePager();
            return;
        }
        if (tableWrap) tableWrap.hidden = false;
        if (emptyEl) emptyEl.hidden = true;
        updatePager();

        var start = (currentPage - 1) * pageSize;
        var slice = allVisitors.slice(start, start + pageSize);
        bodyEl.innerHTML = slice.map(function (row) {
            var name = row.name || 'Visitor';
            var ip = row.ip || '';
            var email = row.email || '';
            var page = row.page_url || row.page_path || '—';
            var time = formatSiteTime(rowTimeSeconds(row));
            var status = row.status || 'left';
            var blocked = !!row.ip_blocked;
            var vid = parseInt(row.visitor_id, 10) || 0;
            return (
                '<tr data-status="' + esc(status) + '"' +
                    (vid ? ' data-visitor-id="' + vid + '"' : '') +
                    (ip ? ' data-ip="' + esc(ip) + '"' : '') +
                    ' class="lc-traffic-row is-' + esc(status) + (blocked ? ' is-ip-blocked' : '') + (vid && vid === openMetaId ? ' is-meta-open' : '') + '">' +
                    '<td>' +
                        '<div class="lc-traffic-person">' +
                            '<span class="lc-traffic-av" style="background:' + colorFor(name) + '">' + esc(row.initials || '?') + '</span>' +
                            '<div class="lc-traffic-person-text">' +
                                '<strong>' + esc(name) + '</strong>' +
                                (ip ? '<span class="lc-traffic-ip' + (blocked ? ' is-blocked' : '') + '">' + esc(ip) + '</span>' : '') +
                            '</div>' +
                        '</div>' +
                    '</td>' +
                    '<td class="lc-traffic-email">' + (email ? esc(email) : '<span class="lc-traffic-muted">—</span>') + '</td>' +
                    '<td>' + activityCell(row) + '</td>' +
                    '<td>' + countryLabel(row) + '</td>' +
                    '<td class="lc-traffic-td-actions">' + actionCell(row) + '</td>' +
                    '<td>' + agentCell(row.agent_name) + '</td>' +
                    '<td><span class="lc-traffic-time" data-visitor-id="' + (parseInt(row.visitor_id, 10) || 0) + '">' + esc(time) + '</span></td>' +
                    '<td><span class="lc-traffic-page" title="' + esc(row.page_url || '') + '">' + esc(page) + '</span></td>' +
                    '<td>' + deviceCell(row) + '</td>' +
                '</tr>'
            );
        }).join('');
    }

    function visitorKey(row) {
        var uid = String((row && row.visitor_uid) || '');
        if (uid) return 'u:' + uid;
        return 'id:' + String((row && row.visitor_id) || '');
    }

    function filterKey() {
        var brand = brandSelect && brandSelect.value ? brandSelect.value : '0';
        var country = countrySelect && countrySelect.value ? countrySelect.value : '';
        return String(searchQ || '') + '|' + String(brand) + '|' + String(country);
    }

    function mergeAllWithDeparted(fresh) {
        fresh = fresh || [];
        var keyNow = filterKey();
        if (keyNow !== seenFilterKey) {
            seenFilterKey = keyNow;
            seenOnSite = {};
            allSessionRows = [];
        }
        var freshMap = {};
        fresh.forEach(function (row) {
            var key = visitorKey(row);
            if (!key || row.status === 'left') return;
            freshMap[key] = row;
            seenOnSite[key] = row;
        });
        var out = [];
        var used = {};
        allSessionRows.forEach(function (row) {
            var key = visitorKey(row);
            if (!key || !seenOnSite[key] || used[key]) return;
            if (row.status === 'left' && freshMap[key]) return;
            used[key] = true;
            if (freshMap[key]) {
                out.push(freshMap[key]);
            } else {
                out.push(Object.assign({}, seenOnSite[key], {
                    status: 'left',
                    activity_label: 'Left website'
                }));
            }
        });
        var newcomers = [];
        fresh.forEach(function (row) {
            var key = visitorKey(row);
            if (!key || used[key] || row.status === 'left') return;
            newcomers.push(row);
        });
        out = newcomers.concat(out);
        allSessionRows = out;
        return out;
    }

    function formatSiteTime(total) {
        total = Math.max(0, parseInt(total, 10) || 0);
        var s = total % 60;
        var m = Math.floor(total / 60);
        if (total < 60) return total + 's';
        if (total < 3600) return m + 'm ' + s + 's';
        return Math.floor(m / 60) + 'h ' + (m % 60) + 'm ' + s + 's';
    }

    var frozenSiteTime = {};

    function rowTimeSeconds(row) {
        if (!row) return 0;
        if (row._timeFrozen) {
            var locked = parseInt(row._timeBase, 10);
            if (!isNaN(locked)) return locked;
        }
        var base = parseInt(row._timeBase, 10);
        if (isNaN(base)) base = parseInt(row.time_on_pages_seconds, 10) || 0;
        if (row.status === 'left') return base;
        if (row._timeTicking && row._timeAt) {
            base += Math.max(0, Math.floor((Date.now() - row._timeAt) / 1000));
        }
        return base;
    }

    function stampVisitTimer(row) {
        if (!row) return;
        var id = String(parseInt(row.visitor_id, 10) || 0);
        var ticking = row.status && row.status !== 'left';
        if (!ticking) {
            var serverSec = parseInt(row.time_on_pages_seconds, 10) || 0;
            var fromLiveClock = !!(row._timeAt && row._timeTicking);
            if (id !== '0' && fromLiveClock && frozenSiteTime[id] == null) {
                var prior = parseInt(row._timeBase, 10);
                if (isNaN(prior)) prior = serverSec;
                frozenSiteTime[id] = prior + Math.max(0, Math.floor((Date.now() - row._timeAt) / 1000));
            } else if (id !== '0' && !fromLiveClock) {
                frozenSiteTime[id] = serverSec;
            }
            if (id !== '0' && frozenSiteTime[id] != null) {
                row._timeBase = frozenSiteTime[id];
                row.time_on_pages_seconds = frozenSiteTime[id];
            } else {
                row._timeBase = parseInt(row.time_on_pages_seconds, 10) || 0;
            }
            row._timeTicking = false;
            row._timeAt = 0;
            row._timeFrozen = true;
            return;
        }
        if (id !== '0') delete frozenSiteTime[id];
        row._timeFrozen = false;
        row._timeBase = parseInt(row.time_on_pages_seconds, 10) || 0;
        row._timeAt = Date.now();
        row._timeTicking = true;
    }
