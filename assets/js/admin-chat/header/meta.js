/**
 * admin-chat/08-header-meta.js — Visitor header meta / badges
 */
    function setVisitorMeta(htmlOrText, isHtml) {
        // Context bar hidden on LiveChat desk - details live in the right rail
        if (!visitorMetaEl) return;
        visitorMetaEl.hidden = true;
        visitorMetaEl.innerHTML = '';
    }

    function formatVisitorMeta(c, extraSuffix) {
        var page = c.visitor_page || c.page_url || '';
        var agent = c.agent_name || '';
        var parts = [];
        if (page) {
            var href = page;
            if (!/^https?:\/\//i.test(href) && href.indexOf('/') === 0) {
                href = href;
            }
            var safeUrl = esc(page);
            if (/^https?:\/\//i.test(page)) {
                parts.push('<a class="lc-chat-context-link" href="' + esc(page) + '" target="_blank" rel="noopener noreferrer" title="' + safeUrl + '"><i class="ti ti-link"></i> <span>' + safeUrl + '</span></a>');
            } else {
                parts.push('<span class="lc-chat-context-page" title="' + safeUrl + '"><i class="ti ti-link"></i> <span>' + safeUrl + '</span></span>');
            }
        }
        if (agent) {
            parts.push('<span class="lc-chat-context-agent"><i class="ti ti-user"></i> Agent: ' + esc(agent) + '</span>');
        }
        if (extraSuffix) {
            parts.push('<span class="lc-chat-context-extra">' + esc(extraSuffix) + '</span>');
        }
        return parts.join('<span class="lc-meta-sep" aria-hidden="true"></span>');
    }

    function visitorInitials(name) {
        name = (name || 'Visitor').trim();
        var parts = name.split(/\s+/).filter(Boolean);
        if (parts.length >= 2) {
            return (parts[0].charAt(0) + parts[1].charAt(0)).toUpperCase();
        }
        return name.substring(0, 2).toUpperCase();
    }

    function avatarColor(name) {
        name = name || 'Visitor';
        var hues = [210, 168, 250, 330, 24, 190, 280];
        var h = 0;
        for (var i = 0; i < name.length; i++) {
            h = (h + name.charCodeAt(i) * 7) % hues.length;
        }
        return 'hsl(' + hues[h] + ', 62%, 48%)';
    }

    function relativeTime(ts) {
        if (!ts || !window.LCTime) {
            return '';
        }
        var iso = window.LCTime.toIso(ts);
        return iso ? window.LCTime.formatRelative(iso) : '';
    }

    function updateHeaderAvatar(name) {
        var av = document.getElementById('lc-chat-header-av');
        if (av) {
            av.textContent = visitorInitials(name);
            av.style.background = avatarColor(name);
        }
        var dav = document.getElementById('lc-details-av');
        if (dav) {
            dav.textContent = visitorInitials(name);
            dav.style.background = avatarColor(name);
        }
    }

    function setText(id, text) {
        var el = document.getElementById(id);
        if (!el) return;
        var next = text || ' - ';
        if (el.textContent !== next) el.textContent = next;
    }

    function isReturningVisitor(c) {
        if (!c) return false;
        if (c.visitor_kind === 'returning') return true;
        return !!(c.is_returning === true || c.is_returning === 1 || c.is_returning === '1');
    }

    function visitorKindLabel(c) {
        if (isReturningVisitor(c)) {
            var n = parseInt(c.prior_chat_count, 10) || 0;
            return n > 1 ? ('Returning visitor - ' + n + ' prior chats') : 'Returning visitor';
        }
        return 'New chat';
    }

    function setVisitorKindBadge(c) {
        var el = document.getElementById('lc-chat-visitor-kind');
        if (!el) return;
        if (!c) {
            el.hidden = true;
            el.textContent = '';
            el.className = 'lc-visitor-kind-badge';
            return;
        }
        var ret = isReturningVisitor(c);
        el.hidden = false;
        el.textContent = ret ? 'Returning' : 'New';
        el.className = 'lc-visitor-kind-badge ' + (ret ? 'is-returning' : 'is-new');
        el.title = visitorKindLabel(c);
    }

    function isTransferredToMe(c) {
        if (!c || String(c.status || '') !== 'active') return false;
        var to = parseInt(c.transferred_to_agent_id, 10) || 0;
        var assigned = parseInt(c.agent_id, 10) || 0;
        return to > 0 && to === myAgentId && assigned === myAgentId;
    }

    function setTransferBadge(c) {
        var el = document.getElementById('lc-chat-transfer-badge');
        if (!el) return;
        var on = isTransferredToMe(c);
        el.hidden = !on;
        el.textContent = on ? 'Active · Transferred to you' : '';
    }
