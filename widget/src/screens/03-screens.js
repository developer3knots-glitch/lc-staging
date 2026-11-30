/* widget/src/screens/03-screens.js — part 3 of 04-screens.js */
    function isVisitorEndedScreen() {
        // Thanks screen only when visitor closed — agent close stays soft-continue in-thread.
        return !!(chatClosed && lastClosedBy === 'visitor');
    }

    function showChatView() {
        // Late WS/poll frames must not wipe the ended screen (causes a one-frame flash).
        // Resume / New chat / reopen clear lastClosedBy before calling this.
        if (isVisitorEndedScreen()) {
            return;
        }
        document.getElementById('lc-panel').classList.add('lcw-chat-active');
        document.getElementById('lc-panel').classList.remove('lcw-mode-prechat', 'lcw-mode-idle');
        document.getElementById('lc-panel-prechat').style.display = 'none';
        document.getElementById('lc-panel-messages').style.display = 'flex';
        document.getElementById('lc-panel-compose').style.display = 'block';
        document.getElementById('lc-panel-head').style.display = 'flex';
        document.getElementById('lc-panel-toolbar').style.display = 'none';
        document.getElementById('lc-panel-ended').style.display = 'none';
        hideIdleIntro();
        var isVisitorEnded = chatClosed && (lastClosedBy === 'visitor' || detectClosedByFromMessages() === 'visitor');
        var agentEnded = chatClosed && !isVisitorEnded;
        setComposeEnabled(!isVisitorEnded);
        setCloseChatVisible(!chatClosed);
        var closeBtn = document.getElementById('lc-close-chat');
        if (closeBtn && !chatClosed) closeBtn.style.display = 'inline-flex';
        if (agentEnded) {
            // Agent closed the thread. Visitor can type to start it again; that
            // send requeues the same chat into Connecting until an agent assigns.
            var inputClosed = document.getElementById('lc-input');
            var sendClosed = document.getElementById('lc-send');
            if (inputClosed) {
                inputClosed.placeholder = 'Write a message...';
                inputClosed.disabled = false;
            }
            if (sendClosed) sendClosed.disabled = false;
            updateStatus('Chat closed', false);
            var closedRole = document.getElementById('lc-panel-agent-role');
            if (closedRole) {
                closedRole.textContent = 'Chat closed';
                closedRole.hidden = false;
            }
        } else {
            var inputOpen = document.getElementById('lc-input');
            if (inputOpen && !chatClosed) {
                inputOpen.placeholder = 'Write a message...';
                inputOpen.disabled = false;
            }
        }
    }

    function hideIdleIntro() {
        var intro = document.getElementById('lc-idle-intro');
        if (intro) intro.hidden = true;
        var panel = document.getElementById('lc-panel');
        if (panel) panel.classList.remove('lcw-mode-idle');
    }

    function showIdleIntro() {
        // Never steal a fresh "Start a new chat" composer back to Let's chat.
        if (forceNewChat && !(parseInt(conversationId, 10) > 0)) {
            return;
        }
        if (bootHoldForChat || chatInitInFlight || chatHistoryLoading || pendingResumeConvId || (parseInt(getStoredConversationId(), 10) || 0) || (parseInt(serverLiveConversationId, 10) || 0)) {
            return;
        }
        var panel = document.getElementById('lc-panel');
        var intro = document.getElementById('lc-idle-intro');
        if (!intro || !panel) return;
        panel.classList.add('lcw-chat-active', 'lcw-mode-idle');
        panel.classList.remove('lcw-mode-prechat');
        document.getElementById('lc-panel-prechat').style.display = 'none';
        document.getElementById('lc-panel-messages').style.display = 'none';
        document.getElementById('lc-panel-compose').style.display = 'none';
        document.getElementById('lc-panel-ended').style.display = 'none';
        document.getElementById('lc-panel-head').style.display = 'flex';
        document.getElementById('lc-panel-toolbar').style.display = 'none';
        var closeBtn = document.getElementById('lc-close-chat');
        if (closeBtn) closeBtn.style.display = 'none';
        setCloseChatVisible(false);
        setWaitingState(false);
        setComposeEnabled(false);

        var team = (settings && settings.site_name) ? settings.site_name : 'Support';
        var color = (settings && settings.widget_color) ? settings.widget_color : '#6FD943';
        var role = agentsOnline > 0 ? 'Online now' : 'Leave a message';
        var welcome = idleWelcomeText();

        var nameEl = document.getElementById('lc-idle-agent-name');
        var roleEl = document.getElementById('lc-idle-agent-role');
        var bubbleEl = document.getElementById('lc-idle-bubble-text');
        var bubbleRow = bubbleEl ? bubbleEl.closest('.lcw-idle-msg') : null;
        if (nameEl) nameEl.textContent = team;
        if (roleEl) roleEl.textContent = role;
        if (bubbleEl) bubbleEl.textContent = welcome;
        if (bubbleRow) bubbleRow.style.display = welcome ? '' : 'none';

        var avatars = document.getElementById('lc-idle-avatars');
        if (avatars) {
            avatars.innerHTML =
                '<span class="lcw-idle-avatar lcw-idle-avatar-brand" style="background:' + esc(color) + '">' + ICON_USER + '</span>' +
                '<span class="lcw-idle-avatar lcw-idle-avatar-support">' + ICON_CHAT.replace('width="26"', 'width="14"').replace('height="26"', 'height="14"') + '</span>';
        }
        var msgAv = document.getElementById('lc-idle-msg-avatar');
        if (msgAv) {
            msgAv.innerHTML = '<span class="lcw-idle-avatar-sm" style="background:' + esc(color) + '">' + ICON_USER + '</span>';
        }

        updateHeaderAgent(null);
        var headRole = document.getElementById('lc-panel-agent-role');
        if (headRole) {
            headRole.textContent = role;
            headRole.hidden = false;
        }
        intro.hidden = false;
    }

    function isIdleLandingVisible() {
        var intro = document.getElementById('lc-idle-intro');
        return !!(intro && !intro.hidden);
    }

    function agentsAreOffline() {
        return (parseInt(agentsOnline, 10) || 0) < 1;
    }

    function beginChatFromIdle() {
        // No agent online → name/email/message form, not the chat composer.
        if (agentsAreOffline() && !(parseInt(conversationId, 10) > 0)) {
            showAwayForm();
            return;
        }
        // Lock entry routing — late settings_only must not yank back to Let's chat
        entryRouted = true;
        // Let's chat is an explicit visitor start — clear prior ended lock.
        // Otherwise showChatView() no-ops when lastClosedBy === 'visitor' and
        // the idle screen disappears with no composer (click feels broken).
        try { hideEndedState(); } catch (eEnd) {
            chatClosed = false;
            lastClosedBy = '';
        }
        var liveStatusNow = String(serverLiveConversationStatus || '').toLowerCase();
        var liveAlreadyOpen = liveStatusNow === 'active' || liveStatusNow === 'waiting';
        var liveId = liveAlreadyOpen
            ? (parseInt(serverLiveConversationId, 10) || 0)
            : 0;
        // Start-a-new-chat / fresh composer: never resume the prior ticket (history leak).
        // sessionStorage alone must not reopen a closed/unassigned thread as "new".
        if (forceNewChat) {
            liveId = 0;
        }
        if (liveId > 0) {
            forceNewChat = false;
            hideIdleIntro();
            showChatView();
            setComposeEnabled(true);
            updateStatus('Connecting...', agentsOnline > 0);
            initChat({ resumeConversationId: liveId });
            return;
        }
        // Blank new session — welcome preview only, no prior close/history.
        if (typeof beginFreshChatFromIdle === 'function') {
            beginFreshChatFromIdle();
            return;
        }
        forceNewChat = true;
        hideIdleIntro();
        showChatView();
        var box = document.getElementById('lc-panel-messages');
        if (box) box.innerHTML = '';
        lastDateLabel = '';
        showIdleWelcomePreview();
        setComposeEnabled(true);
        updateStatus(agentsOnline > 0 ? 'Team online' : 'Send a message to start', agentsOnline > 0);
    }

    function updatePrechatStatus(count) {
        agentsOnline = parseInt(count, 10) || 0;
        var textEl = document.getElementById('lc-prechat-status-text');
        var iconEl = document.getElementById('lc-prechat-status-icon');
        var hintEl = document.getElementById('lc-response-hint');
        if (textEl) {
            if (agentsOnline > 0) {
                textEl.textContent = settings.welcome_message || 'Our team is online and ready to assist you.';
                if (iconEl) iconEl.className = 'lcw-status-icon is-online';
                if (hintEl) hintEl.textContent = 'Typical response time: under 5 minutes';
            } else {
                textEl.textContent = settings.offline_message || 'We\'re away right now. Leave your details and we\'ll follow up by email.';
                if (iconEl) iconEl.className = 'lcw-status-icon is-away';
                if (hintEl) hintEl.textContent = 'We\'ll respond as soon as we\'re back online';
            }
        }
        setBubbleOnline(agentsOnline > 0);
        // Live team.presence: leave Away/Thanks the moment someone is Online
        if (agentsOnline > 0 && awayFormMode && !(parseInt(conversationId, 10) > 0)) {
            try { sessionStorage.removeItem(AWAY_THANKS_KEY); } catch (eClr) {}
            awayFormMode = false;
            var panel = document.getElementById('lc-panel-prechat');
            if (panel) panel.classList.remove('is-away');
            if (prechatFormEnabled && !visitorHasKnownIdentity()) {
                showPrechatForm(true, true);
            } else {
                showIdleChatReady({ keepResume: true });
            }
        }
    }
