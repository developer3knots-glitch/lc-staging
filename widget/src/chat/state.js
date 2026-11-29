/**
 * chat/state.js — Shared chat runtime vars (used across chat/* modules)
 */
    var lastClosedBy = '';
    var lastAgentCloseLine = '';
    var lastAgentCloseMsgId = 0;
    var chatHistoryLoading = false;
    var chatLoadingWatchdog = null;
    var pendingResumeStatus = null;
    var typingFlushTimer = null;
    var ipv4CaptureTries = 0;
    var agentAvatarCache = {};
    var pollGen = 0;
    var visitorSendPending = {};
    var EMOJI_LIST = [
        '😀', '😃', '😄', '😁', '😅', '😂', '🤣', '😊', '😇', '🙂',
        '😉', '😍', '😘', '😋', '😎', '🤩', '🤗', '🤔', '😐', '😏',
        '😢', '😭', '😤', '😡', '👍', '👎', '👏', '🙏', '❤️', '🔥',
        '🎉', '✨', '✅', '❌', '💯', '👀', '🙌', '🤝', '💪', '🌟',
        '😴', '💡', '📌', '📎', '📷', '👋', '😮', '😬'
    ];
    var REACT_ADD_ICON = '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="9.2" cy="10.2" r="1" fill="currentColor"/><circle cx="14.8" cy="10.2" r="1" fill="currentColor"/><path fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" d="M8.8 13.4c.8 1.2 1.9 1.8 3.2 1.8s2.4-.6 3.2-1.8"/></svg>';
