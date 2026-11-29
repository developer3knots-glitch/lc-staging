/* assets/js/admin-chat/presence/normalize-parts/01-normalize.js — part 1 of normalize.js.splitting */
/**
 * admin-chat/09-presence-normalize.js — Presence normalize + log helpers
 */
    var livePresenceTs = 0;
    var livePresenceSource = '';

    function normalizeVisitorPresence(presence) {
        if (!presence || typeof presence !== 'object') return null;
        var status = String(presence.status || '').toLowerCase();
        // Legacy → 4-status map (Active / Minimized / Tab / Left only).
        if (status === 'window') status = 'away';
        if (status === 'disconnected') status = 'away';
        var labels = {
            active: 'Active',
            minimized: 'Chat minimized',
            away: 'Tab',
            left: 'Left website'
        };
        if (!labels[status]) return null;
        var ts = normalizePresenceTs(presence.presence_ts || presence.ts || 0);
        function flagOn(value, fallback) {
            if (value === undefined || value === null || value === '') return fallback;
            if (value === false || value === 0 || value === '0' || value === 'false') return false;
            return true;
        }
        var widgetOpen = (presence.widget_open === undefined || presence.widget_open === null || presence.widget_open === '')
            ? (status !== 'minimized' && status !== 'left')
            : flagOn(presence.widget_open, true);
        // Active is only valid while the widget panel is open.
        if (status === 'active' && !widgetOpen) {
            status = 'minimized';
            widgetOpen = false;
        }
        return {
            status: status,
            // Always canonical UI labels (never "Away" / "Switched tab").
            label: labels[status],
            widget_open: widgetOpen,
            page_visible: flagOn(presence.page_visible, status !== 'away' && status !== 'left'),
            window_focused: true,
            left_site: !!presence.left_site || status === 'left',
            from_status: String(presence.from_status || '').toLowerCase(),
            presence_ts: ts
        };
    }

    function presenceChatLine(presence, prevStatus) {
        if (!presence || String(presence.status || '') !== 'minimized') return '';
        return 'Visitor minimized the chat (still on website)';
    }

    function isHiddenChatPresenceLog(text) {
        return /^(Visitor maximized the chat|Visitor returned to the tab|Visitor returned to the window|Visitor is active in chat|Visitor switched tab|Visitor switched window|Visitor left the website|Visitor appears disconnected)/.test(String(text || '').trim());
    }

    function isPresenceLogText(text) {
        return /^(Visitor maximized the chat|Visitor returned to the tab|Visitor returned to the window|Visitor is active in chat|Visitor minimized the chat \(still on website\)|Visitor switched tab|Visitor switched window|Visitor left the website|Visitor appears disconnected)/.test(String(text || '').trim());
    }

    function presenceLogText(node) {
        if (!node) return '';
        var body = node.querySelector ? node.querySelector('.lc-msg-body') : null;
        var raw = body ? body.textContent : node.textContent;
        return String(raw || '').replace(/\s+/g, ' ').trim();
    }

    function absorbPresenceLog(text, messageId) {
        if (!messagesEl) return false;
        text = String(text || '').replace(/\s+/g, ' ').trim();
        if (!text || !isPresenceLogText(text)) return false;
        var nodes = messagesEl.querySelectorAll('.lc-msg.system.is-presence');
        if (!nodes.length) return false;
        var last = nodes[nodes.length - 1];
        var existingId = parseInt(last.getAttribute('data-id'), 10) || 0;
        if (existingId > 0) return false;
        if (presenceLogText(last) !== text) return false;
        if (messageId) {
            last.setAttribute('data-id', String(messageId));
        }
        return true;
    }

    /**
     * Transcript already knows minimize/maximize — keep inbox badge in sync even when
     * visitor.presence WS / DB flags lagged (root cause of ON CHAT + minimize line).
     */

    function syncBadgeFromPresenceLog(text, conversationId) {
        text = String(text || '').replace(/\s+/g, ' ').trim();
        if (!text || !isPresenceLogText(text)) return;
        var cid = parseInt(conversationId, 10) || selectedId || 0;
        if (!cid) return;
        var status = 'active';
        var label = 'Active';
        var widgetOpen = true;
        if (/minimized the chat/i.test(text)) {
            status = 'minimized';
            label = 'Chat minimized';
            widgetOpen = false;
        } else if (/left the website/i.test(text)) {
            status = 'left';
            label = 'Left website';
            widgetOpen = false;
        } else if (/switched tab|switched window/i.test(text)) {
            status = 'away';
            label = 'Tab';
        } else if (/disconnected/i.test(text)) {
            status = 'away';
            label = 'Tab';
            widgetOpen = false;
        } else if (/maximized|returned to the tab|returned to the window|is active in chat/i.test(text)) {
            status = 'active';
            label = 'Active';
            widgetOpen = true;
        } else {
            return;
        }
        var floor = Date.now();
        if (livePresenceTs >= floor) floor = livePresenceTs + 1;
        var presence = {
            status: status,
            label: label,
            widget_open: widgetOpen,
            page_visible: status !== 'away' && status !== 'left',
            window_focused: true,
            left_site: status === 'left',
            presence_ts: floor
        };
        applyVisitorPresenceToInbox(cid, presence);
        if (selectedId === cid) {
            setVisitorPresenceBadge(presence, { source: 'ws' });
        }
    }

    function keepUnsavedPresenceLogs(incomingIds) {
        if (!messagesEl) return [];
        var saved = [];
        messagesEl.querySelectorAll('.lc-msg.system.is-presence').forEach(function (node) {
            var id = parseInt(node.getAttribute('data-id'), 10) || 0;
            if (id > 0 && incomingIds && incomingIds[id]) return;
            saved.push(node.outerHTML);
        });
        return saved;
    }

    function restoreUnsavedPresenceLogs(saved) {
        if (!messagesEl || !saved || !saved.length) return;
        saved.forEach(function (html) {
            var tmp = document.createElement('div');
            tmp.innerHTML = html;
            var node = tmp.firstElementChild;
            if (!node) return;
            var id = parseInt(node.getAttribute('data-id'), 10) || 0;
            if (id > 0 && messagesEl.querySelector('.lc-msg[data-id="' + id + '"]')) return;
            var text = presenceLogText(node);
            if (!text) return;
            var nodes = messagesEl.querySelectorAll('.lc-msg.system.is-presence');
            var last = nodes.length ? nodes[nodes.length - 1] : null;
            if (!id && last && presenceLogText(last) === text) return;
            messagesEl.insertAdjacentHTML('beforeend', node.outerHTML);
        });
        scrollMessagesToBottom(false);
    }

    function appendPresenceSystemMessage(presence, prevStatus) {
        if (!messagesEl || !presence) return;
        var line = presenceChatLine(presence, prevStatus);
        if (!line) return;
        var nodes = messagesEl.querySelectorAll('.lc-msg.system.is-presence');
        var last = nodes.length ? nodes[nodes.length - 1] : null;
        if (last && last.getAttribute('data-presence') === presence.status && presenceLogText(last) === line) {
            var stamped = parseInt(last.getAttribute('data-presence-at'), 10) || 0;
            if (stamped && (Date.now() - stamped) < 2000) return;
        }
        var html = '<div class="lc-msg system is-presence is-' + esc(presence.status) + '" data-presence="' +
            esc(presence.status) + '" data-presence-at="' + Date.now() + '" role="status"><div class="lc-msg-body">' + esc(line) + '</div></div>';
        messagesEl.insertAdjacentHTML('beforeend', html);
        scrollMessagesToBottom(false);
        if (selectedId) syncBadgeFromPresenceLog(line, selectedId);
    }

    function normalizePresenceTs(ts) {
        ts = parseInt(ts, 10) || 0;
        if (ts >= 100000000000000) return Math.round(ts / 1000);
        if (ts >= 100000000000) return ts;
        if (ts >= 1000000000) return ts * 1000;
        return ts;
    }

    function presenceStamp(presence) {
        return normalizePresenceTs(presence && (presence.presence_ts || presence.ts));
    }

    function presenceMeansLeft(presence) {
        if (!presence) return false;
        var status = String(presence.status || '').toLowerCase();
        return status === 'left' || presence.left_site === true || presence.left_site === 1 || presence.left_site === '1';
    }
