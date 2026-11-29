/* widget/src/dom/02-dom.js — part 2 of 03-widget-dom.js */
                    '</div>' +
                '</div>' +
                '<div id="lc-panel-compose" class="lcw-compose lcw-compose-pro">' +
                    '<input type="text" id="lc-honeypot" class="lcw-hp" name="lc_hp_compose" value="" tabindex="-1" autocomplete="new-password" readonly aria-hidden="true" data-lpignore="true" data-1p-ignore="true" data-bwignore="true" data-form-type="other">' +
                    '<div id="lc-attach-preview" class="lcw-attach-preview" hidden></div>' +
                    '<div id="lc-emoji-picker" class="lcw-emoji-picker" hidden role="listbox" aria-label="Emoji"></div>' +
                    '<div class="lcw-compose-row">' +
                        '<div class="lcw-compose-inner lcw-compose-pill">' +
                            '<button type="button" id="lc-attach-file" class="lcw-compose-plus" title="Attach file" aria-label="Attach file">' + ICON_PLUS + '</button>' +
                            '<textarea id="lc-input" rows="1" placeholder="Write a message..."></textarea>' +
                            '<button type="button" id="lc-emoji-btn" class="lcw-compose-emoji" title="Emoji" aria-label="Insert emoji" aria-expanded="false">' + ICON_EMOJI + '</button>' +
                        '</div>' +
                        '<button type="button" id="lc-send" aria-label="Send">' + ICON_SEND_UP + '</button>' +
                    '</div>' +
                    '<input type="file" id="lc-file-input" accept="image/*,.jpg,.jpeg,.png,.gif,.webp,.pdf,application/pdf" hidden>' +
                '</div>' +
                '<div id="lc-transcript-confirm" class="lcw-sheet-overlay" hidden aria-modal="true" role="dialog" aria-labelledby="lc-transcript-confirm-text">' +
                    '<div class="lcw-sheet lcw-sheet-dark lcw-transcript-confirm">' +
                        '<button type="button" class="lcw-sheet-x" id="lc-transcript-confirm-close" aria-label="Close">&times;</button>' +
                        '<div class="lcw-sheet-icon" aria-hidden="true">' + ICON_MAIL + '</div>' +
                        '<p class="lcw-sheet-title lcw-transcript-confirm-text" id="lc-transcript-confirm-text"></p>' +
                        '<button type="button" class="lcw-sheet-btn lcw-sheet-btn-light" id="lc-transcript-confirm-gotit">Got it</button>' +
                    '</div>' +
                '</div>' +                '<div id="lc-transcript-sheet" class="lcw-sheet-overlay" hidden aria-modal="true" role="dialog" aria-labelledby="lc-transcript-sheet-title">' +
                    '<div class="lcw-sheet lcw-sheet-dark lcw-sheet-wide lcw-transcript-sheet">' +
                        '<button type="button" class="lcw-sheet-x" id="lc-transcript-sheet-close" aria-label="Close">&times;</button>' +
                        '<div class="lcw-sheet-icon" aria-hidden="true">' + ICON_MAIL + '</div>' +
                        '<p class="lcw-sheet-title lcw-sheet-title-lg" id="lc-transcript-sheet-title">Send transcript</p>' +
                        '<p class="lcw-sheet-text">We will email a copy of this chat when the conversation ends.</p>' +
                        '<label class="lcw-email-export-label" for="lc-menu-transcript-input">Email address</label>' +
                        '<input type="email" id="lc-menu-transcript-input" class="lcw-email-export-input" placeholder="you@company.com" autocomplete="email">' +
                        '<button type="button" id="lc-menu-transcript-send" class="lcw-sheet-btn lcw-sheet-btn-light">Request transcript</button>' +
                        '<p id="lc-menu-transcript-status" class="lcw-email-export-status" hidden></p>' +
                    '</div>' +
                '</div>' +                '<div id="lc-close-confirm" class="lcw-sheet-overlay" hidden aria-modal="true" role="dialog" aria-labelledby="lc-close-confirm-title">' +
                    '<div class="lcw-sheet lcw-sheet-dark">' +
                        '<button type="button" class="lcw-sheet-x" id="lc-close-confirm-dismiss" aria-label="Keep chatting">&times;</button>' +
                        '<div class="lcw-sheet-icon" aria-hidden="true"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg></div>' +
                        '<p class="lcw-sheet-title" id="lc-close-confirm-title">Do you really want to close the chat?</p>' +
                        '<button type="button" class="lcw-sheet-btn lcw-sheet-btn-close" id="lc-close-confirm-yes">Close the chat</button>' +
                    '</div>' +
                '</div>' +
                '<div id="lc-minimize-confirm" class="lcw-sheet-overlay" hidden aria-modal="true" role="dialog" aria-labelledby="lc-minimize-confirm-title">' +
                    '<div class="lcw-sheet lcw-sheet-dark lcw-sheet-wide">' +
                        '<button type="button" class="lcw-sheet-x" id="lc-minimize-confirm-x" aria-label="Close dialog">&times;</button>' +
                        '<p class="lcw-sheet-title lcw-sheet-title-lg" id="lc-minimize-confirm-title">Keep chatting in this window?</p>' +
                        '<p class="lcw-sheet-text" id="lc-minimize-confirm-text">Your conversation stays open while you switch tabs or browse the site.</p>' +
                        '<button type="button" class="lcw-sheet-btn lcw-sheet-btn-light" id="lc-minimize-confirm-keep">Keep chatting here</button>' +
                        '<button type="button" class="lcw-sheet-btn lcw-sheet-btn-dark" id="lc-minimize-confirm-close">Close window</button>' +
                    '</div>' +
                '</div>' +            '</div>';
        document.body.appendChild(root);
        bindMobileChatViewport();

        var msgScrollBox = document.getElementById('lc-panel-messages');
        if (msgScrollBox) {
            msgScrollBox.addEventListener('scroll', onMessagesScroll, { passive: true });
            msgScrollBox.addEventListener('click', function (e) {
                var link = e.target && e.target.closest ? e.target.closest('a.lc-msg-link') : null;
                if (!link) return;
                e.stopPropagation();
            });
        }
        root.addEventListener('wheel', function (e) {
            if (!isOpen) return;
            var panel = document.getElementById('lc-panel');
            if (!panel || panel.style.display === 'none') return;
            if (!root.contains(e.target)) return;
            var reactPicker = e.target.closest ? e.target.closest('#lcw-react-picker') : null;
            if (reactPicker) {
                var reactGrid = reactPicker.querySelector('.lc-emoji-grid');
                if (reactGrid) reactGrid.scrollTop += e.deltaY;
                e.preventDefault();
                e.stopPropagation();
                return;
            }
            var emojiScroller = e.target.closest ? e.target.closest('.lc-emoji-grid, #lc-emoji-picker') : null;
            if (emojiScroller) {
                emojiScroller.scrollTop += e.deltaY;
                e.preventDefault();
                e.stopPropagation();
                return;
            }
            var box = document.getElementById('lc-panel-messages');
            if (box && (box === e.target || box.contains(e.target))) {
                box.scrollTop += e.deltaY;
            }
            e.preventDefault();
            e.stopPropagation();
        }, { passive: false, capture: true });

        document.getElementById('lc-bubble').addEventListener('click', togglePanel);
        document.getElementById('lc-toolbar-minimize').addEventListener('click', requestMinimize);
        document.getElementById('lc-minimize-chat').addEventListener('click', requestMinimize);
        document.getElementById('lc-close-chat').addEventListener('click', showCloseConfirm);
        bindConfirmSheets();
        bindHeadMenu();
        bindToolbarMenu();
        bindTranscriptEmailInputs();
        var letsChatBtn = document.getElementById('lc-lets-chat');
        if (letsChatBtn) {
            letsChatBtn.addEventListener('click', function () {
                // Browser requires a user gesture before Notification.requestPermission()
                requestVisitorPushPermission(true);
                beginChatFromIdle();
            });
        }
        document.getElementById('lc-new-chat').addEventListener('click', startNewChat);
        document.getElementById('lc-resume-ticket').addEventListener('click', resumeFromEnded);
        var emailToggle = document.getElementById('lc-email-transcript-toggle');
        var emailSendBtn = document.getElementById('lc-email-transcript-send');
        if (emailToggle) emailToggle.addEventListener('click', function () { toggleEmailTranscriptPanel('ended'); });
        if (emailSendBtn) emailSendBtn.addEventListener('click', function () { sendChatTranscriptEmail(null, 'ended'); });
        document.getElementById('lc-ticket-resume-back').addEventListener('click', function () { hideTicketResumePanel(true); });
        document.getElementById('lc-ticket-resume-form').addEventListener('submit', submitTicketResumeForm);
        document.getElementById('lc-send').addEventListener('click', sendMessage);
        var msgBox = document.getElementById('lc-panel-messages');
        if (msgBox) {
            msgBox.addEventListener('click', function (e) {
                var btn = e.target && e.target.closest ? e.target.closest('.lcw-msg-retry') : null;
                if (!btn || !msgBox.contains(btn)) return;
                var wrap = btn.closest('[data-msg-id]');
                if (wrap) retryVisitorMessage(wrap);
            });
        }
        bindEmojiPicker();
        document.getElementById('lc-prechat-form').addEventListener('submit', function (e) {
            e.preventDefault();
            submitPrechatForm();
        });
        disablePrechatAutofill();

        var inputEl = document.getElementById('lc-input');
        function scheduleComposeActivity() {
            // Mobile soft keyboards often commit textarea.value AFTER the input event.
            // Reading synchronously can miss the draft → agent never sees "typing".
            setTimeout(function () {
                autoResizeTextarea(inputEl);
                onVisitorComposeActivity();
            }, 0);
        }
        inputEl.addEventListener('input', scheduleComposeActivity);
        inputEl.addEventListener('keyup', scheduleComposeActivity);
        inputEl.addEventListener('compositionupdate', scheduleComposeActivity);
        inputEl.addEventListener('compositionend', scheduleComposeActivity);
        inputEl.addEventListener('change', scheduleComposeActivity);
        inputEl.addEventListener('keydown', function (e) {
            if (e.isComposing || e.keyCode === 229) return; // IME composing on mobile
            if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage(); }
        });
        inputEl.addEventListener('paste', function (e) {
            setTimeout(onVisitorComposeActivity, 0);
            var items = e.clipboardData && e.clipboardData.items;
            if (!items || !conversationId) return;
            for (var i = 0; i < items.length; i++) {
                if (items[i].type && items[i].type.indexOf('image') !== -1) {
                    var pasted = items[i].getAsFile();
                    if (pasted) {
                        e.preventDefault();
                        queueVisitorFile(pasted);
                    }
                    break;
                }
            }
        });

        var attachBtn = document.getElementById('lc-attach-file');
        var fileInput = document.getElementById('lc-file-input');
        if (attachBtn && fileInput) {
            attachBtn.addEventListener('click', function () {
                if (!conversationId) {
                    if (prechatFormEnabled && !visitorHasKnownIdentity()) {
                        showPrechatForm(true);
                        showPrechatError('Please start a conversation before sending files.');
                    } else {
                        showIdleChatReady();
                        appendMessage({ sender_type: 'system', message: 'Write a message first to start the chat, then you can attach files.' });
                    }
                    return;
                }
                fileInput.click();
            });
            fileInput.addEventListener('change', function () {
                var batch = fileInput.files && fileInput.files.length
                    ? Array.prototype.slice.call(fileInput.files)
                    : [];
                fileInput.value = '';
                if (batch.length) queueVisitorFiles(batch);
            });
            if (window.LCChatFiles) {
                window.LCChatFiles.applyFileInput(fileInput);
            }
        }
