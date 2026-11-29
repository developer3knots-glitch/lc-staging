/**
 * chat/tab-sync.js — Same-origin multi-tab chat state sync (BroadcastChannel)
 */
    var widgetTabSyncChannel = null;
    var widgetTabSyncTimer = null;
    var widgetTabSyncSeq = 0;

    function widgetTabSyncName() {
        return 'lc-widget-sync-' + String(brandKey || 'default').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48);
    }

    function ensureWidgetTabSync() {
        if (widgetTabSyncChannel || typeof BroadcastChannel === 'undefined') return;
        try {
            widgetTabSyncChannel = new BroadcastChannel(widgetTabSyncName());
        } catch (eCh) {
            widgetTabSyncChannel = null;
            return;
        }
        widgetTabSyncChannel.onmessage = function (ev) {
            try { onWidgetTabSyncMessage(ev && ev.data); } catch (eMsg) {}
        };
    }

    function broadcastWidgetTabState(reason) {
        ensureWidgetTabSync();
        if (!widgetTabSyncChannel) return;
        var cid = parseInt(conversationId, 10) || 0;
        if (cid < 1 && !(serverLiveConversationId > 0)) return;
        widgetTabSyncSeq += 1;
        var payload = {
            v: 1,
            seq: widgetTabSyncSeq,
            reason: String(reason || ''),
            visitor_uid: visitorUid || '',
            conversation_id: cid || (parseInt(serverLiveConversationId, 10) || 0),
            status: chatClosed ? 'closed' : (isWaitingForAgent ? 'waiting' : (currentAgent && currentAgent.name ? 'active' : 'waiting')),
            waiting: !!isWaitingForAgent,
            closed: !!chatClosed,
            force_new: !!forceNewChat,
            at: Date.now()
        };
        try { widgetTabSyncChannel.postMessage(payload); } catch (ePost) {}
    }

    function onWidgetTabSyncMessage(data) {
        if (!data || data.v !== 1) return;
        if (forceNewChat) return;
        if (data.visitor_uid && visitorUid && String(data.visitor_uid) !== String(visitorUid)) return;
        var peerCid = parseInt(data.conversation_id, 10) || 0;
        if (peerCid < 1) return;
        if (data.closed || data.status === 'closed') return;
        var myCid = parseInt(conversationId, 10) || 0;
        if (chatInitInFlight || proactiveInviteInFlight) return;

        // Another tab joined / continued a live thread — adopt it here too.
        if (myCid !== peerCid) {
            if (widgetTabSyncTimer) clearTimeout(widgetTabSyncTimer);
            widgetTabSyncTimer = setTimeout(function () {
                widgetTabSyncTimer = null;
                if (forceNewChat || chatInitInFlight || proactiveInviteInFlight) return;
                if ((parseInt(conversationId, 10) || 0) === peerCid) return;
                acceptProactiveInvite({ conversation_id: peerCid, silent: true });
            }, 120);
            return;
        }

        // Same thread: restore Connecting if peer is waiting and we lost the chrome.
        if ((data.waiting || data.status === 'waiting') && !chatClosed && !resumeDraft && !isWaitingForAgent) {
            updateHeaderAgent(null);
            currentAgent = { name: '', avatar: null };
            setWaitingState(true, { soft: false });
            updateStatus('Connecting to live agent...', agentsOnline > 0);
        }
    }
