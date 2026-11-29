    <div class="lc-home-grid">
        <div class="lc-home-col">
            <div class="lc-home-panel" id="lc-waiting-card"<?= empty($waitingChats) ? ' style="display:none"' : '' ?>>
                <div class="lc-home-panel-head">
                    <h3>Incoming chat <span class="lc-home-count" id="lc-waiting-count"><?= count($waitingChats) ?></span></h3>
                    <a href="<?= lc_admin_url('chats', ['tab' => 'waiting']) ?>">View all</a>
                </div>
                <div class="lc-conv-feed" id="lc-waiting-feed">
                    <?php foreach ($waitingChats as $w):
                        $name = $w['visitor_name'] ?: 'Visitor';
                        $chatUrl = lc_admin_url('chats', ['id' => (int) $w['id']]);
                        $msg = function_exists('mb_strimwidth') ? mb_strimwidth($w['last_msg'] ?? '-', 0, 72, '...') : substr((string) ($w['last_msg'] ?? '-'), 0, 72);
                    ?>
                    <div class="lc-conv-item is-waiting">
                        <div class="lc-conv-item-av"><?= lc_sanitize(lc_avatar_initials($name)) ?></div>
                        <div class="lc-conv-item-body">
                            <div class="lc-conv-item-top">
                                <strong><?= lc_sanitize($name) ?></strong>
                                <span class="lc-badge lc-badge-waiting">Incoming chat</span>
                            </div>
                            <div class="lc-conv-item-msg"><?= lc_sanitize($msg) ?></div>
                            <div class="lc-conv-item-meta">
                                <?php if (!empty($w['brand_name'])): ?><span><i class="ti ti-tag"></i> <?= lc_sanitize($w['brand_name']) ?></span><?php endif; ?>
                                <?php if (!empty($w['visitor_country'])): ?><span><i class="ti ti-map-pin"></i> <?= lc_sanitize($w['visitor_country']) ?></span><?php endif; ?>
                                <span><?= $w['last_message_at'] ? lc_time_span($w['last_message_at']) : '<span class="lc-time">Just now</span>' ?></span>
                            </div>
                        </div>
                        <a href="<?= lc_sanitize($chatUrl) ?>" class="lc-btn lc-btn-primary lc-btn-sm lc-conv-reply"><i class="ti ti-send"></i> Reply</a>
                    </div>
                    <?php endforeach; ?>
                </div>
            </div>

            <div class="lc-home-panel">
                <div class="lc-home-panel-head">
                    <h3>Recent conversations</h3>
                    <a href="<?= lc_admin_url('chats') ?>">Open inbox</a>
                </div>
                <div class="lc-conv-feed" id="lc-recent-feed">
                    <?php if (empty($recent)): ?>
                        <div class="lc-conv-empty">
                            <i class="ti ti-message-circle-off"></i>
                            <p>No conversations yet</p>
                            <span>Add a brand and embed its widget on your site to start receiving chats.</span>
                        </div>
                    <?php else: foreach ($recent as $r):
                        $name = $r['visitor_name'] ?: 'Visitor';
                        $chatUrl = lc_admin_url('chats', ['id' => (int) $r['id']]);
                        $msg = function_exists('mb_strimwidth') ? mb_strimwidth($r['last_msg'] ?? '-', 0, 72, '...') : substr((string) ($r['last_msg'] ?? '-'), 0, 72);
                        $itemUnread = (int) ($r['unread'] ?? 0);
                        $dayRaw = (string) ($r['started_at'] ?? $r['last_message_at'] ?? '');
                        $dayLabel = $dayRaw !== '' && function_exists('lc_format_datetime_tz')
                            ? lc_format_datetime_tz($dayRaw, null, 'd M Y')
                            : ($dayRaw !== '' ? date('d M Y', strtotime($dayRaw)) : '');
                        $deviceInfo = function_exists('lc_parse_user_agent')
                            ? lc_parse_user_agent((string) ($r['visitor_user_agent'] ?? ''))
                            : ['device' => 'Unknown', 'label' => 'Unknown'];
                        $deviceType = strtolower((string) ($deviceInfo['device'] ?? 'unknown'));
                        $deviceIcon = $deviceType === 'mobile' ? 'ti-device-mobile' : ($deviceType === 'tablet' ? 'ti-device-tablet' : ($deviceType === 'desktop' ? 'ti-device-desktop' : 'ti-devices'));
                        $deviceLabel = (string) ($deviceInfo['label'] ?? $deviceInfo['device'] ?? '');
                        $rAgentId = (int) ($r['agent_id'] ?? 0);
                        $canSupervise = ($r['status'] === 'active' && $rAgentId > 0 && $rAgentId !== $agentId);
                        $isSupervising = $canSupervise && isset($homeSupervisedIds[(int) $r['id']]);
                    ?>
                    <div class="lc-conv-item<?= $itemUnread > 0 ? ' has-unread' : '' ?>" data-chat-url="<?= lc_sanitize($chatUrl) ?>">
                        <a href="<?= lc_sanitize($chatUrl) ?>" class="lc-conv-item-main">
                            <div class="lc-conv-item-av"><?= lc_sanitize(lc_avatar_initials($name)) ?></div>
                            <div class="lc-conv-item-body">
                                <div class="lc-conv-item-top">
                                    <strong><?= lc_sanitize($name) ?></strong>
                                    <?= $statusBadge($r['status']) ?>
                                    <?php if (($r['status'] ?? '') === 'active' && (int) ($r['transferred_to_agent_id'] ?? 0) === $agentId && $rAgentId === $agentId): ?>
                                        <span class="lc-badge lc-badge-transferred" title="This chat is active. It was transferred to you.">Transferred to you</span>
                                    <?php endif; ?>
                                    <?php if ($itemUnread > 0): ?>
                                        <span class="lc-badge lc-badge-unread"><?= $itemUnread ?> new</span>
                                    <?php endif; ?>
                                </div>
                                <div class="lc-conv-item-msg"><?= lc_sanitize($msg) ?></div>
                                <div class="lc-conv-item-meta">
                                    <?php if (!empty($r['brand_name'])): ?><span><i class="ti ti-tag"></i> <?= lc_sanitize($r['brand_name']) ?></span><?php endif; ?>
                                    <?php if ($deviceType !== 'unknown' && $deviceLabel !== '' && $deviceLabel !== 'Unknown'): ?>
                                        <span class="lc-conv-device is-<?= lc_sanitize($deviceType) ?>" title="<?= lc_sanitize($deviceLabel) ?>"><i class="ti <?= lc_sanitize($deviceIcon) ?>"></i> <?= lc_sanitize($deviceInfo['device']) ?></span>
                                    <?php endif; ?>
                                    <?php if (!empty($r['visitor_ip'])): ?><span><i class="ti ti-world"></i> <?= lc_sanitize($r['visitor_ip']) ?></span><?php endif; ?>
                                    <?php if (!empty($r['visitor_country'])): ?><span><i class="ti ti-map-pin"></i> <?= lc_sanitize($r['visitor_country']) ?></span><?php endif; ?>
                                    <?php if ($dayLabel !== ''): ?><span class="lc-conv-item-date"><i class="ti ti-calendar"></i> <?= lc_sanitize($dayLabel) ?></span><?php endif; ?>
                                    <span><?= $r['last_message_at'] ? lc_time_span($r['last_message_at']) : '-' ?></span>
                                </div>
                            </div>
                        </a>
                        <div class="lc-conv-item-actions">
                            <?php if ($canSupervise): ?>
                                <button type="button" class="lc-btn lc-btn-secondary lc-btn-xs lc-conv-supervise<?= $isSupervising ? ' is-on' : '' ?>" data-supervise-id="<?= (int) $r['id'] ?>"<?= $isSupervising ? ' aria-pressed="true"' : '' ?> title="<?= $isSupervising ? 'You are supervising this chat' : 'Supervise this chat' ?>">
                                    <i class="ti ti-shield-check"></i> <?= $isSupervising ? 'Supervised' : 'Supervise' ?>
                                </button>
                            <?php endif; ?>
                            <a href="<?= lc_sanitize($chatUrl) ?>" class="lc-conv-item-arrow-link" aria-label="Open conversation">
                                <i class="ti ti-chevron-right lc-conv-item-arrow"></i>
                            </a>
                        </div>
                    </div>
                    <?php endforeach; endif; ?>
                </div>
            </div>
        </div>

        <aside class="lc-home-side">
            <div class="lc-home-panel">
                <div class="lc-home-panel-head">
                    <h3>Team status</h3>
                    <span id="lc-team-online-label"><?= (int) $onlineAgents ?> online</span>
                </div>
                <div class="lc-team-list" id="lc-team-list">
                    <?php if (empty($onlineAgentsList)): ?>
                        <div class="lc-team-empty">No agents configured</div>
                    <?php else: foreach ($onlineAgentsList as $teamAgent): ?>
                        <div class="lc-team-item">
                            <?= lc_avatar_html($teamAgent['avatar'] ?? null, $teamAgent['name'], 'lc-avatar lc-avatar-sm') ?>
                            <div class="lc-team-meta">
                                <strong><?= lc_sanitize($teamAgent['name']) ?></strong>
                                <span class="lc-team-status"><span class="lc-status-dot <?= lc_sanitize($teamAgent['status']) ?>"></span> <?= ucfirst($teamAgent['status']) ?></span>
                            </div>
                        </div>
                    <?php endforeach; endif; ?>
                </div>
            </div>

            <?php if (($agent['role'] ?? '') === 'admin' && !empty($brands)): ?>
            <div class="lc-home-panel">
                <div class="lc-home-panel-head">
                    <h3>Brand widgets</h3>
                    <a href="<?= lc_admin_url('brands') ?>">Manage</a>
                </div>
                <div class="lc-brand-stack">
                    <?php foreach (array_slice($brands, 0, 4) as $brand): ?>
                        <a href="<?= lc_admin_url('brands') ?>" class="lc-brand-pill">
                            <span class="lc-brand-dot" style="background:<?= lc_sanitize($brand['widget_color'] ?? '#6FD943') ?>"></span>
                            <span><?= lc_sanitize($brand['name']) ?></span>
                            <i class="ti ti-chevron-right"></i>
                        </a>
                    <?php endforeach; ?>
                </div>
            </div>
            <?php endif; ?>
        </aside>
    </div>
