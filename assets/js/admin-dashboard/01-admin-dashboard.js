/**
 * assets/js/admin-dashboard/01-admin-dashboard.js — split from admin-dashboard.js
 */

    var heroWaiting = document.getElementById('lc-dash-waiting');
    if (!heroWaiting) return;

    var base = window.LC_BASE_URL;
    var rtCfg = window.LC_REALTIME || {};
    var pollMs = Math.max(3000, window.LC_POLL_INTERVAL || 3000);
    var statsScope = 'all';
    var weekCard = document.getElementById('lc-home-week');
    if (weekCard && weekCard.getAttribute('data-stats-scope')) {
        statsScope = weekCard.getAttribute('data-stats-scope') || 'all';
    }

    var lastSig = {
        stats: '',
        week: '',
        activity: '',
        recent: '',
        waiting: '',
        team: ''
    };
    var supervisingIds = {};
    var refreshInFlight = false;
    var refreshQueued = false;
    var overviewInFlight = false;
    var overviewQueued = false;
    var pollTimer = null;
    var overviewTimer = null;
    var wsConnected = false;
    var realtimeClient = null;
    var useWebsocket = rtCfg.mode === 'ws' && !!rtCfg.wsUrl && !!window.LCRealtime;

    function esc(s) {
        var d = document.createElement('div');
        d.textContent = s || '';
        return d.innerHTML;
    }

    function initials(name) {
        var parts = (name || 'Visitor').trim().split(/\s+/).filter(Boolean);
        if (!parts.length) return 'V';
        if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
        return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
    }

    function statusBadge(status) {
        var cls = status === 'waiting' ? 'waiting' : (status === 'closed' ? 'closed' : 'active');
        var label = status === 'waiting' ? 'Incoming chat' : (status.charAt(0).toUpperCase() + status.slice(1));
        return '<span class="lc-badge lc-badge-' + cls + '">' + esc(label) + '</span>';
    }

    function timeCell(iso) {
        if (!iso) {
            return '-';
        }
        var label = window.LCTime ? window.LCTime.formatRelative(iso) : '';
        return '<span class="lc-time" data-timestamp="' + esc(iso) + '">' + esc(label) + '</span>';
    }

    function dateCell(iso) {
        if (!iso) {
            return '';
        }
        var label = '';
        if (window.LCTime && typeof window.LCTime.formatDateLabel === 'function') {
            label = window.LCTime.formatDateLabel(iso);
        } else {
            try {
                var d = new Date(iso);
                if (!isNaN(d.getTime())) {
                    label = d.toLocaleDateString([], { day: '2-digit', month: 'short', year: 'numeric' });
                }
            } catch (e) {}
        }
        if (!label) {
            return '';
        }
        return '<span class="lc-conv-item-date"><i class="ti ti-calendar"></i> ' + esc(label) + '</span>';
    }

    function metaSpan(icon, text) {
        if (!text) return '';
        return '<span><i class="ti ' + icon + '"></i> ' + esc(text) + '</span>';
    }

    function recentSig(list) {
        return (list || []).map(function (r) {
            return [
                r.id,
                r.status,
                r.can_supervise ? '1' : '0',
                (r.is_supervising || supervisingIds[parseInt(r.id, 10) || 0]) ? '1' : '0',
                r.transferred_to_me ? '1' : '0',
                r.unread || 0,
                r.last_msg || '',
                r.last_message_at || '',
                r.visitor_name || '',
                r.visitor_ip || '',
                r.visitor_country || '',
                r.device || '',
                r.device_label || ''
            ].join('|');
        }).join('||');
    }

    function deviceTypeIcon(type) {
        var t = String(type || '').toLowerCase();
        if (t === 'mobile') return 'ti-device-mobile';
        if (t === 'tablet') return 'ti-device-tablet';
        if (t === 'desktop') return 'ti-device-desktop';
        return 'ti-devices';
    }

    function deviceMeta(r) {
        var kind = (r.device || '').trim();
        var label = (r.device_label || '').trim();
        if (!kind || kind === 'Unknown') return '';
        var typeClass = 'is-' + kind.toLowerCase().replace(/\s+/g, '-');
        return '<span class="lc-conv-device ' + typeClass + '" title="' + esc(label || kind) + '"><i class="ti ' + deviceTypeIcon(kind) + '"></i> ' + esc(kind) + '</span>';
    }

    function activitySig(activity) {
        return (activity || []).map(function (b) {
            return (b.iso || b.label || '') + ':' + (b.count || 0);
        }).join('|');
    }

    function statsSig(s, week) {
        s = s || {};
        week = week || {};
        return [
            s.waiting, s.browsing, s.customers_online, s.active, s.unread, s.closed_today, s.started_today,
            s.online_agents, s.total_agents,
            week.total, week.delta, week.waiting, week.active, week.closed_today, week.unread
        ].join('|');
    }

    function teamSig(team) {
        return (team || []).map(function (a) {
            return (a.name || '') + ':' + (a.status || '');
        }).join('|');
    }

    function renderWaitingItem(r) {
        var html = '<div class="lc-conv-item is-waiting">';
        html += '<div class="lc-conv-item-av">' + esc(r.visitor_initials || initials(r.visitor_name)) + '</div>';
        html += '<div class="lc-conv-item-body">';
        html += '<div class="lc-conv-item-top"><strong>' + esc(r.visitor_name) + '</strong>' + statusBadge('waiting') + '</div>';
        html += '<div class="lc-conv-item-msg">' + esc(r.last_msg) + '</div>';
        html += '<div class="lc-conv-item-meta">';
        html += metaSpan('ti-tag', r.brand_name);
        html += deviceMeta(r);
        html += metaSpan('ti-map-pin', r.visitor_country);
        html += dateCell(r.started_at || r.last_message_at);
        html += '<span>' + timeCell(r.last_message_at) + '</span>';
        html += '</div></div>';
        html += '<a href="' + esc(r.chat_url) + '" class="lc-btn lc-btn-primary lc-btn-sm lc-conv-reply"><i class="ti ti-send"></i> Reply</a>';
        html += '</div>';
        return html;
    }

    function renderRecentItem(r) {
        var unread = parseInt(r.unread, 10) || 0;
        var html = '<div class="lc-conv-item' + (unread > 0 ? ' has-unread' : '') + '" data-chat-url="' + esc(r.chat_url) + '">';
        html += '<a href="' + esc(r.chat_url) + '" class="lc-conv-item-main">';
        html += '<div class="lc-conv-item-av">' + esc(r.visitor_initials || initials(r.visitor_name)) + '</div>';
        html += '<div class="lc-conv-item-body">';
        html += '<div class="lc-conv-item-top"><strong>' + esc(r.visitor_name) + '</strong>' + statusBadge(r.status);
        if (r.transferred_to_me) {
            html += '<span class="lc-badge lc-badge-transferred" title="This chat is active. It was transferred to you.">Transferred to you</span>';
        }
        if (unread > 0) {
            html += '<span class="lc-badge lc-badge-unread">' + unread + ' new</span>';
        }
        html += '</div>';
        html += '<div class="lc-conv-item-msg">' + esc(r.last_msg) + '</div>';
        html += '<div class="lc-conv-item-meta">';
        html += metaSpan('ti-tag', r.brand_name);
        html += deviceMeta(r);
        html += metaSpan('ti-world', r.visitor_ip);
        html += metaSpan('ti-map-pin', r.visitor_country);
        html += dateCell(r.started_at || r.last_message_at);
