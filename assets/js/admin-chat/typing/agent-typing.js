/**
 * admin-chat/06-typing.js — Agent typing + ack seen
 */
    var peerTypingShown = false;
    var peerTypingDraftKey = '';

    function setPeerTypingVisible(show, name, preview) {
        if (!typingEl) return;
        if (show) {
            var who = (name || 'Visitor').trim() || 'Visitor';
            var draft = String(preview || '').replace(/^[ \t]+|[ \t]+$/g, '');
            var key = (draft.replace(/\s/g, '') !== '' ? ('p:' + draft) : ('t:' + who));
            // Same preview already painted — do not rewrite DOM (heartbeat was
            // restarting the dots animation = blink).
            if (peerTypingShown && !typingEl.hidden && key === peerTypingDraftKey) {
                return;
            }
            peerTypingShown = true;
            peerTypingDraftKey = key;
            typingEl.hidden = false;
            if (typingLabelEl) {
                if (draft && draft.replace(/\s/g, '') !== '') {
                    typingLabelEl.classList.add('has-preview');
                    typingLabelEl.innerHTML = esc(draft).replace(/\r\n/g, '\n').replace(/\n/g, '<br>');
                    typingLabelEl.title = who + ': ' + draft;
                } else {
                    typingLabelEl.classList.remove('has-preview');
                    typingLabelEl.textContent = who + ' is typing\u2026';
                    typingLabelEl.removeAttribute('title');
                }
            }
        } else {
            if (!peerTypingShown && typingEl.hidden) return;
            peerTypingShown = false;
            peerTypingDraftKey = '';
            typingEl.hidden = true;
            if (typingLabelEl) {
                typingLabelEl.classList.remove('has-preview');
                typingLabelEl.textContent = '';
                typingLabelEl.removeAttribute('title');
            }
        }
    }

    var visitorSeenTimer = null;
    var visitorSeenCid = 0;
    var visitorSeenMid = 0;
    /** Open agent thread saw a visitor message — Read ticks over WS, one DB write. */

    function ackVisitorMessagesSeen(conversationId, messageId, visitorUid) {
        var cid = parseInt(conversationId, 10) || 0;
        var mid = parseInt(messageId, 10) || 0;
        if (!cid || !mid || cid !== selectedId) return;
        var rowStatus = conversationRowStatus(cid);
        if (rowStatus === 'waiting' || rowStatus === 'closed') return;
        if (realtimeClient && typeof realtimeClient.publishClientEvent === 'function') {
            try {
                realtimeClient.publishClientEvent('agent.receipt_ack', {
                    conversation_id: cid,
                    message_id: mid,
                    up_to: mid,
                    visitor_uid: visitorUid || '',
                    viewing: 1
                });
            } catch (eAck) {}
        }
        if (mid > visitorSeenMid) visitorSeenMid = mid;
        visitorSeenCid = cid;
        if (visitorSeenTimer) clearTimeout(visitorSeenTimer);
        visitorSeenTimer = setTimeout(function () {
            visitorSeenTimer = null;
            var saveCid = visitorSeenCid;
            var saveMid = visitorSeenMid;
            if (!saveCid || !saveMid) return;
            fetch(base + '/api/agent-seen.php', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'same-origin',
                body: JSON.stringify({ conversation_id: saveCid, up_to: saveMid })
            }).catch(function () {});
        }, 250);
    }

    function publishAgentTyping(isTyping) {
        if (!selectedId) return false;
        if (!realtimeClient || typeof realtimeClient.publishClientEvent !== 'function') return false;
        if (!(realtimeClient.isConnected && realtimeClient.isConnected())) return false;
        try {
            return !!realtimeClient.publishClientEvent('agent.typing', {
                conversation_id: selectedId,
                typing: !!isTyping,
                name: (window.LC_AGENT_NAME || 'Agent')
            });
        } catch (eT) {
            return false;
        }
    }

    function postOwnTyping(isTyping) {
        if (!selectedId) return;
        // Internal notes must never show "typing…" to the visitor
        if (composeMode === 'note') {
            if (ownTypingActive) {
                isTyping = false;
            } else {
                return;
            }
        }
        var now = Date.now();
        // First keystroke is immediate. Later identical pulses stay under 400ms.
        if (isTyping && now - lastTypingPostAt < 400) {
            return;
        }
        lastTypingPostAt = now;
        ownTypingActive = !!isTyping;
        // Pure WS — no HTTP typing.php
        publishAgentTyping(!!isTyping);
    }

    function stopOwnTyping() {
        if (typingHeartbeatTimer) {
            clearInterval(typingHeartbeatTimer);
            typingHeartbeatTimer = null;
        }
        if (typingIdleTimer) {
            clearTimeout(typingIdleTimer);
            typingIdleTimer = null;
        }
        if (ownTypingActive && selectedId) {
            ownTypingActive = false;
            lastTypingPostAt = 0;
            publishAgentTyping(false);
        } else {
            ownTypingActive = false;
        }
    }

    function onAgentComposeActivity() {
        if (!selectedId || !replyInput || replyInput.disabled) return;
        // Notes are agent-only — never broadcast typing to visitor
        if (composeMode === 'note') {
            stopOwnTyping();
            return;
        }
        var hasText = (replyInput.value || '').trim().length > 0;
        if (!hasText) {
            stopOwnTyping();
            return;
        }
        postOwnTyping(true);
        if (typingHeartbeatTimer) {
            clearInterval(typingHeartbeatTimer);
            typingHeartbeatTimer = null;
        }
        // Keystroke + idle stop only — no typing HTTP heartbeat poll
        if (typingIdleTimer) {
            clearTimeout(typingIdleTimer);
        }
        typingIdleTimer = setTimeout(function () {
            stopOwnTyping();
        }, 2500);
    }
