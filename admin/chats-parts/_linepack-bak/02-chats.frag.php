                <div class="lc-chat-messages lc-chat-messages-pro" id="lc-messages"></div>

                <div class="lc-typing-indicator" id="lc-typing-indicator" hidden aria-live="polite" aria-atomic="true">
                    <div class="lc-typing-row">
                        <div class="lc-typing-bubble" aria-hidden="true">
                            <span></span><span></span><span></span>
                        </div>
                        <span class="lc-typing-label" id="lc-typing-label">Visitor is typing...</span>
                    </div>
                </div>

                                <div class="lc-reopen-bar" id="lc-reopen-bar" hidden>
                    <p class="lc-reopen-title">Visitor is browsing.</p>
                    <div class="lc-reopen-actions">
                        <button type="button" class="lc-btn lc-btn-open" id="lc-reopen-chat">Open</button>
                    </div>
                </div>

                                <div class="lc-unassigned-bar" id="lc-unassigned-bar" hidden>
                    <p class="lc-unassigned-title">This chat is unassigned.</p>
                    <div class="lc-unassigned-actions">
                        <button type="button" class="lc-btn lc-btn-archive" id="lc-archive-chat">Close &amp; archive</button>
                        <button type="button" class="lc-btn lc-btn-assign" id="lc-assign-to-me">Assign to me</button>
                    </div>
                    <div class="lc-chat-tags-row">
                        <div class="lc-chat-tags" id="lc-chat-tags"></div>
                        <button type="button" class="lc-add-tag-btn" id="lc-add-tag-btn"><i class="ti ti-tag"></i> Add tag</button>
                        <form class="lc-add-tag-form" id="lc-add-tag-form" hidden>
                            <input type="text" id="lc-add-tag-input" maxlength="40" placeholder="Tag name" autocomplete="off">
                            <button type="submit">Add</button>
                            <button type="button" id="lc-add-tag-cancel">Cancel</button>
                        </form>
                    </div>
                </div>

                <div class="lc-supervise-bar" id="lc-supervise-bar" hidden>
                    <div class="lc-supervise-bar-compact" id="lc-supervise-bar-main">
                        <span class="lc-supervise-badge" title="You are supervising this chat">
                            <i class="ti ti-shield-check"></i> Supervising
                        </span>
                        <span class="lc-supervise-bar-agent" id="lc-supervise-agent-label">
                            <strong id="lc-supervise-agent-name">Agent</strong>
                        </span>
                        <div class="lc-supervise-bar-actions">
                            <div class="lc-supervise-menu" id="lc-supervise-menu">
                                <button type="button" class="lc-supervise-menu-btn" id="lc-supervise-menu-toggle" aria-expanded="false" aria-haspopup="true" title="Supervise actions">
                                    <i class="ti ti-dots"></i>
                                </button>
                                <div class="lc-supervise-menu-panel" id="lc-supervise-menu-panel" hidden>
                                    <p class="lc-supervise-menu-note">Assigned to <strong id="lc-supervise-menu-agent">Agent</strong>. View live messages and write internal notes.</p>
                                    <button type="button" class="lc-supervise-menu-item lc-supervise-menu-item-warn" id="lc-supervise-takeover-btn">
                                        <i class="ti ti-arrow-right-circle"></i> Take Over Chat
                                    </button>
                                </div>
                            </div>
                            <button type="button" class="lc-supervise-min-btn" id="lc-supervise-minimize-btn" title="Minimize" aria-label="Minimize supervise bar">
                                <i class="ti ti-chevron-up"></i>
                            </button>
                        </div>
                    </div>
                    <button type="button" class="lc-supervise-chip" id="lc-supervise-chip" hidden title="Expand supervise mode">
                        <i class="ti ti-shield-check"></i>
                        <span>Supervising</span>
                        <i class="ti ti-chevron-down"></i>
                    </button>
                </div>

                <div class="lc-chat-compose lc-chat-compose-pro" id="lc-chat-compose">
                    <div class="lc-canned-hash-picker" id="lc-canned-hash-picker" hidden role="listbox" aria-label="Canned response shortcuts">
                        <div class="lc-canned-hash-list" id="lc-canned-hash-list"></div>
                        <div class="lc-canned-hash-foot">
                            <button type="button" class="lc-canned-hash-new" id="lc-canned-hash-new">+ New</button>
                            <a class="lc-canned-hash-gear" href="<?= lc_sanitize(lc_admin_url('canned')) ?>" title="Canned replies" aria-label="Manage canned replies"><i class="ti ti-settings"></i></a>
                        </div>
                    </div>
                    <div class="lc-compose-shell">
                        <div class="lc-compose-toolbar" id="lc-compose-mode-bar">
                            <div class="lc-compose-mode-tabs" role="tablist" aria-label="Compose mode">
                                <button type="button" class="lc-compose-mode-tab is-active" id="lc-mode-tab-reply" role="tab" aria-selected="true" title="Send message to customer">
                                    <i class="ti ti-message-dots" aria-hidden="true"></i>
                                    <span>Reply</span>
                                </button>
                                <button type="button" class="lc-compose-mode-tab" id="lc-mode-tab-note" role="tab" aria-selected="false" title="Send internal note (agents only)">
                                    <i class="ti ti-lock" aria-hidden="true"></i>
                                    <span>Note</span>
                                </button>
                            </div>
                            <div class="lc-chat-compose-tools" id="lc-chat-compose-tools">
                                <div class="lc-chat-canned-bar">
                                    <button type="button" class="lc-chat-canned-toggle" id="lc-canned-toggle" aria-expanded="false" aria-controls="lc-canned-panel" title="Canned replies">
                                        <i class="ti ti-bolt" aria-hidden="true"></i>
                                        <span>Canned</span>
                                    </button>
                                    <div class="lc-chat-canned-panel" id="lc-canned-panel" hidden>
                                        <input type="search" class="lc-chat-canned-search" id="lc-canned-search-live" placeholder="Shortcut, or 3+ letters to search the message" autocomplete="off" aria-label="Search canned replies by shortcut">
                                        <div class="lc-chat-canned-list" id="lc-canned-list-live" role="listbox" aria-label="Canned replies"></div>
                                        <select id="lc-canned-select" class="lc-canned-select-hidden" aria-hidden="true" tabindex="-1"><option value="">Select a reply...</option></select>
                                    </div>
                                </div>
                                <a class="lc-chat-canned-manage" href="<?= lc_sanitize(lc_admin_url('canned')) ?>" title="Manage canned replies"><i class="ti ti-settings" aria-hidden="true"></i></a>
                            </div>
                        </div>
                        <div id="lc-attach-preview" class="lc-attach-preview" hidden></div>
                        <div class="lc-chat-compose-inner">
                            <button type="button" class="lc-chat-attach-btn" id="lc-compose-emoji" title="Emoji" aria-label="Insert emoji" aria-expanded="false" aria-controls="lc-compose-emoji-picker"><i class="ti ti-mood-smile"></i></button>
                            <div class="lc-react-picker is-emoji-panel" id="lc-compose-emoji-picker" hidden></div>
                            <button type="button" class="lc-chat-attach-btn" id="lc-attach-file" title="Attach files (images, PDF, Word, Excel…)" aria-label="Attach file"><i class="ti ti-paperclip"></i></button>
                            <textarea id="lc-reply-input" rows="4" placeholder="Type a message…"></textarea>
                            <button type="button" class="lc-chat-send-btn" id="lc-send-reply" title="Send message"><i class="ti ti-send"></i></button>
                            <input type="file" id="lc-file-input" accept="<?= lc_sanitize(lc_attachment_file_accept()) ?>" hidden>
                        </div>
                        <div class="lc-compose-footer">
                            <p class="lc-chat-compose-hint"><kbd>Enter</kbd> send · <kbd>Shift+Enter</kbd> new line · <kbd>#</kbd> canned</p>
                        </div>
                    </div>
                </div>
            </div>
        </div>

        <div class="lc-details-backdrop" id="lc-details-backdrop" hidden></div>
        <aside class="lc-chat-details lc-details-rail" id="lc-chat-details" aria-label="Customer details">
            <div class="lc-chat-details-empty" id="lc-chat-details-empty">
                <i class="ti ti-user-circle"></i>
                <p>Customer details appear when you open a chat.</p>
            </div>
            <div class="lc-chat-details-body lc-details-rail-body lc-rail-order" id="lc-chat-details-body" hidden>
                <div class="lc-details-rail-top">
                    <div class="lc-details-rail-tabs">
                        <button type="button" class="lc-details-rail-tab is-active" aria-label="Customer profile"><i class="ti ti-user"></i></button>
                        <button type="button" class="lc-details-rail-tab" aria-label="Add tab" disabled><i class="ti ti-plus"></i></button>
                    </div>
                    <button type="button" class="lc-details-drawer-close" id="lc-details-close" title="Close details" aria-label="Close details">
                        <i class="ti ti-x"></i>
                    </button>
                </div>

                <div class="lc-details-acc is-open" id="lc-details-pages-acc" data-rail-section="pages">
                    <button type="button" class="lc-details-acc-head" id="lc-details-pages-toggle" aria-expanded="true" aria-controls="lc-details-pages-body">
                        <span>Visited pages</span>
                        <i class="ti ti-chevron-up lc-details-acc-chevron" aria-hidden="true"></i>
                    </button>
                    <div class="lc-details-acc-body" id="lc-details-pages-body">
                        <ul class="lc-details-pages-list" id="lc-details-pages-list"></ul>
                        <p class="lc-details-pages-empty" id="lc-details-pages-empty">No pages recorded yet</p>
                    </div>
                </div>

                <div class="lc-details-hero" data-rail-section="profile">
                    <div class="lc-details-hero-av" id="lc-details-av">V</div>
                    <h3 class="lc-details-hero-name" id="lc-details-name">Visitor</h3>
                    <p class="lc-details-hero-location lc-details-copyline" data-rail-field="location">
                        <span id="lc-details-location">-</span>
                        <button type="button" class="lc-meta-copy" data-copy-target="lc-details-location" aria-label="Copy location" hidden><i class="ti ti-copy"></i></button>
                    </p>
                    <p class="lc-details-hero-sub lc-details-copyline" data-rail-field="local_time">
                        <span id="lc-details-local-time"></span>
                        <button type="button" class="lc-meta-copy" data-copy-target="lc-details-local-time" aria-label="Copy IP" hidden><i class="ti ti-copy"></i></button>
                    </p>
                    <button type="button" class="lc-btn lc-btn-secondary lc-btn-sm lc-details-email-btn" id="lc-details-email-chat" data-rail-field="email_chat">
                        <i class="ti ti-mail"></i> Email chat to customer
                    </button>
                </div>
