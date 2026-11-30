/**
 * chat/new-chat/02-transcript.js — Blank transcript + optional welcome preview
 */
    function wipeNewChatTranscript() {
        var box = document.getElementById('lc-panel-messages');
        if (box) box.innerHTML = '';
        lastDateLabel = '';
        lastMsgId = 0;
        try {
            if (typeof dropTranscriptCloseLines === 'function') {
                dropTranscriptCloseLines({ onlyStale: false });
            }
        } catch (eDrop) {}
        try {
            if (typeof clearIdleWelcomePreview === 'function') clearIdleWelcomePreview();
        } catch (eClr) {}
    }

    /** Keep only visitor bubbles (optimistic first hi) — strip leaked agent/join rows. */
    function keepOnlyVisitorBubblesForFreshNewChat() {
        var box = document.getElementById('lc-panel-messages');
        if (!box) return;
        var nodes = box.querySelectorAll('.lcw-msg-wrap, .lcw-join-event, .lcw-msg.lcw-system');
        for (var i = nodes.length - 1; i >= 0; i--) {
            var n = nodes[i];
            if (n.classList && n.classList.contains('lcw-visitor-wrap')) continue;
            if (n.classList && n.classList.contains('lcw-visitor')) continue;
            if (n.parentNode) n.parentNode.removeChild(n);
        }
    }

    /**
     * Fresh new-chat paint: empty OR brand welcome only — never prior close history.
     */
    function paintFreshNewChatTranscript() {
        wipeNewChatTranscript();
        var welcome = '';
        try {
            welcome = typeof idleWelcomeText === 'function' ? idleWelcomeText() : '';
        } catch (eWel) {
            welcome = '';
        }
        if (welcome && typeof showIdleWelcomePreview === 'function') {
            showIdleWelcomePreview();
        }
    }

    /** After first hi on new chat — Connecting chrome, no prior ticket noise. */
    function applyFreshNewChatConnecting(data) {
        keepOnlyVisitorBubblesForFreshNewChat();
        updateHeaderAgent(null);
        currentAgent = { name: '', avatar: null };
        setWaitingState(true, { soft: false });
        var online = data && (parseInt(data.agents_online, 10) || 0) > 0;
        if (!online) online = (parseInt(agentsOnline, 10) || 0) > 0;
        updateStatus('Connecting to live agent...', online);
    }
