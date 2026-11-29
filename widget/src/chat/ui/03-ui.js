/* widget/src/chat/ui/03-ui.js — part 3 of ui.js */
    function renderAvatar(avatar, name, className) {
        className = className || 'lcw-avatar';
        if (avatar && avatar.url) {
            return '<img src="' + esc(avatar.url) + '" alt="' + esc(name || 'Agent') + '" class="' + className + '">';
        }
        var initials = avatarInitials(avatar, name);
        var color = (avatar && avatar.color) ? avatar.color : '#6FD943';
        return '<span class="' + className + ' lcw-avatar-initials" style="background:' + esc(color) + '">' + esc(initials) + '</span>';
    }

    function updateHeaderAgent(agent) {
        var wrap = document.getElementById('lc-head-agent-avatar');
        var nameEl = document.getElementById('lc-panel-agent-name');
        var roleEl = document.getElementById('lc-panel-agent-role');
        var fallback = document.getElementById('lc-head-agent-fallback');
        var pill = document.getElementById('lc-head-agent-pill');
        var titleEl = document.getElementById('lc-panel-title');
        if (!wrap || !nameEl) return;
        if (!agent || !agent.name) {
            wrap.style.display = 'none';
            wrap.innerHTML = '';
            if (fallback) fallback.style.display = 'flex';
            if (pill) pill.classList.remove('is-live');
            var team = (settings && settings.site_name) ? settings.site_name : 'LiveChat';
            nameEl.textContent = team;
            var queueOpen = !resumeDraft && !chatClosed && !!conversationId;
            if (isWaitingForAgent) queueOpen = true;
            var idleNow = typeof isIdleLandingVisible === 'function' && isIdleLandingVisible();
            var msgsEl = document.getElementById('lc-panel-messages');
            if (msgsEl && msgsEl.style.display === 'none') queueOpen = false;
            if (idleNow) queueOpen = false;
            if (roleEl) {
                roleEl.textContent = queueOpen
                    ? 'Connecting to live agent...'
                    : (agentsOnline > 0 ? 'Online now' : 'Support');
                roleEl.hidden = false;
            }
            if (queueOpen) {
                isWaitingForAgent = true;
                var waitBar = document.getElementById('lc-waiting-bar');
                if (waitBar) waitBar.classList.add('is-visible');
                var waitText = document.getElementById('lc-waiting-text');
                if (waitText) waitText.textContent = 'Connecting to live agent...';
            }
            if (titleEl) titleEl.textContent = team;
            return;
        }
        // Never wipe a known photo when a later frame sends name-only agent meta.
        var nextAvatar = agent.avatar ? Object.assign({}, agent.avatar) : {};
        var sameName = currentAgent && currentAgent.name
            && String(currentAgent.name).trim().toLowerCase() === String(agent.name).trim().toLowerCase();
        if ((!nextAvatar.url || String(nextAvatar.url).indexOf('data:') === 0) && sameName
            && currentAgent.avatar && currentAgent.avatar.url) {
            nextAvatar = Object.assign({}, currentAgent.avatar);
        }
        if ((!nextAvatar.url || String(nextAvatar.url).indexOf('data:') === 0)) {
            var cached = agentAvatarCache[String(agent.name).trim().toLowerCase()];
            if (cached && cached.url) nextAvatar = Object.assign({}, cached);
        }
        rememberAgentAvatar(agent.name, nextAvatar);
        currentAgent = {
            name: agent.name,
            avatar: nextAvatar,
            tagline: agent.tagline || agent.role || (currentAgent && currentAgent.tagline) || '',
            role: agent.role || (currentAgent && currentAgent.role) || ''
        };
        isWaitingForAgent = false;
        var joinedBar = document.getElementById('lc-waiting-bar');
        if (joinedBar) joinedBar.classList.remove('is-visible');
        if (fallback) fallback.style.display = 'none';
        if (pill) pill.classList.add('is-live');
        wrap.style.display = 'flex';
        var av = Object.assign({}, nextAvatar);
        if (!av.color) av.color = (settings && settings.widget_color) ? settings.widget_color : '#6FD943';
        wrap.innerHTML = renderAvatar(av, agent.name, 'lcw-head-avatar');
        nameEl.textContent = agent.name;
        if (roleEl) {
            var tag = String(agent.tagline || agent.role || (currentAgent && currentAgent.tagline) || '').trim();
            roleEl.textContent = tag || 'Agent';
            roleEl.hidden = false;
        }
        if (titleEl) titleEl.textContent = agent.name;
    }

    function updateStatus(text, online) {
        var el = document.getElementById('lc-panel-status');
        if (!el) return;
        if (online === undefined) online = agentsOnline > 0;
        el.innerHTML = statusWithDot(text, online);
    }

    function updateWidgetReference(ref) {
        if (!ref || !ticketDisplayEnabled) {
            return;
        }
        currentReference = ref;
        var wrap = document.getElementById('lc-panel-ref');
        var code = document.getElementById('lc-panel-ref-code');
        var endedWrap = document.getElementById('lc-ended-ref');
        var endedCode = document.getElementById('lc-ended-ref-code');
        if (wrap && code) {
            code.textContent = ref;
            wrap.hidden = false;
        }
        if (endedCode) {
            endedCode.textContent = ref;
        }
        if (endedWrap) {
            endedWrap.hidden = false;
        }
    }
