/**
 * assets/js/admin-traffic/07-admin-traffic.js — split from admin-traffic.js
 */

    if (metaClose) {
        metaClose.addEventListener('click', function () { closeVisitorMeta(); });
    }
    if (metaBackdrop) {
        metaBackdrop.addEventListener('click', function () { closeVisitorMeta(); });
    }
    document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && openMetaId) closeVisitorMeta();
    });
    if (metaPanel) {
        metaPanel.addEventListener('click', function (e) {
            var btn = e.target.closest('.lc-meta-copy');
            if (!btn || !metaPanel.contains(btn)) return;
            e.preventDefault();
            e.stopPropagation();
            var text = btn.getAttribute('data-copy') || '';
            if (!text) {
                var targetId = btn.getAttribute('data-copy-target');
                var target = targetId ? document.getElementById(targetId) : null;
                text = target ? String(target.textContent || '').trim() : '';
            }
            if (!text || text === '—') return;
            var done = function () {
                var icon = btn.querySelector('i');
                if (icon) {
                    icon.className = 'ti ti-check';
                    setTimeout(function () { icon.className = 'ti ti-copy'; }, 1200);
                }
            };
            if (navigator.clipboard && navigator.clipboard.writeText) {
                navigator.clipboard.writeText(text).then(done).catch(function () {});
                return;
            }
            var area = document.createElement('textarea');
            area.value = text;
            document.body.appendChild(area);
            area.select();
            try { document.execCommand('copy'); done(); } catch (err) {}
            area.remove();
        });
    }

    setInterval(tickVisitTimers, 1000);
    setTab('all');
    load({ resetPage: true });
    initTrafficRealtime();
