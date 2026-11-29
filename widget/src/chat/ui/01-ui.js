/* widget/src/chat/ui/01-ui.js — part 1 of ui.js */
/**
 * chat/ui.js — Chat chrome — loading, avatars, status, sounds, IP helpers
 */
    function showChatLoading(title, sub) {
        chatHistoryLoading = true;
        if (chatLoadingWatchdog) clearTimeout(chatLoadingWatchdog);
        // Always arm a watchdog — resume without one left the widget invisible forever.
        chatLoadingWatchdog = setTimeout(function () {
            hideChatLoading();
            if (!widgetRevealed) forceRevealWidget();
        }, 3500);

        var el = ensureChatLoadingEl();
        if (el) {
            el.hidden = false;
            var t = document.getElementById('lc-chat-loading-title');
            var s = document.getElementById('lc-chat-loading-sub');
            if (t) t.textContent = title || 'Loading chat...';
            if (s) s.textContent = sub || 'Waiting for chat to load';
        }
        // Hide waiting bar while transcript is still loading — avoid blank + wrong status
        var bar = document.getElementById('lc-waiting-bar');
        if (bar) bar.classList.remove('is-visible');
        var card = document.getElementById('lc-connecting-card');
        if (card) card.hidden = true;
        updateStatus(title || 'Loading chat...', agentsOnline > 0);
    }

    function hideChatLoading() {
        if (chatLoadingWatchdog) {
            clearTimeout(chatLoadingWatchdog);
            chatLoadingWatchdog = null;
        }
        chatHistoryLoading = false;
        var el = document.getElementById('lc-chat-loading');
        if (el) {
            el.hidden = true;
            // Remove from transcript so it doesn't sit between messages
            if (el.parentNode) {
                try { el.parentNode.removeChild(el); } catch (eR) {}
            }
        }
        try {
            document.querySelectorAll('.lcw-chat-loading').forEach(function (node) {
                try { node.remove(); } catch (eRem) {}
            });
        } catch (eAny) {}
        // Resume: only reveal after bubbles exist (finishResumeTranscriptGate).
        if (waitingForResumeTranscript) {
            finishResumeTranscriptGate();
        } else {
            tryRevealWidget();
        }
        if (pendingResumeStatus) {
            var st = pendingResumeStatus;
            pendingResumeStatus = null;
            applyAgentConnectionState(st);
            if (st.status === 'waiting' || ticketResumeAwaitingAgent) {
                setWaitingState(true, { soft: true });
                updateStatus('Waiting for an agent...', agentsOnline > 0);
            }
        }
    }

    function ensureChatLoadingEl() {
        var el = document.getElementById('lc-chat-loading');
        if (el) return el;
        var box = document.getElementById('lc-panel-messages');
        if (!box) return null;
        box.insertAdjacentHTML('afterbegin',
            '<div id="lc-chat-loading" class="lcw-chat-loading" hidden>' +
            '<div class="lcw-connecting-spinner" aria-hidden="true"></div>' +
            '<div class="lcw-connecting-copy">' +
            '<strong id="lc-chat-loading-title">Loading chat...</strong>' +
            '<span id="lc-chat-loading-sub">Waiting for chat to load</span>' +
            '</div></div>');
        return document.getElementById('lc-chat-loading');
    }

    function playJoinChime() {
        loadNotifySoundScript();
        try {
            if (window.LCNotifySound && typeof window.LCNotifySound.unlock === 'function') {
                window.LCNotifySound.unlock();
            }
        } catch (eUnlock) {}
        try { playNotifySound(true); } catch (eChime) {}
    }

    function playNotifySound(force) {
        if (!force && !visitorSoundsEnabled) return;
        if (window.LCNotifySound && typeof window.LCNotifySound.play === 'function') {
            window.LCNotifySound.play(force ? { force: true } : undefined);
            return;
        }
        // Fallback soft chime if shared script not loaded yet
        try {
            var AC = window.AudioContext || window.webkitAudioContext;
            if (!AC) return;
            if (!playNotifySound._ctx) {
                playNotifySound._ctx = new AC();
            }
            var c = playNotifySound._ctx;
            if (c.state === 'suspended') {
                c.resume();
            }
            var notes = [
                { freq: 880, delay: 0, dur: 0.42 },
                { freq: 1318.5, delay: 0.1, dur: 0.48 }
            ];
            notes.forEach(function (note) {
                var t0 = c.currentTime + note.delay;
                var osc = c.createOscillator();
                var gain = c.createGain();
                osc.type = 'sine';
                osc.frequency.value = note.freq;
                gain.gain.setValueAtTime(0.0001, t0);
                gain.gain.exponentialRampToValueAtTime(0.16, t0 + 0.02);
                gain.gain.exponentialRampToValueAtTime(0.0001, t0 + note.dur);
                osc.connect(gain);
                gain.connect(c.destination);
                osc.start(t0);
                osc.stop(t0 + note.dur + 0.02);
            });
        } catch (ignore) {}
    }

    function loadNotifySoundScript() {
        if (window.LCNotifySound) {
            return;
        }
        var existing = document.querySelector('script[data-lc-notify]');
        if (existing) {
            return;
        }
        var s = document.createElement('script');
        s.src = siteUrl + '/assets/js/lc-notify-sound.js?v=1';
        s.async = true;
        s.setAttribute('data-lc-notify', '1');
        document.head.appendChild(s);
    }

    function isPublicIpv4(ip) {
        ip = String(ip || '').trim();
        if (!/^\d{1,3}(?:\.\d{1,3}){3}$/.test(ip)) {
            return false;
        }
        var parts = ip.split('.');
        var nums = [];
        for (var i = 0; i < parts.length; i++) {
            var n = parseInt(parts[i], 10);
            if (isNaN(n) || n > 255) return false;
            nums.push(n);
        }
        if (nums[0] === 0 || nums[0] === 10 || nums[0] === 127) return false;
        if (nums[0] === 192 && nums[1] === 168) return false;
        if (nums[0] === 172 && nums[1] >= 16 && nums[1] <= 31) return false;
        return true;
    }

    function reportPublicIpv4(ip) {
        ip = String(ip || '').trim();
        if (!isPublicIpv4(ip)) {
            return;
        }
        publicIpv4 = ip;
        fetch(siteUrl + '/api/visitor-pageview.php', {
            method: 'POST',
            headers: apiHeaders({ 'Content-Type': 'application/json' }),
            body: JSON.stringify({
                visitor_uid: visitorUid,
                brand_key: brandKey,
                page_url: window.location.href,
                page_title: document.title || '',
                event: 'ping',
                public_ipv4: ip,
                website_url: ''
            })
        }).catch(function () {});
        fetch(siteUrl + '/api/visitor-ipv4.php', {
            method: 'POST',
            headers: apiHeaders({ 'Content-Type': 'application/json' }),
            body: JSON.stringify({
                visitor_uid: visitorUid,
                brand_key: brandKey,
                public_ipv4: ip,
                website_url: ''
            })
        }).catch(function () {});
    }
