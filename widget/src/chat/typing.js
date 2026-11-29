/**
 * chat/typing.js — Visitor typing indicator publish/UI
 */
    function setPeerTypingVisible(show, name) {
        var el = document.getElementById('lc-typing-indicator');
        var label = document.getElementById('lc-typing-label');
        if (!el) return;
        if (show && !chatClosed) {
            el.hidden = false;
            if (label) {
                var who = (name || (currentAgent && currentAgent.name) || 'Agent').trim() || 'Agent';
                label.textContent = who + ' is typing...';
            }
        } else {
            el.hidden = true;
        }
    }

    function postOwnTyping(isTyping) {
        if (!conversationId || chatClosed) return;
        if (!isTyping) {
            if (typingFlushTimer) {
                clearTimeout(typingFlushTimer);
                typingFlushTimer = null;
            }
            publishVisitorTyping(false, '', true);
            return;
        }
        // One frame of coalesce so the textarea value is committed, then the
        // latest draft goes out. No 2.5s hold — that was the visible delay.
        if (typingFlushTimer) return;
        typingFlushTimer = setTimeout(function () {
            typingFlushTimer = null;
            flushVisitorTypingNow();
        }, 16);
    }

    function flushVisitorTypingNow() {
        if (!conversationId || chatClosed) return;
        var input = document.getElementById('lc-input');
        var draft = input ? String(input.value || '') : '';
        if (draft.length > 2000) draft = draft.slice(0, 2000);
        if (draft.replace(/\s/g, '') === '') {
            stopOwnTyping(true);
            return;
        }
        var now = Date.now();
        if (draft === lastTypingDraft && now - lastTypingPostAt < 1500) return;
        lastTypingPostAt = now;
        lastTypingDraft = draft;
        ownTypingActive = true;
        if (!publishVisitorTyping(true, draft, false)) {
            lastTypingPostAt = 0;
            lastTypingDraft = '';
            if (!typingFlushTimer) {
                typingFlushTimer = setTimeout(function () {
                    typingFlushTimer = null;
                    flushVisitorTypingNow();
                }, 120);
            }
        }
    }

    function publishVisitorTyping(isTyping, draft, cleared) {
        var cid = parseInt(conversationId, 10) || 0;
        if (cid < 1) return false;
        if (!realtimeClient || typeof realtimeClient.publishClientEvent !== 'function') return false;
        var payload = {
            conversation_id: cid,
            visitor_uid: visitorUid || '',
            typing: !!isTyping,
            draft: String(draft || ''),
            preview: String(draft || ''),
            role: 'visitor',
            name: String(serverVisitorName || '').trim(),
            cleared: cleared ? 1 : 0
        };
        try {
            return !!realtimeClient.publishClientEvent('visitor.typing', payload);
        } catch (eWs) {
            return false;
        }
    }

    function stopOwnTyping(forceClear, clearedForText) {
        if (typingFlushTimer) {
            clearTimeout(typingFlushTimer);
            typingFlushTimer = null;
        }
        if (typingHeartbeatTimer) {
            clearInterval(typingHeartbeatTimer);
            typingHeartbeatTimer = null;
        }
        if (typingIdleTimer) {
            clearTimeout(typingIdleTimer);
            typingIdleTimer = null;
        }
        var wasActive = ownTypingActive;
        ownTypingActive = false;
        lastTypingPostAt = 0;
        lastTypingDraft = '';
        // forceClear on send / empty field — wipe agent preview.
        // On send, pass the just-sent text so agent can keep a newer draft (no blink).
        if (conversationId && (forceClear || wasActive)) {
            publishVisitorTyping(false, forceClear ? String(clearedForText || '') : '', true);
        }
    }

    function onVisitorComposeActivity() {
        if (!conversationId || chatClosed) return;
        var input = document.getElementById('lc-input');
        if (!input) return;
        // Show on agent until the compose field is actually empty (or send clears it).
        // Pausing mid-sentence must keep the draft visible — no idle clear.
        var raw = String(input.value || '');
        var hasText = raw.replace(/\s/g, '') !== '';
        if (!hasText) {
            stopOwnTyping(true);
            return;
        }
        postOwnTyping(true);
        if (typingHeartbeatTimer) {
            clearInterval(typingHeartbeatTimer);
            typingHeartbeatTimer = null;
        }
        if (typingIdleTimer) {
            clearTimeout(typingIdleTimer);
            typingIdleTimer = null;
        }
        // Soft WS refresh while text remains — never HTTP / never clear on pause.
        typingHeartbeatTimer = setInterval(function () {
            if (!conversationId || chatClosed) {
                stopOwnTyping(true);
                return;
            }
            var el = document.getElementById('lc-input');
            var still = el && String(el.value || '').replace(/\s/g, '') !== '';
            if (!still) {
                stopOwnTyping(true);
                return;
            }
            lastTypingPostAt = 0;
            postOwnTyping(true);
        }, 4000);
    }
