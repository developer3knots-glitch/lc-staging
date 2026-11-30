/* widget/src/chat/panel/01-panel.js — part 1 of panel.js */
/**
 * chat/panel.js — Panel open/close, initChat, handleChatStarted, end/new chat
 */
    function openPanel(options) {
        options = options || {};
        if (isOpen) {
            var badgeOpen = document.getElementById('lc-bubble-badge');
            if (badgeOpen) badgeOpen.style.display = 'none';
            startAckHeartbeat();
            bumpPresenceEpoch();
            // Re-assert Active in case agent still shows Minimized after a missed frame
            reportEngagementPresence(false, true, {
                chat_open: 1,
                force_status: 'active',
                page_visible: document.visibilityState === 'hidden' ? 0 : 1
            });
            return;
        }
        bumpPresenceEpoch();
        isOpen = true;
        var panel = document.getElementById('lc-panel');
        var bubble = document.getElementById('lc-bubble');
        var root = document.getElementById('lc-widget-root');
        // DOM before presence — otherwise late minimize reassert sees panel still closed and
        // overwrites Active → admin stuck on Minimized while widget is open.
        if (panel) panel.style.setProperty('display', 'flex', 'important');
        if (bubble) bubble.classList.add('lcw-open');
        if (root) root.classList.add('lcw-panel-open');
        reportEngagementPresence(false, true, {
            chat_open: 1,
            force_status: 'active',
            page_visible: document.visibilityState === 'hidden' ? 0 : 1
        });
        loadRealtimeScript(function () { initVisitorRealtime(); });
        persistPanelOpen(true);
        hideTeaser(false);
        // Geo is requested once from handleChatStarted — not on every panel open
        if (!options.silenceFlow) {
            var isVisitorSelfClosed = chatClosed && (lastClosedBy === 'visitor' || (!lastClosedBy && detectClosedByFromMessages() === 'visitor'));
            if (!chatClosed || !isVisitorSelfClosed) {
                if (conversationId) {
                    showChatView();
                    if (chatClosed) {
                        showEndedState(lastClosedBy || detectClosedByFromMessages() || 'agent');
                    }
                    resetVisitorPollTimers();
                    // History only if empty — do not reload on every open (kills "instant" feel)
                    if (messagesNeedHistoryReload()) {
                        pollMessages(true);
                    }
                } else if (forceNewChat) {
                    showFreshComposer();
                } else {
                    beginNewConversationFlow();
                }
            } else {
                document.getElementById('lc-panel-ended').style.display = 'flex';
                document.getElementById('lc-panel-toolbar').style.display = 'flex';
                document.getElementById('lc-panel-head').style.display = 'none';
                document.getElementById('lc-panel-messages').style.display = 'none';
                document.getElementById('lc-panel-compose').style.display = 'none';
                document.getElementById('lc-panel-prechat').style.display = 'none';
            }
        } else if (conversationId && !isVisitorEndedScreen()) {
            // silenceFlow (e.g. auto-open on WS message): never full-reload transcript
            showChatView();
            if (chatClosed && lastClosedBy !== 'visitor') {
                showEndedState(lastClosedBy || detectClosedByFromMessages() || 'agent');
            }
            resetVisitorPollTimers();
        }
        var badge = document.getElementById('lc-bubble-badge');
        if (badge) badge.style.display = 'none';
        if (options.focusComposeOnOpen) {
            focusVisitorCompose({ delay: 180 });
        }
        startAckHeartbeat();
    }

    function togglePanel() {
        if (isOpen) {
            minimizePanel();
            return;
        }
        requestVisitorPushPermission(true);
        openPanel();
    }

    function forceOpenChatPopup() {
        // Fresh visitor with no thread — paint idle shell first (never blank white).
        var hasChat = (parseInt(conversationId, 10) || 0) > 0
            || (parseInt(pendingResumeConvId, 10) || 0) > 0
            || (parseInt(getStoredConversationId(), 10) || 0) > 0;
        // Fresh new-chat composer is intentional — do not replace with idle.
        if (!hasChat && !isIdleLandingVisible() && !forceNewChat) {
            var pre = document.getElementById('lc-panel-prechat');
            var preVisible = !!(pre && pre.style.display !== 'none' && !pre.hidden);
            if (!preVisible) {
                try { showIdleIntro(); } catch (eIdle) {}
            }
        }
        ensureChatMaximized({ silenceFlow: true });
        var panel = document.getElementById('lc-panel');
        if (panel) panel.style.setProperty('display', 'flex', 'important');
        var rootEl = document.getElementById('lc-widget-root');
        if (rootEl) rootEl.classList.add('lcw-panel-open');
        var bubble = document.getElementById('lc-bubble');
        if (bubble) bubble.classList.add('lcw-open');
        isOpen = true;
        persistPanelOpen(true);
    }

    function scheduleAutoOpenOnLoad() {
        didAutoOpenOnLoad = true;
        if (autoOpenTimer) {
            clearTimeout(autoOpenTimer);
            autoOpenTimer = null;
        }
        forceOpenChatPopup();
        setTimeout(forceOpenChatPopup, 0);
        setTimeout(forceOpenChatPopup, 250);
        setTimeout(forceOpenChatPopup, 800);
    }

    function openPanelInstantIdle() {
        if (didAutoOpenOnLoad || isOpen) return;
        var storedChat = parseInt(getStoredConversationId(), 10) || 0;
        if (storedChat > 0) {
            // Reload with an active chat: load behind boot shield — never idle/connecting flash.
            didAutoOpenOnLoad = true;
            pendingResumeConvId = storedChat;
            beginResumeTranscriptGate();
            hideIdleIntro();
            showChatView();
            showChatLoading('Loading chat...', 'Waiting for chat to load');
            openPanel({ silenceFlow: true });
            persistPanelOpen(true);
            initChat({ resumeConversationId: storedChat });
            return;
        }
        // Fresh / returning visitor with no stored thread: still maximize immediately
        // (idle or prechat paints underneath). Never boot as launcher-only bubble.
        try { showIdleIntro(); } catch (eIdleBoot) {}
        scheduleAutoOpenOnLoad();
    }

    function setCloseChatVisible(show) {
        var closeBtn = document.getElementById('lc-close-chat');
        if (!closeBtn) return;
        closeBtn.style.display = show ? 'inline-flex' : 'none';
        closeBtn.disabled = false;
        closeBtn.hidden = !show;
    }

    function setComposeEnabled(enabled) {
        var compose = document.getElementById('lc-panel-compose');
        var input = document.getElementById('lc-input');
        var send = document.getElementById('lc-send');
        if (compose) compose.style.display = enabled ? 'block' : 'none';
        if (input) input.disabled = !enabled;
        if (send) send.disabled = !enabled;
        // Close (X) is independent of compose — always available while chatting
    }

    function endChat() {
        if (resumeDraft) resumeDraft = false;
        if (chatClosed && lastClosedBy === 'visitor') {
            // Already closed by visitor — keep ended actions visible
            showEndedState('visitor');
            return;
        }
        if (!conversationId) {
            minimizePanel();
            return;
        }

        var closeBtn = document.getElementById('lc-close-chat');
        if (closeBtn) closeBtn.disabled = true;

        var closingId = parseInt(conversationId, 10) || 0;
        var closeEpoch = visitorCloseEpoch;

        // Optimistic Thanks — visitor close must never land on soft compose.
        // Bind: ended/RULES.txt — reinforce again on API + WS close frames.
        lastClosedBy = 'visitor';
        chatClosed = true;
        showEndedState('visitor');
