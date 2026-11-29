/**
 * assets/js/admin-dashboard/02-admin-dashboard.js — split from admin-dashboard.js
 */
    function applyRealtimeBoxes(s) {
        s = s || {};
        var onlineCount = s.customers_online != null ? s.customers_online
            : (s.browsing != null ? s.browsing : s.waiting);
        if (onlineCount != null) {
            heroWaiting.textContent = onlineCount;
            var kpiWaiting = document.getElementById('lc-kpi-waiting');
            if (kpiWaiting) kpiWaiting.textContent = onlineCount;
        }
        var heroActive = document.getElementById('lc-dash-active');
        var kpiActive = document.getElementById('lc-kpi-active');
        if (heroActive && s.active != null) heroActive.textContent = s.active;
        if (kpiActive && s.active != null) kpiActive.textContent = s.active;
        var kpiAgents = document.getElementById('lc-kpi-agents');
        if (kpiAgents && s.online_agents != null && s.total_agents != null) {
            kpiAgents.textContent = s.online_agents + '/' + s.total_agents;
        }
    }

    function updateWaitingCta(count) {
        var wrap = document.getElementById('lc-dash-cta-wrap');
        var cta = document.getElementById('lc-dash-cta');
        if (count > 0) {
            var ctaCount = document.getElementById('lc-dash-cta-count');
            if (ctaCount) ctaCount.textContent = count;
            if (cta) {
                cta.style.display = '';
                if (!ctaCount) {
                    cta.innerHTML = '<i class="ti ti-bolt"></i> Answer ' + count + ' incoming';
                }
            }
            if (wrap) wrap.style.display = '';
        } else {
            if (cta) cta.style.display = 'none';
            if (wrap) wrap.style.display = 'none';
        }
    }

    function chartYScale(maxValue) {
        maxValue = Math.max(1, maxValue || 1);
        var rawStep = maxValue / 4;
        var mag = Math.pow(10, Math.floor(Math.log10(Math.max(rawStep, 1))));
        var norm = rawStep / mag;
        var step;
        if (norm <= 1) step = 1 * mag;
        else if (norm <= 2) step = 2 * mag;
        else if (norm <= 5) step = 5 * mag;
        else step = 10 * mag;
        step = Math.max(1, Math.round(step));
        var top = Math.ceil(maxValue / step) * step;
        if (top < maxValue) top += step;
        if (top === maxValue) top += step;
        var ticks = [];
        for (var v = top; v >= 0; v -= step) ticks.push(v);
        if (!ticks.length || ticks[ticks.length - 1] !== 0) ticks.push(0);
        return { top: top, ticks: ticks };
    }

    function updateActivityChart(activity) {
        var chart = document.getElementById('lc-activity-chart');
        if (!chart || !activity || !activity.length) return;

        var max = 1;
        var total = 0;
        activity.forEach(function (bar) {
            var count = Number(bar.count) || 0;
            if (count > max) max = count;
            total += count;
        });

        var scale = chartYScale(max);
        var top = scale.top || 1;

        var yHtml = scale.ticks.map(function (tick) {
            return '<span>' + tick + '</span>';
        }).join('');
        var gridHtml = scale.ticks.map(function () {
            return '<div class="lc-home-chart-grid-line"></div>';
        }).join('');
        var barsHtml = activity.map(function (bar) {
            var count = Number(bar.count) || 0;
            var height = Math.min(100, Math.round((count / top) * 10000) / 100);
            var zeroClass = count === 0 ? ' is-zero' : '';
            return '<div class="lc-activity-bar-wrap" title="' + esc(bar.full_label) + ': ' + count + ' chats">' +
                '<div class="lc-activity-bar-track">' +
                '<div class="lc-activity-bar' + zeroClass + '" style="height:' + height + '%" data-count="' + count + '"></div>' +
                '</div>' +
                '<span class="lc-activity-label">' + esc(bar.label) + '</span>' +
                '</div>';
        }).join('');

        chart.setAttribute('data-chart-top', String(top));
        chart.innerHTML =
            '<div class="lc-home-chart-y" aria-hidden="true">' + yHtml + '</div>' +
            '<div class="lc-home-chart-plot">' +
            '<div class="lc-home-chart-grid" aria-hidden="true">' + gridHtml + '</div>' +
            '<div class="lc-home-chart-bars">' + barsHtml + '</div>' +
            '</div>';

        var totalEl = document.getElementById('lc-chart-total');
        if (totalEl) totalEl.textContent = total;
    }

    function formatWeekDelta(delta) {
        delta = Number(delta) || 0;
        if (delta === 0) return '0 from previous 7 days';
        return (delta > 0 ? '+' : '') + delta + ' from previous 7 days';
    }

    function updateWeekDelta(delta) {
        var el = document.getElementById('lc-chart-delta');
        if (!el) return;
        delta = Number(delta) || 0;
        el.textContent = formatWeekDelta(delta);
        el.classList.toggle('is-down', delta < 0);
        el.classList.toggle('is-up', delta > 0);
    }

    function updateWeekScopeStats(week) {
        if (!week) return;
        var totalEl = document.getElementById('lc-chart-total');
        if (totalEl && week.total != null) totalEl.textContent = week.total;
        updateWeekDelta(week.delta);
        var footWaiting = document.getElementById('lc-home-foot-waiting');
        var footActive = document.getElementById('lc-home-foot-active');
        var footClosed = document.getElementById('lc-home-foot-closed');
        var footUnread = document.getElementById('lc-home-foot-unread');
        if (footWaiting && week.waiting != null) footWaiting.textContent = week.waiting;
        if (footActive && week.active != null) footActive.textContent = week.active;
        if (footClosed && week.closed_today != null) footClosed.textContent = week.closed_today;
        if (footUnread && week.unread != null) footUnread.textContent = week.unread;
    }

    function setStatsScope(scope) {
        statsScope = scope === 'mine' ? 'mine' : 'all';
        if (weekCard) weekCard.setAttribute('data-stats-scope', statsScope);
        document.querySelectorAll('.lc-home-week-tab').forEach(function (btn) {
            var active = btn.getAttribute('data-stats-scope') === statsScope;
            btn.classList.toggle('is-active', active);
            btn.setAttribute('aria-selected', active ? 'true' : 'false');
        });
        lastSig.stats = '';
        lastSig.week = '';
        lastSig.activity = '';
        refreshDashboard(true);
    }

    function updateTeamList(team, onlineCount) {
        var list = document.getElementById('lc-team-list');
        var label = document.getElementById('lc-team-online-label');
        if (label) label.textContent = onlineCount + ' online';
        if (!list) return;

        if (!team.length) {
            list.innerHTML = '<div class="lc-team-empty">No agents configured</div>';
            return;
        }

        list.innerHTML = team.map(function (agent) {
            var status = agent.status || 'offline';
            return '<div class="lc-team-item">' +
                agent.avatar_html +
                '<div class="lc-team-meta"><strong>' + esc(agent.name) + '</strong>' +
                '<span class="lc-team-status"><span class="lc-status-dot ' + esc(status) + '"></span> ' +
                esc(status.charAt(0).toUpperCase() + status.slice(1)) + '</span></div></div>';
        }).join('');
    }

    function stopPoll() {
        if (pollTimer) {
            clearInterval(pollTimer);
            pollTimer = null;
        }
    }

    function schedulePoll() {
        // WS-only: never start dashboard HTTP poll interval.
        stopPoll();
        if (overviewTimer) {
            clearInterval(overviewTimer);
            overviewTimer = null;
        }
    }

    function startOverviewPoll() {
        // WS-only: overview updates via traffic/inbox/message/agent events.
        if (overviewTimer) {
            clearInterval(overviewTimer);
            overviewTimer = null;
        }
    }
