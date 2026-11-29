/* widget/src/chat/transcript-email/01-transcript-email.js — part 1 of transcript-email.js */
/**
 * chat/transcript-email.js — Menus + email transcript export
 */
    function loadVisitorSoundPref() {
        try {
            visitorSoundsEnabled = localStorage.getItem('lc_visitor_sounds') !== '0';
        } catch (e) {
            visitorSoundsEnabled = true;
        }
    }

    function saveVisitorSoundPref(on) {
        visitorSoundsEnabled = !!on;
        try {
            localStorage.setItem('lc_visitor_sounds', on ? '1' : '0');
        } catch (e) {}
    }

    function syncSoundToggleUi() {
        var cb = document.getElementById('lc-sound-toggle');
        if (cb) cb.checked = visitorSoundsEnabled;
    }

    function toggleHeadMenu(forceOpen) {
        var pop = document.getElementById('lc-head-menu-pop');
        var btn = document.getElementById('lc-head-menu');
        if (!pop) return;
        var open = typeof forceOpen === 'boolean' ? forceOpen : pop.hidden;
        pop.hidden = !open;
        if (btn) btn.setAttribute('aria-expanded', open ? 'true' : 'false');
        if (open) syncSoundToggleUi();
    }

    function hideHeadMenu() {
        toggleHeadMenu(false);
    }

    function toggleToolbarMenu(forceOpen) {
        var pop = document.getElementById('lc-toolbar-menu-pop');
        var btn = document.getElementById('lc-toolbar-menu');
        if (!pop) return;
        var open = typeof forceOpen === 'boolean' ? forceOpen : pop.hidden;
        pop.hidden = !open;
        if (btn) btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    }

    function hideToolbarMenu() {
        toggleToolbarMenu(false);
    }

    function showTranscriptSheet() {
        hideHeadMenu();
        var sheet = document.getElementById('lc-transcript-sheet');
        if (!sheet) return;
        if (!conversationId) {
            appendMessage({ sender_type: 'system', message: 'Start a conversation before sending a transcript.' });
            return;
        }
        var input = document.getElementById('lc-menu-transcript-input');
        if (input && !input.value) {
            input.value = storedVisitorEmail() || '';
        }
        setEmailTranscriptStatus('', false, 'menu');
        syncTranscriptSentUi('menu');
        sheet.hidden = false;
        setTimeout(function () {
            if (input) input.focus();
        }, 40);
    }

    function hideTranscriptSheet() {
        var sheet = document.getElementById('lc-transcript-sheet');
        if (sheet) sheet.hidden = true;
    }

    function showTranscriptConfirm(email, opts) {
        opts = opts || {};
        hideHeadMenu();
        hideTranscriptSheet();
        var sheet = document.getElementById('lc-transcript-confirm');
        var textEl = document.getElementById('lc-transcript-confirm-text');
        if (!sheet || !textEl) return;
        var addr = String(email || '').trim();
        if (opts.deferred) {
            textEl.innerHTML = 'When this chat ends, we will email the transcript to <strong>' + esc(addr) + '</strong>.';
        } else {
            textEl.innerHTML = 'Chat transcript sent to <strong>' + esc(addr) + '</strong>.';
        }
        sheet.hidden = false;
    }

    function hideTranscriptConfirm() {
        var sheet = document.getElementById('lc-transcript-confirm');
        if (sheet) sheet.hidden = true;
    }

    function bindHeadMenu() {
        loadVisitorSoundPref();
        syncSoundToggleUi();

        var headMenuBtn = document.getElementById('lc-head-menu');
        if (headMenuBtn) {
            headMenuBtn.addEventListener('click', function (e) {
                e.stopPropagation();
                var pop = document.getElementById('lc-head-menu-pop');
                toggleHeadMenu(pop && pop.hidden);
            });
        }

        var menuPop = document.getElementById('lc-head-menu-pop');
        if (menuPop) {
            menuPop.addEventListener('click', function (e) {
                e.stopPropagation();
            });
        }

        document.addEventListener('click', function (e) {
            var wrap = document.getElementById('lc-head-menu-wrap');
            if (wrap && !wrap.contains(e.target)) {
                hideHeadMenu();
            }
            var toolbarWrap = document.getElementById('lc-toolbar-menu-wrap');
            if (toolbarWrap && !toolbarWrap.contains(e.target)) {
                hideToolbarMenu();
            }
        });

        var menuResumeTicket = document.getElementById('lc-menu-resume-ticket');
        if (menuResumeTicket) {
            menuResumeTicket.addEventListener('click', function () {
                openTicketResumeEntry();
            });
        }

        var menuTranscript = document.getElementById('lc-menu-send-transcript');
        if (menuTranscript) {
            menuTranscript.addEventListener('click', function () {
                showTranscriptSheet();
            });
        }

        var soundToggle = document.getElementById('lc-sound-toggle');
        if (soundToggle) {
            soundToggle.addEventListener('change', function () {
                saveVisitorSoundPref(soundToggle.checked);
                if (soundToggle.checked) {
                    if (window.LCNotifySound && typeof window.LCNotifySound.play === 'function') {
                        window.LCNotifySound.play({ force: true });
                    } else {
                        playNotifySound(true);
                    }
                }
            });
        }

        var transcriptSend = document.getElementById('lc-menu-transcript-send');
        if (transcriptSend) {
            transcriptSend.addEventListener('click', function () {
                sendChatTranscriptEmail(null, 'menu');
            });
        }
        var transcriptClose = document.getElementById('lc-transcript-sheet-close');
        if (transcriptClose) {
            transcriptClose.addEventListener('click', hideTranscriptSheet);
        }
        var transcriptSheet = document.getElementById('lc-transcript-sheet');
        if (transcriptSheet) {
            transcriptSheet.addEventListener('click', function (e) {
                if (e.target === transcriptSheet) hideTranscriptSheet();
            });
        }
        var transcriptConfirmGotIt = document.getElementById('lc-transcript-confirm-gotit');
        if (transcriptConfirmGotIt) {
            transcriptConfirmGotIt.addEventListener('click', hideTranscriptConfirm);
        }
        var transcriptConfirmClose = document.getElementById('lc-transcript-confirm-close');
        if (transcriptConfirmClose) {
            transcriptConfirmClose.addEventListener('click', hideTranscriptConfirm);
        }
        var transcriptConfirm = document.getElementById('lc-transcript-confirm');
        if (transcriptConfirm) {
            transcriptConfirm.addEventListener('click', function (e) {
                if (e.target === transcriptConfirm) hideTranscriptConfirm();
            });
        }
    }

    function bindToolbarMenu() {
        var toolbarMenuBtn = document.getElementById('lc-toolbar-menu');
        if (toolbarMenuBtn) {
            toolbarMenuBtn.addEventListener('click', function (e) {
                e.stopPropagation();
                var pop = document.getElementById('lc-toolbar-menu-pop');
                toggleToolbarMenu(pop && pop.hidden);
            });
        }
