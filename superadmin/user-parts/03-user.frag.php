    <div class="sa-tab-panel<?= $activeTab === 'agents' ? ' is-active' : '' ?>" id="sa-panel-agents" role="tabpanel" data-panel="agents"<?= $activeTab !== 'agents' ? ' hidden' : '' ?>>
        <section class="sa-panel">
            <div class="sa-panel-head">
                <h3><i class="ti ti-users-group"></i> Workspace team</h3>
                <span class="sa-panel-count"><?= $teamCount ?> member<?= $teamCount === 1 ? '' : 's' ?></span>
            </div>
            <?php if ($team === []): ?>
            <div class="sa-empty-state">
                <i class="ti ti-users-group"></i>
                <strong>No team members</strong>
                <p>This workspace has no agents linked yet.</p>
            </div>
            <?php else: ?>
            <div class="sa-table-wrap">
                <table class="sa-table">
                    <thead>
                        <tr>
                            <th>Name</th>
                            <th>Email</th>
                            <th>Role</th>
                            <th>Status</th>
                            <th></th>
                        </tr>
                    </thead>
                    <tbody>
                        <?php foreach ($team as $t): ?>
                        <tr>
                            <td>
                                <div class="sa-user-name">
                                    <?= lc_sanitize($t['name']) ?>
                                    <?php if ((int) $t['id'] === (int) $user['id']): ?><span class="sa-chip sa-chip-owner">This user</span><?php endif; ?>
                                </div>
                            </td>
                            <td><?= lc_sanitize($t['email']) ?></td>
                            <td><span class="sa-chip <?= ($t['role'] ?? '') === 'admin' ? 'sa-chip-admin' : 'sa-chip-agent' ?>"><?= lc_sanitize(ucfirst((string) $t['role'])) ?></span></td>
                            <td>
                                <span class="sa-dot <?= lc_sanitize($t['status'] ?? 'offline') ?>"></span>
                                <?= lc_sanitize(ucfirst((string) ($t['status'] ?? 'offline'))) ?>
                                · <?= !empty($t['is_active']) ? 'Active' : 'Disabled' ?>
                            </td>
                            <td>
                                <a href="<?= lc_superadmin_url('agent', ['id' => (int) $t['id'], 'from' => (int) $user['id']]) ?>" class="sa-btn sa-btn-primary sa-btn-sm">
                                    <i class="ti ti-report-analytics"></i> View Report
                                </a>
                            </td>
                        </tr>
                        <?php endforeach; ?>
                    </tbody>
                </table>
            </div>
            <?php endif; ?>
        </section>
    </div>

    <div class="sa-tab-panel<?= $activeTab === 'brands' ? ' is-active' : '' ?>" id="sa-panel-brands" role="tabpanel" data-panel="brands"<?= $activeTab !== 'brands' ? ' hidden' : '' ?>>
        <section class="sa-panel">
            <div class="sa-panel-head">
                <h3><i class="ti ti-tags"></i> Workspace brands</h3>
                <span class="sa-panel-count"><?= $brandCount ?> brand<?= $brandCount === 1 ? '' : 's' ?></span>
            </div>
            <?php if ($brands === []): ?>
            <div class="sa-empty-state">
                <i class="ti ti-tags"></i>
                <strong>No brands</strong>
                <p>This workspace has not created any brands yet.</p>
            </div>
            <?php else: ?>
            <div class="sa-brand-cards">
                <?php foreach ($brands as $b):
                    $color = $b['widget_color'] ?? '#6FD943';
                ?>
                <article class="sa-brand-tile" style="--brand-c: <?= lc_sanitize($color) ?>">
                    <div class="sa-brand-tile-top">
                        <span class="sa-brand-swatch"></span>
                        <div>
                            <strong><?= lc_sanitize($b['name']) ?></strong>
                            <code><?= lc_sanitize($b['brand_key']) ?></code>
                        </div>
                        <span class="sa-chip <?= !empty($b['is_active']) ? 'sa-chip-owner' : 'sa-chip-agent' ?>">
                            <?= !empty($b['is_active']) ? 'Active' : 'Inactive' ?>
                        </span>
                    </div>
                    <div class="sa-brand-tile-meta">
                        <span><?= lc_sanitize($color) ?></span>
                        <span><?= !empty($b['created_at']) ? lc_time_span($b['created_at']) : '' ?></span>
                    </div>
                </article>
                <?php endforeach; ?>
            </div>
            <?php endif; ?>
        </section>
    </div>

    <div class="sa-tab-panel<?= $activeTab === 'chats' ? ' is-active' : '' ?>" id="sa-panel-chats" role="tabpanel" data-panel="chats"<?= $activeTab !== 'chats' ? ' hidden' : '' ?>>
        <section class="sa-panel">
            <div class="sa-panel-head">
                <h3><i class="ti ti-messages"></i> Recent chats</h3>
                <span class="sa-panel-count"><?= $chatCount ?> shown</span>
            </div>
            <?php if ($chats === []): ?>
            <div class="sa-empty-state">
                <i class="ti ti-message-off"></i>
                <strong>No chats yet</strong>
                <p>This user has not handled any conversations.</p>
            </div>
            <?php else: ?>
            <div class="sa-table-wrap">
                <table class="sa-table">
                    <thead>
                        <tr>
                            <th>ID</th>
                            <th>Visitor</th>
                            <th>Brand</th>
                            <th>Status</th>
                            <th>Started</th>
                            <th>Last message</th>
                            <th></th>
                        </tr>
                    </thead>
                    <tbody>
                        <?php foreach ($chats as $c): ?>
                        <tr>
                            <td>#<?= (int) $c['id'] ?></td>
                            <td>
                                <div class="sa-user-name"><?= lc_sanitize($c['visitor_name'] ?? 'Visitor') ?></div>
                                <?php if (!empty($c['visitor_country'])): ?><div class="sa-user-meta"><?= lc_sanitize($c['visitor_country']) ?></div><?php endif; ?>
                            </td>
                            <td><?= lc_sanitize($c['brand_name'] ?? '-') ?></td>
                            <td>
                                <span class="sa-inbox-status is-<?= lc_sanitize((string) ($c['status'] ?? '')) ?>"><?= lc_sanitize(ucfirst((string) ($c['status'] ?? ''))) ?></span>
                            </td>
                            <td><?= !empty($c['started_at']) ? lc_time_span($c['started_at']) : '-' ?></td>
                            <td><?= !empty($c['last_message_at']) ? lc_time_span($c['last_message_at']) : '-' ?></td>
                            <td>
                                <a href="<?= lc_superadmin_url('chat', ['user' => (int) $user['id'], 'id' => (int) $c['id']]) ?>" class="sa-btn sa-btn-primary sa-btn-sm">
                                    <i class="ti ti-message-2"></i> View Chat
                                </a>
                            </td>
                        </tr>
                        <?php endforeach; ?>
                    </tbody>
                </table>
            </div>
            <?php endif; ?>
        </section>
    </div>

</div>

<script>
(function () {
    var tabs = document.getElementById('sa-report-tabs');
    var panels = document.getElementById('sa-tab-panels');
    if (!tabs || !panels) return;

    function activate(name, push) {
        tabs.querySelectorAll('.sa-tab').forEach(function (tab) {
            var on = tab.getAttribute('data-tab') === name;
            tab.classList.toggle('is-active', on);
            tab.setAttribute('aria-selected', on ? 'true' : 'false');
        });
        panels.querySelectorAll('.sa-tab-panel').forEach(function (panel) {
            var on = panel.getAttribute('data-panel') === name;
            panel.classList.toggle('is-active', on);
            if (on) panel.removeAttribute('hidden');
            else panel.setAttribute('hidden', '');
        });
        if (push) {
            var url = new URL(window.location.href);
            url.searchParams.set('tab', name);
            url.searchParams.delete('edit');
            history.replaceState({ tab: name }, '', url.toString());
        }
    }
