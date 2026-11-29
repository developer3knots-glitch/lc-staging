                <div id="lc-visitor-presence-bar" class="lc-visitor-presence-bar" hidden role="status" aria-live="polite">
                    <span class="lc-visitor-presence-dot" aria-hidden="true"></span>
                    <span id="lc-visitor-presence-text">Visitor status unknown</span>
                </div>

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
