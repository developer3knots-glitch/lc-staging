/**
 * assets/js/admin-traffic/02-admin-traffic.js — split from admin-traffic.js
 */
    function startSupervise(btn) {
        var convId = parseInt(btn.getAttribute('data-supervise-id'), 10) || 0;
        if (convId < 1 || btn.classList.contains('is-on') || btn.disabled) return;
        btn.disabled = true;
        fetch(base + '/api/agent-supervise.php', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'same-origin',
            body: JSON.stringify({ conversation_id: convId })
        })
            .then(function (r) { return r.json(); })
            .then(function (data) {
                if (!data || !data.success) {
                    throw new Error((data && data.error) || 'Could not start supervise');
                }
                supervisingIds[convId] = true;
                allVisitors = allVisitors.map(function (row) {
                    if ((parseInt(row.conversation_id, 10) || 0) !== convId) return row;
                    return Object.assign({}, row, { is_supervising: true });
                });
                paintPage();
            })
            .catch(function (err) {
                btn.disabled = false;
                window.alert(err && err.message ? err.message : 'Could not start supervise');
            });
    }

    function unblockVisitorIp(btn) {
        var ip = (btn.getAttribute('data-unblock-ip') || '').trim();
        var conversationId = parseInt(btn.getAttribute('data-conversation-id'), 10) || 0;
        if (!ip && conversationId < 1) return;
        if (!window.confirm('Unblock ' + (ip || 'this IP') + '? The visitor will be able to use the chat widget again.')) {
            return;
        }
        btn.disabled = true;
        var prevHtml = btn.innerHTML;
        btn.innerHTML = '…';
        var body = conversationId > 0
            ? { conversation_id: conversationId }
            : { ip_address: ip };
        fetch(base + '/api/agent-unblock-ip.php', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'same-origin',
            body: JSON.stringify(body)
        })
            .then(function (r) { return r.json(); })
            .then(function (data) {
                if (!data || !data.success) {
                    throw new Error((data && data.error) || 'Unable to unblock');
                }
                var clearedIp = data.ip_address || ip;
                allVisitors = allVisitors.map(function (row) {
                    if ((row.ip || '') === clearedIp) {
                        return Object.assign({}, row, { ip_blocked: false });
                    }
                    return row;
                });
                paintPage();
            })
            .catch(function (err) {
                btn.disabled = false;
                btn.innerHTML = prevHtml;
                window.alert(err && err.message ? err.message : 'Unable to unblock this IP.');
            });
    }

    function showStartedChat(visitorId, data) {
        visitorId = parseInt(visitorId, 10) || 0;
        var convId = parseInt(data && data.conversation_id, 10) || 0;
        var chatUrl = (data && data.chat_url) || (convId ? ('chats.php?id=' + encodeURIComponent(String(convId))) : '');
        if (visitorId < 1 || !chatUrl) return;
        var agentId = parseInt(data && data.agent_id, 10) || myAgentId;
        var agentName = String((data && data.agent_name) || '').trim();
        if (!agentName) {
            var nameEl = document.querySelector('.lc-agent-name');
            agentName = nameEl ? String(nameEl.textContent || '').trim() : '';
        }
        var target = null;
        allVisitors.forEach(function (row) {
            if ((parseInt(row.visitor_id, 10) || 0) === visitorId) target = row;
        });
        var ip = target && target.ip ? String(target.ip) : '';
        var brandId = target ? (parseInt(target.brand_id, 10) || 0) : 0;
        allVisitors = allVisitors.map(function (row) {
            var sameVisitor = (parseInt(row.visitor_id, 10) || 0) === visitorId;
            var rowBrand = parseInt(row.brand_id, 10) || 0;
            var sameIpSameBrand = ip !== '' && brandId > 0 && rowBrand === brandId
                && String(row.ip || '') === ip && row.status === 'browsing';
            if (!sameVisitor && !sameIpSameBrand) return row;
            return Object.assign({}, row, {
                status: 'chatting',
                activity_label: 'Chatting',
                conversation_id: convId,
                conversation_status: 'active',
                chat_url: chatUrl,
                same_ip_chat_url: null,
                agent_id: agentId,
                agent_name: agentName || row.agent_name || ''
            });
        });
        paintPage();
    }

    function startChatWithVisitor(visitorId, brandId, btn, sendGreeting) {
        visitorId = parseInt(visitorId, 10) || 0;
        brandId = parseInt(brandId, 10) || 0;
        if (visitorId < 1) return;
        if (btn) {
            btn.disabled = true;
            btn.classList.add('is-loading');
        }
        fetch(base + '/api/agent-start-chat.php', {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                visitor_id: visitorId,
                brand_id: brandId,
                greeting: sendGreeting ? 1 : 0
            })
        })
            .then(function (r) { return r.text(); })
            .then(function (text) {
                var data = null;
                try {
                    data = JSON.parse(text);
                } catch (parseErr) {
                    throw new Error('Could not start chat');
                }
                if (!data || !data.success || !data.chat_url) {
                    throw new Error((data && data.error) || 'Could not start chat');
                }
                showStartedChat(visitorId, data);
            })
            .catch(function (err) {
                if (btn) {
                    btn.disabled = false;
                    btn.classList.remove('is-loading');
                }
                window.alert(err && err.message ? err.message : 'Could not start chat');
            });
    }

    function agentCell(name) {
        var n = String(name || '').trim();
        if (!n || n === '—') {
            return '<span class="lc-traffic-muted">—</span>';
        }
        return (
            '<span class="lc-traffic-agent">' +
                '<span class="lc-traffic-agent-av" style="background:' + colorFor(n) + '">' + esc(n.charAt(0).toUpperCase()) + '</span>' +
                '<span>' + esc(n) + '</span>' +
            '</span>'
        );
    }

    function deviceTypeIcon(type) {
        var t = String(type || '').toLowerCase();
        if (t === 'mobile') return 'ti-device-mobile';
        if (t === 'tablet') return 'ti-device-tablet';
        if (t === 'desktop') return 'ti-device-desktop';
        return 'ti-devices';
    }

    function deviceCell(row) {
        var kind = (row.device || '').trim();
        var browser = (row.device_browser || '').trim();
        var os = (row.device_os || '').trim();
        var label = (row.device_label || '').trim();
        var unknown = (!kind || kind === 'Unknown') && (!browser || browser === 'Unknown') && (!os || os === 'Unknown');
        if (unknown) {
            return '<span class="lc-traffic-muted">—</span>';
        }
        var typeClass = 'is-' + String(kind || 'unknown').toLowerCase().replace(/\s+/g, '-');
        var meta = [];
        if (browser && browser !== 'Unknown') meta.push(browser);
        if (os && os !== 'Unknown') meta.push(os);
        return (
            '<div class="lc-traffic-device ' + typeClass + '" title="' + esc(label || '') + '">' +
                '<span class="lc-traffic-device-icon" aria-hidden="true"><i class="ti ' + deviceTypeIcon(kind) + '"></i></span>' +
                '<div class="lc-traffic-device-text">' +
                    '<strong>' + esc(kind || 'Device') + '</strong>' +
                    (meta.length ? '<span>' + esc(meta.join(' · ')) + '</span>' : '') +
                '</div>' +
            '</div>'
        );
    }

    function totalPages() {
        return Math.max(1, Math.ceil(allVisitors.length / pageSize));
    }
