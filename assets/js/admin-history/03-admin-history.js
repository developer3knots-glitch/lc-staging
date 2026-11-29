/**
 * assets/js/admin-history/03-admin-history.js — split from admin-history.js
 */
        function rowMetaFromTr(tr) {
            if (!tr) return {};
            return {
                name: tr.getAttribute('data-name') || 'Visitor',
                email: tr.getAttribute('data-email') || '',
                phone: tr.getAttribute('data-phone') || '',
                ip: tr.getAttribute('data-ip') || '',
                agent: tr.getAttribute('data-agent') || '',
                date: tr.getAttribute('data-date') || '',
                duration: tr.getAttribute('data-duration') || '',
                ticket: tr.getAttribute('data-ticket') || ''
            };
        }

        function setDetail(id, value) {
            var el = document.getElementById(id);
            if (el) el.textContent = value && String(value).trim() !== '' ? String(value) : '—';
        }

        var archiveConv = null;
        var archiveViews = [];

        function readUrlParam(url, key) {
            var raw = String(url || '').trim();
            if (!raw) return '';
            try {
                return new URL(raw, window.location.origin).searchParams.get(key) || '';
            } catch (err) {
                var match = raw.match(new RegExp('[?&]' + key + '=([^&#]*)', 'i'));
                if (!match) return '';
                try { return decodeURIComponent(match[1].replace(/\+/g, ' ')); } catch (e2) { return match[1]; }
            }
        }

        function stripUrlParam(url, key) {
            var raw = String(url || '').trim();
            if (!raw || !readUrlParam(raw, key)) return raw;
            try {
                var parsed = new URL(raw, window.location.origin);
                parsed.searchParams.delete(key);
                if (/^https?:\/\//i.test(raw)) return parsed.toString();
                return (parsed.pathname || '/') + parsed.search + parsed.hash;
            } catch (err) {
                return raw;
            }
        }

        function findArchiveGclid(c, views) {
            var urls = [];
            if (c) {
                urls.push(c.page_url || '', c.visitor_page || '');
                var stats = c.visitor_stats || {};
                urls.push(stats.referrer || '');
            }
            (views || []).forEach(function (view) {
                urls.push((view && view.page_url) || '', (view && view.referrer) || '', (view && view.page_path) || '');
            });
            for (var i = 0; i < urls.length; i++) {
                var gclid = readUrlParam(urls[i], 'gclid');
                if (gclid) return gclid;
            }
            return '';
        }

        function paintArchiveGclid() {
            var gclid = findArchiveGclid(archiveConv, archiveViews);
            setDetail('lc-hx-d-gclid', gclid);
            var row = document.getElementById('lc-hx-gclid-row');
            if (row) row.hidden = !gclid;
            var btn = row ? row.querySelector('.lc-meta-copy') : null;
            if (btn) {
                btn.hidden = !gclid;
                btn.setAttribute('data-copy', gclid || '');
            }
        }

        function hostFromUrl(url) {
            if (!url) return '';
            try {
                var u = new URL(url, window.location.origin);
                return (u.hostname || '').replace(/^www\./i, '');
            } catch (e) {
                return String(url).replace(/^https?:\/\//i, '').split('/')[0].replace(/^www\./i, '');
            }
        }

        function formatDurationSeconds(total) {
            total = Math.max(0, parseInt(total, 10) || 0);
            if (total < 60) return total + 's';
            if (total < 3600) return Math.floor(total / 60) + 'm ' + (total % 60) + 's';
            return Math.floor(total / 3600) + 'h ' + Math.floor((total % 3600) / 60) + 'm';
        }

        function chatDuration(c, fallback) {
            if (fallback) return fallback;
            if (!c || !c.started_at) return '';
            var start = window.LCTime && window.LCTime.parseTimestamp
                ? window.LCTime.parseTimestamp(c.started_at)
                : new Date(c.started_at);
            var endRaw = c.closed_at || c.last_message_at;
            if (!endRaw) return '';
            var end = window.LCTime && window.LCTime.parseTimestamp
                ? window.LCTime.parseTimestamp(endRaw)
                : new Date(endRaw);
            if (!start || !end || isNaN(start.getTime()) || isNaN(end.getTime())) return '';
            return formatDurationSeconds(Math.max(0, Math.floor((end.getTime() - start.getTime()) / 1000)));
        }

        function paintArchiveMap(geo) {
            var wrap = document.getElementById('lc-hx-map-wrap');
            var iframe = document.getElementById('lc-hx-map');
            if (!wrap || !iframe) return;
            geo = geo || {};
            var lat = geo.lat;
            var lon = geo.lon;
            var label = (geo.label || geo.country || '').trim();
            var source = String(geo.source || 'ip').toLowerCase();
            var src = '';
            var hasPoint = lat && lon && isFinite(parseFloat(lat)) && isFinite(parseFloat(lon));
            if (source === 'browser' && hasPoint) {
                src = 'https://www.google.com/maps?q=' + encodeURIComponent(lat + ',' + lon) + '&z=16&output=embed';
            } else if (hasPoint) {
                src = 'https://www.google.com/maps?q=' + encodeURIComponent(lat + ',' + lon) + '&z=11&output=embed';
            } else if (label && label !== 'Unknown' && label !== '-') {
                src = 'https://www.google.com/maps?q=' + encodeURIComponent(label) + '&z=10&output=embed';
            }
            if (!src) {
                wrap.hidden = true;
                iframe.removeAttribute('src');
                return;
            }
            wrap.hidden = false;
            if (iframe.getAttribute('src') !== src) iframe.src = src;
        }

        function paintArchiveNotes(notes) {
            var box = document.getElementById('lc-hx-notes');
            var countEl = document.getElementById('lc-hx-notes-count');
            notes = notes || [];
            if (countEl) countEl.textContent = String(notes.length);
            if (!box) return;
            if (!notes.length) {
                box.innerHTML = '<p class="lc-hx-archive-empty-line">No internal notes yet</p>';
                return;
            }
            box.innerHTML = notes.map(function (n) {
                return '<article class="lc-hx-note">' +
                    '<strong>' + esc(n.agent_name || 'Agent') + '</strong>' +
                    '<time>' + esc(timeLabel(n.created_at) || n.time_label || '') + '</time>' +
                    '<p>' + esc(n.note || '') + '</p></article>';
            }).join('');
        }

        function paintArchivePages(views) {
            var list = document.getElementById('lc-hx-pages');
            var empty = document.getElementById('lc-hx-pages-empty');
            if (views === null) {
                archiveViews = [];
                if (list) list.innerHTML = '';
                if (empty) empty.hidden = true;
                paintArchiveGclid();
                return;
            }
            views = views || [];
            if (!list) return;
            if (!views.length) {
                list.innerHTML = '';
                if (empty) empty.hidden = false;
                return;
            }
            if (empty) empty.hidden = true;
            var html = '';
            for (var i = views.length - 1; i >= 0; i--) {
                var view = views[i] || {};
                var title = (view.page_title || view.page_path || '/').trim();
                var href = stripUrlParam((view.page_url || '').trim(), 'gclid');
                var shownPath = stripUrlParam(view.page_path || href, 'gclid');
                var when = timeLabel(view.visited_at);
                html += '<li class="lc-details-page-item' + (i === views.length - 1 ? ' is-current' : '') + '">';
                html += '<span class="lc-details-page-dot" aria-hidden="true"></span>';
                html += '<div class="lc-details-page-body">';
                html += '<span class="lc-details-page-title">' + esc(title) + '</span>';
                if (href && href !== title) {
                    html += '<a class="lc-details-page-link" href="' + esc(href) + '" target="_blank" rel="noopener noreferrer">' + esc(shownPath || href) + '</a>';
                }
                if (when) html += '<span class="lc-details-page-time">' + esc(when) + '</span>';
                html += '</div></li>';
            }
            list.innerHTML = html;
            archiveViews = views;
            paintArchiveGclid();
        }
