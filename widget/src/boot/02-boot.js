/* widget/src/boot/02-boot.js — part 2 of 01-boot-core.js */
    var conversationId = null;
    var publicIpv4 = '';
    var chatInitInFlight = false;
    var lastMsgId = 0;
    var pendingHistoryWipe = false;
    var historyRetryTimer = null;
    var stickToBottom = true;
    var pollTimer = null;
    var visitorReopenTimer = null;
    var realtimeClient = null;
    /** @type {EventSource|null} */
    var visitorSse = null;
    var visitorSseUrl = '';
    var visitorSseBoundConv = 0;
    var visitorSseRetryTimer = null;
    /** MySQL long-poll — primary agent→visitor delivery (independent of WS/SSE). */
    var visitorWaitActive = false;
    var visitorWaitAbort = null;
    var visitorWaitGen = 0;
    var visitorWaitRetryTimer = null;
    var presenceClient = null;
    var realtimeBoundConvId = 0;
    var realtimeConfig = { mode: 'poll', wsUrl: '', backupPollMs: 15000 };
    var proactiveInviteInFlight = false;
    var pollMs = 1500;
    var visitorSoundsEnabled = true;
    var transcriptSentConvId = null;
    var transcriptDeferredConvId = null;
    var transcriptEmailForClose = '';
    var fullHistoryMode = false;
    var isOpen = false;
    /** Bumps on every open/minimize so late reassert timers cannot overwrite the new status. */
    var presenceEpoch = 0;
    var minimizeReassertTimers = [];
    var clearPendingPresence = function () {};

    function clearMinimizeReassertTimers() {
        for (var ti = 0; ti < minimizeReassertTimers.length; ti++) {
            try { clearTimeout(minimizeReassertTimers[ti]); } catch (eT) {}
        }
        minimizeReassertTimers = [];
    }

    function bumpPresenceEpoch() {
        clearMinimizeReassertTimers();
        try { clearPendingPresence(); } catch (eP) {}
        presenceEpoch += 1;
        return presenceEpoch;
    }

    /** True only when the chat panel is actually visible — Active presence requires this. */
    function isChatPanelOpen() {
        if (!isOpen) return false;
        var panel = document.getElementById('lc-panel');
        if (!panel) return false;
        // openPanel uses display:flex !important — check computed style, not only inline.
        var display = '';
        try { display = window.getComputedStyle(panel).display; } catch (eCs) { display = panel.style.display; }
        if (display === 'none' || panel.hidden) {
            // Self-heal: DOM closed but flag lagged (keeps presence from sticking on Active).
            isOpen = false;
            return false;
        }
        return true;
    }
    var chatClosed = false;
    /** Resume opened the closed transcript + composer. Connecting waits for the first send. */
    var resumeDraft = false;
    var resumeDraftSend = false;
    var chatToken = '';
    var widgetLoadedAt = 0;
    var sendCooldownUntil = 0;
    var visitorTextInFlight = 0;
    var visitorSendSeq = 0;
    var lastTransientErrorAt = 0;
    var lastTransientErrorText = '';
    var CONV_STORAGE_KEY = 'lc_active_conv_' + brandKey;
    var PANEL_OPEN_KEY = 'lc_panel_open_' + brandKey;
    var LAST_MSG_KEY = 'lc_last_msg_' + brandKey;
    var TOKEN_STORAGE_KEY = 'lc_chat_token_' + brandKey;
    var RELOAD_FLAG_KEY = 'lc_reload_' + brandKey;
    var SITE_NAV_FLAG_KEY = 'lc_site_nav_' + brandKey;
    var leaveCloseSent = false;
    var resumeGraceUntil = 0;
    /** After visitor X-close: ignore stale active/waiting polls until close API lands. */
    var visitorCloseGraceUntil = 0;
    /** Bumped on Start new chat so late visitor-close callbacks cannot re-flash ended UI. */
    var visitorCloseEpoch = 0;
    /**
     * After reopen/continue/join: ignore closed frames whose message_id is <= this watermark
     * (late chat.closed retries were flipping soft-close + agent Closed↔Unassigned).
     * New closes always have a higher message_id and still apply immediately.
     */
    var ignoreClosedBelowMsgId = 0;
    /** Fallback when a stale closed frame has no message_id (status-only retry). */
    var ignoreClosedStatusUntil = 0;
    /**
     * Boot of a chat the server says is still open. Ignore replayed close frames
     * until the history seed sets the watermark. A newer close still applies after that.
     */
    var deferHistoryCloseLines = false;
    var settings = { widget_color: '#6FD943', site_name: 'LiveChat', poll_interval_ms: 1500 };
    var currentAgent = { name: '', avatar: null };
    var currentReference = '';
    var agentsOnline = 0;
    var isWaitingForAgent = false;
    var ticketResumeAwaitingAgent = false;
    var lastDateLabel = '';
    var teaserTimer = null;
    var welcomeTimer = null;
    var autoOpenTimer = null;
    var TEASER_KEY = 'lc_teaser_dismissed_' + brandKey;
    var welcomePushPending = false;
    var visitorUploadBusy = false;
    var pendingAttachments = [];
    var pendingAttachSeq = 0;
    var ticketDisplayEnabled = false;
    var ticketResumeEnabled = false;
    var prechatFormEnabled = false; // default: direct chat (matches server)
    var awayFormMode = false;
    var AWAY_THANKS_KEY = 'lc_away_thanks_' + brandKey;
    var serverIdentityComplete = false;
    var serverVisitorName = '';
    var serverVisitorEmail = '';
    var serverVisitorPhone = '';
    var prechatFormConfig = null;
    var prechatPaintKey = '';
    var serverLiveConversationId = 0;
    var serverLiveConversationStatus = '';
    var pendingResumeConvId = null;
    var forceNewChat = false;
    var entryRouted = false; // lock first entry decision so settings sync cannot flip form ↔ idle
    var settingsSyncTimer = null;
    var ownTypingActive = false;
    var typingHeartbeatTimer = null;
    var typingIdleTimer = null;
    var lastTypingDraft = '';
    var lastTypingPostAt = 0;

    // Remove legacy localStorage keys (older widget stored chat in localStorage)
    try {
        localStorage.removeItem(CONV_STORAGE_KEY);
        localStorage.removeItem(PANEL_OPEN_KEY);
        localStorage.removeItem(LAST_MSG_KEY);
        localStorage.removeItem(TOKEN_STORAGE_KEY);
    } catch (ignore) {}

    setupReloadDetection();
    setupSiteNavigationDetection();
    // initPageTracker() MUST run after `var reportEngagementPresence = stub` below.
    // Calling it earlier let the stub assignment wipe the real publisher → 0 presence WS frames.
    loadNotifySoundScript();
    loadTimeScript();
    capturePublicIpv4();

    function setupSiteNavigationDetection() {
        function markIfInternalLink(e) {
            var link = e.target.closest('a');
            if (!link || !link.href) return;
            if (link.target === '_blank' || link.hasAttribute('download')) return;
            if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
            if (isSameSiteUrl(link.href)) {
                markSiteNavigation();
            }
        }

        document.addEventListener('mousedown', markIfInternalLink, true);
        document.addEventListener('touchstart', markIfInternalLink, true);
        document.addEventListener('click', markIfInternalLink, true);

        document.addEventListener('submit', function (e) {
            var form = e.target;
            if (!form || form.tagName !== 'FORM') return;
            if (form.target === '_blank') return;
            var action = form.getAttribute('action') || window.location.href;
            if (isSameSiteUrl(action)) {
                markSiteNavigation();
            }
        }, true);

        if (window.navigation && window.navigation.addEventListener) {
            window.navigation.addEventListener('navigate', function (e) {
                if (e.navigationType === 'reload' || e.navigationType === 'back_forward_cache') return;
                try {
                    // Includes back/forward within the same site (no link click).
                    if (e.destination && isSameSiteUrl(e.destination.url)) {
                        markSiteNavigation();
                    }
                } catch (err) {}
            });
        }
        // Full-page back/forward without Navigation API: history length alone is unreliable,
        // but popstate covers same-document SPA transitions before unload.
        window.addEventListener('popstate', function () {
            markSiteNavigation();
        });
    }
