/* widget/src/dom/01-dom.js — part 1 of 03-widget-dom.js */
/* LC widget module: 03-widget-dom.js — buildWidget DOM, storage, maximize */
        injectStyles();
        var root = document.createElement('div');
        root.id = 'lc-widget-root';
        root.className = 'lcw-booting';
        root.innerHTML =
            '<div id="lc-teaser" class="lcw-teaser" style="display:none" role="button" tabindex="0">' +
                '<button type="button" class="lcw-teaser-close" id="lc-teaser-close" aria-label="Dismiss">&times;</button>' +
                '<p class="lcw-teaser-title" id="lc-teaser-title">Questions? We\'re here to help.</p>' +
                '<p class="lcw-teaser-text" id="lc-teaser-text">Chat with our team - we typically reply within a few minutes.</p>' +
            '</div>' +
            '<button type="button" id="lc-bubble" aria-label="Open chat">' +
                '<span id="lc-bubble-icon">' + ICON_CHAT + '</span>' +
                '<span id="lc-bubble-badge" style="display:none">1</span>' +
            '</button>' +
            '<div id="lc-panel" class="lcw-panel lcw-theme-dark" style="display:none">' +
                '<div id="lc-panel-toolbar" class="lcw-toolbar">' +
                    '<span class="lcw-toolbar-brand" id="lc-toolbar-brand">LiveChat</span>' +
                    '<div class="lcw-toolbar-actions">' +
                        '<div class="lcw-toolbar-menu-wrap" id="lc-toolbar-menu-wrap">' +
                            '<button type="button" id="lc-toolbar-menu" class="lcw-icon-btn" title="More options" aria-label="More options" aria-expanded="false" aria-haspopup="true">' + ICON_MENU + '</button>' +
                            '<div id="lc-toolbar-menu-pop" class="lcw-head-menu-pop lcw-toolbar-menu-pop" hidden role="menu">' +
                                '<button type="button" id="lc-toolbar-menu-resume-ticket" class="lcw-head-menu-item" role="menuitem">' +
                                    '<span class="lcw-head-menu-icon">' + ICON_TICKET + '</span>' +
                                    '<span class="lcw-head-menu-label">Continue with ticket</span>' +
                                '</button>' +
                            '</div>' +
                        '</div>' +
                        '<button type="button" id="lc-toolbar-minimize" class="lcw-icon-btn" title="Minimize chat" aria-label="Minimize chat">' +
                            ICON_MINIMIZE +
                        '</button>' +
                    '</div>' +
                '</div>' +
                '<div id="lc-panel-head" class="lcw-chat-head lcw-head-pro">' +
                    '<div class="lcw-head-menu-wrap" id="lc-head-menu-wrap">' +
                        '<button type="button" id="lc-head-menu" class="lcw-head-icon-btn" title="More options" aria-label="More options" aria-expanded="false" aria-haspopup="true">' + ICON_MENU + '</button>' +
                        '<div id="lc-head-menu-pop" class="lcw-head-menu-pop" hidden role="menu">' +
                            '<button type="button" id="lc-menu-resume-ticket" class="lcw-head-menu-item" role="menuitem">' +
                                '<span class="lcw-head-menu-icon">' + ICON_TICKET + '</span>' +
                                '<span class="lcw-head-menu-label">Resume with ticket</span>' +
                            '</button>' +
                            '<button type="button" id="lc-menu-send-transcript" class="lcw-head-menu-item" role="menuitem">' +
                                '<span class="lcw-head-menu-icon">' + ICON_MAIL + '</span>' +
                                '<span class="lcw-head-menu-label">Send transcript</span>' +
                            '</button>' +
                            '<div class="lcw-head-menu-item lcw-head-menu-sounds" role="none">' +
                                '<span class="lcw-head-menu-icon">' + ICON_SOUND + '</span>' +
                                '<span class="lcw-head-menu-label">Sounds</span>' +
                                '<label class="lcw-sound-toggle" aria-label="Notification sounds">' +
                                    '<input type="checkbox" id="lc-sound-toggle" checked>' +
                                    '<span class="lcw-sound-toggle-track"><span class="lcw-sound-toggle-thumb"></span></span>' +
                                '</label>' +
                            '</div>' +
                        '</div>' +
                    '</div>' +                    '<div class="lcw-head-agent-pill" id="lc-head-agent-pill">' +
                        '<div id="lc-head-agent-avatar" class="lcw-head-avatar-wrap" style="display:none"></div>' +
                        '<div class="lcw-head-agent-fallback" id="lc-head-agent-fallback"><span class="lcw-online-dot"></span></div>' +
                        '<div class="lcw-head-agent-copy">' +
                            '<strong id="lc-panel-agent-name">Connecting...</strong>' +
                            '<span id="lc-panel-agent-role" class="lcw-head-agent-role">Support</span>' +
                        '</div>' +
                    '</div>' +
                    '<span id="lc-panel-ref" class="lcw-ref-badge lcw-ref-hidden" hidden>Ticket <code id="lc-panel-ref-code"></code></span>' +
                    '<small id="lc-panel-status" class="lcw-sr-only"><span class="lcw-online-dot"></span>Connecting...</small>' +
                    '<strong id="lc-panel-title" class="lcw-sr-only">LiveChat</strong>' +
                    '<div class="lcw-head-actions">' +
                        '<button type="button" id="lc-minimize-chat" class="lcw-head-btn" title="Minimize chat" aria-label="Minimize chat">' +
                            ICON_MINIMIZE +
                        '</button>' +
                        '<button type="button" id="lc-close-chat" class="lcw-head-btn lcw-head-btn-close" title="End chat" aria-label="End chat">' +
                            ICON_CLOSE +
                        '</button>' +
                    '</div>' +
                '</div>' +
                '<div id="lc-waiting-bar" class="lcw-waiting-bar">' +
                    '<span class="lcw-typing-dots"><span></span><span></span><span></span></span>' +
                    '<span id="lc-waiting-text">Connecting to live agent...</span>' +
                '</div>' +
                '<div id="lc-connecting-card" class="lcw-connecting-card" hidden>' +
                    '<div class="lcw-connecting-spinner" aria-hidden="true"></div>' +
                    '<div class="lcw-connecting-copy">' +
                        '<strong>Connecting to live agent</strong>' +
                        '<span>Please wait a moment...</span>' +
                    '</div>' +
                '</div>' +
                '<div id="lc-panel-prechat" class="lcw-prechat" style="display:none">' +
                    '<div id="lc-prechat-status" class="lcw-status-card" style="display:none" hidden>' +
                        '<div class="lcw-status-icon" id="lc-prechat-status-icon">' +
                            '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/></svg>' +
                        '</div>' +
                        '<div>' +
                            '<p id="lc-prechat-status-text">We\'re here to help. Leave a message and we\'ll get back to you.</p>' +
                            '<span class="lcw-response-hint" id="lc-response-hint"></span>' +
                        '</div>' +
                    '</div>' +
                    '<div class="lcw-form-card" id="lc-prechat-start-panel">' +
                        '<div class="lcw-form-card-head">' +
                            '<p class="lcw-away-kicker" id="lc-away-kicker"><span class="lcw-away-kicker-dot" aria-hidden="true"></span>Away</p>' +
                            '<h3 class="lcw-form-title">Start a conversation</h3>' +
                            '<p class="lcw-form-subtitle">Tell us a little about yourself - our team will take it from here.</p>' +
                        '</div>' +
                        '<form id="lc-prechat-form" class="lcw-prechat-form" autocomplete="off" data-lpignore="true" data-1p-ignore="true" data-bwignore="true" data-form-type="other">' +
                            '<div id="lc-prechat-fields"></div>' +
                            '<div class="lcw-hp-wrap" aria-hidden="true">' +
                                '<label for="lc-prechat-honeypot">Leave blank</label>' +
                                '<input type="text" id="lc-prechat-honeypot" class="lcw-hp" name="lc_hp_field" value="" tabindex="-1" autocomplete="new-password" readonly aria-hidden="true" data-lpignore="true" data-1p-ignore="true" data-bwignore="true" data-form-type="other">' +
                            '</div>' +
                            '<div id="lc-prechat-error" class="lcw-prechat-error" style="display:none"></div>' +
                            '<button type="submit" class="lcw-prechat-btn" id="lc-prechat-submit">' +
                                '<span class="lcw-btn-spinner"></span>' +
                                '<span class="lcw-btn-label">Start conversation</span>' +
                            '</button>' +
                        '</form>' +
                    '</div>' +
                    '<div id="lc-away-thanks" class="lcw-away-thanks" hidden>' +
                        '<div class="lcw-away-thanks-icon" aria-hidden="true">' +
                            '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>' +
                        '</div>' +
                        '<p class="lcw-away-kicker lcw-away-kicker-static"><span class="lcw-away-kicker-dot" aria-hidden="true"></span>Message received</p>' +
                        '<h3 class="lcw-form-title">Thank you</h3>' +
                        '<p id="lc-away-thanks-text">We have your message. A member of the team will reply when we are back online.</p>' +
                    '</div>' +
                    '<div class="lcw-ticket-resume-wrap" id="lc-ticket-resume-wrap">' +
                        '<div id="lc-ticket-resume-panel" class="lcw-ticket-resume-panel" hidden>' +
                            '<div class="lcw-form-card lcw-ticket-resume-card">' +
                                '<div class="lcw-form-card-head">' +
                                    '<h3 class="lcw-form-title">Continue with ticket</h3>' +
                                    '<p class="lcw-form-subtitle">Enter your ticket reference and the same email you used before.</p>' +
                                '</div>' +
                                '<form id="lc-ticket-resume-form" class="lcw-prechat-form">' +
                                    '<div class="lcw-field">' +
                                        '<label for="lc-ticket-ref">Ticket reference <span>*</span></label>' +
                                        '<input type="text" id="lc-ticket-ref" required placeholder="LC-20260707-000019" autocomplete="off" autocapitalize="characters">' +
                                    '</div>' +
                                    '<div class="lcw-field">' +
                                        '<label for="lc-ticket-email">Email <span>*</span></label>' +
                                        '<input type="email" id="lc-ticket-email" required placeholder="you@company.com" autocomplete="email">' +
                                    '</div>' +
                                    '<input type="text" id="lc-ticket-honeypot" class="lcw-hp" name="lc_hp_ticket" value="" tabindex="-1" autocomplete="new-password" readonly aria-hidden="true" data-lpignore="true" data-1p-ignore="true" data-bwignore="true" data-form-type="other">' +
                                    '<div id="lc-ticket-resume-error" class="lcw-prechat-error" style="display:none"></div>' +
                                    '<button type="submit" class="lcw-prechat-btn" id="lc-ticket-resume-submit">' +
                                        '<span class="lcw-btn-spinner"></span>' +
                                        '<span class="lcw-btn-label">Continue conversation</span>' +
                                    '</button>' +
                                    '<button type="button" class="lcw-ticket-resume-back" id="lc-ticket-resume-back">Back to new conversation</button>' +
                                '</form>' +
                            '</div>' +
                        '</div>' +
                    '</div>' +
                    '<div class="lcw-powered">' + ICON_LOCK + ' Secure &amp; confidential</div>' +
                '</div>' +
                '<div id="lc-panel-messages" class="lcw-messages">' +
                    '<div id="lc-chat-loading" class="lcw-chat-loading" hidden>' +
                        '<div class="lcw-connecting-spinner" aria-hidden="true"></div>' +
                        '<div class="lcw-connecting-copy">' +
                            '<strong id="lc-chat-loading-title">Loading chat...</strong>' +
                            '<span id="lc-chat-loading-sub">Waiting for chat to load</span>' +
                        '</div>' +
                    '</div>' +
                '</div>' +
                '<div id="lc-idle-intro" class="lcw-idle-intro" hidden>' +
                    '<div class="lcw-idle-agent-card">' +
                        '<div class="lcw-idle-avatars" id="lc-idle-avatars" aria-hidden="true"></div>' +
                        '<strong id="lc-idle-agent-name">Support</strong>' +
                        '<span id="lc-idle-agent-role" class="lcw-idle-role">We\'re here to help</span>' +
                    '</div>' +
                    '<div class="lcw-idle-msg">' +
                        '<div id="lc-idle-msg-avatar" class="lcw-idle-msg-avatar" aria-hidden="true"></div>' +
                        '<div class="lcw-idle-bubble" id="lc-idle-bubble-text"></div>' +
                    '</div>' +
                    '<button type="button" id="lc-lets-chat" class="lcw-lets-chat">Let\'s chat</button>' +
                '</div>' +
                '<div id="lc-typing-indicator" class="lcw-typing-indicator" hidden aria-live="polite">' +
                    '<div class="lcw-typing-row">' +
                        '<div class="lcw-typing-bubble" aria-hidden="true"><span></span><span></span><span></span></div>' +
                        '<span class="lcw-typing-label" id="lc-typing-label">Agent is typing...</span>' +
                    '</div>' +
                '</div>' +
                '<div id="lc-panel-ended" class="lcw-ended" style="display:none">' +
                    '<div class="lcw-ended-hero">' +
                        '<div class="lcw-ended-icon lcw-ended-wave" aria-hidden="true">' +
                            '<span class="lcw-wave-icon">' + ICON_WAVE + '</span>' +
                        '</div>' +
                        '<p class="lcw-ended-title">Thanks for chatting!</p>' +
