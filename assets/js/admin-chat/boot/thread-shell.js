/**
 * admin-chat/03-thread-shell.js — Thread open shell + supervise bar
 */
    var stickToBottom = true;
    var pollTimer = null;
    var listTimer = null;
    var realtimeClient = null;
    var cannedLoaded = false;
    var lastDetailsMapKey = '';
    var lastDetailsMapConvId = 0;
    var lastJourneyId = 0;

    var listEl = document.getElementById('lc-conversation-list');
    var inboxClickLock = false;
    var inboxClickLockTimer = null;
    var messagesEl = document.getElementById('lc-messages');
    var emptyEl = document.getElementById('lc-chat-empty');
    var activeEl = document.getElementById('lc-chat-active');

    function setInboxReturnVisible(show) {
        var phone = false;
        try { phone = window.matchMedia('(max-width: 900px)').matches; } catch (eMq) {}
        var on = !!(show && phone);
        document.body.classList.toggle('lc-inbox-can-return', on);
        var bar = document.getElementById('lc-inbox-return-bar');
        var btn = document.getElementById('lc-inbox-return');
        if (bar) bar.hidden = !on;
        if (btn) btn.hidden = !on;
    }

    function setChatThreadOpen(open) {
        if (activeEl) activeEl.style.display = open ? 'flex' : 'none';
        if (emptyEl) emptyEl.style.display = open ? 'none' : 'flex';
        document.body.classList.toggle('lc-mobile-thread', !!open);
        if (open || !selectedId) setInboxReturnVisible(false);
    }

    var replyInput = document.getElementById('lc-reply-input');
    var visitorNameEl = document.getElementById('lc-chat-visitor-name');
    var visitorMetaEl = document.getElementById('lc-chat-visitor-meta');
    var visitorDetailsEl = document.getElementById('lc-chat-visitor-details');
    var journeyEl = document.getElementById('lc-page-journey');
    var journeyListEl = document.getElementById('lc-page-journey-list');
    var journeyCountEl = document.getElementById('lc-journey-count');
    var acceptBtn = document.getElementById('lc-accept-chat');
    var takeoverBtn = document.getElementById('lc-takeover-chat');
    var superviseBar = document.getElementById('lc-supervise-bar');
    var superviseAgentNameEl = document.getElementById('lc-supervise-agent-name');
    var superviseMenuAgentEl = document.getElementById('lc-supervise-menu-agent');
    var superviseTakeoverBtn = document.getElementById('lc-supervise-takeover-btn');
    var superviseMenuToggle = document.getElementById('lc-supervise-menu-toggle');
    var superviseMenuPanel = document.getElementById('lc-supervise-menu-panel');
    var superviseMinimizeBtn = document.getElementById('lc-supervise-minimize-btn');
    var superviseChip = document.getElementById('lc-supervise-chip');
    var SUPERVISE_MIN_KEY = 'lc_supervise_bar_minimized';

    function setSuperviseAgentLabel(name) {
        var label = name || 'Agent';
        if (superviseAgentNameEl) superviseAgentNameEl.textContent = label;
        if (superviseMenuAgentEl) superviseMenuAgentEl.textContent = label;
    }

    function closeSuperviseMenu() {
        if (superviseMenuPanel) superviseMenuPanel.hidden = true;
        if (superviseMenuToggle) superviseMenuToggle.setAttribute('aria-expanded', 'false');
    }

    function setSuperviseBarMinimized(min) {
        if (!superviseBar) return;
        superviseBar.classList.toggle('is-minimized', !!min);
        if (superviseChip) superviseChip.hidden = !min;
        try {
            localStorage.setItem(SUPERVISE_MIN_KEY, min ? '1' : '0');
        } catch (e) { /* ignore */ }
        closeSuperviseMenu();
    }

    function restoreSuperviseBarMinimized() {
        // Default: minimized. Only expand when user previously chose expanded ('0').
        var min = true;
        try {
            var stored = localStorage.getItem(SUPERVISE_MIN_KEY);
            if (stored === '0') min = false;
        } catch (e) { /* ignore */ }
        setSuperviseBarMinimized(min);
    }
