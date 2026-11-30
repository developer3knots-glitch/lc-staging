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
