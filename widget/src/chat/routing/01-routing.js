/* widget/src/chat/routing/01-routing.js — part 1 of routing.js */
/**
 * chat/routing.js — Entry routing, prechat, start direct chat
 */
    function routeVisitorEntry(data, options) {

/* LC widget module: 06-routing.js — Entry routing, start chat, prechat submit */
        options = options || {};
        if (!data || !data.success) return;
        applyWidgetSettings(data);
        // Nobody online → Away form only for a brand-new entry (no live/waiting thread).
        // Waiting chats must open Connecting so the agent can join over WS.
        var liveStatusNow = String(serverLiveConversationStatus || '').toLowerCase();
        var serverIdNow = parseInt(serverLiveConversationId, 10) || 0;
        var openIdNow = parseInt(conversationId, 10) || 0;
        var storedIdNow = parseInt(getStoredConversationId(), 10) || 0;
        var keepLiveThread = (liveStatusNow === 'active' || liveStatusNow === 'waiting')
            && (serverIdNow > 0 || openIdNow > 0 || storedIdNow > 0);
        if (agentsAreOffline() && !keepLiveThread && !bootHoldForChat && !chatInitInFlight && !storedIdNow) {
            entryRouted = true;
            var thanksNow = readAwayThanksId();
            if (thanksNow > 0 && serverIdNow === thanksNow && liveStatusNow === 'waiting') {
                showAwayThanks();
            } else {
                showAwayForm();
            }
            scheduleAutoOpenOnLoad();
            requestBrowserGeo();
            markWidgetViewReady();
            return;
        }
        // First successful route wins — later settings fetches must not blink form ↔ idle.
        // Also: user already clicked Let's chat / started compose — never reset.
        if (entryRouted) {
            scheduleAutoOpenOnLoad();
            markWidgetViewReady();
            return;
        }
        if (!isIdleLandingVisible() && (conversationId || chatInitInFlight || chatComposerActive())) {
            entryRouted = true;
            scheduleAutoOpenOnLoad();
            markWidgetViewReady();
            return;
        }
        // Reload resume already running — never paint idle over it.
        if (bootHoldForChat || chatInitInFlight || pendingResumeConvId) {
            entryRouted = true;
            scheduleAutoOpenOnLoad();
            markWidgetViewReady();
            return;
        }
        entryRouted = true;

        // "Start a new chat" — never auto-resume the closed session into a half-built panel.
        if (options.forceNew) {
            pendingResumeConvId = null;
            serverLiveConversationId = 0;
            serverLiveConversationStatus = '';
            persistConversationId(null);
            persistChatToken('');
            paintFreshChatEntry();
            scheduleAutoOpenOnLoad();
            return;
        }

        // sessionStorage already clears when the tab closes — always resume if present.
        // Do NOT wipe on "non-reload" navigations; that was dropping chats on refresh.
        var resumeId = parseInt(getStoredConversationId() || pendingResumeConvId || 0, 10) || 0;
        if (resumeId > 0) {
            pendingResumeConvId = resumeId;
        }

        var liveId = serverLiveConversationId || resumeId || 0;
        var liveStatus = serverLiveConversationStatus;

        // Prefer server-owned live id; sessionStorage alone must not force a closed "Thanks" screen
        var serverId = serverLiveConversationId || 0;

        // Same-tab resume id always wins over a rotated-uid idle paint. Token/IP
        // checks on widget-init decide ownership — do not clear the thread here.
        if (resumeId > 0 && !options.forceNew) {
            pendingResumeConvId = resumeId;
            beginResumeTranscriptGate();
            hideIdleIntro();
            // Closed thread must not open a live composer while init is in flight.
            // widget-init then keeps Thanks (visitor) or the locked close (agent).
            if (liveStatus !== 'closed') {
                showChatView();
            }
            showChatLoading('Loading chat...', 'Waiting for chat to load');
            initChat({ resumeConversationId: resumeId });
            scheduleAutoOpenOnLoad();
            markWidgetViewReady();
            return;
        }

        // New IP / rotated identity with no stored chat → fresh entry only
        if (data.visitor_uid_rotated) {
            bootHoldForChat = false;
            pendingResumeConvId = null;
            serverLiveConversationId = 0;
            serverLiveConversationStatus = '';
            persistConversationId(null);
            persistChatToken('');
            paintFreshChatEntry();
            scheduleAutoOpenOnLoad();
            return;
        }

        var thanksId = readAwayThanksId();
        if ((parseInt(agentsOnline, 10) || 0) > 0 && thanksId) {
            try { sessionStorage.removeItem(AWAY_THANKS_KEY); } catch (eThanks) {}
            thanksId = 0;
        }

        // Offline message already sent — keep the thank-you screen until an agent is online.
        if ((parseInt(agentsOnline, 10) || 0) < 1 && thanksId > 0
            && serverId === thanksId && liveStatus === 'waiting') {
            showAwayThanks();
            scheduleAutoOpenOnLoad();
            markWidgetViewReady();
            return;
        }

        // Already-started chat (waiting queue OR active with agent) → open thread now.
        if (serverId > 0 && (liveStatus === 'active' || liveStatus === 'waiting' || liveStatus === 'closed')) {
            pendingResumeConvId = serverId;
            beginResumeTranscriptGate();
            hideIdleIntro();
            showChatView();
            showChatLoading('Loading chat...', 'Waiting for chat to load');
            initChat({ resumeConversationId: serverId });
            scheduleAutoOpenOnLoad();
            markWidgetViewReady();
            return;
        }

        if (serverId > 0) {
            pendingResumeConvId = serverId;
        }

        if ((parseInt(agentsOnline, 10) || 0) < 1) {
            showAwayForm();
            scheduleAutoOpenOnLoad();
            requestBrowserGeo();
            markWidgetViewReady();
            return;
        }

        if (prechatFormEnabled) {
            if (visitorHasKnownIdentity()) {
                showIdleChatReady({ keepResume: true });
                scheduleAutoOpenOnLoad();
                requestBrowserGeo();
                markWidgetViewReady();
                return;
            }
            showPrechatForm(true);
            scheduleAutoOpenOnLoad();
            requestBrowserGeo();
            markWidgetViewReady();
            return;
        }

        showIdleChatReady({ keepResume: true });
        scheduleAutoOpenOnLoad();
        scheduleWelcomeEngagement();
        requestBrowserGeo();
        markWidgetViewReady();
    }

    function beginNewConversationFlow(options) {
        options = options || {};
        entryRouted = false;
        fetchWidgetSettings(function (data) {
            routeVisitorEntry(data, options);
        });
    }

    function brandWelcomeText() {
        return String((settings && settings.welcome_message) || '').trim();
    }

    function idleWelcomeText() {
        var welcome = brandWelcomeText();
        var offline = String((settings && settings.offline_message) || '').trim();
        if ((parseInt(agentsOnline, 10) || 0) > 0) {
            return welcome;
        }
        return offline || welcome;
    }

    function isRemovedBrandWelcome(m) {
        if (!m || m._idlePreview || (m.sender_type || '') !== 'system') return false;
        if (brandWelcomeText() !== '') return false;
        return String(m.message || '').trim() === 'Hi! How can we help you today?';
    }
