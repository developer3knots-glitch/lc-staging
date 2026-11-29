<?php if ($editMode): ?>
<section class="sa-panel">
    <div class="sa-panel-head"><h3><i class="ti ti-pencil"></i> Edit user</h3></div>
    <form method="post" class="sa-form">
        <input type="hidden" name="action" value="save">
        <input type="hidden" name="id" value="<?= (int) $user['id'] ?>">
        <label>Name</label>
        <input type="text" name="name" required value="<?= lc_sanitize($user['name']) ?>">
        <label>Email</label>
        <input type="email" name="email" required value="<?= lc_sanitize($user['email']) ?>">
        <label>Role</label>
        <select name="role">
            <option value="agent" <?= ($user['role'] ?? '') === 'agent' ? 'selected' : '' ?>>Agent</option>
            <option value="admin" <?= ($user['role'] ?? '') === 'admin' ? 'selected' : '' ?>>Admin</option>
        </select>
        <label>Presence status</label>
        <select name="status">
            <?php foreach (['online', 'away', 'offline'] as $st): ?>
            <option value="<?= $st ?>" <?= ($user['status'] ?? '') === $st ? 'selected' : '' ?>><?= ucfirst($st) ?></option>
            <?php endforeach; ?>
        </select>
        <label>New password <span style="font-weight:500;color:var(--sa-faint);text-transform:none;letter-spacing:0;">(optional)</span></label>
        <input type="password" name="password" minlength="6" placeholder="Leave blank to keep current" autocomplete="new-password">
        <label class="sa-check">
            <input type="checkbox" name="is_active" <?= !empty($user['is_active']) ? 'checked' : '' ?>> Account is active
        </label>
        <div class="sa-form-actions">
            <button type="submit" class="sa-btn sa-btn-primary"><i class="ti ti-device-floppy"></i> Save changes</button>
            <a href="<?= lc_superadmin_url('user', ['id' => (int) $user['id']]) ?>" class="sa-btn sa-btn-secondary">Cancel</a>
        </div>
    </form>
</section>
<?php else: ?>

<nav class="sa-tabs" id="sa-report-tabs" role="tablist" aria-label="Report sections">
    <a href="<?= lc_sanitize($tabUrl('overview')) ?>" class="sa-tab<?= $activeTab === 'overview' ? ' is-active' : '' ?>" role="tab" aria-selected="<?= $activeTab === 'overview' ? 'true' : 'false' ?>" data-tab="overview">
        <i class="ti ti-layout-dashboard"></i>
        <span>Overview</span>
    </a>
    <a href="<?= lc_sanitize($tabUrl('agents')) ?>" class="sa-tab<?= $activeTab === 'agents' ? ' is-active' : '' ?>" role="tab" aria-selected="<?= $activeTab === 'agents' ? 'true' : 'false' ?>" data-tab="agents">
        <i class="ti ti-users-group"></i>
        <span>Agents</span>
        <em><?= $teamCount ?></em>
    </a>
    <a href="<?= lc_sanitize($tabUrl('brands')) ?>" class="sa-tab<?= $activeTab === 'brands' ? ' is-active' : '' ?>" role="tab" aria-selected="<?= $activeTab === 'brands' ? 'true' : 'false' ?>" data-tab="brands">
        <i class="ti ti-tags"></i>
        <span>Brands</span>
        <em><?= $brandCount ?></em>
    </a>
    <a href="<?= lc_sanitize($tabUrl('chats')) ?>" class="sa-tab<?= $activeTab === 'chats' ? ' is-active' : '' ?>" role="tab" aria-selected="<?= $activeTab === 'chats' ? 'true' : 'false' ?>" data-tab="chats">
        <i class="ti ti-messages"></i>
        <span>Chats</span>
        <em><?= $chatCount ?></em>
    </a>
</nav>

<div class="sa-tab-panels" id="sa-tab-panels">

    <div class="sa-tab-panel<?= $activeTab === 'overview' ? ' is-active' : '' ?>" id="sa-panel-overview" role="tabpanel" data-panel="overview"<?= $activeTab !== 'overview' ? ' hidden' : '' ?>>
        <div class="sa-overview-snap">
            <button type="button" class="sa-snap-card" data-goto="agents">
                <div class="sa-snap-icon"><i class="ti ti-users-group"></i></div>
                <div>
                    <strong><?= $teamCount ?></strong>
                    <span>Team agents</span>
                </div>
                <i class="ti ti-chevron-right sa-snap-arrow"></i>
            </button>
            <button type="button" class="sa-snap-card" data-goto="brands">
                <div class="sa-snap-icon is-blue"><i class="ti ti-tags"></i></div>
                <div>
                    <strong><?= $brandCount ?></strong>
                    <span>Brands</span>
                </div>
                <i class="ti ti-chevron-right sa-snap-arrow"></i>
            </button>
            <button type="button" class="sa-snap-card" data-goto="chats">
                <div class="sa-snap-icon is-warn"><i class="ti ti-messages"></i></div>
                <div>
                    <strong><?= (int) $stats['workspace_chats_total'] ?></strong>
                    <span>Workspace chats</span>
                </div>
                <i class="ti ti-chevron-right sa-snap-arrow"></i>
            </button>
            <div class="sa-snap-card is-static">
                <div class="sa-snap-icon is-rose"><i class="ti ti-world"></i></div>
                <div>
                    <strong><?= (int) $stats['workspace_visitors'] ?></strong>
                    <span>Unique visitors</span>
                </div>
            </div>
        </div>

        <div class="sa-grid-2">
            <section class="sa-panel">
                <div class="sa-panel-head"><h3><i class="ti ti-id"></i> Profile</h3></div>
                <div class="sa-info-grid">
                    <div class="sa-info-cell">
                        <span>Name</span>
                        <strong><?= lc_sanitize($user['name']) ?></strong>
                    </div>
                    <div class="sa-info-cell">
                        <span>Email</span>
                        <strong><?= lc_sanitize($user['email']) ?></strong>
                    </div>
                    <div class="sa-info-cell">
                        <span>Role</span>
                        <strong><?= lc_sanitize(ucfirst((string) $user['role'])) ?><?= $isOwner ? ' · Owner' : '' ?></strong>
                    </div>
                    <div class="sa-info-cell">
                        <span>Presence</span>
                        <strong><span class="sa-dot <?= lc_sanitize($user['status'] ?? 'offline') ?>"></span><?= lc_sanitize(ucfirst((string) ($user['status'] ?? 'offline'))) ?></strong>
                    </div>
                    <div class="sa-info-cell">
                        <span>Account</span>
                        <strong><?= !empty($user['is_active']) ? 'Active' : 'Disabled' ?></strong>
                    </div>
                    <div class="sa-info-cell">
                        <span>Last seen</span>
                        <strong><?= !empty($user['last_seen']) ? lc_time_span($user['last_seen']) : 'Never' ?></strong>
                    </div>
                    <div class="sa-info-cell">
                        <span>Joined</span>
                        <strong><?= lc_sanitize((string) ($user['created_at'] ?? '-')) ?></strong>
                    </div>
                    <div class="sa-info-cell">
                        <span>Assigned brand</span>
                        <strong><?= lc_sanitize($user['brand_name'] ?? 'All / none') ?></strong>
                    </div>
                </div>
            </section>
            <section class="sa-panel">
                <div class="sa-panel-head"><h3><i class="ti ti-building"></i> Workspace</h3></div>
                <div class="sa-info-grid">
                    <div class="sa-info-cell">
                        <span>Company</span>
                        <strong><?= lc_sanitize($workspace) ?></strong>
                    </div>
                    <div class="sa-info-cell">
                        <span>Slug</span>
                        <strong><code><?= lc_sanitize($user['account_slug'] ?? '-') ?></code></strong>
                    </div>
                    <div class="sa-info-cell">
                        <span>Workspace ID</span>
                        <strong><?= (int) ($user['account_id'] ?? 0) ?: '-' ?></strong>
                    </div>
                    <div class="sa-info-cell">
                        <span>Team size</span>
                        <strong><?= (int) $stats['team_size'] ?></strong>
                    </div>
                    <div class="sa-info-cell">
                        <span>Brands</span>
                        <strong><?= (int) $stats['brands_count'] ?></strong>
                    </div>
                    <div class="sa-info-cell">
                        <span>Canned replies</span>
                        <strong><?= (int) $stats['canned_count'] ?></strong>
                    </div>
                    <div class="sa-info-cell">
                        <span>Workspace chats</span>
                        <strong><?= (int) $stats['workspace_chats_total'] ?></strong>
                    </div>
                    <div class="sa-info-cell">
                        <span>Unique visitors</span>
                        <strong><?= (int) $stats['workspace_visitors'] ?></strong>
                    </div>
                </div>
            </section>
        </div>
    </div>
