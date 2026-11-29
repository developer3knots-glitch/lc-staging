/* assets/js/admin-chat/details/format-parts/01-format.js — part 1 of format.js.splitting */
/**
 * admin-chat/12-details-format.js — Details formatters
 */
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
        if (total < 3600) {
            return Math.floor(total / 60) + 'm ' + (total % 60) + 's';
        }
        return Math.floor(total / 3600) + 'h ' + Math.floor((total % 3600) / 60) + 'm';
    }

    function formatDetailStatus(status) {
        var text = String(status || '').replace(/_/g, ' ').trim();
        if (!text) return '-';
        return text.charAt(0).toUpperCase() + text.slice(1);
    }

    function pageDetailLabel(url) {
        var raw = String(url || '').trim();
        if (!raw) return '-';
        raw = raw.replace(/([?&#])gclid=[^&#]*/ig, '$1').replace(/[?&#]$/, '').replace(/\?&/, '?');
        return raw.length > 90 ? raw.slice(0, 87) + '...' : raw;
    }

    function deviceDetailLabel(device) {
        device = device || {};
        var parts = [device.device, device.browser, device.os].filter(function (part) {
            part = String(part || '').trim();
            return part && part.toLowerCase() !== 'unknown';
        });
        return parts.length ? parts.join(' · ') : '-';
    }

    function formatTimeOnSite(c) {
        if (!c || !c.visitor_visit_started_at) return '-';
        var start = window.LCTime && window.LCTime.parseTimestamp
            ? window.LCTime.parseTimestamp(c.visitor_visit_started_at)
            : new Date(c.visitor_visit_started_at);
        if (!start || isNaN(start.getTime())) return '-';
        var end = new Date();
        if (c.visitor_left_site_at) {
            var left = window.LCTime && window.LCTime.parseTimestamp
                ? window.LCTime.parseTimestamp(c.visitor_left_site_at)
                : new Date(c.visitor_left_site_at);
            if (left && !isNaN(left.getTime()) && left.getTime() >= start.getTime()) end = left;
        }
        return formatDurationSeconds(Math.floor((end.getTime() - start.getTime()) / 1000));
    }

    function formatChatDuration(c) {
        if (!c || !c.started_at) return '-';
        var start = window.LCTime && window.LCTime.parseTimestamp
            ? window.LCTime.parseTimestamp(c.started_at)
            : new Date(c.started_at);
        var endRaw = c.closed_at || c.last_message_at || new Date().toISOString();
        var end = window.LCTime && window.LCTime.parseTimestamp
            ? window.LCTime.parseTimestamp(endRaw)
            : new Date(endRaw);
        if (!start || !end || isNaN(start.getTime()) || isNaN(end.getTime())) return '-';
        var secs = Math.max(0, Math.floor((end.getTime() - start.getTime()) / 1000));
        return formatDurationSeconds(secs);
    }

    function setHtmlTime(id, ts) {
        var el = document.getElementById(id);
        if (!el) return;
        if (!ts) {
            if (el.textContent !== '-') el.textContent = '-';
            return;
        }
        var iso = window.LCTime && window.LCTime.toIso ? window.LCTime.toIso(ts) : '';
        if (iso && el.getAttribute('data-timestamp') === iso) return;
        el.innerHTML = timeHtml(ts);
        if (window.LCTime) window.LCTime.scan(el);
    }

    function formatDisplayIp(ip, ipv4) {
        var v4 = String(ipv4 || '').trim();
        if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(v4)) {
            return v4;
        }
        ip = String(ip || '').trim();
        if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(ip)) {
            return ip;
        }
        var mapped = ip.match(/(?:\:ffff:)?(\d{1,3}(?:\.\d{1,3}){3})$/i);
        if (mapped) {
            return mapped[1];
        }
        return ip;
    }

    function updateDetailsMap(geo) {
        var wrap = document.getElementById('lc-details-map-wrap');
        var iframe = document.getElementById('lc-details-map');
        if (!wrap || !iframe) return;

        geo = geo || {};
        var lat = parseFloat(geo.lat);
        var lon = parseFloat(geo.lon);
        var hasPoint = isFinite(lat) && isFinite(lon);
        var label = (geo.label || geo.country || '').trim();
        if (/^unknown$/i.test(label)) label = '';
        var source = String(geo.source || 'ip').toLowerCase();
        var key = '';
        var src = '';
        if (source === 'browser' && hasPoint) {
            key = 'gps:' + lat.toFixed(5) + ',' + lon.toFixed(5);
            src = 'https://maps.google.com/maps?q=' + encodeURIComponent(lat.toFixed(5) + ',' + lon.toFixed(5)) + '&z=14&output=embed&iwloc=near';
        } else if (hasPoint) {
            key = 'ipxy:' + lat.toFixed(3) + ',' + lon.toFixed(3);
            src = 'https://maps.google.com/maps?q=' + encodeURIComponent(lat.toFixed(3) + ',' + lon.toFixed(3)) + '&z=11&output=embed&iwloc=near';
        } else if (label) {
            key = 'ip:' + label.toLowerCase();
            src = 'https://maps.google.com/maps?q=' + encodeURIComponent(label) + '&z=10&output=embed&iwloc=near';
        }
        if (!src) return;
        if (iframe.getAttribute('data-map-key') === key && iframe.getAttribute('src')) {
            wrap.hidden = false;
            return;
        }
        iframe.setAttribute('data-map-key', key);
        lastDetailsMapKey = key;
        iframe.src = src;
        wrap.hidden = false;
    }

    function journeyPageHref(view) {
        var url = String((view && view.page_url) || '').trim();
        if (url && /^https?:\/\//i.test(url)) {
            return url;
        }
        var path = String((view && view.page_path) || url || '').trim();
        if (path && /^https?:\/\//i.test(path)) {
            return path;
        }
        return '';
    }

    function readUrlParam(url, key) {
        var raw = String(url || '').trim();
        if (!raw) return '';
        try {
            return new URL(raw, window.location.origin).searchParams.get(key) || '';
        } catch (err) {
            var match = raw.match(new RegExp('[?&]' + key + '=([^&#]*)', 'i'));
            if (!match) return '';
            try {
                return decodeURIComponent(match[1].replace(/\+/g, ' '));
            } catch (e2) {
                return match[1];
            }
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
            return raw
                .replace(new RegExp('([?&])' + key + '=[^&#]*', 'i'), '$1')
                .replace(/[?&](?=#|$)/, '')
                .replace(/\?&/, '?')
                .replace(/&&/g, '&');
        }
    }

    function findVisitorGclid(c) {
