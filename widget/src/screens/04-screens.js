/* widget/src/screens/04-screens.js — part 4 of 04-screens.js */
    /** Instant Online/Away from WS team.presence (no settings HTTP poll). */
    function applyTeamPresence(payload) {
        if (!payload) return;
        var brandId = parseInt((settings && settings.brand_id) || 0, 10) || 0;
        var payloadBrand = parseInt(payload.brand_id, 10) || 0;
        if (brandId > 0 && payloadBrand > 0 && brandId !== payloadBrand) return;
        if (payload.agents_online === undefined && payload.agentsOnline === undefined) return;
        var next = parseInt(payload.agents_online !== undefined ? payload.agents_online : payload.agentsOnline, 10) || 0;
        updatePrechatStatus(next);
        if ((parseInt(conversationId, 10) || 0) > 0 && !chatClosed && isWaitingForAgent) {
            updateStatus('Connecting to live agent...', next > 0);
        }
    }

    function bindTeamPresenceHandlers(client) {
        if (!client || client._lcTeamPresenceBound) return;
        client._lcTeamPresenceBound = true;
        client.on('team.presence', function (payload) {
            applyTeamPresence(payload || {});
        });
        client.on('agent.presence', function () {
            // Staff-only event may also arrive on shared sockets — refresh via count if present
        });
        client.on('event', function (msg) {
            if (!msg || !msg.event) return;
            if (msg.event === 'team.presence') {
                applyTeamPresence(msg.data || {});
            }
        });
    }

    function getSettingsSyncMs() {
        return Math.max(10000, Math.min(30000, (pollMs || 1500) * 8));
    }

    function startSettingsSync() {
        if (settingsSyncTimer) {
            clearInterval(settingsSyncTimer);
            settingsSyncTimer = null;
        }
        // WS-only: settings loaded on init / visibility — no interval poll
        if (!window.__lcSettingsVisBound) {
            window.__lcSettingsVisBound = true;
            document.addEventListener('visibilitychange', function () {
                if (document.visibilityState === 'visible') {
                    refreshWidgetSettings();
                }
            });
        }
    }

    function isTicketReferenceMessage(m) {
        return !!(m && m.sender_type === 'system' && (m.message || '').indexOf('support ticket reference') !== -1);
    }

    function syncTicketMessagesVisibility() {
        var box = document.getElementById('lc-panel-messages');
        if (!box) return;
        box.querySelectorAll('[data-ticket-ref-msg]').forEach(function (el) {
            el.style.display = ticketDisplayEnabled ? '' : 'none';
        });
    }

    function applyTicketFeatureFlags(display, resume) {
        var prevDisplay = ticketDisplayEnabled;
        var prevResume = ticketResumeEnabled;
        ticketDisplayEnabled = !!display;
        ticketResumeEnabled = !!resume;
        if (prevDisplay === ticketDisplayEnabled && prevResume === ticketResumeEnabled) {
            return false;
        }
        if (prevResume && !ticketResumeEnabled) {
            hideTicketResumePanel();
        }
        syncTicketFeatureUi();
        if (ticketDisplayEnabled && !prevDisplay && currentReference) {
            updateWidgetReference(currentReference);
        }
        return true;
    }

    function syncTicketFeatureUi() {
        var resumeWrap = document.getElementById('lc-ticket-resume-wrap');
        var endedBtn = document.getElementById('lc-resume-ticket');
        var refWrap = document.getElementById('lc-panel-ref');
        var endedRef = document.getElementById('lc-ended-ref');
        if (resumeWrap) resumeWrap.style.display = ticketResumeEnabled ? '' : 'none';
        if (endedBtn) {
            if (conversationId) {
                endedBtn.style.display = '';
                endedBtn.hidden = false;
                endedBtn.textContent = 'Resume chat';
            } else {
                endedBtn.style.display = ticketResumeEnabled ? '' : 'none';
                if (!ticketResumeEnabled) endedBtn.hidden = true;
            }
        }
        var menuResume = document.getElementById('lc-menu-resume-ticket');
        if (menuResume) menuResume.style.display = ticketResumeEnabled ? '' : 'none';
        var toolbarMenuWrap = document.getElementById('lc-toolbar-menu-wrap');
        if (toolbarMenuWrap) toolbarMenuWrap.style.display = ticketResumeEnabled ? '' : 'none';
        if (!ticketDisplayEnabled) {
            if (refWrap) refWrap.hidden = true;
            if (endedRef) endedRef.hidden = true;
        } else if (currentReference) {
            updateWidgetReference(currentReference);
        }
        syncTicketMessagesVisibility();
    }

    function applyWidgetTheme() {
        var panel = document.getElementById('lc-panel');
        if (!panel) return;
        var theme = (settings && settings.widget_theme) ? String(settings.widget_theme).toLowerCase() : 'dark';
        if (theme !== 'light') theme = 'dark';
        panel.classList.remove('lcw-theme-dark', 'lcw-theme-light');
        panel.classList.add(theme === 'light' ? 'lcw-theme-light' : 'lcw-theme-dark');
    }

    function isVisitorWsLive() {
        if (!(realtimeClient && typeof realtimeClient.isConnected === 'function' && realtimeClient.isConnected())) {
            return false;
        }
        var cid = parseInt(conversationId, 10) || 0;
        if (cid < 1) return true;
        // Server-acked conv: OR visitor: — enough to treat socket as live path
        // (45s frame check was flipping false → 1s visitor-poll while WS still 101)
        if (typeof realtimeClient.hasChannel === 'function') {
            var onConv = realtimeClient.hasChannel('conv:' + cid);
            var vCh = visitorUid
                ? ('visitor:' + String(visitorUid).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64))
                : '';
            var onVisitor = vCh ? realtimeClient.hasChannel(vCh) : false;
            return !!(onConv || onVisitor);
        }
        return true;
    }

    function resetVisitorPollTimers() {
        // No HTTP polling while WebSocket is the live path.
        if (pollTimer) clearInterval(pollTimer);
        pollTimer = null;
    }

    function maxDomMessageId() {
        var box = document.getElementById('lc-panel-messages');
        if (!box) return 0;
        var maxDom = 0;
        box.querySelectorAll('[data-msg-id]').forEach(function (el) {
            var id = parseInt(el.getAttribute('data-msg-id'), 10) || 0;
            if (id > 0 && id < 100000000 && id > maxDom) maxDom = id;
        });
        return maxDom;
    }

    /**
     * Highest painted id with NO holes below it in the DOM.
     * Critical: visitor's own new message id must not skip unpainted agent msgs
     * (e.g. painted [50, 102] → return 50 so poll fetches 51..101).
     */
    function contiguousPollAfterId() {
        var box = document.getElementById('lc-panel-messages');
        if (!box) return 0;
        var ids = [];
        box.querySelectorAll('[data-msg-id]').forEach(function (el) {
            var id = parseInt(el.getAttribute('data-msg-id'), 10) || 0;
            if (id > 0 && id < 100000000) ids.push(id);
        });
        if (!ids.length) return 0;
        ids.sort(function (a, b) { return a - b; });
        // Dedupe
        var uniq = [];
        for (var i = 0; i < ids.length; i++) {
            if (!uniq.length || uniq[uniq.length - 1] !== ids[i]) uniq.push(ids[i]);
        }
        var cursor = uniq[0];
        for (var j = 1; j < uniq.length; j++) {
            if (uniq[j] > cursor + 1) {
                // Hole — poll from here so missing agent bubbles are fetched
                return cursor;
            }
            cursor = uniq[j];
        }
        return cursor;
    }

    function syncCursorFromDom() {
        var contiguous = contiguousPollAfterId();
        var maxDom = maxDomMessageId();
        // Prefer contiguous (gap-safe). Never keep lastMsgId past a DOM hole.
        if (contiguous > 0 && lastMsgId > contiguous) {
            lastMsgId = contiguous;
            persistLastMsgId(lastMsgId);
        } else if (maxDom > 0 && lastMsgId > maxDom) {
            lastMsgId = maxDom;
            persistLastMsgId(lastMsgId);
        }
    }
