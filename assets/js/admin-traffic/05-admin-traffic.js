/**
 * assets/js/admin-traffic/05-admin-traffic.js — split from admin-traffic.js
 */

    tabs.forEach(function (btn) {
        btn.addEventListener('click', function () {
            setTab(btn.getAttribute('data-traffic-tab') || 'all');
            load({ resetPage: true });
        });
    });

    if (searchInput) {
        searchInput.addEventListener('input', function () {
            if (searchTimer) clearTimeout(searchTimer);
            searchTimer = setTimeout(function () {
                searchQ = (searchInput.value || '').trim();
                load({ resetPage: true });
            }, 280);
        });
    }

    if (brandSelect) {
        brandSelect.addEventListener('change', function () {
            load({ resetPage: true });
        });
    }

    if (countrySelect) {
        countrySelect.addEventListener('change', function () {
            load({ resetPage: true });
        });
    }

    if (refreshBtn) {
        refreshBtn.addEventListener('click', function () {
            seenOnSite = {};
            seenFilterKey = '';
            allSessionRows = [];
            load({ resetPage: true });
        });
    }

    if (prevBtn) {
        prevBtn.addEventListener('click', function () {
            if (currentPage > 1) {
                currentPage--;
                paintPage();
            }
        });
    }
    if (nextBtn) {
        nextBtn.addEventListener('click', function () {
            if (currentPage < totalPages()) {
                currentPage++;
                paintPage();
            }
        });
    }
    if (pageSizeSelect) {
        pageSizeSelect.value = String(pageSize);
        pageSizeSelect.addEventListener('change', function () {
            pageSize = Math.max(5, parseInt(pageSizeSelect.value, 10) || 10);
            currentPage = 1;
            paintPage();
        });
    }

    document.addEventListener('visibilitychange', function () {
        if (!document.hidden) load();
    });

    if (bodyEl) {
        bodyEl.addEventListener('click', function (e) {
            var unblockBtn = e.target.closest('[data-unblock-ip]');
            if (unblockBtn && bodyEl.contains(unblockBtn)) {
                e.preventDefault();
                unblockVisitorIp(unblockBtn);
                return;
            }
            var superviseBtn = e.target.closest('[data-supervise-id]');
            if (superviseBtn && bodyEl.contains(superviseBtn)) {
                e.preventDefault();
                e.stopPropagation();
                startSupervise(superviseBtn);
                return;
            }
            var btn = e.target.closest('[data-start-chat]');
            if (btn) {
                e.preventDefault();
                startChatWithVisitor(
                    btn.getAttribute('data-start-chat'),
                    btn.getAttribute('data-brand-id'),
                    btn,
                    btn.getAttribute('data-greeting') === '1'
                );
                return;
            }
            if (e.target.closest('a, button')) return;
            var rowEl = e.target.closest('tr[data-visitor-id]');
            if (!rowEl) return;
            openVisitorMeta(parseInt(rowEl.getAttribute('data-visitor-id'), 10) || 0);
        });
    }

    var metaPanel = document.getElementById('lc-traffic-meta');
    var metaBackdrop = document.getElementById('lc-traffic-meta-backdrop');
    var metaClose = document.getElementById('lc-traffic-meta-close');
    if (metaBackdrop && metaBackdrop.parentNode !== document.body) {
        document.body.appendChild(metaBackdrop);
    }
    if (metaPanel && metaPanel.parentNode !== document.body) {
        document.body.appendChild(metaPanel);
    }

    function findVisitor(id) {
        id = parseInt(id, 10) || 0;
        for (var i = 0; i < allVisitors.length; i++) {
            if ((parseInt(allVisitors[i].visitor_id, 10) || 0) === id) return allVisitors[i];
        }
        return null;
    }

    function readUrlParam(url, key) {
        if (!url) return '';
        try {
            var parsed = new URL(url, window.location.origin);
            return parsed.searchParams.get(key) || '';
        } catch (e) {
            var match = String(url).match(new RegExp('[?&]' + key + '=([^&#]+)'));
            return match ? decodeURIComponent(match[1].replace(/\+/g, ' ')) : '';
        }
    }

    function stripUrlParam(url, key) {
        if (!url) return '';
        try {
            var parsed = new URL(url, window.location.origin);
            parsed.searchParams.delete(key);
            var query = parsed.searchParams.toString();
            return parsed.origin + parsed.pathname + (query ? '?' + query : '') + (parsed.hash || '');
        } catch (e) {
            return String(url).replace(new RegExp('([?&])' + key + '=[^&#]*&?'), '$1').replace(/[?&]$/, '');
        }
    }

    function findGclid(pages, pageUrl) {
        var urls = [pageUrl || ''];
        (pages || []).forEach(function (page) {
            urls.push(page.page_url || '', page.referrer || '');
        });
        for (var i = 0; i < urls.length; i++) {
            var value = readUrlParam(urls[i], 'gclid');
            if (value) return value;
        }
        return '';
    }

    function setMetaText(id, value) {
        var el = document.getElementById(id);
        if (!el) return;
        var text = String(value || '').trim();
        el.textContent = text || '—';
    }

    function refreshMetaCopy(rootEl) {
        if (!rootEl) return;
        rootEl.querySelectorAll('.lc-meta-copy').forEach(function (btn) {
            var targetId = btn.getAttribute('data-copy-target');
            var target = targetId ? document.getElementById(targetId) : null;
            var text = target ? String(target.textContent || '').trim() : '';
            var empty = !text || text === '-' || text === '—' || text === ' - ';
            btn.hidden = empty;
        });
    }
