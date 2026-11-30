/* widget/src/chat/paint/01-paint.js — part 1 of paint.js */
/**
 * chat/paint.js — Paint transcript bubbles, ticks, receipts
 */
    function appendMessage(m, options) {

/* LC widget module: 09-messages.js — appendMessage, poll, attachments */
        options = options || {};
        var msgKey = m.id ? String(m.id) : (m._tempId || '');
        if (msgKey && document.querySelector('#lc-panel-messages [data-msg-id="' + msgKey + '"]')) {
            if (options.updateRead && m.sender_type === 'visitor') {
                updateVisitorTicks(msgKey, m.delivery_status || (m.is_read ? 'read' : (m.is_delivered ? 'delivered' : 'sent')));
            }
            var existing = document.querySelector('#lc-panel-messages [data-msg-id="' + msgKey + '"]');
            if (existing && Array.isArray(m.reactions) && (m.sender_type === 'visitor' || m.sender_type === 'agent')) {
                paintWidgetReactions(m.id, m.reactions);
            }
            if (existing && (isAgentJoinMessage(m) || isTakeoverMessage(m))) {
                var joinLabel = m.agent_name || 'Agent';
                var nextAvatar = renderAvatar(resolveMessageAvatar(m, joinLabel), joinLabel, 'lcw-join-avatar');
                var currentAvatar = existing.querySelector('.lcw-join-avatar');
                if (currentAvatar && nextAvatar.indexOf('<img') === 0 && currentAvatar.tagName !== 'IMG') {
                    currentAvatar.outerHTML = nextAvatar;
                }
            }
            dropExtraMessageNodes(msgKey);
            return;
        }
        // Receipt ticks must not invent a second empty bubble when the row is not painted yet.
        if (options.updateRead && !String(m.message || '').trim()) {
            return;
        }
        // Real server rows replace idle preview + optimistic temps (prevents welcome/hi twice)
        if (!m._idlePreview && (parseInt(m.id, 10) || 0) > 0) {
            clearIdleWelcomePreview();
            if (adoptTempVisitorBubble(m)) {
                if (Array.isArray(m.reactions)) paintWidgetReactions(m.id, m.reactions);
                return;
            }
        }
        if (m.sender_type === 'system' && !ticketDisplayEnabled && isTicketReferenceMessage(m)) {
            return;
        }
        if (isAdminOnlySystemMessage(m)) {
            return;
        }
        if (shouldSkipStaleCloseSystemMessage(m)) return;
        // Fresh new chat: never paint prior close lines into the blank transcript.
        if (typeof isFreshNewChatSession === 'function' && isFreshNewChatSession()
            && m.sender_type === 'system' && typeof isTranscriptCloseSystemMessage === 'function'
            && isTranscriptCloseSystemMessage(m.message || '') && !m._idlePreview) {
            return;
        }
        // Never show ticket / internal transfer notes to the visitor
        if (m.sender_type === 'system' && /transferred this chat/i.test(String(m.message || ''))) {
            var transferText = String(m.message || '').trim();
            var transferMatch = transferText.match(/^(.+?\s+transferred this chat to\s+.+?)(?:\.|\s|$)/i);
            if (transferMatch) {
                m = Object.assign({}, m, { message: transferMatch[1].replace(/\.\s*$/, '') + '.' });
            }
        }
        if (isRemovedBrandWelcome(m)) {
            return;
        }
        if (m.created_at && !m._idlePreview) maybeAppendDateDivider(m.created_at);

        var box = document.getElementById('lc-panel-messages');
        if (!box) return;
        var timeHtml = msgTimeHtml(m.created_at);

        if (isAgentJoinMessage(m)) {
            // A live join ends Connecting. History of a still-waiting chat passes suppressAgentState.
            if (!options.suppressAgentState && !isVisitorEndedScreen()) {
                setWaitingState(false);
                var joinName = m.agent_name || 'Agent';
                var joinAvatar = resolveMessageAvatar(m, joinName);
                updateHeaderAgent({ name: joinName, avatar: joinAvatar });
                updateStatus('Chatting with ' + joinName, true);
            }
            var div = document.createElement('div');
            div.className = 'lcw-join-event';
            if (msgKey) div.setAttribute('data-msg-id', msgKey);
            var joinName = m.agent_name || 'Agent';
            var joinAvatar = resolveMessageAvatar(m, joinName);
            var joinVerb = isAgentRejoinMessage(m) ? 'rejoined the conversation' : 'joined the conversation';
            div.innerHTML = renderAvatar(joinAvatar, joinName, 'lcw-join-avatar') +
                '<div class="lcw-join-text"><strong>' + esc(joinName) + '</strong> ' + joinVerb + '</div>';
            placeInTranscript(box, div, m.id);
            dropCloseLinesParkedAfterJoin();
        } else if (isAgentLeaveMessage(m)) {
            var div = document.createElement('div');
            div.className = 'lcw-msg lcw-system lcw-leave-event';
            if (msgKey) div.setAttribute('data-msg-id', msgKey);
            var leaveMatch = String(m.message || '').match(/^(.+?)\s+left the (?:chat|conversation)\.?$/i);
            var leaveName = leaveMatch ? leaveMatch[1] : (m.agent_name || 'Agent');
            div.innerHTML = '<strong>' + esc(leaveName) + '</strong> left the conversation';
            placeInTranscript(box, div, m.id);
        } else if (isTakeoverMessage(m)) {
            var takeoverMatch = String(m.message || '').match(/^(.+?)\s+took over the chat from\s+(.+?)\.?$/i);
            var takerName = takeoverMatch ? takeoverMatch[1] : (m.agent_name || 'Agent');
            var prevName = takeoverMatch ? takeoverMatch[2] : '';
            if (prevName) {
                var leaveDiv = document.createElement('div');
                leaveDiv.className = 'lcw-msg lcw-system lcw-leave-event';
                leaveDiv.innerHTML = '<strong>' + esc(prevName) + '</strong> left the conversation';
                box.appendChild(leaveDiv);
            }
            if (!options.suppressAgentState && !isWaitingForAgent && !isVisitorEndedScreen()) {
                setWaitingState(false);
                var joinAvatar = resolveMessageAvatar(m, takerName);
                updateHeaderAgent({ name: takerName, avatar: joinAvatar });
                updateStatus('Chatting with ' + takerName, true);
            }
            var joinDiv = document.createElement('div');
            joinDiv.className = 'lcw-join-event';
            if (msgKey) joinDiv.setAttribute('data-msg-id', msgKey);
            var joinAvatar = resolveMessageAvatar(m, takerName);
            joinDiv.innerHTML = renderAvatar(joinAvatar, takerName, 'lcw-join-avatar') +
                '<div class="lcw-join-text"><strong>' + esc(takerName) + '</strong> joined the conversation</div>';
            placeInTranscript(box, joinDiv, m.id);
        } else if (m.sender_type === 'agent') {
            var agentName = m.agent_name || (currentAgent && currentAgent.name) || 'Agent';
            var agentAvatar = resolveMessageAvatar(m, agentName);
            rememberAgentAvatar(agentName, agentAvatar);
            // Live agent reply ends Connecting. History replay of a waiting chat is suppressed.
            if (!options.suppressAgentState && !isVisitorEndedScreen() && !chatClosed) {
                setWaitingState(false);
                updateHeaderAgent({ name: agentName, avatar: agentAvatar });
                updateStatus('Chatting with ' + agentName, true);
            }
            var row = document.createElement('div');
            row.className = 'lcw-msg-row lcw-agent-row';
            if (msgKey) row.setAttribute('data-msg-id', msgKey);
            row.innerHTML = renderAvatar(agentAvatar, agentName, 'lcw-msg-avatar') +
                '<div class="lcw-msg-wrap lcw-agent-wrap">' +
                '<div class="lcw-msg lcw-agent' + (m.attachment ? ' has-attachment' : '') + '">' +
                '<div class="lcw-msg-body">' + messageBodyHtml(m) + '</div>' +
                '<div class="lcw-msg-foot"><span class="lcw-msg-time">' + timeHtml + '</span></div>' +
                '</div>' + ((parseInt(m.id, 10) || 0) > 0 ? widgetReactionHtml(m.reactions, true) : '') + '</div>';
            placeInTranscript(box, row, m.id);
        } else if (m.sender_type === 'visitor') {
            var wrap = document.createElement('div');
            wrap.className = 'lcw-msg-wrap lcw-visitor-wrap' + (m._pending ? ' lcw-msg-pending' : '');
            if (msgKey) wrap.setAttribute('data-msg-id', msgKey);
            var status = m._pending ? 'pending' : (m.delivery_status || (m.is_read ? 'read' : (m.is_delivered ? 'delivered' : 'sent')));
            var ticks = msgTicksHtml(status);
            wrap.innerHTML =
                '<div class="lcw-msg lcw-visitor' + (m.attachment ? ' has-attachment' : '') + '">' +
                '<div class="lcw-msg-body">' + messageBodyHtml(m) + '</div>' +
                '<div class="lcw-msg-foot"><span class="lcw-msg-time">' + timeHtml + '</span></div>' +
                '</div>' +
                '<div class="lcw-msg-status-out">' + ticks + '</div>' +
                ((parseInt(m.id, 10) || 0) > 0 ? widgetReactionHtml(m.reactions, false) : '');
            placeInTranscript(box, wrap, m.id);
        } else {
            if (!ticketDisplayEnabled && isTicketReferenceMessage(m)) {
                return;
            }
            var sys = document.createElement('div');
            sys.className = 'lcw-msg lcw-system';
            if (msgKey) sys.setAttribute('data-msg-id', msgKey);
            if (m._idlePreview) sys.setAttribute('data-idle-preview', '1');
            if (isTicketReferenceMessage(m)) {
                sys.setAttribute('data-ticket-ref-msg', '1');
            }
            sys.innerHTML = linkifyMessage(m.message);
            placeInTranscript(box, sys, m.id);
        }
        // Only pin to bottom when visitor is already near bottom (or forced — own send)
        dropExtraMessageNodes(msgKey);
        scrollMessagesToBottom(!!options.forceScroll);
        if (window.LCTime) window.LCTime.scan(box);
        // Live bubble is enough to close. History batches pass suppressAgentState
        // and still close from the status=closed payload at the end of the load.
        if (!options.suppressAgentState && m.sender_type === 'system') {
            var liveCloseId = parseInt(m.id, 10) || 0;
            var closeFresh = !(liveCloseId > 0 && liveCloseId <= (ignoreClosedBelowMsgId || 0));
            if (closeFresh && isVisitorCloseSystemMessage(m.message || '')
                && !/chat closed by agent/i.test(String(m.message || ''))) {
                // Visitor X-close → Thanks (never soft compose).
                showEndedState('visitor');
            } else if (closeFresh && isAgentCloseSystemMessage(m.message || '')) {
                showEndedState(isVisitorSelfCloseReason(m.closed_by) ? 'visitor' : 'agent');
            }
        }
    }

    function placeInTranscript(box, node, messageId) {
        if (!box) return;
        var id = parseInt(messageId, 10) || 0;
        if (id < 1) {
            box.appendChild(node);
            return;
        }
        var marked = box.querySelectorAll('[data-msg-id]');
        for (var i = 0; i < marked.length; i++) {
            var otherId = parseInt(marked[i].getAttribute('data-msg-id'), 10) || 0;
            if (otherId < 1 || otherId <= id) continue;
            var anchor = marked[i];
            while (anchor.parentNode && anchor.parentNode !== box) {
                anchor = anchor.parentNode;
            }
            if (anchor.parentNode === box) {
                box.insertBefore(node, anchor);
                return;
            }
        }
        box.appendChild(node);
    }
