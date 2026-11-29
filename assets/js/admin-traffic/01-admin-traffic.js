/**
 * assets/js/admin-traffic/01-admin-traffic.js — split from admin-traffic.js
 */

    var root = document.getElementById('lc-traffic');
    if (!root) return;

    var base = window.LC_BASE_URL || '';
    var bodyEl = document.getElementById('lc-traffic-body');
    var emptyEl = document.getElementById('lc-traffic-empty');
    var tableWrap = root.querySelector('.lc-traffic-table-wrap');
    var searchInput = document.getElementById('lc-traffic-q');
    var brandSelect = document.getElementById('lc-traffic-brand');
    var countrySelect = document.getElementById('lc-traffic-country');
    var refreshBtn = document.getElementById('lc-traffic-refresh');
    var pagerEl = document.getElementById('lc-traffic-pager');
    var pagerMeta = document.getElementById('lc-traffic-pager-meta');
    var pagerPages = document.getElementById('lc-traffic-pager-pages');
    var prevBtn = document.getElementById('lc-traffic-prev');
    var nextBtn = document.getElementById('lc-traffic-next');
    var pageSizeSelect = document.getElementById('lc-traffic-page-size');
    var tabs = root.querySelectorAll('[data-traffic-tab]');
    var pollMs = Math.max(3000, parseInt(root.getAttribute('data-poll-ms') || '5000', 10) || 5000);
    var pageSize = Math.max(5, parseInt(root.getAttribute('data-page-size') || '10', 10) || 10);
    var myAgentId = parseInt(root.getAttribute('data-agent-id') || '0', 10) || 0;
    var isAdmin = (root.getAttribute('data-agent-role') || '') === 'admin';
    var activeTab = 'all';
    var searchQ = '';
    var searchTimer = null;
    var timer = null;
    var loading = false;
    var realtimeClient = null;
    var loadDebounce = null;
    var pendingLoad = false;
    var allVisitors = [];
    var currentPage = 1;
    var resetPageOnNextLoad = true;
    var seenOnSite = {};
    var seenFilterKey = '';
    var allSessionRows = [];
    var openMetaId = 0;
    var openMetaToken = 0;
    var metaMapKey = '';

    var AVATAR_COLORS = ['#3b82f6', '#8b5cf6', '#ec4899', '#f59e0b', '#10b981', '#ef4444', '#06b6d4', '#6366f1'];

    function colorFor(name) {
        var s = String(name || 'V');
        var h = 0;
        for (var i = 0; i < s.length; i++) h = ((h << 5) - h) + s.charCodeAt(i);
        return AVATAR_COLORS[Math.abs(h) % AVATAR_COLORS.length];
    }

    function esc(s) {
        return String(s == null ? '' : s)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    function countryCodeFromRow(row) {
        var code = String(row.country_code || '').trim().toUpperCase();
        if (/^[A-Z]{2}$/.test(code)) return code;
        var raw = String(row.country || '');
        var m = raw.match(/\(([A-Z]{2})\)\s*$/);
        return m ? m[1] : '';
    }

    function countryFlagHtml(code) {
        code = String(code || '').toLowerCase();
        if (!/^[a-z]{2}$/.test(code)) return '';
        return '<img class="lc-traffic-flag" src="https://flagcdn.com/20x15/' + code + '.png"'
            + ' srcset="https://flagcdn.com/40x30/' + code + '.png 2x"'
            + ' width="20" height="15" alt="" loading="lazy" decoding="async">';
    }

    function countryLabel(row) {
        var raw = String(row.country || '').trim();
        if (!raw) return '<span class="lc-traffic-muted">—</span>';
        var name = raw.replace(/\s*\([A-Z]{2}\)\s*$/, '').trim() || raw;
        var code = countryCodeFromRow(row);
        var flag = countryFlagHtml(code);
        return '<span class="lc-traffic-country">'
            + (flag || '<span class="lc-traffic-flag-fallback" aria-hidden="true"></span>')
            + '<span class="lc-traffic-country-name">' + esc(name) + '</span>'
            + '</span>';
    }

    function activityCell(row) {
        var status = row.status || 'left';
        var cls = 'is-left';
        if (status === 'browsing') cls = 'is-browsing';
        else if (status === 'chatting') cls = 'is-chatting';
        else if (status === 'queued') cls = 'is-queued';
        var label = row.activity_label || status;
        var html =
            '<span class="lc-traffic-pill ' + cls + '">' +
                '<span class="lc-traffic-dot ' + cls + '" aria-hidden="true"></span>' +
                esc(label) +
            '</span>';
        if (row.ip_blocked) {
            html += ' <span class="lc-badge lc-badge-blocked" title="Visitor IP is blocked">Blocked</span>';
        }
        return html;
    }

    var supervisingIds = {};

    function actionCell(row) {
        var parts = [];
        if (row.ip_blocked) {
            parts.push(
                '<button type="button" class="lc-btn lc-btn-sm lc-traffic-unblock lc-hx-unblock" ' +
                    'data-unblock-ip="' + esc(row.ip || '') + '" ' +
                    'data-conversation-id="' + esc(String(row.conversation_id || '')) + '" ' +
                    'title="Unblock this IP">' +
                    '<i class="ti ti-lock-open" aria-hidden="true"></i> Unblock' +
                '</button>'
            );
            if (row.chat_url) {
                parts.push(
                    '<a class="lc-btn lc-btn-secondary lc-btn-sm lc-traffic-action-btn" href="' + esc(row.chat_url) + '">' +
                        '<i class="ti ti-eye" aria-hidden="true"></i> View' +
                    '</a>'
                );
            }
            return '<div class="lc-traffic-actions">' + parts.join('') + '</div>';
        }
        if (row.status === 'chatting' && row.conversation_id) {
            var chatHref = row.chat_url || ('chats.php?id=' + encodeURIComponent(row.conversation_id));
            var rowAgentId = parseInt(row.agent_id || 0, 10);
            var isMyChat = rowAgentId > 0 && rowAgentId === myAgentId;
            var convId = parseInt(row.conversation_id, 10) || 0;
            var supervising = !!row.is_supervising || !!supervisingIds[convId];

            if (isMyChat) {
                return (
                    '<div class="lc-traffic-actions">' +
                        '<a class="lc-btn lc-btn-primary lc-btn-sm lc-traffic-action-btn" href="' + esc(chatHref) + '">' +
                            '<i class="ti ti-message-circle" aria-hidden="true"></i> Open chat' +
                        '</a>' +
                    '</div>'
                );
            }

            return (
                '<div class="lc-traffic-actions">' +
                    '<button type="button" class="lc-btn lc-btn-secondary lc-btn-sm lc-traffic-action-btn lc-traffic-supervise' + (supervising ? ' is-on' : '') + '" ' +
                        'data-supervise-id="' + esc(String(convId)) + '" ' +
                        (supervising ? 'aria-pressed="true" ' : '') +
                        'title="' + (supervising ? 'You are supervising this chat' : 'Supervise this chat') + '">' +
                        '<i class="ti ti-shield-check" aria-hidden="true"></i> ' + (supervising ? 'Supervised' : 'Supervise') +
                    '</button>' +
                    (isAdmin ? '<a class="lc-btn lc-btn-primary lc-btn-sm lc-traffic-action-btn" href="' + esc(chatHref) + '"><i class="ti ti-message-circle" aria-hidden="true"></i> Open</a>' : '') +
                '</div>'
            );
        }
        if (row.chat_url && (row.status === 'chatting' || row.status === 'queued')) {
            var label = row.status === 'queued' ? 'Open incoming' : 'Open chat';
            var icon = row.status === 'queued' ? 'ti-inbox' : 'ti-message-circle';
            return (
                '<a class="lc-btn lc-btn-primary lc-btn-sm lc-traffic-action-btn" href="' + esc(row.chat_url) + '">' +
                    '<i class="ti ' + icon + '" aria-hidden="true"></i> ' + label +
                '</a>'
            );
        }
        if (row.status === 'browsing' && row.same_ip_chat_url) {
            return (
                '<a class="lc-btn lc-btn-primary lc-btn-sm lc-traffic-action-btn" href="' + esc(row.same_ip_chat_url) + '">' +
                    '<i class="ti ti-message-circle" aria-hidden="true"></i> Open chat' +
                '</a>'
            );
        }
        if (row.status === 'browsing') {
            return (
                '<span class="lc-traffic-start">' +
                    '<button type="button" class="lc-btn lc-btn-primary lc-btn-sm lc-traffic-action-btn" ' +
                        'data-start-chat="' + esc(row.visitor_id) + '" ' +
                        'data-brand-id="' + esc(row.brand_id || 0) + '" ' +
                        'data-greeting="' + (row.start_chat_greeting ? '1' : '0') + '">' +
                        '<i class="ti ti-message-plus" aria-hidden="true"></i> Start chat' +
                    '</button>' +
                    '<button type="button" class="lc-traffic-start-quiet" ' +
                        'data-start-chat="' + esc(row.visitor_id) + '" ' +
                        'data-brand-id="' + esc(row.brand_id || 0) + '" ' +
                        'data-greeting="0" ' +
                        'title="Join without a message" aria-label="Join without a message">' +
                        '<i class="ti ti-pencil" aria-hidden="true"></i>' +
                    '</button>' +
                '</span>'
            );
        }
        return '<span class="lc-traffic-muted">—</span>';
    }
