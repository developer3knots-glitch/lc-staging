        // Reuse photo already painted in an earlier bubble (history had it; live WS did not).
        try {
            var img = document.querySelector('#lc-panel-messages img.lcw-msg-avatar, #lc-panel-messages img.lcw-join-avatar, #lc-head-agent-avatar img');
            if (img && img.getAttribute('src')) {
                var cached = {
                    url: img.getAttribute('src'),
                    initials: avatarInitials(av, wanted),
                    color: (av && av.color) || ((settings && settings.widget_color) || '#6FD943')
                };
                rememberAgentAvatar(wanted, cached);
                return cached;
            }
        } catch (eDom) {}
        return av;
    }

