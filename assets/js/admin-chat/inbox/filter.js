/**
 * admin-chat/inbox/filter.js — Single source of truth for tab membership.
 *
 * All: every live chat (waiting/active/supervised) + closed only while browsing.
 * My chats (active): mine only.
 * Unassigned (waiting): unassigned only.
 *
 * Live rows are never purged from memory on presence flicker.
 */
    function inboxStatusIsLive(status) {
        status = String(status || '');
        return status === 'waiting' || status === 'active';
    }

    function conversationAssignedToMe(c) {
        if (!c) return false;
        return String(c.status || '') === 'active'
            && (parseInt(c.agent_id, 10) || 0) === myAgentId;
    }

    function conversationIsUnassigned(c) {
        if (!c) return false;
        var status = String(c.status || '');
        var assignedId = parseInt(c.agent_id, 10) || 0;
        return status === 'waiting' || (status === 'active' && assignedId === 0);
    }

    function conversationMatchesTab(c, tab) {
        if (!c) return false;
        var status = String(c.status || '');

        if (tab === 'active') {
            return conversationAssignedToMe(c);
        }
        if (tab === 'waiting') {
            return conversationIsUnassigned(c);
        }
        if (tab === 'all') {
            // Live queue is sacred — never hide active / waiting / supervised actives.
            if (inboxStatusIsLive(status)) return true;
            if (status !== 'closed') return true;
            return visitorIsBrowsing(c);
        }
        return true;
    }

    /**
     * Whether a row may be deleted from lastConversations.
     * Selected thread and live All-tab rows are never purged here.
     */
    function inboxRowMayPurge(c, tab) {
        if (!c) return true;
        var id = parseInt(c.id, 10) || 0;
        if (selectedId && id === selectedId) return false;
        if (tab === 'all' && inboxStatusIsLive(c.status)) return false;
        if (inboxSearch) return false;
        return !conversationMatchesTab(c, tab || currentTab);
    }

    function digitsOnly(s) {
        return String(s || '').replace(/\D+/g, '');
    }

    function filterConversations(list) {
        // Selected thread always stays visible so close/left never blanks the open pane.
        list = (list || []).filter(function (c) {
            if (!c) return false;
            var id = parseInt(c.id, 10) || 0;
            if (selectedId && id === selectedId) {
                return true;
            }
            if (!inboxSearch && !conversationMatchesTab(c, currentTab)) {
                return false;
            }
            if (c.ip_blocked) return false;
            return true;
        });
        if (!inboxSearch) {
            return list;
        }
        var q = inboxSearch.toLowerCase();
        var qDigits = digitsOnly(inboxSearch);
        return list.filter(function (c) {
            var hay = [
                c.visitor_name || '',
                c.visitor_email || '',
                c.visitor_phone || '',
                c.visitor_ip || '',
                c.last_message || '',
                c.brand_name || '',
                c.agent_name || '',
                c.reference || '',
                String(c.id || '')
            ].join(' ').toLowerCase();
            if (hay.indexOf(q) !== -1) {
                return true;
            }
            if (qDigits.length >= 3) {
                var phoneDigits = digitsOnly(c.visitor_phone || '');
                if (phoneDigits && phoneDigits.indexOf(qDigits) !== -1) {
                    return true;
                }
            }
            return false;
        });
    }
