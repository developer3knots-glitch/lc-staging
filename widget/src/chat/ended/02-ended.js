/* widget/src/chat/ended/02-ended.js — part 2 of ended.js */
        // Agent / inactivity close — transcript stays so the close line is visible.
        // Compose stays open: a new message requeues this chat into Connecting.
        // Thanks screen is only for a visitor self-close.
        if (conversationId) {
            persistConversationId(conversationId);
            persistChatToken(chatToken || '');
        }
        document.getElementById('lc-panel-ended').style.display = 'none';
        document.getElementById('lc-panel-messages').style.display = 'flex';
        document.getElementById('lc-panel-compose').style.display = 'block';
        document.getElementById('lc-panel-head').style.display = 'flex';
        document.getElementById('lc-panel-toolbar').style.display = 'none';
        setCloseChatVisible(false);
        setComposeEnabled(true);
        var inputEl = document.getElementById('lc-input');
        var sendEl = document.getElementById('lc-send');
        if (inputEl) {
            inputEl.placeholder = 'Write a message...';
            inputEl.disabled = false;
        }
        if (sendEl) sendEl.disabled = false;
        var lineToShow = String(closeLine || lastAgentCloseLine || '').trim();
        if (lineToShow) {
            lastAgentCloseLine = lineToShow;
            ensureVisitorCloseLine(lineToShow, lastAgentCloseMsgId);
            if (lastAgentCloseMsgId > 0) {
                ignoreClosedBelowMsgId = Math.max(ignoreClosedBelowMsgId || 0, lastAgentCloseMsgId);
            }
        }
        updateStatus('Chat closed', false);
        var closedRole = document.getElementById('lc-panel-agent-role');
        if (closedRole) {
            closedRole.textContent = 'Chat closed';
            closedRole.hidden = false;
        }
        if (!isOpen && !showEndedState._opening) {
            showEndedState._opening = true;
            try { ensureChatMaximized({ silenceFlow: true, focusComposeOnOpen: false }); } catch (eOpenClosed) {}
            showEndedState._opening = false;
        }
        var box = document.getElementById('lc-panel-messages');
        if (box) {
            stickToBottom = true;
            try { box.scrollTop = box.scrollHeight; } catch (e) {}
        }
        // Keep WS for reopen/assign — do NOT HTTP gap-fill (that can wipe the close line).
        startLiveMessageSync();
        try { ensureVisitorConvChannel(); } catch (eSubClose) {}
    }

    function stopVisitorReopenWatch() {
        if (visitorReopenTimer) {
            clearInterval(visitorReopenTimer);
            visitorReopenTimer = null;
        }
    }

    function startVisitorReopenWatch() {
        stopVisitorReopenWatch();
        // WS-only: reopen comes from conversation.updated / message.new — no poll loop
    }

    function markChatContinuedFromClosed(data, opts) {
        opts = opts || {};
        // Thanks stays until: visitor Resume/New chat, OR agent reopen/rejoin/message.
        if (lastClosedBy === 'visitor' && !opts.fromVisitorAction && !opts.fromAgentReopen) {
            showEndedState('visitor');
            return;
        }
        stopVisitorReopenWatch();
        chatClosed = false;
        lastClosedBy = '';
        lastAgentCloseLine = '';
        lastAgentCloseMsgId = 0;
        leaveCloseSent = false;
        pendingHistoryWipe = false;
        visitorCloseGraceUntil = 0;
        // Watermark + grace: late chat.closed retries must not re-soft-close.
        var reopenMid = parseInt(data && (data.message_id || (data.message && data.message.id)), 10) || 0;
        noteVisitorThreadReopened(reopenMid);
        // Connecting again — drop stale "Visitor closed…" / agent close lines so
        // they do not sit under the waiting bar as sliced duplicate system rows.
        try { dropTranscriptCloseLines({ onlyStale: true }); } catch (eDropClose) {}
        showChatView();
        try { broadcastWidgetTabState('continued'); } catch (eContSync) {}
        if (opts.fromAgentReopen) {
            try { ensureChatMaximized({ silenceFlow: true, focusComposeOnOpen: true }); } catch (eMaxRe) {}
        }
        var inputEl = document.getElementById('lc-input');
        if (inputEl) inputEl.placeholder = 'Write a message...';
        setCloseChatVisible(true);
        // Visitor continue / soft reopen always re-queues as waiting until Assign.
        // Force connecting UI everywhere — do not keep prior agent chrome.
        var status = String((data && data.status) || 'waiting');
        var forceConnecting = !!opts.fromVisitorAction
            || status === 'waiting'
            || !!(data && (data.reopened || data.reopened_by === 'visitor'));
        // Agent reopen/rejoin → live chat, not Connecting.
        if (opts.fromAgentReopen && status !== 'waiting') {
            forceConnecting = false;
            status = 'active';
        }
        if (forceConnecting && status !== 'active') {
            status = 'waiting';
        }
        if (status === 'waiting' || forceConnecting) {
            updateHeaderAgent(null);
            currentAgent = { name: '', avatar: null };
            setWaitingState(true, { soft: false });
            updateStatus('Connecting to live agent...', agentsOnline > 0);
        } else {
            setWaitingState(false);
            if (data && data.agent && data.agent.name) {
                updateHeaderAgent(data.agent);
                updateStatus('Chatting with ' + data.agent.name, true);
            } else if (opts.fromAgentReopen) {
                setWaitingState(false);
                updateStatus('Chatting', true);
            }
        }
        // WS-only: keep the live socket. Re-init only when disconnected — tearing down
        // a healthy socket here dropped the agent join message.new after soft-close.
        startWsSafetyCatchup();
        var wsLive = !!(realtimeClient && typeof realtimeClient.isConnected === 'function'
            && realtimeClient.isConnected());
        if (wsLive) {
            try { ensureVisitorConvChannel(); } catch (eSubKeep) {}
            try { bindVisitorRealtimeHandlers(realtimeClient); } catch (eBindKeep) {}
        } else {
            loadRealtimeScript(function () { initVisitorRealtime(); });
            fetchVisitorRealtimeToken().then(function (t) {
                if (t) startVisitorSse(t);
            });
        }
    }

    function hideEndedState() {
        chatClosed = false;
        lastClosedBy = '';
        leaveCloseSent = false;
        visitorCloseGraceUntil = 0;
        var ended = document.getElementById('lc-panel-ended');
        if (ended) ended.style.display = 'none';
        // Do not enable compose here — caller must show idle / prechat / chat view.
        // Enabling compose alone left toolbar + empty black panel ("Start new chat" break).
    }
