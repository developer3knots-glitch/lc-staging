/**
 * assets/js/admin-dashboard/04-admin-dashboard.js — split from admin-dashboard.js
 */
    function startSupervise(btn) {
        var convId = parseInt(btn.getAttribute('data-supervise-id'), 10) || 0;
        if (convId < 1 || btn.classList.contains('is-on') || btn.disabled) return;
        btn.disabled = true;
        fetch(base + '/api/agent-supervise.php', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'same-origin',
            body: JSON.stringify({ conversation_id: convId })
        })
            .then(function (r) { return r.json(); })
            .then(function (data) {
                if (!data || !data.success) {
                    throw new Error((data && data.error) || 'Could not start supervise');
                }
                supervisingIds[convId] = true;
                var live = document.querySelector('.lc-conv-supervise[data-supervise-id="' + convId + '"]') || btn;
                live.disabled = false;
                live.classList.add('is-on');
                live.setAttribute('aria-pressed', 'true');
                live.title = 'You are supervising this chat';
                live.innerHTML = '<i class="ti ti-shield-check"></i> Supervised';
                lastSig.recent = '';
                refreshDashboard(false);
            })
            .catch(function (err) {
                btn.disabled = false;
                window.alert(err && err.message ? err.message : 'Could not start supervise');
            });
    }

    var recentFeed = document.getElementById('lc-recent-feed');
    if (recentFeed) {
        recentFeed.addEventListener('click', function (e) {
            var superviseBtn = e.target.closest('.lc-conv-supervise');
            if (superviseBtn) {
                e.preventDefault();
                e.stopPropagation();
                startSupervise(superviseBtn);
                return;
            }
            if (e.target.closest('.lc-conv-item-main')) return;
            if (e.target.closest('.lc-conv-item-arrow-link')) return;
            var item = e.target.closest('.lc-conv-item');
            if (item && item.getAttribute('data-chat-url')) {
                window.location.href = item.getAttribute('data-chat-url');
            }
        });
    }

    bindRealtime();
    refreshDashboard(true);
    refreshOverview();
    startOverviewPoll(); // no-op — keeps API clear that overview is WS-driven
    schedulePoll(); // ensure no leftover HTTP poll interval
