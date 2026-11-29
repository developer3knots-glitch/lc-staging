/**
 * admin-chat/19-inbox-paint.js — Inbox HTML paint
 */
    function conversationItemSignature(c) {
        return [
            c.id,
            c.status || '',
            c.unread || 0,
            (c.last_message || '').slice(0, 160),
            c.visitor_name || '',
            c.agent_name || '',
            c.agent_id || 0,
            c.reference || '',
            c.brand_name || '',
            c.visitor_email || '',
            c.visitor_phone || '',
            isReturningVisitor(c) ? '1' : '0',
            isTransferredToMe(c) ? '1' : '0',
            c.ip_blocked ? '1' : '0',
            (c.visitor_presence && c.visitor_presence.status) || '',
            (c.visitor_presence && (c.visitor_presence.left_site === true || c.visitor_presence.left_site === 1 || c.visitor_presence.left_site === '1')) ? '1' : '0',
            // Normalized so ISO vs MySQL strings don't thrash the list
            activityStamp(c.last_message_at)
        ].join('\u001f');
    }

    function inboxListPaintKey(conversations) {
        return (conversations || []).map(function (c) {
            return conversationItemSignature(c);
        }).join('|');
    }

    function inboxOrderKey(conversations) {
        var unassigned = [];
        var mine = [];
        var supervised = [];
        var other = [];
        var closed = [];
        conversations.forEach(function (c) {
            var assignedId = parseInt(c.agent_id || 0, 10);
            var cid = parseInt(c.id, 10) || 0;
            var isMine = c.status === 'active' && assignedId === myAgentId;
            var isSupervised = c.status === 'active' && assignedId > 0 && assignedId !== myAgentId
                && (!!c.is_supervising || (selectedId > 0 && cid === selectedId));
            if (c.status === 'waiting' || (c.status === 'active' && assignedId === 0)) {
                unassigned.push(c.id);
            } else if (c.status === 'closed') {
                closed.push(c.id);
            } else if (isMine) {
                mine.push(c.id);
            } else if (isSupervised) {
                supervised.push(c.id);
            } else {
                other.push(c.id);
            }
        });
        if (currentTab === 'waiting') {
            return 'w:' + unassigned.concat(supervised).join(',');
        }
        if (currentTab === 'active') {
            return 'a:' + mine.join(',');
        }
        return 'w:' + unassigned.join(',') + '|s:' + supervised.join(',') + '|a:' + mine.join(',') + '|o:' + other.join(',') + '|c:' + closed.join(',');
    }

    function buildInboxHtml(conversations) {
        var unassigned = [];
        var mine = [];
        var supervised = [];
        var other = [];
        var closed = [];
        conversations.forEach(function (c) {
            var assignedId = parseInt(c.agent_id || 0, 10);
            var cid = parseInt(c.id, 10) || 0;
            var isMine = c.status === 'active' && assignedId === myAgentId;
            var isSupervised = c.status === 'active' && assignedId > 0 && assignedId !== myAgentId
                && (!!c.is_supervising || (selectedId > 0 && cid === selectedId));
            if (c.status === 'waiting' || (c.status === 'active' && assignedId === 0)) {
                unassigned.push(c);
            } else if (c.status === 'closed') {
                closed.push(c);
            } else if (isMine) {
                mine.push(c);
            } else if (isSupervised) {
                supervised.push(c);
            } else {
                other.push(c);
            }
        });

        function section(label, items, meta) {
            if (!items.length) {
                return '';
            }
            var html = '<div class="lc-inbox-group">';
            html += '<div class="lc-inbox-group-head"><span class="lc-inbox-group-label"><i class="ti ti-chevron-down"></i> '
                + esc(label) + ' (' + items.length + ')</span>';
            if (meta) {
                html += '<span class="lc-inbox-group-meta">' + esc(meta) + '</span>';
            }
            html += '</div>';
            items.forEach(function (c) {
                html += renderConversationItem(c);
            });
            html += '</div>';
            return html;
        }

        var html = '';
        if (currentTab === 'waiting') {
            html = section('Unassigned', unassigned, 'Incoming');
        } else if (currentTab === 'active') {
            html = section('My chats', mine, 'Active');
        } else {
            // 'all' tab or search fallback
            html += section('Unassigned', unassigned, 'Incoming');
            if (supervised.length) {
                html += section('Supervising', supervised, 'Live');
            }
            html += section('My chats', mine, 'Active');
            if (other.length) {
                html += section('Active', other, 'Other agents');
            }
            if (closed.length && (inboxSearch || currentTab === 'all')) {
                html += section('Closed', closed, inboxSearch ? '' : 'Still on site');
            }
        }
        if (!html) {
            conversations.forEach(function (c) {
                if (!inboxSearch && String(c.status || '') === 'closed' && currentTab !== 'all') {
                    return;
                }
                html += renderConversationItem(c);
            });
        }
        return html;
    }
