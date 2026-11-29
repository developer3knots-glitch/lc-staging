/* widget/src/presence/boot-ui/01-boot-ui.js — part 1 of boot-ui.js */
/* LC widget module: presence/boot-ui.js */

    function setupReloadDetection() {
        window.addEventListener('keydown', function (e) {
            if (e.key === 'F5' || (e.ctrlKey && (e.key === 'r' || e.key === 'R'))) {
                sessionStorage.setItem(RELOAD_FLAG_KEY, '1');
            }
        });
        if (window.navigation && window.navigation.addEventListener) {
            window.navigation.addEventListener('navigate', function (e) {
                if (e.navigationType === 'reload') {
                    sessionStorage.setItem(RELOAD_FLAG_KEY, '1');
                }
            });
        }
    }

    function isDocumentReload() {
        try {
            var nav = performance.getEntriesByType && performance.getEntriesByType('navigation')[0];
            if (nav && nav.type === 'reload') return true;
            if (performance.navigation && performance.navigation.type === 1) return true;
        } catch (err) {}
        return false;
    }

    function isReloadNavigation() {
        return sessionStorage.getItem(RELOAD_FLAG_KEY) === '1';
    }

    function clearReloadNavigation() {
        sessionStorage.removeItem(RELOAD_FLAG_KEY);
    }

    var widgetStylesReady = false;
    var widgetEntryReady = false;
    var widgetRevealed = false;
    var bootHoldForChat = false;
    var bootHistorySettled = false;
    // Reload with stored chat: keep widget invisible until transcript bubbles exist.
    var waitingForResumeTranscript = false;
    var widgetShowAt = Date.now() + 3000;
    var widgetShowTimer = null;

    function injectBootShield() {
        if (document.getElementById('lc-widget-boot')) return;
        var style = document.createElement('style');
        style.id = 'lc-widget-boot';
        style.textContent = '#lc-widget-root.lcw-booting{visibility:hidden!important;opacity:0!important;pointer-events:none!important}#lc-widget-root.lcw-booting #lc-panel,#lc-widget-root.lcw-booting .lcw-teaser{animation:none!important;background:transparent!important}';
        (document.head || document.documentElement).appendChild(style);
    }

    function markWidgetStylesReady() {
        widgetStylesReady = true;
        tryRevealWidget();
    }

    function markWidgetViewReady() {
        widgetEntryReady = true;
        tryRevealWidget();
    }

    function beginResumeTranscriptGate() {
        waitingForResumeTranscript = true;
        bootHoldForChat = true;
        bootHistorySettled = false;
        // Once history is ready, show immediately — no artificial 3s idle/connecting flash.
        widgetShowAt = Date.now();
        if (widgetShowTimer) {
            clearTimeout(widgetShowTimer);
            widgetShowTimer = null;
        }
    }

    function finishResumeTranscriptGate() {
        if (!waitingForResumeTranscript) return;
        if (!transcriptHasBubbles()) return;
        waitingForResumeTranscript = false;
        bootHoldForChat = false;
        bootHistorySettled = true;
        tryRevealWidget();
    }

    /** Never leave the widget invisible forever (stuck resume / hung poll). */
    function forceRevealWidget() {
        waitingForResumeTranscript = false;
        bootHoldForChat = false;
        bootHistorySettled = true;
        widgetStylesReady = true;
        widgetEntryReady = true;
        widgetShowAt = Date.now();
        if (widgetShowTimer) {
            clearTimeout(widgetShowTimer);
            widgetShowTimer = null;
        }
        if (chatLoadingWatchdog) {
            clearTimeout(chatLoadingWatchdog);
            chatLoadingWatchdog = null;
        }
        chatHistoryLoading = false;
        try {
            var loadEl = document.getElementById('lc-chat-loading');
            if (loadEl && loadEl.parentNode) loadEl.parentNode.removeChild(loadEl);
        } catch (eClr) {}
        revealWidgetNow(true);
    }

    function chatResumePending() {
        return !!(waitingForResumeTranscript || bootHoldForChat || chatInitInFlight || chatHistoryLoading || pendingResumeConvId);
    }

    function transcriptHasBubbles() {
        var box = document.getElementById('lc-panel-messages');
        if (!box) return false;
        return !!box.querySelector('.lcw-msg, .lcw-msg-row, .lcw-system, .lcw-join-event, [data-msg-id]');
    }

    function chatViewIsShowing() {
        var panel = document.getElementById('lc-panel');
        if (!panel || !panel.classList.contains('lcw-chat-active')) return false;
        if (panel.classList.contains('lcw-mode-idle') || panel.classList.contains('lcw-mode-prechat')) return false;
        if (isIdleLandingVisible()) return false;
        var box = document.getElementById('lc-panel-messages');
        return !!(box && box.style.display !== 'none');
    }

    function tryRevealWidget() {
        if (widgetRevealed || !widgetStylesReady) return;
        // Resume reload: prefer waiting for bubbles, but never block forever.
        if (waitingForResumeTranscript) {
            if (transcriptHasBubbles()) {
                waitingForResumeTranscript = false;
                bootHoldForChat = false;
                bootHistorySettled = true;
                revealWidgetNow();
            }
            return;
        }
        if (chatHistoryLoading || chatInitInFlight) return;
        if (chatResumePending()) {
            if (!chatViewIsShowing()) return;
            if (!transcriptHasBubbles() && !bootHistorySettled) return;
            revealWidgetNow();
            return;
        }
        if (!widgetEntryReady) return;
        revealWidgetNow();
    }

    function revealWidgetNow(force) {
        if (widgetRevealed) return;
        // Hard block: resume gate still waiting for transcript (unless forced timeout)
        if (!force && waitingForResumeTranscript && !transcriptHasBubbles()) return;
        var wait = widgetShowAt - Date.now();
        if (!force && wait > 0) {
            if (!widgetShowTimer) {
                widgetShowTimer = setTimeout(function () {
                    widgetShowTimer = null;
                    revealWidgetNow();
                }, wait);
            }
            return;
        }
        var root = document.getElementById('lc-widget-root');
        if (!root) return;
        widgetRevealed = true;
        waitingForResumeTranscript = false;
        var panel = document.getElementById('lc-panel');
        var teaser = document.getElementById('lc-teaser');
        if (panel) panel.style.animation = 'none';
        if (teaser) teaser.style.animation = 'none';
        root.classList.remove('lcw-booting');
        // Product rule: site open/reload always shows the panel maximized.
        // Never leave only the launcher bubble after the boot shield lifts.
        try {
            forceOpenChatPopup();
        } catch (eMax) {
            if (panel) panel.style.setProperty('display', 'flex', 'important');
        }
        if (!isOpen && panel) panel.style.animation = '';
    }
