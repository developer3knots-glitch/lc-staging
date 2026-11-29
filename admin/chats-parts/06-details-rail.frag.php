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

                <div class="lc-details-contact" id="lc-details-contact" data-rail-section="contact">
                    <h4 class="lc-details-contact-title">Contact</h4>
                    <label class="lc-details-contact-label" for="lc-details-name-input" data-rail-field="name">Name</label>
                    <div class="lc-details-contact-copy" data-rail-field="name">
                        <input type="text" id="lc-details-name-input" class="lc-details-contact-input" placeholder="Add customer name" autocomplete="off" maxlength="120">
                        <button type="button" class="lc-meta-copy" data-copy-input="lc-details-name-input" aria-label="Copy name"><i class="ti ti-copy"></i></button>
                    </div>
                    <label class="lc-details-contact-label" for="lc-details-email-input" data-rail-field="email">Email</label>
                    <div class="lc-details-contact-copy" data-rail-field="email">
                        <input type="email" id="lc-details-email-input" class="lc-details-contact-input" placeholder="Add email address" autocomplete="off" inputmode="email">
                        <button type="button" class="lc-meta-copy" data-copy-input="lc-details-email-input" aria-label="Copy email"><i class="ti ti-copy"></i></button>
                    </div>
                    <label class="lc-details-contact-label" for="lc-details-phone-input" data-rail-field="phone">Phone</label>
                    <div class="lc-details-contact-copy" data-rail-field="phone">
                        <input type="tel" id="lc-details-phone-input" class="lc-details-contact-input" placeholder="Add phone number" autocomplete="off" inputmode="tel">
                        <button type="button" class="lc-meta-copy" data-copy-input="lc-details-phone-input" aria-label="Copy phone"><i class="ti ti-copy"></i></button>
                    </div>
                    <div class="lc-details-contact-actions">
                        <div id="lc-details-contact-readonly-note" class="lc-details-contact-readonly-note" style="display:none"><i class="ti ti-lock"></i> <span>View only (Supervising)</span></div>
                        <button type="button" class="lc-btn lc-btn-sm lc-btn-primary" id="lc-details-contact-save">Save contact</button>
                        <span class="lc-details-contact-status" id="lc-details-contact-status" aria-live="polite"></span>
                    </div>
                </div>

                <div class="lc-details-map-wrap" id="lc-details-map-wrap" data-rail-section="map" hidden>
                    <iframe id="lc-details-map" title="Customer location map" loading="eager" referrerpolicy="no-referrer-when-downgrade"></iframe>
                </div>

                <div class="lc-details-acc is-open" id="lc-details-additional-acc" data-rail-section="info">
                    <button type="button" class="lc-details-acc-head" id="lc-details-additional-toggle" aria-expanded="true" aria-controls="lc-details-additional-body">
                        <span>Additional info</span>
                        <i class="ti ti-chevron-up lc-details-acc-chevron" aria-hidden="true"></i>
                    </button>
                    <div class="lc-details-acc-body" id="lc-details-additional-body">
                        <dl class="lc-details-kv-list">
                            <div class="lc-details-kv" data-rail-field="status">
                                <dt>Status</dt>
                                <dd class="lc-details-copyline"><span id="lc-details-status">-</span><button type="button" class="lc-meta-copy" data-copy-target="lc-details-status" aria-label="Copy status" hidden><i class="ti ti-copy"></i></button></dd>
                            </div>
                            <div class="lc-details-kv" data-rail-field="returning">
                                <dt>Returning visitor</dt>
                                <dd class="lc-details-copyline"><span id="lc-details-returning">-</span><button type="button" class="lc-meta-copy" data-copy-target="lc-details-returning" aria-label="Copy returning visitor" hidden><i class="ti ti-copy"></i></button></dd>
                            </div>
                            <div class="lc-details-kv" data-rail-field="chats">
                                <dt>Chats</dt>
                                <dd class="lc-details-copyline"><span id="lc-details-chats">-</span><button type="button" class="lc-meta-copy" data-copy-target="lc-details-chats" aria-label="Copy chats" hidden><i class="ti ti-copy"></i></button></dd>
                            </div>
                            <div class="lc-details-kv" data-rail-field="last_seen">
                                <dt>Last seen</dt>
                                <dd class="lc-details-copyline"><span id="lc-details-last-seen">-</span><button type="button" class="lc-meta-copy" data-copy-target="lc-details-last-seen" aria-label="Copy last seen" hidden><i class="ti ti-copy"></i></button></dd>
                            </div>
                            <div class="lc-details-kv" data-rail-field="came_from">
                                <dt>Came from</dt>
                                <dd class="lc-details-copyline"><span id="lc-details-came-from">-</span><button type="button" class="lc-meta-copy" data-copy-target="lc-details-came-from" aria-label="Copy came from" hidden><i class="ti ti-copy"></i></button></dd>
                            </div>
                            <div class="lc-details-kv" id="lc-details-gclid-row" data-rail-field="gclid" hidden>
                                <dt>GCLID</dt>
                                <dd class="lc-details-copyline"><span id="lc-details-gclid">-</span><button type="button" class="lc-meta-copy" data-copy-target="lc-details-gclid" aria-label="Copy GCLID" hidden><i class="ti ti-copy"></i></button></dd>
                            </div>
                            <div class="lc-details-kv" data-rail-field="chat_duration">
                                <dt>Chat duration</dt>
                                <dd class="lc-details-copyline"><span id="lc-details-chat-duration">-</span><button type="button" class="lc-meta-copy" data-copy-target="lc-details-chat-duration" aria-label="Copy chat duration" hidden><i class="ti ti-copy"></i></button></dd>
                            </div>
                            <div class="lc-details-kv" data-rail-field="time_on_site">
                                <dt>Time on site</dt>
                                <dd class="lc-details-copyline"><span id="lc-details-time-on-site">-</span><button type="button" class="lc-meta-copy" data-copy-target="lc-details-time-on-site" aria-label="Copy time on site" hidden><i class="ti ti-copy"></i></button></dd>
                            </div>
                            <div class="lc-details-kv" data-rail-field="current_page">
                                <dt>Current page</dt>
                                <dd class="lc-details-copyline"><span id="lc-details-current-page">-</span><button type="button" class="lc-meta-copy" data-copy-target="lc-details-current-page" aria-label="Copy current page" hidden><i class="ti ti-copy"></i></button></dd>
                            </div>
                            <div class="lc-details-kv" data-rail-field="chat_page">
                                <dt>Chat page</dt>
                                <dd class="lc-details-copyline"><span id="lc-details-chat-page">-</span><button type="button" class="lc-meta-copy" data-copy-target="lc-details-chat-page" aria-label="Copy chat page" hidden><i class="ti ti-copy"></i></button></dd>
                            </div>
                            <div class="lc-details-kv" data-rail-field="clicks">
                                <dt>Clicks</dt>
                                <dd class="lc-details-copyline"><span id="lc-details-clicks">-</span><button type="button" class="lc-meta-copy" data-copy-target="lc-details-clicks" aria-label="Copy clicks" hidden><i class="ti ti-copy"></i></button></dd>
                            </div>
                            <div class="lc-details-kv" data-rail-field="groups">
                                <dt>Groups</dt>
                                <dd class="lc-details-copyline"><span id="lc-details-groups">-</span><button type="button" class="lc-meta-copy" data-copy-target="lc-details-groups" aria-label="Copy group" hidden><i class="ti ti-copy"></i></button></dd>
                            </div>
                            <div class="lc-details-kv" data-rail-field="ticket">
                                <dt>Ticket</dt>
                                <dd class="lc-details-copyline"><span id="lc-details-ticket">-</span><button type="button" class="lc-meta-copy" data-copy-target="lc-details-ticket" aria-label="Copy ticket" hidden><i class="ti ti-copy"></i></button></dd>
                            </div>
                            <div class="lc-details-kv" data-rail-field="agent">
                                <dt>Agent</dt>
                                <dd class="lc-details-copyline"><span id="lc-details-agent">-</span><button type="button" class="lc-meta-copy" data-copy-target="lc-details-agent" aria-label="Copy agent" hidden><i class="ti ti-copy"></i></button></dd>
                            </div>
                            <div class="lc-details-kv" data-rail-field="device">
                                <dt>Device</dt>
                                <dd class="lc-details-copyline"><span id="lc-details-device">-</span><button type="button" class="lc-meta-copy" data-copy-target="lc-details-device" aria-label="Copy device" hidden><i class="ti ti-copy"></i></button></dd>
                            </div>
                            <div class="lc-details-kv" data-rail-field="date">
                                <dt>Date</dt>
                                <dd class="lc-details-copyline"><span id="lc-details-date">-</span><button type="button" class="lc-meta-copy" data-copy-target="lc-details-date" aria-label="Copy date" hidden><i class="ti ti-copy"></i></button></dd>
                            </div>
                            <div class="lc-details-kv" data-rail-field="ip">
                                <dt>IP address</dt>
                                <dd class="lc-details-copyline"><span id="lc-details-ip">-</span><button type="button" class="lc-meta-copy" data-copy-target="lc-details-ip" aria-label="Copy IP address" hidden><i class="ti ti-copy"></i></button></dd>
                            </div>
                        </dl>
                    </div>
                </div>

                <div class="lc-details-acc is-open" id="lc-details-notes-acc" data-rail-section="notes">
                    <button type="button" class="lc-details-acc-head" id="lc-details-notes-toggle" aria-expanded="true" aria-controls="lc-details-notes-body">
                        <span class="lc-details-notes-title-wrap">
                            <i class="ti ti-notes" aria-hidden="true"></i> Internal Notes
                            <span class="lc-badge lc-badge-sm lc-notes-badge" id="lc-details-notes-count">0</span>
                        </span>
                        <i class="ti ti-chevron-up lc-details-acc-chevron" aria-hidden="true"></i>
                    </button>
                    <div class="lc-details-acc-body" id="lc-details-notes-body">
                        <div class="lc-details-notes-list" id="lc-details-notes-list">
                            <p class="lc-details-notes-empty" id="lc-details-notes-empty">No internal notes yet</p>
                        </div>
                        <form class="lc-details-note-form" id="lc-details-note-form">
                            <textarea id="lc-details-note-input" rows="2" placeholder="Add internal note (agents only)..." maxlength="1000" required></textarea>
                            <div class="lc-details-note-actions">
                                <span class="lc-details-note-hint"><i class="ti ti-lock"></i> Hidden from customer</span>
                                <button type="submit" class="lc-btn lc-btn-primary lc-btn-sm" id="lc-details-note-submit">Add Note</button>
                            </div>
                        </form>
                    </div>
                </div>

                <div class="lc-page-journey lc-page-journey-pro" id="lc-page-journey" hidden aria-hidden="true">
                    <div class="lc-journey-track" id="lc-page-journey-list"></div>
                    <span id="lc-journey-count" hidden></span>
                    <span id="lc-journey-summary" hidden></span>
                    <button type="button" id="lc-journey-toggle" hidden></button>
                    <div id="lc-journey-track-wrap" hidden></div>
                </div>
            </div>
        </aside>
    </div>
</div>
