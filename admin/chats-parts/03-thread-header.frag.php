        <div class="lc-chat-panel lc-chat-panel-pro">
            <div class="lc-chat-panel-empty" id="lc-chat-empty">
                <div class="lc-chat-empty-art">
                    <span class="lc-chat-empty-ring"></span>
                    <span class="lc-chat-empty-icon"><i class="ti ti-message-circle"></i></span>
                </div>
                <h3>Select a chat</h3>
                <p>Pick a conversation from the list to reply, transfer, or close.</p>
            </div>

            <div id="lc-chat-active" class="lc-chat-active-pro" style="display:none">
                <div class="lc-chat-header lc-chat-header-pro">
                    <button type="button" class="lc-chat-back" id="lc-chat-back" aria-label="Back to chats">
                        <i class="ti ti-arrow-left"></i>
                    </button>
                    <div class="lc-chat-header-visitor">
                        <div class="lc-chat-header-av" id="lc-chat-header-av" aria-hidden="true">V</div>
                        <div class="lc-chat-header-info">
                            <div class="lc-chat-header-title-row">
                                <strong id="lc-chat-visitor-name">Visitor</strong>
                                <span id="lc-chat-visitor-kind" class="lc-visitor-kind-badge" hidden></span>
                                <span id="lc-chat-transfer-badge" class="lc-visitor-kind-badge is-transferred" hidden title="This chat is active. It was transferred to you.">Active Â· Transferred to you</span>
                                <div class="lc-chat-ref" id="lc-chat-ref" hidden>
                                    <span class="lc-chat-ref-icon" title="Ticket reference" aria-hidden="true"><i class="ti ti-ticket"></i></span>
                                    <code class="lc-chat-ref-code" id="lc-chat-ref-code"> - </code>
                                    <button type="button" class="lc-chat-ref-copy" id="lc-chat-ref-copy" title="Copy ticket reference" aria-label="Copy ticket reference"><i class="ti ti-copy"></i></button>
                                </div>
                            </div>
                            <div class="lc-visitor-details lc-visitor-details-pro lc-visitor-details-inline" id="lc-chat-visitor-details"></div>
                        </div>
                    </div>
                    <div class="lc-chat-header-actions">
                        <button type="button" class="lc-btn lc-btn-primary lc-btn-sm" id="lc-accept-chat" style="display:none" hidden aria-hidden="true">Assign to me</button>
                        <button type="button" class="lc-chat-details-toggle" id="lc-details-toggle" title="Customer details" aria-label="Customer details" aria-expanded="false" aria-controls="lc-chat-details">
                            <i class="ti ti-user-circle"></i>
                            <span>Details</span>
                        </button>
                        <div class="lc-chat-more-wrap" id="lc-chat-more-wrap">
                            <button type="button" class="lc-chat-more-btn" id="lc-chat-more-btn" aria-label="Chat actions" aria-haspopup="true" aria-expanded="false" title="More actions">
                                <i class="ti ti-dots-vertical"></i>
                            </button>
                            <div class="lc-chat-more-menu" id="lc-chat-more-menu" role="menu" hidden>
                                <div class="lc-transfer-wrap" id="lc-transfer-wrap" style="display:none" role="none">
                                    <button type="button" class="lc-chat-more-item" id="lc-transfer-chat" role="menuitem" aria-expanded="false">
                                        <i class="ti ti-arrows-exchange"></i> Transfer
                                    </button>
                                </div>
                                <button type="button" class="lc-chat-more-item lc-chat-more-takeover" id="lc-takeover-chat" role="menuitem" hidden>
                                    <i class="ti ti-arrow-right-circle"></i> Take over chat
                                </button>
                                <button type="button" class="lc-chat-more-item" id="lc-email-transcript-btn" role="menuitem">
                                    <i class="ti ti-mail"></i> Email chat to customer
                                </button>
                                <button type="button" class="lc-chat-more-item lc-chat-more-block" id="lc-block-ip-btn" role="menuitem" hidden>
                                    <i class="ti ti-ban"></i> <span id="lc-block-ip-label">Block IP</span>
                                </button>
                                <button type="button" class="lc-chat-more-item is-danger" id="lc-close-chat" role="menuitem">
                                    <i class="ti ti-x"></i> Close chat
                                </button>
                            </div>
                            <div class="lc-transfer-panel" id="lc-transfer-panel" hidden>
                                <div class="lc-transfer-panel-head">
                                    <strong><i class="ti ti-arrows-exchange"></i> Transfer chat</strong>
                                    <button type="button" class="lc-transfer-close" id="lc-transfer-close" title="Close"><i class="ti ti-x"></i></button>
                                </div>
                                <p class="lc-transfer-hint">Select an online agent. Ticket reference stays the same.</p>
                                <div class="lc-transfer-ref" id="lc-transfer-ref" hidden>
                                    <span class="lc-transfer-ref-label"><i class="ti ti-ticket"></i></span>
                                    <code id="lc-transfer-ref-code"> - </code>
                                </div>
                                <div class="lc-transfer-agents" id="lc-transfer-agents">
                                    <div class="lc-transfer-loading"><i class="ti ti-loader-2"></i> Loading agents...</div>
                                </div>
                                <label class="lc-transfer-note-label" for="lc-transfer-note">Note for the next agent (optional)</label>
                                <textarea id="lc-transfer-note" rows="2" maxlength="500" placeholder="Brief context..."></textarea>
                                <button type="button" class="lc-btn lc-btn-primary lc-btn-sm lc-transfer-submit" id="lc-transfer-submit" disabled>
                                    <i class="ti ti-send"></i> Transfer
                                </button>
                            </div>
                            <div class="lc-email-panel" id="lc-email-panel" hidden>
                                <div class="lc-email-panel-head">
                                    <strong><i class="ti ti-mail"></i> Email chat transcript</strong>
                                    <button type="button" class="lc-transfer-close" id="lc-email-panel-close" title="Close"><i class="ti ti-x"></i></button>
                                </div>
                                <p class="lc-transfer-hint">Choose what to email, then send to the customer.</p>
                                <div class="lc-email-scope" role="radiogroup" aria-label="Transcript scope">
                                    <label class="lc-email-scope-option">
                                        <input type="radio" name="lc-email-scope" id="lc-email-scope-current" value="current" checked>
                                        <span><strong>This chat only</strong><small>Just the current conversation</small></span>
                                    </label>
                                    <label class="lc-email-scope-option">
                                        <input type="radio" name="lc-email-scope" id="lc-email-scope-overall" value="overall">
                                        <span><strong>Overall history</strong><small>All related chats for this visitor</small></span>
                                    </label>
                                </div>
                                <label class="lc-transfer-note-label" for="lc-email-transcript-to">Customer email</label>
                                <input type="email" id="lc-email-transcript-to" class="lc-email-transcript-input" placeholder="customer@email.com" autocomplete="email">
                                <p class="lc-email-panel-status" id="lc-email-panel-status" hidden></p>
                                <button type="button" class="lc-btn lc-btn-primary lc-btn-sm" id="lc-email-transcript-send">
                                    <i class="ti ti-send"></i> Send transcript
                                </button>
                            </div>
                        </div>
                    </div>
                </div>

                <!-- Kept for JS hooks; content mirrored to right details rail -->
                <div class="lc-chat-context-bar" id="lc-chat-visitor-meta" hidden></div>
