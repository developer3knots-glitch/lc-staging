/**
 * assets/js/admin-dashboard/03-admin-dashboard.js — split from admin-dashboard.js
 */
    function refreshOverview() {
        if (overviewInFlight) {
            overviewQueued = true;
            return;
        }
        overviewInFlight = true;
        fetch(base + '/api/dashboard-stats.php?overview=1', { credentials: 'same-origin' })
            .then(function (r) { return r.json(); })
            .then(function (data) {
                if (!data || !data.success) return;
                applyRealtimeBoxes(data.stats || {});
            })
            .catch(function () {})
            .then(function () {
                overviewInFlight = false;
                if (overviewQueued) {
                    overviewQueued = false;
                    refreshOverview();
                }
            });
    }

    function refreshDashboard(force) {
        if (refreshInFlight) {
            refreshQueued = true;
            return;
        }
        refreshInFlight = true;
        fetch(base + '/api/dashboard-stats.php?scope=' + encodeURIComponent(statsScope), { credentials: 'same-origin' })
            .then(function (r) { return r.json(); })
            .then(function (data) {
                if (!data.success) return;

                var s = data.stats || {};
                var week = data.week || null;
                var activity = data.activity || [];
                var recent = data.recent || [];
                var team = data.team || [];
                var waitingItems = recent.filter(function (r) { return r.status === 'waiting'; });

                var nextStats = statsSig(s, week);
                var nextActivity = activitySig(activity);
                var nextRecent = recentSig(recent);
                var nextWaiting = recentSig(waitingItems);
                var nextTeam = teamSig(team);

                if (force || nextStats !== lastSig.stats) {
                    lastSig.stats = nextStats;
                    applyRealtimeBoxes(s);

                    var heroStarted = document.getElementById('lc-dash-started');
                    if (heroStarted) heroStarted.textContent = s.started_today;

                    var kpiUnread = document.getElementById('lc-kpi-unread');
                    var kpiClosed = document.getElementById('lc-kpi-closed');

                    if (kpiUnread) kpiUnread.textContent = s.unread;
                    if (kpiClosed) kpiClosed.textContent = s.closed_today;

                    var alertEl = document.getElementById('lc-dash-unread-alert');
                    var unreadText = document.getElementById('lc-dash-unread-text');
                    if (alertEl) alertEl.style.display = s.unread > 0 ? '' : 'none';
                    if (unreadText) unreadText.textContent = s.unread;

                    updateWaitingCta(s.waiting);
                    updateWeekScopeStats(week);
                }

                if (force || nextActivity !== lastSig.activity) {
                    lastSig.activity = nextActivity;
                    updateActivityChart(activity);
                    if (week && week.total != null) {
                        var totalEl = document.getElementById('lc-chart-total');
                        if (totalEl) totalEl.textContent = week.total;
                    }
                }

                if (force || nextTeam !== lastSig.team) {
                    lastSig.team = nextTeam;
                    updateTeamList(team, s.online_agents);
                }

                if (force || nextWaiting !== lastSig.waiting) {
                    lastSig.waiting = nextWaiting;
                    var waitingCard = document.getElementById('lc-waiting-card');
                    var waitingFeed = document.getElementById('lc-waiting-feed');
                    var waitingCount = document.getElementById('lc-waiting-count');
                    if (waitingCard) waitingCard.style.display = waitingItems.length ? '' : 'none';
                    if (waitingCount) waitingCount.textContent = waitingItems.length;
                    if (waitingFeed) {
                        waitingFeed.innerHTML = waitingItems.length
                            ? waitingItems.map(renderWaitingItem).join('')
                            : '';
                        if (window.LCTime) window.LCTime.scan(waitingFeed);
                    }
                }

                if (force || nextRecent !== lastSig.recent) {
                    lastSig.recent = nextRecent;
                    var feed = document.getElementById('lc-recent-feed');
                    if (!feed) return;
                    if (!recent.length) {
                        feed.innerHTML = '<div class="lc-conv-empty"><i class="ti ti-message-circle-off"></i><p>No conversations yet</p><span>Add a brand and embed its widget on your site to start receiving chats.</span></div>';
                    } else {
                        feed.innerHTML = recent.map(renderRecentItem).join('');
                        if (window.LCTime) window.LCTime.scan(feed);
                    }
                }
            })
            .catch(function () {})
            .then(function () {
                refreshInFlight = false;
                if (refreshQueued) {
                    refreshQueued = false;
                    refreshDashboard(false);
                }
            });
    }

    function bindRealtime() {
        if (!useWebsocket) {
            return;
        }
        function fetchAgentToken() {
            return fetch(base + '/api/realtime-token.php', { credentials: 'same-origin' })
                .then(function (r) { return r.json(); })
                .then(function (data) {
                    if (data && data.realtime) {
                        window.LC_REALTIME = data.realtime;
                        rtCfg = data.realtime;
                        useWebsocket = rtCfg.mode === 'ws' && !!rtCfg.wsUrl && !!window.LCRealtime;
                    }
                    return (data && data.success && data.token) ? data.token : '';
                })
                .catch(function () { return ''; });
        }

        fetchAgentToken().then(function (token) {
            if (!token) {
                refreshDashboard(true);
                refreshOverview();
                return;
            }
            try {
                if (realtimeClient && realtimeClient.disconnect) {
                    realtimeClient.disconnect();
                }
                realtimeClient = window.LCRealtime.create({
                    mode: 'ws',
                    wsUrl: rtCfg.wsUrl || window.LC_REALTIME.wsUrl,
                    token: token,
                    getToken: fetchAgentToken
                });
                realtimeClient.on('connected', function () {
                    wsConnected = true;
                    schedulePoll();
                    refreshDashboard(false);
                    refreshOverview();
                });
                realtimeClient.on('disconnected', function () {
                    wsConnected = false;
                    schedulePoll(); // ensure no interval while down
                });
                function onChange() {
                    refreshOverview();
                    refreshDashboard(false);
                }
                realtimeClient.on('inbox.changed', onChange);
                realtimeClient.on('conversation.updated', onChange);
                realtimeClient.on('message.new', onChange);
                realtimeClient.on('traffic.changed', function () {
                    refreshOverview();
                });
                realtimeClient.on('agent.presence', function () {
                    refreshOverview();
                });
                if (typeof realtimeClient.connect === 'function') {
                    realtimeClient.connect();
                }
            } catch (e) {
                wsConnected = false;
                schedulePoll();
                refreshDashboard(true);
                refreshOverview();
            }
        });
    }

    document.querySelectorAll('.lc-home-week-tab').forEach(function (btn) {
        btn.addEventListener('click', function () {
            setStatsScope(btn.getAttribute('data-stats-scope') || 'all');
        });
    });
