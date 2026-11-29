/**
 * admin-chat/05-sounds.js — Notify sounds
 */
    syncBrowserState(selectedId, currentTab);
    var currentVisitorEmail = '';
    var currentVisitorPhone = '';
    var currentVisitorName = '';
    var contactFieldsDirty = false;
    var chatRefEl = document.getElementById('lc-chat-ref');
    var chatRefCodeEl = document.getElementById('lc-chat-ref-code');
    var chatRefCopyBtn = document.getElementById('lc-chat-ref-copy');
    var transferRefEl = document.getElementById('lc-transfer-ref');
    var transferRefCodeEl = document.getElementById('lc-transfer-ref-code');
    var inboxSoundReady = false;
    var lastInboxWaiting = 0;
    var lastInboxUnread = 0;
    var typingEl = document.getElementById('lc-typing-indicator');
    var typingLabelEl = document.getElementById('lc-typing-label');
    var ownTypingActive = false;
    var typingHeartbeatTimer = null;
    var typingIdleTimer = null;
    var lastTypingPostAt = 0;

    var recentNotifyAt = {};

    function playNotifyEvent(eventName, dedupeKey) {
        var event = eventName || 'message_here';
        if (window.LCNotifyEnabled && !window.LCNotifyEnabled(event)) {
            return false;
        }
        var key = String(dedupeKey || eventName || '');
        var now = Date.now();
        if (key && recentNotifyAt[key] && (now - recentNotifyAt[key]) < 2500) {
            return false;
        }
        // Cross-tab: 4 admin tabs must not play 4 sounds / 4 desktop pushes
        if (key && window.LCNotifyClaim && !window.LCNotifyClaim('chat:' + key, 4000)) {
            return false;
        }
        if (key) recentNotifyAt[key] = now;
        if (window.LCNotifySound && typeof window.LCNotifySound.play === 'function') {
            window.LCNotifySound.play({ force: true, event: eventName || 'message_here' });
        }
        if (window.LCNotifyBrowser) {
            var browserTitles = {
                visitor_left: 'Visitor left',
                chat_closed: 'Chat closed',
                chat_continued: 'Visitor continued the chat',
                message_here: 'New message',
                message_other: 'New message',
                chat_new: 'Incoming chat',
                chat_return: 'Returning visitor',
                queue_waiting: 'Chat waiting'
            };
            window.LCNotifyBrowser({
                event: event,
                dedupe: 'browser:' + (key || event),
                title: browserTitles[event] || 'Live chat',
                body: browserTitles[event] || 'New live chat activity',
                tag: 'lc-browser-' + (key || event)
            });
        }
        if (window.LCTabNotify && typeof window.LCTabNotify.pulse === 'function') {
            window.LCTabNotify.pulse();
        }
        return true;
    }

    function recentContinue(cid) {
        var t = recentNotifyAt['cont:' + (parseInt(cid, 10) || 0)];
        return !!(t && (Date.now() - t) < 3000);
    }

    function playIncomingSound(eventName, dedupeKey) {
        playNotifyEvent(eventName || 'message_here', dedupeKey);
    }
