/* widget/src/chat/panel/03-panel-cont.js — closed soft-boot on refresh */
    function softBootClosedConversation(data, options) {
        options = options || {};
        // Start-a-new-chat must never land back on Thanks with prior history.
        if (options.freshNewChat || forceNewChat) {
            if (typeof rejectClosedBootForFreshNewChat === 'function') {
                rejectClosedBootForFreshNewChat();
            }
            return;
        }
        if (!options.keepMessages) {
            lastMsgId = 0;
            lastDateLabel = '';
            try { persistLastMsgId(0); } catch (eSoftLm) {}
            pendingHistoryWipe = true;
        }
        var softBoot = Array.isArray(data.messages) ? data.messages : [];
        var bootCloseLine = '';
        var bootCloseId = 0;
        if (softBoot.length) {
            softBoot.forEach(function (m) {
                try {
                    appendMessage(m, { suppressAgentState: true });
                    var smid = parseInt(m && m.id, 10) || 0;
                    if (smid > 0) advanceLastMsgId(smid);
                    // Newest agent/inactivity close — sticky after refresh.
                    if (m && m.sender_type === 'system'
                        && typeof isAgentCloseSystemMessage === 'function'
                        && isAgentCloseSystemMessage(m.message || '')) {
                        if (smid >= bootCloseId) {
                            bootCloseId = smid;
                            bootCloseLine = String(m.message || '').replace(/\s+/g, ' ').trim();
                        }
                    }
                } catch (eSoftBoot) {}
            });
            pendingHistoryWipe = false;
        }
        // Server status is authoritative on reload. A truncated history whose
        // newest painted line is an old "joined" must not start the chat again.
        // Visitor close stays on Thanks. Agent close stays locked in the thread.
        var serverClosedBy = String(data.closed_by || '').toLowerCase();
        var bootClosedBy = detectClosedByFromMessages();
        var endedReason = serverClosedBy || bootClosedBy || 'remote';
        if (endedReason === 'self' || endedReason === 'visitor_close') endedReason = 'visitor';
        chatClosed = true;
        if (bootCloseLine && endedReason !== 'visitor') {
            lastAgentCloseLine = bootCloseLine;
            lastAgentCloseMsgId = bootCloseId;
            if (bootCloseId > 0) {
                ignoreClosedBelowMsgId = Math.max(ignoreClosedBelowMsgId || 0, bootCloseId);
            }
        }
        showEndedState(endedReason, endedReason === 'visitor' ? '' : (bootCloseLine || lastAgentCloseLine));
        hideChatLoading();
        pollMessages(true);
        startLiveMessageSync();
        var softToken = data.realtime_token || '';
        loadRealtimeScript(function () {
            initVisitorRealtime(softToken || null);
        });
        scheduleAutoOpenOnLoad();
    }
