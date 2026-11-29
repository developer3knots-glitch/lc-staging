/**
 * admin-chat/17-inbox-order.js — Inbox stable order / collapse
 */
    function inboxIdentityKeys(row) {
        var keys = [];
        var ip = String((row && row.visitor_ip) || '').trim();
        // Same public IP → one inbox row (do NOT merge different IPs via email/name)
        if (ip && ip !== '0.0.0.0' && ip !== '127.0.0.1' && ip !== '::1') {
            keys.push('ip:' + ip);
            return keys;
        }
        var uid = String((row && row.visitor_uid) || '').trim();
        var email = String((row && row.visitor_email) || '').trim().toLowerCase();
        var vid = parseInt((row && row.visitor_id) || 0, 10) || 0;
        if (uid) keys.push('uid:' + uid);
        if (vid > 0) keys.push('vid:' + vid);
        if (email && email.indexOf('@') !== -1) keys.push('em:' + email);
        if (!keys.length) {
            keys.push('id:' + (parseInt((row && row.id) || 0, 10) || 0));
        }
        return keys;
    }

    function inboxIdentityKey(row) {
        return inboxIdentityKeys(row)[0];
    }

    function inboxRowRank(row) {
        var status = String((row && row.status) || '');
        // Only for picking which duplicate row to keep — NOT for list display order
        var statusRank = status === 'waiting' ? 0 : (status === 'active' ? 1 : 2);
        var id = parseInt((row && row.id) || 0, 10) || 0;
        return [statusRank, -id];
    }

    function rankBetter(a, b) {
        var ra = inboxRowRank(a);
        var rb = inboxRowRank(b);
        for (var i = 0; i < ra.length; i++) {
            if (ra[i] < rb[i]) return true;
            if (ra[i] > rb[i]) return false;
        }
        return false;
    }

    /**
     * Keep chats glued in place. Existing ids stay where they were;
     * only brand-new chats are prepended. Message activity never reorders.
     */

    function applyStableInboxOrder(list) {
        list = list || [];
        var byId = {};
        list.forEach(function (row) {
            if (!row) return;
            var id = parseInt(row.id, 10) || 0;
            if (id > 0) byId[id] = row;
        });
        var out = [];
        var seen = {};
        (inboxStableIds || []).forEach(function (id) {
            id = parseInt(id, 10) || 0;
            if (id > 0 && byId[id] && !seen[id]) {
                out.push(byId[id]);
                seen[id] = true;
            }
        });
        // Truly new conversations (first time in this session/tab) — show at top once
        var newcomers = [];
        list.forEach(function (row) {
            if (!row) return;
            var id = parseInt(row.id, 10) || 0;
            if (id > 0 && !seen[id]) {
                newcomers.push(row);
                seen[id] = true;
            }
        });
        out = newcomers.concat(out);
        inboxStableIds = out.map(function (row) {
            return parseInt(row.id, 10) || 0;
        }).filter(function (id) { return id > 0; });
        return out;
    }

    function collapseInboxConversations(list) {
        list = list || [];
        var parent = [];
        var i;
        for (i = 0; i < list.length; i++) {
            parent[i] = i;
        }
        function find(x) {
            return parent[x] === x ? x : (parent[x] = find(parent[x]));
        }
        function union(a, b) {
            a = find(a);
            b = find(b);
            if (a !== b) {
                parent[b] = a;
            }
        }
        var keyMap = {};
        list.forEach(function (row, idx) {
            if (!row) return;
            inboxIdentityKeys(row).forEach(function (key) {
                if (keyMap[key] !== undefined) {
                    union(keyMap[key], idx);
                } else {
                    keyMap[key] = idx;
                }
            });
        });
        var best = {};
        list.forEach(function (row, idx) {
            if (!row) return;
            var g = find(idx);
            if (!best[g] || rankBetter(row, best[g])) {
                best[g] = row;
            }
        });
        var collapsed = Object.keys(best).map(function (k) { return best[k]; });
        // Never sort by last_message_at — keep positions stable
        return applyStableInboxOrder(collapsed);
    }
