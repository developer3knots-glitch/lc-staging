<div class="lc-home">
    <div class="lc-home-hello">
        <div class="lc-home-hello-profile">
            <div class="lc-home-hello-avatar-wrap" id="lc-home-avatar-wrap"<?= lc_avatar_url($agent['avatar'] ?? null, $agent['name']) !== '' ? ' data-has-photo="1"' : '' ?>>
                <div class="lc-home-hello-avatar" id="lc-home-avatar">
                    <?= lc_avatar_html($agent['avatar'] ?? null, $agent['name'], 'lc-avatar lc-home-hello-avatar-img') ?>
                </div>
                <button type="button" class="lc-home-hello-avatar-add" id="lc-home-avatar-toggle" aria-label="Change profile photo" aria-expanded="false" aria-haspopup="true">
                    <i class="ti ti-plus"></i>
                </button>
                <div class="lc-home-hello-avatar-menu" id="lc-home-avatar-menu" hidden role="menu">
                    <button type="button" class="lc-home-hello-avatar-menu-item" id="lc-home-avatar-upload-btn" role="menuitem">
                        <span>Upload your own</span>
                        <small>max 1MB for JPEG/PNG</small>
                    </button>
                    <button type="button" class="lc-home-hello-avatar-menu-item" id="lc-home-avatar-gallery-btn" role="menuitem">Choose from gallery</button>
                </div>
                <input type="file" id="lc-home-avatar-file" accept="image/jpeg,image/png" hidden>
            </div>
            <div class="lc-home-hello-text">
                <h1><?= lc_sanitize($greeting) ?>, <?= lc_sanitize($agentFirst) ?>!</h1>
                <p class="lc-home-hello-sub">Check your inbox and live conversations</p>
            </div>
        </div>
        <div class="lc-home-hello-actions">
            <a href="<?= lc_admin_url('chats', ['tab' => 'waiting']) ?>" class="lc-btn lc-btn-primary lc-btn-sm" id="lc-dash-cta" style="<?= $waiting > 0 ? '' : 'display:none' ?>">
                <i class="ti ti-bolt"></i> Answer <span id="lc-dash-cta-count"><?= (int) $waiting ?></span> incoming
            </a>
            <span id="lc-dash-cta-wrap" style="display:none"></span>
        </div>
    </div>

    <?php if ($unread > 0): ?>
    <div class="lc-home-unread" id="lc-dash-unread-alert">
        <i class="ti ti-bell-ringing"></i>
        <span><strong id="lc-dash-unread-text"><?= (int) $unread ?></strong> unread message<?= $unread === 1 ? '' : 's' ?> - <a href="<?= lc_admin_url('chats') ?>"><strong>open inbox</strong></a></span>
    </div>
    <?php else: ?>
    <div class="lc-home-unread" id="lc-dash-unread-alert" style="display:none">
        <i class="ti ti-bell-ringing"></i>
        <span><strong id="lc-dash-unread-text">0</strong> unread messages - <a href="<?= lc_admin_url('chats') ?>"><strong>open inbox</strong></a></span>
    </div>
    <?php endif; ?>

    <div class="lc-home-banner" id="lc-home-banner">
        <button type="button" class="lc-home-banner-close" id="lc-home-banner-close" aria-label="Dismiss banner" title="Dismiss">
            <i class="ti ti-x"></i>
        </button>
        <div class="lc-home-banner-copy">
            <h2>Stay in touch with customers</h2>
            <p>Inactive chats auto-close after a quiet period so your queue stays clean. Visitors can resume when they return.</p>
            <div class="lc-home-banner-actions">
                <?php if (($agent['role'] ?? '') === 'admin'): ?>
                    <a href="<?= lc_admin_url('settings') ?>#lc-settings-system" class="lc-home-banner-btn">Set inactivity timeout</a>
                <?php else: ?>
                    <a href="<?= lc_admin_url('chats') ?>" class="lc-home-banner-btn">Open live chats</a>
                <?php endif; ?>
                <a href="<?= lc_admin_url('settings') ?>#lc-settings-system" class="lc-home-banner-link">Learn more</a>
            </div>
        </div>
        <div class="lc-home-banner-art" aria-hidden="true">
            <svg class="lc-home-banner-mail" viewBox="0 0 160 110" fill="none" xmlns="http://www.w3.org/2000/svg">
                <path d="M18 58c-8-6-14-4-16 2 4 2 10 3 16 1V58z" fill="#F5C518" opacity=".9"/>
                <path d="M142 58c8-6 14-4 16 2-4 2-10 3-16 1V58z" fill="#F5C518" opacity=".9"/>
                <path d="M28 42c8-18 28-28 52-28s44 10 52 28c2 5 2 10 0 14-8 18-28 28-52 28s-44-10-52-28c-2-4-2-9 0-14z" fill="#F5C518"/>
                <path d="M34 48c7-14 24-22 46-22s39 8 46 22c1 3 1 6 0 9-7 14-24 22-46 22s-39-8-46-22c-1-3-1-6 0-9z" fill="#FFE56A"/>
                <rect x="48" y="38" width="64" height="42" rx="6" fill="#fff" stroke="#E8B400" stroke-width="2"/>
                <path d="M50 42l30 20 30-20" stroke="#E8B400" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
                <path d="M52 76l20-14M108 76l-20-14" stroke="#E8B400" stroke-width="2" stroke-linecap="round"/>
            </svg>
        </div>
    </div>
    <script>
    (function () {
        var key = 'lc_home_banner_dismissed_v1';
        var banner = document.getElementById('lc-home-banner');
        var closeBtn = document.getElementById('lc-home-banner-close');
        if (!banner) return;
        try {
            if (localStorage.getItem(key) === '1') {
                banner.hidden = true;
                return;
            }
        } catch (e) {}
        if (closeBtn) {
            closeBtn.addEventListener('click', function () {
                banner.hidden = true;
                try { localStorage.setItem(key, '1'); } catch (e) {}
            });
        }
    })();
    </script>

    <section class="lc-home-section">
        <h3 class="lc-home-section-title">Real time overview</h3>
        <div class="lc-home-rt">
            <a href="<?= lc_admin_url('traffic') ?>" class="lc-home-rt-card">
                <span class="lc-home-rt-label">Customers online</span>
                <span class="lc-home-rt-value" id="lc-dash-waiting"><?= (int) $customersOnline ?></span>
                <span class="lc-home-rt-value" id="lc-kpi-waiting" hidden><?= (int) $customersOnline ?></span>
            </a>
            <a href="<?= lc_admin_url('chats', ['tab' => 'active']) ?>" class="lc-home-rt-card">
                <span class="lc-home-rt-label">Ongoing chats</span>
                <span class="lc-home-rt-value" id="lc-dash-active"><?= (int) $active ?></span>
                <span class="lc-home-rt-value" id="lc-kpi-active" hidden><?= (int) $active ?></span>
            </a>
            <div class="lc-home-rt-card lc-home-rt-agents">
                <?php if (($agent['role'] ?? '') === 'admin' && $totalAgents < 2): ?>
                    <span class="lc-home-rt-label">No agents yet</span>
                    <a href="<?= lc_admin_url('agents') ?>" class="lc-home-invite">Invite teammates</a>
                <?php else: ?>
                    <span class="lc-home-rt-label">Online agents</span>
                    <span class="lc-home-rt-value" id="lc-kpi-agents"><?= (int) $onlineAgents ?>/<?= (int) $totalAgents ?></span>
                <?php endif; ?>
                <span id="lc-kpi-unread" hidden><?= (int) $unread ?></span>
                <span id="lc-kpi-closed" hidden><?= (int) $closedToday ?></span>
                <span id="lc-dash-started" hidden><?= (int) $startedToday ?></span>
            </div>
        </div>
    </section>

    <section class="lc-home-section">
        <h3 class="lc-home-section-title">Last 7 days</h3>
        <div class="lc-home-week" id="lc-home-week" data-stats-scope="all">
            <div class="lc-home-week-head">
                <div>
                    <p class="lc-home-week-kicker">Total chats</p>
                    <div class="lc-home-week-total">
                        <strong id="lc-chart-total"><?= $weekTotal ?></strong>
                        <span class="lc-home-week-delta<?= $weekDelta < 0 ? ' is-down' : ($weekDelta > 0 ? ' is-up' : '') ?>" id="lc-chart-delta">
                            <?php if ($weekDelta === 0): ?>
                                0 from previous 7 days
                            <?php else: ?>
                                <?= $weekDelta > 0 ? '+' : '' ?><?= (int) $weekDelta ?> from previous 7 days
                            <?php endif; ?>
                        </span>
                    </div>
                    <a href="<?= lc_admin_url('history') ?>" class="lc-home-week-link">View history</a>
                </div>
                <div class="lc-home-week-tabs" role="tablist" aria-label="Stats scope">
                    <button type="button" class="lc-home-week-tab" role="tab" aria-selected="false" data-stats-scope="mine">My stats</button>
                    <button type="button" class="lc-home-week-tab is-active" role="tab" aria-selected="true" data-stats-scope="all">All agents</button>
                </div>
            </div>
            <div class="lc-home-chart" id="lc-activity-chart" data-chart-top="<?= $chartTop ?>">
                <div class="lc-home-chart-y" aria-hidden="true">
                    <?php foreach ($chartTicks as $tick): ?>
                        <span><?= (int) $tick ?></span>
                    <?php endforeach; ?>
                </div>
                <div class="lc-home-chart-plot">
                    <div class="lc-home-chart-grid" aria-hidden="true">
                        <?php foreach ($chartTicks as $tick): ?>
                            <div class="lc-home-chart-grid-line"></div>
                        <?php endforeach; ?>
                    </div>
                    <div class="lc-home-chart-bars">
                        <?php foreach ($activityChart as $bar):
                            $pct = $chartTop > 0 ? min(100, round(((int) $bar['count'] / $chartTop) * 100, 2)) : 0;
                            ?>
                            <div class="lc-activity-bar-wrap" title="<?= lc_sanitize($bar['full_label']) ?>: <?= (int) $bar['count'] ?> chats">
                                <div class="lc-activity-bar-track">
                                    <div class="lc-activity-bar<?= (int) $bar['count'] === 0 ? ' is-zero' : '' ?>" style="height: <?= $pct ?>%" data-count="<?= (int) $bar['count'] ?>"></div>
                                </div>
                                <span class="lc-activity-label"><?= lc_sanitize($bar['label']) ?></span>
                            </div>
                        <?php endforeach; ?>
                    </div>
                </div>
            </div>
            <div class="lc-home-week-foot">
                <div><span>Incoming now</span><strong id="lc-home-foot-waiting"><?= (int) $waiting ?></strong></div>
                <div><span>Active now</span><strong id="lc-home-foot-active"><?= (int) $active ?></strong></div>
                <div><span>Closed today</span><strong id="lc-home-foot-closed"><?= (int) $closedToday ?></strong></div>
                <div><span>Unread</span><strong id="lc-home-foot-unread"><?= (int) $unread ?></strong></div>
            </div>
        </div>
    </section>
