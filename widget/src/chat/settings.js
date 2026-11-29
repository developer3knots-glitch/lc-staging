/**
 * chat/settings.js — Widget settings sync + realtime reconnect hooks
 */
    function applyWidgetSettings(data) {
        if (!data) return;
        applyVisitorIdentityFromResponse(data);
        if (!data.settings) return;
        settings = data.settings;
        if (settings.prechat_form && typeof settings.prechat_form === 'object') {
            prechatFormConfig = settings.prechat_form;
            paintPrechatChrome();
            paintPrechatFields(false);
        }
        serverIdentityComplete = !!data.visitor_identity_complete;
        var nextName = String(data.visitor_name || '').trim();
        var nextEmail = String(data.visitor_email || '').trim();
        var nextPhone = String(data.visitor_phone || '').trim();
        // Never wipe a known session identity with empty settings_only payloads.
        if (nextName) serverVisitorName = nextName;
        if (nextEmail) serverVisitorEmail = nextEmail;
        if (nextPhone) serverVisitorPhone = nextPhone;
        if (serverIdentityComplete || visitorHasKnownIdentity()) {
            serverIdentityComplete = true;
        }
        if (forceNewChat) {
            // Explicit "Start a new chat" — ignore server closed/live ids until new thread starts
            serverLiveConversationId = 0;
            serverLiveConversationStatus = '';
        } else {
            serverLiveConversationId = (data.conversation_id)
                ? (parseInt(data.conversation_id, 10) || 0)
                : 0;
            serverLiveConversationStatus = String(data.conversation_status || '').toLowerCase();
            // has_active_chat means waiting|active — keep id even for closed same-day ticket
            if (!serverLiveConversationId && data.has_active_chat && data.conversation_id) {
                serverLiveConversationId = parseInt(data.conversation_id, 10) || 0;
            }
        }
        if (settings.prechat_form_enabled !== undefined) {
            var pf = settings.prechat_form_enabled;
            prechatFormEnabled = pf === true || pf === 1 || pf === '1';
        }
        applyTicketFeatureFlags(settings.ticket_display_enabled, settings.ticket_resume_enabled);
        var realtimeChanged = false;
        if (data.realtime) {
            var nextMode = data.realtime.mode || 'poll';
            var nextUrl = data.realtime.wsUrl || '';
            realtimeChanged = (realtimeConfig.mode !== nextMode) || (realtimeConfig.wsUrl !== nextUrl);
            realtimeConfig = data.realtime;
            // Modest backup while WS carries live traffic (poll mode uses liveSync 1s)
            // Respect server 0 (WS-only). Never coerce falsy 0 → 3000 poll.
            if (realtimeConfig.backupPollMs === undefined || realtimeConfig.backupPollMs === null) {
                realtimeConfig.backupPollMs = 0;
            }
        }
        // Only reconnect when mode/URL actually changed — never flap on settings sync
        if (realtimeChanged) {
            loadRealtimeScript(function () {
                if (conversationId) initVisitorRealtime();
            });
        } else if (conversationId && !(realtimeClient && realtimeClient.shouldRun)) {
            loadRealtimeScript(function () {
                initVisitorRealtime();
            });
        }
        if (conversationId && !chatClosed) {
            startLiveMessageSync();
        }
        syncPrechatGateUi();
        // Presence invites only while browsing — never while a chat socket owns the WS
        if (!(parseInt(conversationId, 10) > 0)) {
            initVisitorPresenceRealtime();
        } else {
            tearDownPresenceClient();
            ensureVisitorConvChannel();
        }
        var name = settings.site_name || 'LiveChat';
        document.getElementById('lc-panel-title').textContent = name;
        document.getElementById('lc-toolbar-brand').textContent = name;
        var agentName = document.getElementById('lc-panel-agent-name');
        if (agentName && !(currentAgent && currentAgent.name)) agentName.textContent = name;
        var brandColor = settings.widget_color || '#6FD943';
        document.documentElement.style.setProperty('--lcw-primary', brandColor);
        document.documentElement.style.setProperty('--lcw-agent-accent', brandColor);
        applyWidgetTheme();
        if (settings.poll_interval_ms) {
            pollMs = Math.max(800, parseInt(settings.poll_interval_ms, 10) || 1500);
        }
        resetVisitorPollTimers();
        startSettingsSync();
        syncTicketFeatureUi();
        updatePrechatStatus(data.agents_online || 0);
        syncIdleWelcomeFromBrand();
    }

    function fetchWidgetSettings(done) {
        return fetch(siteUrl + '/api/widget-init.php', {
            method: 'POST',
            headers: apiHeaders({ 'Content-Type': 'application/json' }),
            body: JSON.stringify({
                visitor_uid: visitorUid,
                brand_key: brandKey,
                page_url: window.location.href,
                website_url: '',
                public_ipv4: publicIpv4,
                settings_only: true
            })
        })
        .then(function (r) { return r.json().then(function (data) { return { ok: r.ok, data: data }; }); })
        .then(function (res) {
            var data = res && res.data;
            if (data && isWidgetIpBlockedError(data)) {
                hideWidgetForBlockedIp();
                return data;
            }
            if (data && data.success && done) {
                done(data);
            }
            return data;
        })
        .catch(function () {});
    }

    function refreshWidgetSettings() {
        fetchWidgetSettings(function (data) {
            var prevUid = visitorUid;
            applyWidgetSettings(data);
            // New IP minted a new visitor — re-run entry (form / idle), do not keep old chat UI.
            if (data && (data.visitor_uid_rotated || (data.visitor_uid && data.visitor_uid !== prevUid))) {
                entryRouted = false;
                routeVisitorEntry(data);
                return;
            }
            // Same-IP / other-tab live thread: always join waiting|active (even minimized).
            var liveId = (data && data.has_active_chat) ? (parseInt(data.conversation_id, 10) || 0) : 0;
            var status = String((data && data.conversation_status) || '').toLowerCase();
            var currentId = parseInt(conversationId, 10) || 0;
            if (!forceNewChat && liveId > 0 && (status === 'active' || status === 'waiting')
                && currentId !== liveId
                && !chatInitInFlight && !proactiveInviteInFlight) {
                var silentJoin = !(isOpen || isIdleLandingVisible());
                entryRouted = true;
                forceNewChat = false;
                acceptProactiveInvite({ conversation_id: liveId, silent: silentJoin });
            } else if (!forceNewChat && liveId > 0 && liveId === currentId
                && status === 'waiting' && !chatClosed && !resumeDraft && !isWaitingForAgent) {
                updateHeaderAgent(null);
                currentAgent = { name: '', avatar: null };
                setWaitingState(true, { soft: false });
                updateStatus('Connecting to live agent...', agentsOnline > 0);
            }
            try { ensureWidgetTabSync(); } catch (eTab) {}
        });
    }

    function loadWidgetSettings() {
        fetchWidgetSettings(function (data) {
            routeVisitorEntry(data);
        });
    }
