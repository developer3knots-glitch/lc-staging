    <aside class="lc-traffic-meta lc-details-rail" id="lc-traffic-meta" aria-hidden="true" aria-label="Visitor details">
        <div class="lc-details-rail-top">
            <div class="lc-details-rail-tabs">
                <button type="button" class="lc-details-rail-tab is-active" aria-label="Visitor profile"><i class="ti ti-user"></i></button>
            </div>
            <button type="button" class="lc-details-drawer-close" id="lc-traffic-meta-close" title="Close details" aria-label="Close details">
                <i class="ti ti-x"></i>
            </button>
        </div>
        <div class="lc-chat-details-body lc-details-rail-body lc-rail-order" id="lc-traffic-meta-body">
            <div class="lc-details-acc is-open" data-rail-section="pages">
                <div class="lc-details-acc-head" aria-hidden="true"><span>Visited pages</span></div>
                <div class="lc-details-acc-body">
                    <ul class="lc-details-pages-list" id="lc-traffic-pages"></ul>
                    <p class="lc-details-pages-empty" id="lc-traffic-pages-empty">No pages recorded yet</p>
                </div>
            </div>
            <div class="lc-details-hero" data-rail-section="profile">
                <div class="lc-details-hero-av" id="lc-traffic-meta-av">V</div>
                <h3 class="lc-details-hero-name" id="lc-traffic-meta-name">Visitor</h3>
                <p class="lc-details-hero-location lc-details-copyline" data-rail-field="location">
                    <span id="lc-traffic-meta-location">-</span>
                    <button type="button" class="lc-meta-copy" data-copy-target="lc-traffic-meta-location" aria-label="Copy location" hidden><i class="ti ti-copy"></i></button>
                </p>
                <p class="lc-details-hero-sub lc-details-copyline" data-rail-field="local_time">
                    <span id="lc-traffic-meta-ip">-</span>
                    <button type="button" class="lc-meta-copy" data-copy-target="lc-traffic-meta-ip" aria-label="Copy IP" hidden><i class="ti ti-copy"></i></button>
                </p>
            </div>
            <div class="lc-details-contact" data-rail-section="contact">
                <h4 class="lc-details-contact-title">Contact</h4>
                <div class="lc-details-kv-list">
                    <div class="lc-details-kv" data-rail-field="name">
                        <dt>Name</dt>
                        <dd class="lc-details-copyline"><span id="lc-traffic-meta-contact-name">-</span><button type="button" class="lc-meta-copy" data-copy-target="lc-traffic-meta-contact-name" aria-label="Copy name" hidden><i class="ti ti-copy"></i></button></dd>
                    </div>
                    <div class="lc-details-kv" data-rail-field="email">
                        <dt>Email</dt>
                        <dd class="lc-details-copyline"><span id="lc-traffic-meta-email">-</span><button type="button" class="lc-meta-copy" data-copy-target="lc-traffic-meta-email" aria-label="Copy email" hidden><i class="ti ti-copy"></i></button></dd>
                    </div>
                    <div class="lc-details-kv" data-rail-field="phone">
                        <dt>Phone</dt>
                        <dd class="lc-details-copyline"><span id="lc-traffic-meta-phone">-</span><button type="button" class="lc-meta-copy" data-copy-target="lc-traffic-meta-phone" aria-label="Copy phone" hidden><i class="ti ti-copy"></i></button></dd>
                    </div>
                </div>
            </div>
            <div class="lc-details-map-wrap" id="lc-traffic-meta-map-wrap" data-rail-section="map" hidden>
                <iframe id="lc-traffic-meta-map" title="Visitor location map" loading="lazy" referrerpolicy="no-referrer-when-downgrade"></iframe>
            </div>
            <div class="lc-details-acc is-open" data-rail-section="info">
                <div class="lc-details-acc-head" aria-hidden="true"><span>Additional info</span></div>
                <div class="lc-details-acc-body">
                    <dl class="lc-details-kv-list">
                        <div class="lc-details-kv" data-rail-field="status"><dt>Status</dt><dd class="lc-details-copyline"><span id="lc-traffic-meta-status">-</span><button type="button" class="lc-meta-copy" data-copy-target="lc-traffic-meta-status" aria-label="Copy status" hidden><i class="ti ti-copy"></i></button></dd></div>
                        <div class="lc-details-kv" data-rail-field="returning"><dt>Returning visitor</dt><dd class="lc-details-copyline"><span id="lc-traffic-meta-returning">-</span><button type="button" class="lc-meta-copy" data-copy-target="lc-traffic-meta-returning" aria-label="Copy returning visitor" hidden><i class="ti ti-copy"></i></button></dd></div>
                        <div class="lc-details-kv" data-rail-field="chats"><dt>Chats</dt><dd class="lc-details-copyline"><span id="lc-traffic-meta-chats">-</span><button type="button" class="lc-meta-copy" data-copy-target="lc-traffic-meta-chats" aria-label="Copy chats" hidden><i class="ti ti-copy"></i></button></dd></div>
                        <div class="lc-details-kv" data-rail-field="last_seen"><dt>Last seen</dt><dd class="lc-details-copyline"><span id="lc-traffic-meta-seen">-</span><button type="button" class="lc-meta-copy" data-copy-target="lc-traffic-meta-seen" aria-label="Copy last seen" hidden><i class="ti ti-copy"></i></button></dd></div>
                        <div class="lc-details-kv" data-rail-field="came_from"><dt>Came from</dt><dd class="lc-details-copyline"><span id="lc-traffic-meta-from">-</span><button type="button" class="lc-meta-copy" data-copy-target="lc-traffic-meta-from" aria-label="Copy came from" hidden><i class="ti ti-copy"></i></button></dd></div>
                        <div class="lc-details-kv" id="lc-traffic-meta-gclid-row" data-rail-field="gclid" hidden><dt>GCLID</dt><dd class="lc-details-copyline"><span id="lc-traffic-meta-gclid">-</span><button type="button" class="lc-meta-copy" data-copy-target="lc-traffic-meta-gclid" aria-label="Copy GCLID" hidden><i class="ti ti-copy"></i></button></dd></div>
                        <div class="lc-details-kv" data-rail-field="time_on_site"><dt>Time on site</dt><dd class="lc-details-copyline"><span id="lc-traffic-meta-time">-</span><button type="button" class="lc-meta-copy" data-copy-target="lc-traffic-meta-time" aria-label="Copy time on site" hidden><i class="ti ti-copy"></i></button></dd></div>
                        <div class="lc-details-kv" data-rail-field="current_page"><dt>Current page</dt><dd class="lc-details-copyline"><span id="lc-traffic-meta-page">-</span><button type="button" class="lc-meta-copy" data-copy-target="lc-traffic-meta-page" aria-label="Copy current page" hidden><i class="ti ti-copy"></i></button></dd></div>
                        <div class="lc-details-kv" data-rail-field="groups"><dt>Group</dt><dd class="lc-details-copyline"><span id="lc-traffic-meta-group">-</span><button type="button" class="lc-meta-copy" data-copy-target="lc-traffic-meta-group" aria-label="Copy group" hidden><i class="ti ti-copy"></i></button></dd></div>
                        <div class="lc-details-kv" data-rail-field="ticket"><dt>Ticket</dt><dd class="lc-details-copyline"><span id="lc-traffic-meta-ticket">-</span><button type="button" class="lc-meta-copy" data-copy-target="lc-traffic-meta-ticket" aria-label="Copy ticket" hidden><i class="ti ti-copy"></i></button></dd></div>
                        <div class="lc-details-kv" data-rail-field="agent"><dt>Agent</dt><dd class="lc-details-copyline"><span id="lc-traffic-meta-agent">-</span><button type="button" class="lc-meta-copy" data-copy-target="lc-traffic-meta-agent" aria-label="Copy agent" hidden><i class="ti ti-copy"></i></button></dd></div>
                        <div class="lc-details-kv" data-rail-field="device"><dt>Device</dt><dd class="lc-details-copyline"><span id="lc-traffic-meta-device">-</span><button type="button" class="lc-meta-copy" data-copy-target="lc-traffic-meta-device" aria-label="Copy device" hidden><i class="ti ti-copy"></i></button></dd></div>
                    </dl>
                </div>
            </div>
        </div>
    </aside>
    </div>
</div>
<div class="lc-traffic-meta-backdrop" id="lc-traffic-meta-backdrop" aria-hidden="true"></div>

<?php require __DIR__ . '/includes/footer.php'; ?>
