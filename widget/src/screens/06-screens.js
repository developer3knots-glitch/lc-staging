/* widget/src/screens/06-screens.js — part 6 of 04-screens.js */
    function paintLongPollMessages(messages, data) {
        if (!Array.isArray(messages) || !messages.length) return 0;
        var painted = 0;
        messages.forEach(function (m) {
            var mid = parseInt(m && m.id, 10) || 0;
            if (isAdminOnlySystemMessage(m)) {
                advanceLastMsgId(mid);
                return;
            }
            var exists = mid > 0 && !!document.querySelector('#lc-panel-messages [data-msg-id="' + mid + '"]');
            if (exists) {
                if (m.attachment) hydrateMessageAttachment(m);
                if (m.reactions) paintWidgetReactions(mid, m.reactions);
                advanceLastMsgId(mid);
                return;
            }
            if (mid < 1) return;
            appendMessage(m, {});
            if (mid > 0 && document.querySelector('#lc-panel-messages [data-msg-id="' + mid + '"]')) {
                advanceLastMsgId(mid);
                painted += 1;
            }
            if (m.sender_type !== 'visitor') {
                setPeerTypingVisible(false);
                if (m.sender_type === 'agent') {
                    notifyIncomingAgentMessage(m);
                } else {
                    playNotifySound();
                }
                if (!isOpen) {
                    if (m.sender_type === 'agent' || autoOpenOnMessage) {
                        ensureChatMaximized({
                            silenceFlow: true,
                            focusComposeOnOpen: m.sender_type === 'agent'
                        });
                    } else {
                        var badge = document.getElementById('lc-bubble-badge');
                        if (badge) badge.style.display = 'flex';
                    }
                } else if (m.sender_type === 'agent') {
                    focusVisitorCompose();
                }
            }
        });
        if (data && data.status && data.status !== 'closed') {
            applyAgentConnectionState(data);
        }
        if (isVisitorActivelyViewingChat()) {
            ackAgentMessagesSeen();
        }
        return painted;
    }

    /**
     * Primary live delivery: hold on PHP until DB has newer rows.
     * Works even when WS/SSE report delivered but the browser never paints.
     */
    function startVisitorLongPoll() {
        // WS-only test: never long-poll
        if (LC_WS_ONLY || blockHttpMessageSync()) {
            stopVisitorLongPoll();
            return;
        }
        var cid = parseInt(conversationId, 10) || 0;
        if (window.__lcLongPollDisabled) return;
        if (cid < 1 || !visitorUid) {
            stopVisitorLongPoll();
            return;
        }
        if (visitorWaitActive) return;
        visitorWaitActive = true;
        var gen = ++visitorWaitGen;

        function loop() {
            if (gen !== visitorWaitGen) return;
            if ((parseInt(conversationId, 10) || 0) !== cid || !visitorUid) {
                visitorWaitActive = false;
                return;
            }
            if (document.hidden) {
                scheduleVisitorLongPoll(1500);
                return;
            }
            syncCursorFromDom();
            var afterId = contiguousPollAfterId();
            if (afterId < 1) afterId = lastMsgId || 0;
            if (visitorWaitAbort) {
                try { visitorWaitAbort.abort(); } catch (eB) {}
            }
            var ctrl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
            visitorWaitAbort = ctrl;
            var viewing = isVisitorActivelyViewingChat() ? '1' : '0';
            var url = siteUrl + '/api/visitor-wait.php?conversation_id=' + cid +
                '&last_id=' + afterId +
                '&visitor_uid=' + encodeURIComponent(visitorUid) +
                '&chat_token=' + encodeURIComponent(chatToken || '') +
                '&viewing=' + viewing +
                '&wait_ms=18000';
            fetch(url, {
                headers: apiHeaders(),
                credentials: 'omit',
                signal: ctrl ? ctrl.signal : undefined
            })
                .then(function (r) {
                    if (r.status === 404) {
                        var err404 = new Error('http-404');
                        err404.name = 'LongPollMissing';
                        throw err404;
                    }
                    return r.json();
                })
                .then(function (data) {
                    if (gen !== visitorWaitGen) return;
                    if ((parseInt(conversationId, 10) || 0) !== cid) return;
                    window.__lcLastLongPollAt = Date.now();
                    if (!data || !data.success) {
                        scheduleVisitorLongPoll(1200);
                        return;
                    }
                    var messages = Array.isArray(data.messages) ? data.messages : [];
                    var painted = paintLongPollMessages(messages, data);
                    window.__lcLastLongPollCount = painted;
                    if (chatClosed && data.status && data.status !== 'closed') {
                        var waitReopen = data.reopened_by === 'visitor' || !!data.resumed;
                        if (lastClosedBy === 'visitor' && !waitReopen) {
                            showEndedState('visitor');
                        } else if (waitReopen) {
                            markChatContinuedFromClosed({
                                status: data.status,
                                agent: data.agent || null
                            }, {
                                fromVisitorAction: true
                            });
                        }
                    }
                    // Immediate re-arm (empty = idle timeout; with msgs = next wait)
                    scheduleVisitorLongPoll(messages.length ? 50 : 80);
                })
                .catch(function (err) {
                    if (gen !== visitorWaitGen) return;
                    if (err && err.name === 'AbortError') return;
                    if (err && (err.name === 'LongPollMissing' || String(err.message || '') === 'http-404')) {
                        // Endpoint not deployed yet — 2.5s visitor-poll safety net covers delivery
                        window.__lcLongPollDisabled = true;
                        visitorWaitActive = false;
                        return;
                    }
                    scheduleVisitorLongPoll(1500);
                });
        }

        loop();
    }

    function sameConversation(cid) {
        return (parseInt(cid, 10) || 0) === (parseInt(conversationId, 10) || 0);
    }

    function focusVisitorCompose(options) {
        options = options || {};
        var compose = document.getElementById('lc-panel-compose');
        var input = document.getElementById('lc-input');
        if (!input || input.disabled || input.readOnly) return;
        if (!isOpen) return;
        if (compose && (compose.style.display === 'none' || compose.hidden)) return;
        if (conversationId && !chatClosed) {
            hideIdleIntro();
            setComposeEnabled(true);
        }

        function applyFocus() {
            if (!input || input.disabled || input.readOnly) return;
            if (!isOpen) return;
            try {
                input.focus({ preventScroll: false });
                var pos = (input.value || '').length;
                if (typeof input.setSelectionRange === 'function') {
                    input.setSelectionRange(pos, pos);
                }
            } catch (eFocus) {}
        }

        var delay = typeof options.delay === 'number' ? options.delay : 120;
        requestAnimationFrame(function () {
            requestAnimationFrame(applyFocus);
        });
        setTimeout(applyFocus, delay);
        setTimeout(applyFocus, delay + 180);
    }

    var ackReceiptTimer = null;
    var ackReceiptInFlight = false;
    var ackReceiptQueued = false;
    var ackReceiptQueuedDeliveredOnly = false;
    var ackHeartbeatTimer = null;
    var ackVisibilityBound = false;
    var lastReceiptAckPaintMid = 0;
