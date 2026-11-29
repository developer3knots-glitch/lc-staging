/**
 * admin-chat/inbox/order.js — Stable create-order + safe collapse.
 *
 * Identity: live chats key by visitor_uid/visitor_id (never IP alone) so
 * two active office visitors never wipe each other. Closed rows may collapse
 * into the same visitor's live row.
 *
 * Display order: sticky session order; newcomers prepend once.
 * Message activity never reorders.
 */
    function inboxRowIsLive(row) {
        var status = String((row && row.status) || '');
        return status === 'waiting' || status === 'active';
    }

    function inboxIdentityKeys(row) {
        var keys = [];
        var uid = String((row && row.visitor_uid) || '').trim();
        var email = String((row && row.visitor_email) || '').trim().toLowerCase();
        var vid = parseInt((row && row.visitor_id) || 0, 10) || 0;
        var id = parseInt((row && row.id) || 0, 10) || 0;
        var live = inboxRowIsLive(row);

        // Live rows: never IP-merge (NAT / shared office IP was dropping actives).
        if (live) {
            if (uid) keys.push('uid:' + uid);
            if (vid > 0) keys.push('vid:' + vid);
            if (!keys.length) keys.push('id:' + id);
            return keys;
        }

        var ip = String((row && row.visitor_ip) || '').trim();
        if (ip && ip !== '0.0.0.0' && ip !== '127.0.0.1' && ip !== '::1') {
            keys.push('ip:' + ip);
        }
        if (uid) keys.push('uid:' + uid);
        if (vid > 0) keys.push('vid:' + vid);
        if (email && email.indexOf('@') !== -1) keys.push('em:' + email);
        if (!keys.length) {
            keys.push('id:' + id);
        }
        return keys;
    }

    function inboxIdentityKey(row) {
        return inboxIdentityKeys(row)[0];
    }

    function inboxRowRank(row) {
        var status = String((row && row.status) || '');
        // Prefer live over closed when collapsing duplicates — NOT display order.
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

    function inboxCreatedStamp(row) {
        var raw = String((row && (row.started_at || row.created_at)) || '');
        var t = Date.parse(raw);
        if (!isNaN(t)) return t;
        return parseInt((row && row.id) || 0, 10) || 0;
    }

    /**
     * Keep chats glued in place. Existing ids stay where they were;
     * only brand-new chats are prepended (newest created first among newcomers).
     * Message activity never reorders.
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
        var newcomers = [];
        list.forEach(function (row) {
            if (!row) return;
            var id = parseInt(row.id, 10) || 0;
            if (id > 0 && !seen[id]) {
                newcomers.push(row);
                seen[id] = true;
            }
        });
        newcomers.sort(function (a, b) {
            return inboxCreatedStamp(b) - inboxCreatedStamp(a);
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
            if (a === b) return;
            // Never merge two live chats — both must stay in All.
            if (inboxRowIsLive(list[a]) && inboxRowIsLive(list[b])) {
                return;
            }
            parent[b] = a;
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
        return applyStableInboxOrder(collapsed);
    }
