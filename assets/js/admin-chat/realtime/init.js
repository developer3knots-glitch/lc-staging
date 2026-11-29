/**
 * admin-chat/48-realtime-init.js — initAgentRealtime (connect only)
 */
    function fetchAgentRealtimeToken() {
        return fetch(base + '/api/realtime-token.php', { credentials: 'same-origin' })
            .then(function (r) { return r.json(); })
            .then(function (data) {
                if (data && data.realtime) {
                    window.LC_REALTIME = data.realtime;
                }
                return (data && data.success && data.token) ? data.token : '';
            })
            .catch(function () { return ''; });
    }

    function initAgentRealtime() {
        var cfg = window.LC_REALTIME || {};
        if (cfg.mode !== 'ws' || !cfg.wsUrl || !window.LCRealtime) return;
        fetchAgentRealtimeToken().then(function (token) {
            if (!token) return;
            if (realtimeClient && realtimeClient.disconnect) {
                realtimeClient.disconnect();
            }
            realtimeClient = window.LCRealtime.create({
                mode: 'ws',
                wsUrl: cfg.wsUrl || (window.LC_REALTIME && window.LC_REALTIME.wsUrl) || '',
                token: token,
                getToken: fetchAgentRealtimeToken
            });
            bindAgentRealtimeHandlers(realtimeClient);
            if (selectedId) syncRealtimeConversationChannel(selectedId);
            realtimeClient.connect();
        });
    }
