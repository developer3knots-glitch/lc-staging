<!-- LiveChat-style archive reader: stays on History (no jump to Inbox) -->
<div class="lc-hx-archive" id="lc-hx-archive" hidden>
    <div class="lc-hx-archive-backdrop" id="lc-hx-archive-backdrop" tabindex="-1"></div>
    <div class="lc-hx-archive-panel" role="dialog" aria-modal="true" aria-labelledby="lc-hx-archive-title">
        <header class="lc-hx-archive-head">
            <button type="button" class="lc-hx-archive-back" id="lc-hx-archive-close" aria-label="Back to history">
                <i class="ti ti-arrow-left" aria-hidden="true"></i>
                <span>Back to history</span>
            </button>
            <div class="lc-hx-archive-head-main">
                <h2 class="lc-hx-archive-title" id="lc-hx-archive-title">Chat transcript</h2>
                <p class="lc-hx-archive-sub" id="lc-hx-archive-sub"></p>
            </div>
            <span class="lc-hx-archive-badge" id="lc-hx-archive-ticket"></span>
        </header>
        <div class="lc-hx-archive-body">
            <div class="lc-hx-archive-feed" id="lc-hx-archive-feed" aria-live="polite">
                <div class="lc-hx-archive-loading" id="lc-hx-archive-loading">
                    <i class="ti ti-loader-2" aria-hidden="true"></i> Loading transcript…
                </div>
                <div class="lc-hx-archive-messages lc-messages" id="lc-hx-archive-messages" hidden></div>
                <div class="lc-hx-archive-empty" id="lc-hx-archive-empty" hidden>No messages in this chat.</div>
                <div class="lc-hx-archive-error" id="lc-hx-archive-error" hidden>Could not load this chat.</div>
            </div>
            <aside class="lc-hx-archive-details lc-rail-order" aria-label="Visitor details">
                <h3 class="lc-hx-archive-details-title">Details</h3>
                <div data-rail-section="profile">
                    <p class="lc-hx-archive-location" id="lc-hx-d-location" data-rail-field="location">—</p>
                </div>
                <div class="lc-hx-archive-map" id="lc-hx-map-wrap" data-rail-section="map" hidden>
                    <iframe id="lc-hx-map" title="Customer location map" loading="lazy" referrerpolicy="no-referrer-when-downgrade"></iframe>
                </div>
                <div data-rail-section="contact">
                    <dl class="lc-hx-archive-dl">
                        <div data-rail-field="name"><dt>Name</dt><dd id="lc-hx-d-name">—</dd></div>
                        <div data-rail-field="email"><dt>Email</dt><dd id="lc-hx-d-email">—</dd></div>
                        <div data-rail-field="phone"><dt>Phone</dt><dd id="lc-hx-d-phone">—</dd></div>
                    </dl>
                </div>
                <div data-rail-section="info">
                    <dl class="lc-hx-archive-dl">
                        <div data-rail-field="returning"><dt>Returning visitor</dt><dd id="lc-hx-d-returning">—</dd></div>
                        <div data-rail-field="chats"><dt>Chats</dt><dd id="lc-hx-d-chats">—</dd></div>
                        <div data-rail-field="last_seen"><dt>Last seen</dt><dd id="lc-hx-d-seen">—</dd></div>
                        <div data-rail-field="came_from"><dt>Came from</dt><dd id="lc-hx-d-from">—</dd></div>
                        <div data-rail-field="chat_page"><dt>Chat page</dt><dd id="lc-hx-d-page">—</dd></div>
                        <div id="lc-hx-gclid-row" data-rail-field="gclid" hidden><dt>GCLID</dt><dd class="lc-details-copyline"><span id="lc-hx-d-gclid">—</span><button type="button" class="lc-meta-copy" data-copy-target="lc-hx-d-gclid" aria-label="Copy GCLID" hidden><i class="ti ti-copy"></i></button></dd></div>
                        <div data-rail-field="device"><dt>Device</dt><dd id="lc-hx-d-device">—</dd></div>
                        <div data-rail-field="groups"><dt>Groups</dt><dd id="lc-hx-d-group">—</dd></div>
                        <div data-rail-field="ticket"><dt>Ticket</dt><dd id="lc-hx-d-ticket">—</dd></div>
                        <div data-rail-field="agent"><dt>Agent</dt><dd id="lc-hx-d-agent">—</dd></div>
                        <div data-rail-field="ip"><dt>IP address</dt><dd id="lc-hx-d-ip">—</dd></div>
                        <div data-rail-field="date"><dt>Date</dt><dd id="lc-hx-d-date">—</dd></div>
                        <div data-rail-field="chat_duration"><dt>Chat duration</dt><dd id="lc-hx-d-duration">—</dd></div>
                        <div data-rail-field="status"><dt>Status</dt><dd id="lc-hx-d-status">Closed</dd></div>
                    </dl>
                </div>
                <section class="lc-hx-archive-block" data-rail-section="pages">
                    <h4>Visited pages</h4>
                    <ul class="lc-details-pages-list" id="lc-hx-pages"></ul>
                    <p class="lc-hx-archive-empty-line" id="lc-hx-pages-empty">No pages recorded yet</p>
                </section>
                <section class="lc-hx-archive-block" data-rail-section="notes">
                    <h4>Internal notes <span class="lc-hx-notes-count" id="lc-hx-notes-count">0</span></h4>
                    <div id="lc-hx-notes"></div>
                </section>
                <p class="lc-hx-archive-note">Read-only archive. Reply from Live Inbox if the chat is still open.</p>
            </aside>
        </div>
    </div>
</div>

<script type="application/json" id="lc-rpt-chart-data"><?=
    json_encode(array_map(static function ($b) {
        return [
            'iso' => $b['iso'],
            'label' => $b['header'] ?? $b['label'],
            'count' => (int) $b['count'],
        ];
    }, $chart), JSON_UNESCAPED_UNICODE | JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS)
?></script>

<?php require __DIR__ . '/includes/footer.php'; ?>
