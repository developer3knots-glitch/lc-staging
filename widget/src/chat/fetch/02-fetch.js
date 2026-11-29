/* widget/src/chat/fetch/02-fetch.js — part 2 of fetch.js */
                var messages = Array.isArray(data.messages) ? data.messages : [];
                if (isHistoryLoad) {
                    // Never wipe bubbles that arrived via WS (or optimistic) while this
                    // poll was in flight — that permanently drops agent replies.
                    var pollIdMap = {};
                    var pollMaxId = 0;
                    messages.forEach(function (pm) {
                        var pid = parseInt(pm && pm.id, 10) || 0;
                        if (pid > 0) {
                            pollIdMap[pid] = true;
                            if (pid > pollMaxId) pollMaxId = pid;
                        }
                    });
                    var domHasExtras = false;
                    var histBox = document.getElementById('lc-panel-messages');
                    if (histBox) {
                        histBox.querySelectorAll('[data-msg-id]').forEach(function (el) {
                            var did = parseInt(el.getAttribute('data-msg-id'), 10) || 0;
                            if (did > 0 && !pollIdMap[did]) {
                                domHasExtras = true;
                            }
                        });
                    }
                    if (domHasExtras || (!messagesNeedHistoryReload() && !pendingHistoryWipe)) {
                        // Merge only — keep live/WS bubbles
                        pendingHistoryWipe = false;
                    } else if ((pendingHistoryWipe || messagesNeedHistoryReload()) && messages.length > 0) {
                        lastDateLabel = '';
                        lastMsgId = 0;
                        if (histBox) {
                            // Keep loading shell if present — don't destroy it with wipe
                            var keepLoad = document.getElementById('lc-chat-loading');
                            histBox.innerHTML = '';
                            if (keepLoad) {
                                histBox.appendChild(keepLoad);
                            } else if (chatHistoryLoading) {
                                histBox.insertAdjacentHTML('afterbegin',
                                    '<div id="lc-chat-loading" class="lcw-chat-loading">' +
                                    '<div class="lcw-connecting-spinner" aria-hidden="true"></div>' +
                                    '<div class="lcw-connecting-copy">' +
                                    '<strong id="lc-chat-loading-title">Loading chat...</strong>' +
                                    '<span id="lc-chat-loading-sub">Waiting for chat to load</span>' +
                                    '</div></div>');
                            }
                        }
                        pendingHistoryWipe = false;
                    } else if (pendingHistoryWipe && messages.length === 0) {
                        pendingHistoryWipe = false;
                        // Empty history response — retry (including soft-closed). Never wipe bubbles.
                        if (messagesNeedHistoryReload() && conversationId && lastClosedBy !== 'visitor') {
                            if (historyRetryTimer) clearTimeout(historyRetryTimer);
                            historyRetryTimer = setTimeout(function () {
                                historyRetryTimer = null;
                                if (conversationId && messagesNeedHistoryReload() && lastClosedBy !== 'visitor') {
                                    lastMsgId = 0;
                                    pollMessages(true);
                                }
                            }, 800);
                        }
                    } else {
                        pendingHistoryWipe = false;
                    }
                }

                messages.forEach(function (m) {
                    var mid = parseInt(m.id, 10) || 0;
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
                    if (mid < 1 && !isHistoryLoad) return;
                    var isNewIncoming = !isHistoryLoad && m.sender_type !== 'visitor';
                    // Waiting/unassigned = connecting: never let transcript agent rows
                    // reclaim the header (same IP / soft-continue race).
                    // Active thread: show the agent. Waiting history must not stick an old assignee.
                    var suppressAgentState = data.status !== 'active' && (
                        data.status === 'waiting'
                        || isWaitingForAgent
                        || ticketResumeAwaitingAgent
                        || isHistoryLoad
                    );
                    // appendMessage adopts matching temp_* bubbles — do not remove+repaint
                    appendMessage(m, { suppressAgentState: suppressAgentState });
                    if (mid > 0 && document.querySelector('#lc-panel-messages [data-msg-id="' + mid + '"]')) {
                        advanceLastMsgId(mid);
                    }
                    if (isNewIncoming) {
                        setPeerTypingVisible(false);
                        var openedNow = false;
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
                                openedNow = true;
                            } else {
                                var badge = document.getElementById('lc-bubble-badge');
                                if (badge) badge.style.display = 'flex';
                            }
                        }
                        if (m.sender_type === 'agent' && !openedNow) {
                            focusVisitorCompose();
                        }
                    }
                });

                if (isHistoryLoad) {
                    stickToBottom = true;
                    scrollMessagesToBottom(true);
                }

                if (!chatClosed && data.status && data.status !== 'closed') {
                    var histFloor = ignoreClosedBelowMsgId || 0;
                    if (Array.isArray(data.messages)) {
                        for (var hfi = 0; hfi < data.messages.length; hfi++) {
                            var hmid = parseInt(data.messages[hfi] && data.messages[hfi].id, 10) || 0;
                            if (hmid > histFloor) histFloor = hmid;
                        }
                    }
                    if (histFloor > 0) {
                        ignoreClosedBelowMsgId = Math.max(ignoreClosedBelowMsgId || 0, histFloor);
                    }
                    deferHistoryCloseLines = false;
                    lastClosedBy = '';
                }
                if (resumeDraft) {
                    deferHistoryCloseLines = false;
                } else if (data.status === 'closed') {
                    setPeerTypingVisible(false);
                    stopOwnTyping();
                    // Prefer message-id watermark over blind resumeGrace — a NEW close
                    // after continue must still soft-close immediately.
                    var pollCloseMid = 0;
                    if (Array.isArray(data.messages)) {
                        for (var pci = data.messages.length - 1; pci >= 0; pci--) {
                            var pcm = data.messages[pci];
                            if (pcm && pcm.sender_type === 'system' && isAgentCloseSystemMessage(pcm.message || '')) {
                                pollCloseMid = parseInt(pcm.id, 10) || 0;
                                break;
                            }
                        }
                    }
                    if (!isStaleVisitorClosePayload({
                        message_id: pollCloseMid,
                        status: 'closed',
                        closed_by: data.closed_by
                    })) {
                        if (lastClosedBy === 'visitor' || detectClosedByFromMessages() === 'visitor') {
                            showEndedState('visitor');
                        } else {
                            showEndedState(data.closed_by || detectClosedByFromMessages() || 'remote');
                        }
                    }
                } else {
                    setPeerTypingVisible(!!data.peer_typing, data.peer_typing_name || (data.agent && data.agent.name) || data.agent_name);
                }
                if (data.reactions) applyWidgetReactionSnapshot(data.reactions);
                if (isHistoryLoad && transcriptHasBubbles()) {
                    bootHistorySettled = true;
                    finishResumeTranscriptGate();
                }
                hideChatLoading();
                if (viewing === '1') {
                    // Poll already marked read server-side when viewing=1; nudge again if needed
                    ackAgentMessagesSeen();
                }
            })
            .catch(function () {})
            .then(function () {
                hideChatLoading();
                if (typeof done === 'function') done();
            });
    }
