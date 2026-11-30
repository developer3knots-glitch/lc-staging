/* assets/js/admin-chat/messages/system-close-join-parts/02-system-close-join.js — part 2 of system-close-join.js.splitting */
    function applyConversationClosedLocally(cid, closedBy) {
        cid = parseInt(cid, 10) || 0;
        if (!cid) return;
        // Capture before list sync — closed rows drop off Active/Waiting tabs
        var browsing = selectedVisitorIsBrowsing(cid);
        if (!browsing && selectedId === cid && lastPresenceStatusKey
            && lastPresenceStatusKey !== 'left') {
            browsing = true;
        }
        syncConversationListStatus({ id: cid, status: 'closed', agent_id: 0 });
        if (selectedId !== cid) return;
        // Close ends this assignment. A later visitor Resume must be able to show Assign.
        currentAssignedAgentId = 0;
        setText('lc-details-status', formatDetailStatus('closed'));
        if (replyInput) {
            replyInput.disabled = true;
            replyInput.value = '';
            clearReplyDraft(cid);
            replyInput.placeholder = closedBy === 'inactivity'
                ? 'Chat closed due to inactivity'
                : (closedBy === 'agent'
                    ? 'Chat closed by agent'
                    : (closedBy === 'leave'
                        ? 'Chat closed - visitor left'
                        : (browsing
                            ? 'Visitor is browsing — open this chat'
                            : (closedBy === 'visitor'
                                ? 'Chat closed - visitor ended this conversation'
                                : 'Chat closed'))));
        }
        var sendBtn = document.getElementById('lc-send-reply');
        if (sendBtn) sendBtn.disabled = true;
        setUnassignedMode(false);
        setPeerTypingVisible(false);
        stopOwnTyping();
        if (typeof clearPendingAttachment === 'function') {
            try { clearPendingAttachment(); } catch (eClr) {}
        }
        setTakeoverMenuVisible(false);
        if (transferWrap) transferWrap.style.display = 'none';
        closeTransferPanel();
        closeMoreMenu();
        if (superviseBar) superviseBar.hidden = true;
        isSupervising = false;
        if (typeof syncSuperviseComposeClass === 'function') syncSuperviseComposeClass();
        setReopenBarVisible(browsing && !currentIpBlocked);
        // Header strip: don't leave "Active" looking like the chat is still live
        var presenceText = document.getElementById('lc-visitor-presence-text');
        if (presenceText && browsing && (lastPresenceStatusKey === 'active' || lastPresenceStatusKey === '')) {
            presenceText.textContent = 'Browsing site';
        } else if (presenceText && !browsing && (closedBy === 'leave' || lastPresenceStatusKey === 'left')) {
            presenceText.textContent = 'Left website';
        }
    }
