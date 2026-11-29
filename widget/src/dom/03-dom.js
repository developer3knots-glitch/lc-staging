/* widget/src/dom/03-dom.js — part 3 of 03-widget-dom.js */
        document.getElementById('lc-teaser').addEventListener('click', function (e) {
            if (e.target.id === 'lc-teaser-close') return;
            hideTeaser(true);
            requestVisitorPushPermission(true);
            if (!isOpen) togglePanel();
        });
        document.getElementById('lc-teaser-close').addEventListener('click', function (e) {
            e.stopPropagation();
            hideTeaser(true);
        });

        document.addEventListener('keydown', function (e) {
            if (e.key === 'Escape' && isOpen) {
                if (isConfirmOpen()) {
                    hideCloseConfirm();
                    hideMinimizeConfirm();
                    return;
                }
                requestMinimize();
            }
        });

        // Widget stays hidden (lcw-booting) until ready. Resume: until transcript paints.
        openPanelInstantIdle();
        setTimeout(function () {
            widgetStylesReady = true;
            widgetEntryReady = true;
            tryRevealWidget();
        }, waitingForResumeTranscript ? 0 : 1200);
        // Absolute cap — never leave the site without a visible widget (stuck resume).
        setTimeout(function () {
            if (widgetRevealed) return;
            if (waitingForResumeTranscript || bootHoldForChat) {
                hideIdleIntro();
                if (conversationId || pendingResumeConvId || (parseInt(getStoredConversationId(), 10) || 0)) {
                    showChatView();
                }
            }
            forceRevealWidget();
        }, 4000);
        if (!waitingForResumeTranscript) {
            scheduleWelcomeEngagement();
        }
        loadWidgetSettings();
        startSettingsSync();

        // Chat stays open across same-site page navigations
        window.addEventListener('pagehide', function (e) {
            if (e.persisted) return;
            if (isReloadNavigation()) {
                clearReloadNavigation();
            }
        });
    }

    /** sessionStorage = survives page refresh, cleared when tab closes */
    function chatStore() {
        return window.sessionStorage;
    }

    function persistConversationId(id) {
        var store = chatStore();
        if (id) {
            store.setItem(CONV_STORAGE_KEY, String(id));
        } else {
            store.removeItem(CONV_STORAGE_KEY);
            store.removeItem(LAST_MSG_KEY);
            store.removeItem(TOKEN_STORAGE_KEY);
        }
    }

    function persistPanelOpen(open) {
        var store = chatStore();
        if (open) {
            store.setItem(PANEL_OPEN_KEY, '1');
        } else {
            store.removeItem(PANEL_OPEN_KEY);
        }
    }

    function getStoredPanelOpen() {
        return chatStore().getItem(PANEL_OPEN_KEY) === '1';
    }

    /** Active/resumed chats must open maximized after refresh. */
    function shouldRestoreMaximizedChat() {
        var stored = parseInt(getStoredConversationId(), 10) || 0;
        var live = parseInt(conversationId, 10) || 0;
        var pending = parseInt(pendingResumeConvId, 10) || 0;
        return stored > 0 || live > 0 || pending > 0;
    }

    function ensureChatMaximized(opts) {
        opts = opts || {};
        if (isOpen) {
            var panel = document.getElementById('lc-panel');
            if (panel && panel.style.display === 'none') {
                panel.style.setProperty('display', 'flex', 'important');
            }
            return;
        }
        openPanel({
            silenceFlow: opts.silenceFlow !== false,
            focusComposeOnOpen: !!opts.focusComposeOnOpen
        });
    }

    function persistLastMsgId(id) {
        id = parseInt(id, 10) || 0;
        // Guard against bogus WS-only ids (e.g. test payloads) poisoning the cursor
        if (id > 0 && id < 100000000) {
            chatStore().setItem(LAST_MSG_KEY, String(id));
        }
    }

    function advanceLastMsgId(id) {
        id = parseInt(id, 10) || 0;
        if (id < 1 || id >= 100000000) return;
        if (lastMsgId > 0 && id > lastMsgId + 1) {
            scheduleGapFill();
            forceMessageCatchup();
            // Still advance after paint paths call this — holes filled by gap-fill
        }
        if (id > lastMsgId) {
            lastMsgId = id;
            persistLastMsgId(lastMsgId);
        }
    }

    var gapFillTimer = null;
    var gapFillInFlight = false;
    function scheduleGapFill() {
        if (!conversationId) return;
        if (gapFillTimer) clearTimeout(gapFillTimer);
        gapFillTimer = setTimeout(function () {
            gapFillTimer = null;
            runGapFill();
        }, 120);
    }

    function runGapFill() {
        if (!conversationId || gapFillInFlight) return;
        if (blockHttpMessageSync()) return;
        if (isVisitorWsLive() && isVisitorWsDeliveryProven() && !window.__lcForcePollOnce) {
            return;
        }
        gapFillInFlight = true;
        window.__lcForcePollOnce = true;
        pollMessages(true, function () {
            window.__lcForcePollOnce = false;
            gapFillInFlight = false;
        });
    }

    function getStoredLastMsgId() {
        var stored = chatStore().getItem(LAST_MSG_KEY);
        return stored ? parseInt(stored, 10) : 0;
    }

    function persistChatToken(token) {
        var store = chatStore();
        if (token) {
            store.setItem(TOKEN_STORAGE_KEY, token);
        } else {
            store.removeItem(TOKEN_STORAGE_KEY);
        }
    }

    function getStoredChatToken() {
        return chatStore().getItem(TOKEN_STORAGE_KEY) || '';
    }

    function getStoredConversationId() {
        var stored = chatStore().getItem(CONV_STORAGE_KEY);
        return stored ? parseInt(stored, 10) : null;
    }
