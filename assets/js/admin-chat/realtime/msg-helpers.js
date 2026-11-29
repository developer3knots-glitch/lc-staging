/**
 * admin-chat/48a-realtime-helpers.js — staff message/note/typing helpers
 */
    function handleStaffMessagePayload(payload) {
        var cid = parseInt(payload && payload.conversation_id, 10) || 0;
        var msg = payload && payload.message;
        if (!selectedId || cid !== selectedId) return false;
        if (msg && msg.id) {
            if (msg.sender_type === 'visitor') {
                noteVisitorMessaging(cid, payload && payload.visitor_presence);
                clearStickyVisitorDraft(cid, msg.message || '');
            }
            appendLiveMessage(msg);
            if (msg.sender_type === 'visitor') {
                markPriorAgentTicksRead(parseInt(msg.id, 10) || 0);
                ackVisitorMessagesSeen(cid, msg.id, payload && payload.visitor_uid);
            }
            clearLocalUnread(cid);
            return true;
        }
        // Id-only frame with no body: wait for full message.new — do not agent-poll.
        var onlyId = parseInt(payload && payload.message_id, 10) || 0;
        if (onlyId > 0) {
            if (onlyId > lastMsgId) lastMsgId = onlyId;
            clearLocalUnread(cid);
            return true;
        }
        return false;
    }

    function handleStaffNotePayload(payload) {
        var cid = parseInt(payload && payload.conversation_id, 10) || 0;
        if (!cid || !payload || !selectedId || cid !== selectedId) return;
        appendInlineNote(payload);
        appendConversationNote(payload);
    }

    function handleVisitorTypingPayload(payload) {
        var cid = parseInt(payload && payload.conversation_id, 10) || 0;
        if (!cid || (payload.role || '') !== 'visitor') return;
        var cleared = payload.cleared === true || payload.cleared === 1 || payload.cleared === '1';
        var typingOn = payload.typing === true || payload.typing === 1 || payload.typing === '1';
        var draftText = String((payload && (payload.preview || payload.draft)) || '');
        var draftLeft = draftText.replace(/\s/g, '') !== '';
        // Hide ONLY when visitor field is empty / message sent (cleared:1).
        // Pause mid-sentence must keep the last draft on screen.
        if (cleared) {
            // Send-clear often carries the just-sent text in preview/draft — use it
            // so a newer in-progress draft is not wiped. Empty cleared that arrives
            // AFTER the next keystrokes already updated sticky must also be ignored —
            // but never keep an echo of the message that was just sent (blink source).
            var keepDraft = stickyVisitorDraft[cid] || null;
            if (!draftLeft && keepDraft && keepDraft.draft && keepDraft.at && (Date.now() - keepDraft.at) < 900) {
                if (!isStaleTypingDraft(cid, keepDraft.draft)) {
                    applyStickyVisitorDraft(cid, keepDraft.name, keepDraft.draft);
                    return;
                }
            }
            clearStickyVisitorDraft(cid, draftText);
            return;
        }
        if (draftLeft) {
            // Ignore late typing frames that only echo the just-sent message.
            if (isStaleTypingDraft(cid, draftText)) return;
            applyStickyVisitorDraft(cid, payload.name || 'Visitor', draftText);
            return;
        }
        if (typingOn) {
            // Keep existing sticky draft if we only got a bare "typing" pulse.
            if (stickyVisitorDraft[cid] && stickyVisitorDraft[cid].draft) {
                applyStickyVisitorDraft(cid, stickyVisitorDraft[cid].name, stickyVisitorDraft[cid].draft);
            } else {
                setVisitorSidebarTyping(cid, true);
                if (selectedId && cid === selectedId) {
                    setPeerTypingVisible(true, payload.name || 'Visitor', '');
                }
            }
            return;
        }
        // typing:false without cleared — ignore (user paused, field still has text)
    }
