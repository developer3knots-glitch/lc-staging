/**
 * assets/js/admin-visitors/04-admin-visitors.js — split from admin-visitors.js
 */
    function openArchive(visitorId, ip) {
        visitorId = parseInt(visitorId, 10) || 0;
        if ((!visitorId && !ip) || !archiveEl) return;
        var row = rowByVisitor[visitorId] || null;
        openVisitorId = visitorId;
        archiveEl.hidden = false;
        document.body.classList.add('lc-hx-archive-open');
        if (bodyEl) {
            bodyEl.querySelectorAll('.lc-visitors-row').forEach(function (tr) {
                tr.classList.toggle('is-meta-open', (parseInt(tr.getAttribute('data-visitor-id'), 10) || 0) === visitorId);
            });
        }
        if (archiveTitle) archiveTitle.textContent = (row && row.name) || 'Visitor';
        if (archiveSub) archiveSub.textContent = ip || (row && row.ip) || '';
        if (archiveTicket) archiveTicket.textContent = '';
        if (archiveMessages) archiveMessages.innerHTML = '';
        showArchiveState('loading');
        var token = ++openMetaToken;
        var url = base + '/api/agent-visitor-meta.php?' + (visitorId ? ('visitor_id=' + encodeURIComponent(visitorId)) : ('ip=' + encodeURIComponent(ip || '')));
        fetch(url, { credentials: 'same-origin' })
            .then(function (r) { return r.json(); })
            .then(function (data) {
                if (token !== openMetaToken) return;
                if (!data || !data.success || !data.visitor) {
                    showArchiveState('error');
                    return;
                }
                paintArchive(row, data.visitor);
            })
            .catch(function () {
                if (token !== openMetaToken) return;
                showArchiveState('error');
            });
    }

    if (bodyEl) {
        bodyEl.addEventListener('click', function (e) {
            if (e.target.closest('a, button')) return;
            var row = e.target.closest('.lc-visitors-row');
            if (!row) return;
            openArchive(row.getAttribute('data-visitor-id'), row.getAttribute('data-ip'));
        });
    }
    if (archiveClose) archiveClose.addEventListener('click', closeArchive);
    if (archiveBackdrop) archiveBackdrop.addEventListener('click', closeArchive);
    document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && archiveEl && !archiveEl.hidden) closeArchive();
    });

    setDates(shiftDays(-6), shiftDays(0));
    load();
    // WS-only: no agent-visitors HTTP poll. Refresh on tab focus / traffic events.
    if (pollTimer) {
        clearInterval(pollTimer);
        pollTimer = null;
    }
    document.addEventListener('visibilitychange', function () {
        if (document.visibilityState === 'visible') {
            load(true);
        }
    });
    if (window.LCRealtime && window.LC_REALTIME && window.LC_REALTIME.mode === 'ws') {
        // Prefer shared staff socket events when available from admin-core / page hosts.
        document.addEventListener('lc:traffic.changed', function () { load(true); });
        document.addEventListener('lc:inbox.changed', function () { load(true); });
    }
    setInterval(tickDurations, 1000);
