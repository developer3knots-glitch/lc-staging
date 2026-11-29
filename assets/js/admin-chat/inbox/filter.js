/**
 * admin-chat/14-inbox-filter.js — Inbox tabs / search filter
 */
    function digitsOnly(s) {
        return String(s || '').replace(/\D+/g, '');
    }

    function conversationMatchesTab(c, tab) {
        if (!c) return false;
        var status = String(c.status || '');
        var assignedId = parseInt(c.agent_id || 0, 10);
        var isMine = status === 'active' && assignedId === myAgentId;
        var isUnassigned = status === 'waiting' || (status === 'active' && assignedId === 0);

        if (tab === 'active') {
            return isMine;
        }
        if (tab === 'waiting') {
            return isUnassigned;
        }
        if (tab === 'all') {
            if (status !== 'closed') return true;
            return visitorIsBrowsing(c);
        }
        return true;
    }

    function filterConversations(list) {
        // Blocked / closed chats stay visible while they are the open selected thread
        // so agent close does not flash "Select a chat" / drop the transcript.
        list = (list || []).filter(function (c) {
            if (!c) return false;
            var id = parseInt(c.id, 10) || 0;
            if (selectedId && id === selectedId) {
                return true;
            }
            if (!inboxSearch && !conversationMatchesTab(c, currentTab)) {
                return false;
            }
            if (!c.ip_blocked) return true;
            return false;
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
            // Phone match ignoring spaces / dashes / +92 vs 0…
            if (qDigits.length >= 3) {
                var phoneDigits = digitsOnly(c.visitor_phone || '');
                if (phoneDigits && phoneDigits.indexOf(qDigits) !== -1) {
                    return true;
                }
            }
            return false;
        });
    }
