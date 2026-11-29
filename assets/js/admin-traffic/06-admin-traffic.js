/**
 * assets/js/admin-traffic/06-admin-traffic.js — split from admin-traffic.js
 */
    function paintMetaMap(geo) {
        var wrap = document.getElementById('lc-traffic-meta-map-wrap');
        var iframe = document.getElementById('lc-traffic-meta-map');
        if (!wrap || !iframe) return;
        geo = geo || {};
        var lat = geo.lat;
        var lon = geo.lon;
        var label = String(geo.label || geo.country || '').trim();
        var source = String(geo.source || 'ip').toLowerCase();
        var hasPoint = lat && lon && isFinite(parseFloat(lat)) && isFinite(parseFloat(lon));
        var key = source === 'browser' && hasPoint
            ? ('gps:' + lat + ',' + lon)
            : (hasPoint ? ('ipxy:' + lat + ',' + lon) : (label && label !== 'Unknown' ? ('ip:' + label) : ''));
        if (!key) {
            metaMapKey = '';
            iframe.removeAttribute('src');
            wrap.hidden = true;
            return;
        }
        wrap.hidden = false;
        if (key === metaMapKey) return;
        metaMapKey = key;
        if (source === 'browser' && hasPoint) {
            iframe.src = 'https://www.google.com/maps?q=' + encodeURIComponent(lat + ',' + lon) + '&z=16&output=embed';
        } else if (hasPoint) {
            iframe.src = 'https://www.google.com/maps?q=' + encodeURIComponent(lat + ',' + lon) + '&z=11&output=embed';
        } else {
            iframe.src = 'https://www.google.com/maps?q=' + encodeURIComponent(label) + '&z=10&output=embed';
        }
    }

    function paintMetaPages(pages) {
        var list = document.getElementById('lc-traffic-pages');
        var empty = document.getElementById('lc-traffic-pages-empty');
        if (!list) return;
        pages = pages || [];
        if (!pages.length) {
            list.innerHTML = '';
            if (empty) empty.hidden = false;
            return;
        }
        if (empty) empty.hidden = true;
        list.innerHTML = pages.map(function (page, index) {
            var raw = page.page_url || page.page_path || '';
            var clean = stripUrlParam(raw, 'gclid');
            var title = page.page_title || page.page_path || clean || 'Page';
            var current = index === pages.length - 1;
            var linkHtml = '';
            if (clean) {
                linkHtml = '<a class="lc-details-page-link" href="' + esc(clean) + '" target="_blank" rel="noopener noreferrer" title="' + esc(clean) + '">' + esc(clean) + '</a>';
            }
            var when = page.visited_at || '';
            var timeHtml = when
                ? '<span class="lc-details-page-time" data-timestamp="' + esc(when) + '"></span>'
                : '';
            return (
                '<li class="lc-details-page-item' + (current ? ' is-current' : '') + '">' +
                    '<span class="lc-details-page-dot" aria-hidden="true"></span>' +
                    '<div class="lc-details-page-body">' +
                        '<div class="lc-details-page-title-row">' +
                            '<span class="lc-details-page-title">' + esc(title) + '</span>' +
                            (clean ? '<button type="button" class="lc-meta-copy" data-copy="' + esc(clean) + '" aria-label="Copy page link"><i class="ti ti-copy"></i></button>' : '') +
                        '</div>' +
                        linkHtml +
                        timeHtml +
                    '</div>' +
                '</li>'
            );
        }).join('');
        if (window.LCTime) window.LCTime.scan(list);
    }

    function formatSeen(iso) {
        if (!iso) return '';
        if (window.LCTime && window.LCTime.formatRelative) {
            return window.LCTime.formatRelative(iso);
        }
        return iso;
    }

    function paintVisitorMeta(row, extra) {
        extra = extra || {};
        var name = extra.name || row.name || 'Visitor';
        var ip = extra.ip || row.ip || '';
        var email = extra.email || row.email || '';
        var phone = extra.phone || '';
        var location = (extra.geo && extra.geo.label) || row.country || '';
        var pages = extra.pages || [];
        var pageUrl = extra.page_url || row.page_url || '';
        var gclid = findGclid(pages, pageUrl);
        var deviceBits = [];
        if (row.device && row.device !== 'Unknown') deviceBits.push(row.device);
        if (row.device_browser && row.device_browser !== 'Unknown') deviceBits.push(row.device_browser);
        if (row.device_os && row.device_os !== 'Unknown') deviceBits.push(row.device_os);
        var av = document.getElementById('lc-traffic-meta-av');
        if (av) {
            av.textContent = extra.initials || row.initials || '?';
            av.style.background = colorFor(name);
        }
        setMetaText('lc-traffic-meta-name', name);
        setMetaText('lc-traffic-meta-location', location);
        setMetaText('lc-traffic-meta-ip', ip ? ('IP ' + ip) : '');
        var ipBtn = metaPanel ? metaPanel.querySelector('[data-copy-target="lc-traffic-meta-ip"]') : null;
        if (ipBtn) ipBtn.setAttribute('data-copy', ip || '');
        setMetaText('lc-traffic-meta-contact-name', name === 'Visitor' ? '' : name);
        setMetaText('lc-traffic-meta-email', email);
        setMetaText('lc-traffic-meta-phone', phone);
        setMetaText('lc-traffic-meta-status', extra.activity_label || row.activity_label || '');
        setMetaText('lc-traffic-meta-returning', (extra.returning || row.returning) ? 'Yes' : 'No');
        var chatCount = parseInt(extra.chat_count, 10);
        if (isNaN(chatCount)) chatCount = 0;
        setMetaText('lc-traffic-meta-chats', (extra.chat_count == null && !extra.visitor_id) ? '' : (chatCount + ' chat' + (chatCount === 1 ? '' : 's')));
        setMetaText('lc-traffic-meta-seen', formatSeen(extra.last_seen || row.last_seen));
        setMetaText('lc-traffic-meta-from', stripUrlParam(extra.referrer || '', 'gclid'));
        setMetaText('lc-traffic-meta-gclid', gclid);
        var gclidRow = document.getElementById('lc-traffic-meta-gclid-row');
        if (gclidRow) gclidRow.hidden = !gclid;
        setMetaText('lc-traffic-meta-time', formatSiteTime(rowTimeSeconds(row)));
        setMetaText('lc-traffic-meta-page', stripUrlParam(pageUrl, 'gclid'));
        setMetaText('lc-traffic-meta-group', extra.brand_name || row.brand_name || '');
        setMetaText('lc-traffic-meta-ticket', extra.ticket || '');
        setMetaText('lc-traffic-meta-agent', extra.agent_name || row.agent_name || '');
        setMetaText('lc-traffic-meta-device', deviceBits.join(' · '));
        paintMetaPages(pages);
        paintMetaMap(extra.geo || null);
        refreshMetaCopy(metaPanel);
    }

    function markOpenRow() {
        if (!bodyEl) return;
        bodyEl.querySelectorAll('tr[data-visitor-id]').forEach(function (tr) {
            var id = parseInt(tr.getAttribute('data-visitor-id'), 10) || 0;
            tr.classList.toggle('is-meta-open', openMetaId > 0 && id === openMetaId);
        });
    }

    function closeVisitorMeta() {
        openMetaId = 0;
        openMetaToken++;
        metaMapKey = '';
        document.body.classList.remove('lc-traffic-meta-open');
        if (metaPanel) metaPanel.setAttribute('aria-hidden', 'true');
        if (metaBackdrop) metaBackdrop.setAttribute('aria-hidden', 'true');
        markOpenRow();
    }

    function openVisitorMeta(id) {
        id = parseInt(id, 10) || 0;
        var row = findVisitor(id);
        if (!id || !row || !metaPanel) return;
        openMetaId = id;
        document.body.classList.add('lc-traffic-meta-open');
        if (metaPanel) metaPanel.setAttribute('aria-hidden', 'false');
        if (metaBackdrop) metaBackdrop.setAttribute('aria-hidden', 'false');
        markOpenRow();
        paintVisitorMeta(row, {});
        var token = ++openMetaToken;
        fetch(base + '/api/agent-visitor-meta.php?visitor_id=' + encodeURIComponent(id), { credentials: 'same-origin' })
            .then(function (r) { return r.json(); })
            .then(function (data) {
                if (token !== openMetaToken || openMetaId !== id) return;
                if (!data || !data.success || !data.visitor) return;
                paintVisitorMeta(row, data.visitor);
            })
            .catch(function () {});
    }
