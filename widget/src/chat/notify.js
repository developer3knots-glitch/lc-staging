/**
 * chat/notify.js — Browser / welcome notifications
 */
    function welcomeSeenKey() {
        return 'lc_welcome_seen_' + brandKey + '_' + (visitorUid || 'anon');
    }

    function hasSeenWelcome() {
        try {
            if (localStorage.getItem(welcomeSeenKey()) === '1') return true;
        } catch (e1) {}
        try {
            // Legacy teaser dismiss (brand-wide)
            if (localStorage.getItem(TEASER_KEY) === '1') return true;
        } catch (e2) {}
        return false;
    }

    function markWelcomeSeen() {
        try { localStorage.setItem(welcomeSeenKey(), '1'); } catch (e1) {}
        try { localStorage.setItem(TEASER_KEY, '1'); } catch (e2) {}
    }

    function scheduleWelcomeEngagement() {
        if (hasSeenWelcome()) return;
        if (welcomeTimer) clearTimeout(welcomeTimer);
        welcomeTimer = setTimeout(function () {
            runWelcomeEngagement();
        }, 200);
    }

    function runWelcomeEngagement() {
        if (hasSeenWelcome()) return;
        // Panel already maximized — skip teaser popup (was delaying open feel)
        if (!isOpen) {
            showTeaser();
        }
        offerVisitorPushWelcome();
    }

    function visitorNotifyTitle() {
        return (settings && settings.site_name) ? settings.site_name : 'LiveChat';
    }

    function visitorNotifyBody() {
        if (agentsOnline > 0) {
            return 'Need help? Our team is online — chat with us anytime.';
        }
        return 'Need help? Leave a message and we\'ll get back to you.';
    }

    function fireVisitorWelcomeNotification() {
        notifyVisitorBrowser(visitorNotifyTitle(), visitorNotifyBody(), 'lc-welcome-' + brandKey);
    }

    function shouldShowBrowserNotification() {
        if (!window.Notification || Notification.permission !== 'granted') return false;
        if (document.hidden) return true;
        if (!isOpen) return true;
        try {
            if (typeof document.hasFocus === 'function' && !document.hasFocus()) return true;
        } catch (eF) {}
        return false;
    }

    function notifyVisitorBrowser(title, body, tag) {
        if (!window.Notification || Notification.permission !== 'granted') return false;
        try {
            var n = new Notification(title || visitorNotifyTitle(), {
                body: body || '',
                tag: tag || ('lc-msg-' + brandKey + '-' + Date.now()),
                renotify: true,
                requireInteraction: false,
                silent: false
            });
            n.onclick = function () {
                try { window.focus(); } catch (eFocus) {}
                if (!isOpen) openPanel({ silenceFlow: true, focusComposeOnOpen: true });
                try { n.close(); } catch (eClose) {}
            };
            // Auto-dismiss Chrome/desktop toast after 10s
            setTimeout(function () {
                try { n.close(); } catch (eAuto) {}
            }, 10000);
            return true;
        } catch (eN) {
            return false;
        }
    }

    function notifyIncomingAgentMessage(m) {
        if (!m || m.sender_type === 'visitor') return;
        if (m.sender_type === 'system') return;
        playNotifySound();
        if (!shouldShowBrowserNotification()) return;
        var who = (m.agent_name || (currentAgent && currentAgent.name) || 'Agent').trim() || 'Agent';
        var text = String(m.message || '').replace(/\s+/g, ' ').trim();
        if (!text && m.attachment) text = 'Sent an attachment';
        if (!text) text = 'New message';
        if (text.length > 120) text = text.slice(0, 117) + '…';
        notifyVisitorBrowser(who, text, 'lc-agent-' + brandKey + '-' + (m.id || Date.now()));
    }

    function offerVisitorPushWelcome() {
        if (!window.Notification) return;
        welcomePushPending = true;
        if (Notification.permission === 'granted') {
            if (shouldShowBrowserNotification()) {
                fireVisitorWelcomeNotification();
            }
            welcomePushPending = false;
            return;
        }
        if (Notification.permission === 'denied') {
            welcomePushPending = false;
            return;
        }
        // No gesture yet — wait for Let's chat / bubble / teaser click
    }

    function requestVisitorPushPermission(fromGesture) {
        if (!window.Notification) return;
        if (Notification.permission === 'granted') {
            if (fromGesture && welcomePushPending) {
                fireVisitorWelcomeNotification();
                welcomePushPending = false;
            }
            return;
        }
        if (Notification.permission === 'denied') return;
        // Browsers block permission prompts without a user gesture
        if (!fromGesture) return;
        var req = null;
        try {
            req = Notification.requestPermission();
        } catch (eReq) {
            return;
        }
        if (req && typeof req.then === 'function') {
            req.then(function (perm) {
                if (perm === 'granted') {
                    fireVisitorWelcomeNotification();
                }
                welcomePushPending = false;
            }).catch(function () {
                welcomePushPending = false;
            });
        } else {
            // Older Safari sync API
            try {
                if (Notification.permission === 'granted') {
                    fireVisitorWelcomeNotification();
                }
            } catch (eOld) {}
            welcomePushPending = false;
        }
    }
