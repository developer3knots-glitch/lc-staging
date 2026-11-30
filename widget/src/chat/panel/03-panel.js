/* widget/src/chat/panel/03-panel.js — part 3 of panel.js */
    function handleChatStarted(data, options) {
        options = options || {};
        if (transcriptSentConvId && transcriptSentConvId !== data.conversation_id) {
            resetTranscriptSentState();
        }
        conversationId = parseInt(data.conversation_id, 10) || 0;
        chatToken = data.chat_token || getStoredChatToken() || '';
        widgetLoadedAt = Date.now();
        persistConversationId(conversationId);
        persistChatToken(chatToken);
        chatClosed = data.status === 'closed';
        if (!chatClosed) {
            resetTranscriptSentState();
            // This thread is open on the server. Close lines already in history
            // (or replayed over WS on reload) must not snap back to Thanks.
            var openFloor = parseInt(lastMsgId, 10) || 0;
            var floorMsgs = Array.isArray(data.messages) ? data.messages : [];
            for (var fi = 0; fi < floorMsgs.length; fi++) {
                var fid = parseInt(floorMsgs[fi] && floorMsgs[fi].id, 10) || 0;
                if (fid > openFloor) openFloor = fid;
            }
            if (openFloor > 0) {
                ignoreClosedBelowMsgId = Math.max(ignoreClosedBelowMsgId || 0, openFloor);
            }
            lastClosedBy = '';
            deferHistoryCloseLines = true;
            ignoreClosedStatusUntil = Date.now() + 20000;
            setTimeout(function () {
                deferHistoryCloseLines = false;
            }, 8000);
        }
        applyWidgetSettings(data);
        if (data.attachments && window.LCChatFiles) {
            window.LCChatFiles.setLimits(data.attachments);
            window.LCChatFiles.applyFileInput(document.getElementById('lc-file-input'));
        }
        if (data.reference && ticketDisplayEnabled) {
            updateWidgetReference(data.reference);
        }
        if (chatClosed) {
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
            if (softBoot.length) {
                softBoot.forEach(function (m) {
                    try {
                        appendMessage(m, { suppressAgentState: true });
                        var smid = parseInt(m && m.id, 10) || 0;
                        if (smid > 0) advanceLastMsgId(smid);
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
            showEndedState(endedReason);
            hideChatLoading();
            pollMessages(true);
            startLiveMessageSync();
            var softToken = data.realtime_token || '';
            loadRealtimeScript(function () {
                initVisitorRealtime(softToken || null);
            });
            scheduleAutoOpenOnLoad();
            return;
        }
        hideEndedState();
        showChatView();
        var inputEl = document.getElementById('lc-input');
        if (inputEl) inputEl.placeholder = 'Write a message...';
        updatePrechatStatus(data.agents_online || 0);
        if (options.resumedByTicket || data.resumed_by_ticket || data.resumed) {
            ticketResumeAwaitingAgent = data.status !== 'active';
        }
        // Resumed same-day thread: load the full transcript (not a post-close "round").
        if (options.resumeConversationId || options.resumedByTicket || data.resumed_by_ticket || data.resumed) {
            fullHistoryMode = true;
        }
        if (!options.keepMessages) {
            lastMsgId = 0;
            lastDateLabel = '';
            // Don't wipe bubbles until history poll succeeds (avoids blank Admin-Agent screen)
            pendingHistoryWipe = true;
        }
        // Always reset cursor on proactive Start-chat so we never skip transcript
        if (options.fromProactiveInvite || options.resumeConversationId) {
            lastMsgId = 0;
            try { persistLastMsgId(0); } catch (eLm) {}
        }

        // Paint transcript before the boot shield can lift. An empty dark panel is the black flash.
        // Match pollMessages: waiting/history must not let old agent rows clear Connecting.
        var bootSuppressAgent = data.status !== 'active' && (
            data.status === 'waiting'
            || ticketResumeAwaitingAgent
            || true
        );
        var freshNewChat = !!options.freshNewChat;
        var bootMsgs = Array.isArray(data.messages) ? data.messages : [];
        if (freshNewChat) {
            // New chat: never seed prior close/history — welcome or empty only.
            if (!options.keepMessages) {
                try { paintFreshNewChatTranscript(); } catch (eFresh) { wipeNewChatTranscript(); }
            } else {
                // Keep optimistic visitor hi; strip leaked agent/join/close rows.
                try { keepOnlyVisitorBubblesForFreshNewChat(); } catch (eKeep) {
                    try { dropTranscriptCloseLines({ onlyStale: false }); } catch (eDropFresh) {}
                }
            }
            pendingHistoryWipe = false;
            fullHistoryMode = false;
            try { applyFreshNewChatConnecting(data); } catch (eConn) {
                updateHeaderAgent(null);
                setWaitingState(true, { soft: false });
                updateStatus('Connecting to live agent...', agentsOnline > 0);
            }
        } else if (bootMsgs.length) {
            bootMsgs.forEach(function (m) {
                try {
                    appendMessage(m, { suppressAgentState: bootSuppressAgent });
                    var mid = parseInt(m && m.id, 10) || 0;
                    if (mid > 0) advanceLastMsgId(mid);
                } catch (eBoot) {}
            });
            pendingHistoryWipe = false;
            if (transcriptHasBubbles()) {
                bootHistorySettled = true;
                finishResumeTranscriptGate();
            }
        }

        var isResume = !!(options.resumeConversationId) && !freshNewChat;
        if (isResume && transcriptHasBubbles()) {
            // Same-IP / refresh resume often seeds bubbles — still apply waiting chrome.
            hideChatLoading();
            if (ticketResumeAwaitingAgent || data.status === 'waiting') {
                updateHeaderAgent(null);
                setWaitingState(true, { soft: false });
                updateStatus('Connecting to live agent...', (data.agents_online || 0) > 0);
            } else {
                applyAgentConnectionState(data);
            }
            try { broadcastWidgetTabState('resume'); } catch (eSync) {}
        } else if (isResume && options.fromProactiveInvite && !messagesNeedHistoryReload()) {
            // Seeded invite transcript already painted — don't flash blank loading
            pendingResumeStatus = null;
            hideChatLoading();
            if (data.status === 'waiting') {
                setWaitingState(true, { soft: false });
                updateStatus('Connecting to live agent...', (data.agents_online || 0) > 0);
            } else {
                updateHeaderAgent(data.agent || null);
                applyAgentConnectionState(data);
            }
        } else if (isResume) {
            // Reload: show loading until transcript paints — not "Waiting for agent" on blank screen
            pendingResumeStatus = {
                status: data.status,
                agent: data.agent,
                agent_name: data.agent_name,
                agent_id: data.agent_id,
                is_assigned: data.is_assigned,
                agents_online: data.agents_online
            };
            showChatLoading('Loading chat...', 'Waiting for chat to load');
        } else if (ticketResumeAwaitingAgent || data.status === 'waiting') {
            updateHeaderAgent(null);
            setWaitingState(true, { soft: false });
            updateStatus('Connecting to live agent...', (data.agents_online || 0) > 0);
        } else {
            updateHeaderAgent(data.agent || null);
            applyAgentConnectionState(data);
            if (!data.agent && !data.agent_name && data.status !== 'waiting' && !(data.is_assigned || (parseInt(data.agent_id, 10) || 0) > 0)) {
                updateStatus(data.agents_online > 0 ? 'Team online' : 'We\'ll reply soon', data.agents_online > 0);
            }
        }
        resetVisitorPollTimers();
        // Fresh new chat: WS-only after init — do not HTTP-poll prior ticket history.
        if (!freshNewChat) {
            pollMessages(true, function () {
                if (isResume || chatHistoryLoading) {
                    hideChatLoading();
                }
            });
        } else {
            hideChatLoading();
        }
        startLiveMessageSync();
        var seedToken = data.realtime_token || '';
        loadRealtimeScript(function () {
            initVisitorRealtime(seedToken || null);
        });
        requestBrowserGeo();
        capturePublicIpv4();
        // Refresh resume of active chat: auto-maximize into the thread
        if (transcriptHasBubbles()) {
            finishResumeTranscriptGate();
        } else {
            tryRevealWidget();
        }
        if (isResume) {
            scheduleAutoOpenOnLoad();
            return;
        }
        scheduleAutoOpenOnLoad();
    }
