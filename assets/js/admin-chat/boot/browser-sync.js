/**
 * admin-chat/04-browser-sync.js — URL / tab browser sync
 */
    var composeModeBar = document.getElementById('lc-compose-mode-bar');
    var modeTabReply = document.getElementById('lc-mode-tab-reply');
    var modeTabNote = document.getElementById('lc-mode-tab-note');
    var composeMode = 'reply'; // 'reply' | 'note'
    var isSupervising = false;
    var currentAssignedAgentId = 0;
    var notesAccEl = document.getElementById('lc-details-notes-acc');
    var notesToggleBtn = document.getElementById('lc-details-notes-toggle');
    var notesListEl = document.getElementById('lc-details-notes-list');
    var notesCountEl = document.getElementById('lc-details-notes-count');
    var noteForm = document.getElementById('lc-details-note-form');
    var noteInput = document.getElementById('lc-details-note-input');
    var noteSubmitBtn = document.getElementById('lc-details-note-submit');
    var assignToMeBtn = document.getElementById('lc-assign-to-me');
    var archiveChatBtn = document.getElementById('lc-archive-chat');
    var unassignedBar = document.getElementById('lc-unassigned-bar');
    var composeBox = document.getElementById('lc-chat-compose') || document.querySelector('.lc-chat-compose');
    var chatTagsEl = document.getElementById('lc-chat-tags');
    var addTagBtn = document.getElementById('lc-add-tag-btn');
    var addTagForm = document.getElementById('lc-add-tag-form');
    var addTagInput = document.getElementById('lc-add-tag-input');
    var addTagCancel = document.getElementById('lc-add-tag-cancel');
    var currentTags = [];
    var cannedSelect = document.getElementById('lc-canned-select');
    var cannedToggle = document.getElementById('lc-canned-toggle');
    var cannedPanel = document.getElementById('lc-canned-panel');
    var cannedListLive = document.getElementById('lc-canned-list-live');
    var cannedSearchLive = document.getElementById('lc-canned-search-live');
    var cannedRepliesCache = [];
    var cannedHashPicker = document.getElementById('lc-canned-hash-picker');
    var cannedHashSearch = document.getElementById('lc-canned-hash-search');
    var cannedHashList = document.getElementById('lc-canned-hash-list');
    var cannedHashClose = document.getElementById('lc-canned-hash-close');
    var cannedHashActiveIdx = -1;
    var cannedHashOpening = false;
    var transferWrap = document.getElementById('lc-transfer-wrap');
    var transferBtn = document.getElementById('lc-transfer-chat');
    var transferPanel = document.getElementById('lc-transfer-panel');
    var transferAgentsEl = document.getElementById('lc-transfer-agents');
    var transferNoteEl = document.getElementById('lc-transfer-note');
    var transferSubmitBtn = document.getElementById('lc-transfer-submit');
    var transferCloseBtn = document.getElementById('lc-transfer-close');
    var moreWrap = document.getElementById('lc-chat-more-wrap');
    var moreBtn = document.getElementById('lc-chat-more-btn');
    var moreMenu = document.getElementById('lc-chat-more-menu');
    var blockIpBtn = document.getElementById('lc-block-ip-btn');
    var blockIpLabel = document.getElementById('lc-block-ip-label');
    var selectedTransferAgentId = 0;
    var transferAgentsLoaded = false;
    var chatTransferredAway = false;
    var currentVisitorIp = '';
    var currentIpBlocked = false;
    var currentConversationMeta = {};
    var ipModalOkHandler = null;
    var lastConversations = [];
    /** Stable visual order of inbox rows (ids). New messages must NOT reshuffle this. */
    var inboxStableIds = [];
    var inboxSearch = '';
    var currentReference = '';
    /**
     * Per-conversation watermark: ignore closed WS frames with message_id <= this
     * after reopen / visitor-continue / assign (stops Closed↔Unassigned flicker).
     */
    var ignoreClosedBelowByCid = {};
    var ignoreClosedStatusUntilByCid = {};
    /** cid -> { messageId: true } — unread++ at most once per visitor message (WS replay safe). */
    var inboxUnreadSeenByCid = {};

    function syncBrowserState(id, tab) {
        try {
            var u = new URL(window.location.href);
            if (id > 0) {
                u.searchParams.set('id', id);
                sessionStorage.setItem('lc_last_selected_chat_' + myAgentId, String(id));
            } else {
                u.searchParams.delete('id');
                sessionStorage.removeItem('lc_last_selected_chat_' + myAgentId);
            }
            if (tab) {
                u.searchParams.set('tab', tab);
                sessionStorage.setItem('lc_last_tab_' + myAgentId, tab);
            }
            window.history.replaceState({ conversationId: id, tab: tab }, '', u.toString());
        } catch (e) {}
    }
