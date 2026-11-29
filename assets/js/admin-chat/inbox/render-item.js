/**
 * admin-chat/16-inbox-render-item.js — Inbox item render
 */
    function renderConversationItem(c) {
        var active = c.id == selectedId ? ' active' : '';
        var name = c.visitor_name || 'Visitor';
        var status = c.status;
        var waitingCls = status === 'waiting' ? ' is-waiting' : '';
        var sig = conversationItemSignature(c);
        var typingCls = visitorIsTypingInList(c.id) ? ' is-typing' : '';
        var html = '<div class="lc-chat-item lc-chat-item-pro' + active + waitingCls + typingCls + '" data-id="' + c.id + '" data-status="' + status + '" data-sig="' + esc(sig) + '">';
        html += '<div class="lc-chat-item-av" style="background:' + avatarColor(name) + '">' + esc(visitorInitials(name)) + '</div>';
        html += '<div class="lc-chat-item-body">';
        html += '<div class="lc-chat-item-top">';
        html += '<strong>' + esc(name) + '</strong>';
        var rel = relativeTime(c.last_message_at || c.started_at);
        if (rel) {
            html += '<span class="lc-chat-item-time">' + esc(rel) + '</span>';
        }
        html += '</div>';
        html += '<div class="lc-chat-item-preview">' + itemPreviewHtml(c) + '</div>';
        html += '<div class="lc-chat-item-foot">';
        if (isTransferredToMe(c)) {
            html += '<span class="lc-badge lc-badge-transferred" title="This chat is active. It was transferred to you.">Active · Transferred to you</span>';
        }
        if (c.ip_blocked) {
            html += '<span class="lc-badge lc-badge-blocked" title="Visitor IP is blocked">Blocked</span>';
        } else if (isReturningVisitor(c)) {
            html += '<span class="lc-badge lc-badge-returning" title="' + esc(visitorKindLabel(c)) + '">Returning</span>';
        } else if (status === 'waiting') {
            // "New" only for unassigned queue — hide once chat is active/being viewed
            html += '<span class="lc-badge lc-badge-newchat">New</span>';
        }
        var cidNum = parseInt(c.id, 10) || 0;
        var isViewing = !!(selectedId && cidNum === selectedId);
        var unreadCount = parseInt(c.unread, 10) || 0;
        if (c.ip_blocked) {
            // Blocked replaces the normal active/waiting status chip
        } else {
            if (!isViewing && unreadCount > 0) {
                var unreadLabel = unreadCount > 99 ? '99+ new' : (unreadCount + ' new');
                html += '<span class="lc-badge lc-badge-unread">' + unreadLabel + '</span>';
            }
            var isOtherAgentActive = status === 'active' && parseInt(c.agent_id || 0, 10) > 0 && parseInt(c.agent_id || 0, 10) !== myAgentId;
            var eng = status !== 'closed' ? normalizeVisitorPresence(c.visitor_presence) : null;
            if (eng && status !== 'waiting') {
                var engLabel = eng.status === 'minimized' ? 'Minimized'
                    : (eng.status === 'away' ? 'Tab'
                    : (eng.status === 'left' ? 'Left site' : 'Active'));
                html += '<span class="lc-badge lc-badge-presence is-' + esc(eng.status) + '">' + esc(engLabel) + '</span>';
            }
            if (status === 'waiting') {
                html += '<span class="lc-badge lc-badge-waiting">Incoming</span>';
            } else if (isOtherAgentActive && c.is_supervising) {
                html += '<span class="lc-badge lc-badge-supervising"><i class="ti ti-shield-check"></i> Supervising</span>';
            } else if (!eng) {
                var badgeCls = status === 'waiting' ? 'waiting' : (status === 'closed' ? 'closed' : 'active');
                var statusLabel = status === 'waiting' ? 'Incoming chat' : status;
                html += '<span class="lc-badge lc-badge-' + badgeCls + '">' + esc(statusLabel) + '</span>';
            }
        }
        if (c.agent_name && status === 'active' && !c.ip_blocked) {
            html += '<span class="lc-chat-item-agent"><i class="ti ti-user"></i> ' + esc(c.agent_name) + '</span>';
        }
        if (c.reference) {
            html += '<span class="lc-chat-item-ticket" title="Support ticket">' + esc(c.reference) + '</span>';
        }
        html += '</div></div>';
        if (status !== 'closed') {
            var rowAssignedId = parseInt(c.agent_id || 0, 10);
            var rowIsSupervised = status === 'active' && rowAssignedId > 0 && rowAssignedId !== myAgentId
                && (!!c.is_supervising || (selectedId > 0 && (parseInt(c.id, 10) || 0) === selectedId));
            var closeTitle = rowIsSupervised ? 'Stop supervising' : 'Close chat';
            html += '<button type="button" class="lc-chat-item-close" data-close-id="' + esc(String(c.id)) + '"' +
                ' title="' + esc(closeTitle) + '" aria-label="' + esc(closeTitle) + '"><i class="ti ti-x" aria-hidden="true"></i></button>';
        }
        html += '</div>';
        return html;
    }
