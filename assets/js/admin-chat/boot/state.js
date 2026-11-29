/**
 * admin-chat/01-boot-state.js — Boot state + DOM refs
 */
    var app = document.getElementById('lc-chat-app');
    if (!app) return;

    var base = window.LC_BASE_URL;
    var pollMs = window.LC_POLL_INTERVAL || 1500;
    // Hard kill: no recurring agent-poll / inbox list poll. Open-chat history is one-shot only.
    var pollDisabled = true;
    window.LC_POLL_DISABLED = true;
    var myAgentId = parseInt(app.dataset.agentId, 10) || 0;
    var iAmChatAssignee = false;
    var isAdmin = app.dataset.agentRole === 'admin';
    var selectedId = parseInt(app.dataset.selected, 10) || 0;
    var initialTabBtn = document.querySelector('.lc-chat-tab.active');
    var currentTab = (initialTabBtn && initialTabBtn.dataset.tab) || (isAdmin ? 'all' : 'waiting');

    if (!selectedId) {
        try {
            sessionStorage.removeItem('lc_last_selected_chat_' + myAgentId);
        } catch (e) {}
    }
    var lastMsgId = 0;
    var messageGapFillTimer = null;
    var messageGapFillBusy = false;
    var needsFullHistory = false;
    var priorHistoryLoadingId = 0;
