/**
 * admin-chat/29-assign-actions-p3.js — Assign / takeover / reopen / actions (part 3)
 */
    function updateChatActions(c, canCompose) {
        setReopenBarVisible(false);
        canCompose = canComposeChat(c, canCompose);
        if (currentIpBlocked || (c && c.ip_blocked)) {
            canCompose = false;
        }
        var transfer = canTransferChat(c);
        var assignedId = parseInt(c.agent_id || 0, 10);
        currentAssignedAgentId = assignedId;
        var isUnassigned = c.status === 'waiting' || (c.status === 'active' && !assignedId);
        var isAssignedToOther = c.status === 'active' && assignedId > 0 && assignedId !== myAgentId;
        var sendBtn = document.getElementById('lc-send-reply');

        // Contact info CRUD permissions:
        // Only chatting agent (assignedId === myAgentId) or Admin can update contact details.
        // Supervising agent can only view.
        if (isAdmin || (assignedId > 0 && assignedId === myAgentId)) {
            setContactFieldsReadOnly(false);
        } else if (isAssignedToOther) {
            setContactFieldsReadOnly(true, 'View only (Supervise mode)');
        } else if (isUnassigned) {
            setContactFieldsReadOnly(true, 'Assign to yourself to edit');
        } else {
            setContactFieldsReadOnly(!isAdmin, 'View only');
        }

        if (c.status === 'closed') {
            if (typeof setAgentReactCapability === 'function') {
                setAgentReactCapability(c);
            } else {
                iAmChatAssignee = false;
            }
            isSupervising = false;
            chatTransferredAway = false;
            if (superviseBar) superviseBar.hidden = true;
            if (typeof syncSuperviseComposeClass === 'function') syncSuperviseComposeClass();
            setTakeoverMenuVisible(false);
            replyInput.disabled = true;
            if (sendBtn) sendBtn.disabled = true;
            var closedReason = '';
            try {
                if (messagesEl) {
                    var sysLines = messagesEl.querySelectorAll('.lc-msg.system');
                    for (var si = sysLines.length - 1; si >= 0; si--) {
                        var st = String(sysLines[si].textContent || '');
                        if (/chat closed by agent/i.test(st) || /closed the chat\.?$/i.test(st)) { closedReason = 'agent'; break; }
                        if (/closed automatically due to inactivity/i.test(st)) { closedReason = 'inactivity'; break; }
                        if (/closed the live chat/i.test(st)) { closedReason = 'visitor'; break; }
                        if (/left the page/i.test(st)) { closedReason = 'leave'; break; }
                    }
                }
            } catch (eClosePh) {}
            if (visitorIsBrowsing(c)) {
                replyInput.placeholder = 'Visitor is browsing — open this chat';
            } else if (closedReason === 'agent') {
                replyInput.placeholder = 'Chat closed by agent';
            } else if (closedReason === 'inactivity') {
                replyInput.placeholder = 'Chat closed due to inactivity';
            } else if (closedReason === 'leave') {
                replyInput.placeholder = 'Chat closed - visitor left';
            } else {
                replyInput.placeholder = 'Chat closed - visitor ended this conversation';
            }
            setUnassignedMode(false);
            if (transferWrap) transferWrap.style.display = 'none';
            closeTransferPanel();
            // After agent/inactivity close: Open while visitor is still on site.
            // Visitor self-close keeps the thread closed (no Open).
            var canReopen = closedReason !== 'visitor'
                && !(currentIpBlocked || (c && c.ip_blocked))
                && (visitorIsBrowsing(c) || !presenceMeansLeft(normalizeVisitorPresence(c && c.visitor_presence)));
            setReopenBarVisible(!!canReopen);
            return;
        }

        if (currentIpBlocked || (c && c.ip_blocked)) {
            isSupervising = false;
            chatTransferredAway = false;
            if (superviseBar) superviseBar.hidden = true;
            if (typeof syncSuperviseComposeClass === 'function') syncSuperviseComposeClass();
            setTakeoverMenuVisible(false);
            replyInput.disabled = true;
            if (sendBtn) sendBtn.disabled = true;
            replyInput.placeholder = 'IP blocked — messaging disabled';
            setUnassignedMode(false);
            if (transferWrap) transferWrap.style.display = 'none';
            closeTransferPanel();
            return;
        }

        if (isUnassigned) {
            if (typeof setAgentReactCapability === 'function') {
                setAgentReactCapability(c);
            } else {
                iAmChatAssignee = false;
            }
            isSupervising = false;
            chatTransferredAway = false;
            if (superviseBar) superviseBar.hidden = true;
            if (typeof syncSuperviseComposeClass === 'function') syncSuperviseComposeClass();
            setTakeoverMenuVisible(false);
            replyInput.disabled = true;
            if (sendBtn) sendBtn.disabled = true;
            replyInput.placeholder = 'Assign to yourself to reply';
            setReopenBarVisible(false);
            setUnassignedMode(true);
            if (transferWrap) transferWrap.style.display = 'none';
            closeTransferPanel();
            return;
        }

        if (isAssignedToOther) {
            if (typeof setAgentReactCapability === 'function') {
                setAgentReactCapability(c);
            } else {
                iAmChatAssignee = false;
            }
            // Supervise Mode: The supervisor observes and writes internal notes.
            // Only the first entry may reload the inbox and restart timers.
            // Doing that on every poll flashes the composer and the side panel.
            var enteringSupervise = !isSupervising;
            isSupervising = true;
            chatTransferredAway = false;
            setUnassignedMode(false);
            // Keep every supervised chat on the All tab until its close button
            if (currentTab !== 'all') {
                currentTab = 'all';
                document.querySelectorAll('.lc-chat-tab').forEach(function (t) {
                    t.classList.toggle('active', t.dataset.tab === 'all');
                });
                syncBrowserState(selectedId, currentTab);
            }
            if (c) {
                c.is_supervising = true;
            }
            lastConversations = (lastConversations || []).map(function (row) {
                if ((parseInt(row.id, 10) || 0) !== (parseInt(c && c.id, 10) || selectedId)) {
                    return row;
                }
                return Object.assign({}, row, { is_supervising: true });
            });
            if (superviseBar) {
                superviseBar.hidden = false;
                setSuperviseAgentLabel(c.agent_name || 'Agent');
                restoreSuperviseBarMinimized();
            }
            setTakeoverMenuVisible(true);
            var moreCloseBtn = document.getElementById('lc-close-chat');
            if (moreCloseBtn && moreCloseBtn.dataset.superviseLabel !== '1') {
                moreCloseBtn.dataset.superviseLabel = '1';
                moreCloseBtn.innerHTML = '<i class="ti ti-x"></i> Stop supervising';
            }
            if (composeMode !== 'note') setComposeMode('note');
            else if (typeof syncSuperviseComposeClass === 'function') syncSuperviseComposeClass();
            replyInput.disabled = false;
            if (sendBtn) sendBtn.disabled = false;
            if (transferWrap) transferWrap.style.display = 'none';
            if (enteringSupervise) {
                closeTransferPanel();
                resetPollTimers();
            }
            return;
        }

        var defaultMoreCloseBtn = document.getElementById('lc-close-chat');
        if (defaultMoreCloseBtn && defaultMoreCloseBtn.dataset.superviseLabel === '1') {
            defaultMoreCloseBtn.dataset.superviseLabel = '0';
            defaultMoreCloseBtn.innerHTML = '<i class="ti ti-x"></i> Close chat';
        }

        // Active Chatting Agent Mode
        var leavingSupervise = isSupervising;
        isSupervising = false;
        chatTransferredAway = false;
        setUnassignedMode(false);
        if (superviseBar) superviseBar.hidden = true;
        if (composeMode !== 'note') {
            setComposeMode('reply');
        } else if (typeof syncSuperviseComposeClass === 'function') {
            syncSuperviseComposeClass();
        }
        setTakeoverMenuVisible(false);
        replyInput.disabled = false;
        if (sendBtn) sendBtn.disabled = false;
        if (transferWrap) transferWrap.style.display = transfer ? 'block' : 'none';
        if (!transfer) closeTransferPanel();
        if (leavingSupervise) resetPollTimers();
        // Enable message reactions for the assigned agent (open/reopen/WS paths).
        if (typeof setAgentReactCapability === 'function') {
            setAgentReactCapability(c);
        } else {
            iAmChatAssignee = assignedId > 0 && assignedId === myAgentId && c.status !== 'closed';
        }
    }
