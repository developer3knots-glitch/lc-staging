                // Refresh session display name/avatar if editing self
                if ($isSelf) {
                    $_SESSION['agent_name'] = $name;
                    if (isset($_SESSION['agent_email'])) {
                        $_SESSION['agent_email'] = $email;
                    }
                }

                $message = $pass !== ''
                    ? 'Agent updated and password changed.'
                    : 'Agent updated successfully.';
                $openEditId = $id;
            }
        }
    } elseif ($action === 'toggle' && !empty($_POST['id'])) {
        $sql = 'UPDATE agents SET is_active = IF(is_active=1,0,1) WHERE id = ? AND id != ?';
        $params = [(int) $_POST['id'], (int) $_SESSION['agent_id']];
        if ($accountId > 0) {
            $sql .= ' AND account_id = ?';
            $params[] = $accountId;
        }
        $db->prepare($sql)->execute($params);
        $message = 'Agent status updated.';
    }
}

if ($accountId > 0) {
    $stmt = $db->prepare('
        SELECT a.id, a.name, a.tagline, a.email, a.role, a.status, a.is_active, a.last_seen, a.created_at, a.brand_id, a.avatar, b.name AS brand_name
        FROM agents a
        LEFT JOIN brands b ON b.id = a.brand_id
        WHERE a.account_id = ?
        ORDER BY a.id ASC
    ');
    $stmt->execute([$accountId]);
    $agents = $stmt->fetchAll();
} else {
    $agents = $db->query('
        SELECT a.id, a.name, a.tagline, a.email, a.role, a.status, a.is_active, a.last_seen, a.created_at, a.brand_id, a.avatar, b.name AS brand_name
        FROM agents a
        LEFT JOIN brands b ON b.id = a.brand_id
        ORDER BY a.id ASC
    ')->fetchAll();
}

$totalAgents = count($agents);
$onlineCount = 0;
$adminCount = 0;
$activeCount = 0;
foreach ($agents as $a) {
    if (($a['status'] ?? '') === 'online') {
        $onlineCount++;
    }
    if (($a['role'] ?? '') === 'admin') {
        $adminCount++;
    }
    if (!empty($a['is_active'])) {
        $activeCount++;
    }
}

$pageTitle = 'Agents';
$activeNav = 'agents';
$extraScript = 'admin-agents.js';
require __DIR__ . '/includes/header.php';
?>

<div class="lc-agents-page">
    <?php if ($message): ?><div class="lc-alert lc-alert-success lc-agents-alert"><i class="ti ti-circle-check"></i> <?= lc_sanitize($message) ?></div><?php endif; ?>
    <?php if ($error): ?><div class="lc-alert lc-alert-error lc-agents-alert"><i class="ti ti-alert-circle"></i> <?= lc_sanitize($error) ?></div><?php endif; ?>

    <div class="lc-hero lc-hero-pro lc-hero-agents">
        <div class="lc-hero-glow lc-hero-glow-1"></div>
        <div class="lc-hero-glow lc-hero-glow-2"></div>
        <div class="lc-hero-main">
            <div class="lc-hero-eyebrow"><i class="ti ti-users"></i> Support Team</div>
            <h1 class="lc-hero-title">Agents</h1>
            <p class="lc-hero-sub">Manage your support team - assign roles, brands, and avatars. Agents handle live chats; admins control the full workspace.</p>
            <div class="lc-hero-actions">
                <a href="#lc-agent-create" class="lc-hero-chip"><i class="ti ti-user-plus"></i> Add agent</a>
                <a href="<?= lc_admin_url('chats') ?>" class="lc-hero-chip"><i class="ti ti-messages"></i> Live inbox</a>
            </div>
        </div>
        <div class="lc-hero-metrics lc-hero-metrics-4">
            <div class="lc-hero-metric is-accent">
                <span class="lc-hero-metric-val"><?= $totalAgents ?></span>
                <span class="lc-hero-metric-label">Team size</span>
            </div>
            <div class="lc-hero-metric">
                <span class="lc-hero-metric-val"><?= $onlineCount ?></span>
                <span class="lc-hero-metric-label">Online now</span>
            </div>
            <div class="lc-hero-metric">
                <span class="lc-hero-metric-val"><?= $adminCount ?></span>
                <span class="lc-hero-metric-label">Admins</span>
            </div>
            <div class="lc-hero-metric">
                <span class="lc-hero-metric-val"><?= $activeCount ?></span>
                <span class="lc-hero-metric-label">Active</span>
            </div>
        </div>
    </div>

    <div class="lc-agents-layout">
        <div class="lc-agents-main">
            <div class="lc-agents-toolbar">
                <div class="lc-agents-search-wrap">
                    <i class="ti ti-search"></i>
                    <input type="search" id="lc-agents-search" placeholder="Search by name, email or brand..." autocomplete="off">
                </div>
                <span class="lc-agents-toolbar-count"><?= $totalAgents ?> member<?= $totalAgents === 1 ? '' : 's' ?></span>
            </div>

            <div class="lc-agents-grid" id="lc-agents-grid">
                <?php foreach ($agents as $a):
                    $isSelf = (int) $a['id'] === (int) $currentAgent['id'];
                    $brandLabel = $a['role'] === 'admin' ? 'All brands' : ($a['brand_name'] ?? 'Unassigned');
                    $status = $a['status'] ?? 'offline';
                    $isEditing = $openEditId === (int) $a['id'];
                    $presetId = lc_avatar_preset_id($a['avatar'] ?? null) ?: '31';
                    $previewUrl = lc_avatar_url($a['avatar'] ?? null, $a['name']);
                    if ($previewUrl === '') {
                        $asset = lc_avatar_preset_asset($presetId);
                        $previewUrl = LC_BASE_URL . '/assets/img/avatars/' . ($asset ?: 'preset-31.jpg');
                    }
                    $editPanelId = 'lc-agent-edit-' . (int) $a['id'];
                ?>
                <article class="lc-agent-card<?= empty($a['is_active']) ? ' is-disabled' : '' ?><?= $isSelf ? ' is-self' : '' ?><?= $isEditing ? ' is-editing' : '' ?>"
                    data-search="<?= lc_sanitize(strtolower($a['name'] . ' ' . $a['email'] . ' ' . $brandLabel)) ?>">
                    <div class="lc-agent-card-top">
                        <div class="lc-agent-card-avatar">
                            <?= lc_avatar_html($a['avatar'] ?? null, $a['name'], 'lc-avatar lc-avatar-lg') ?>
                            <span class="lc-agent-card-status lc-status-dot <?= lc_sanitize($status) ?>"></span>
                        </div>
                        <div class="lc-agent-card-info">
                            <div class="lc-agent-card-name-row">
                                <strong><?= lc_sanitize($a['name']) ?></strong>
                                <?php if ($isSelf): ?><span class="lc-agent-you-badge">You</span><?php endif; ?>
                            </div>
                            <?php if (trim((string) ($a['tagline'] ?? '')) !== ''): ?>
                                <div class="lc-agent-card-tagline"><?= lc_sanitize((string) $a['tagline']) ?></div>
                            <?php endif; ?>
                            <div class="lc-agent-card-email"><?= lc_sanitize($a['email']) ?></div>
                            <div class="lc-agent-card-tags">
                                <span class="lc-agent-role-tag is-<?= lc_sanitize($a['role']) ?>"><?= ucfirst($a['role']) ?></span>
                                <span class="lc-agent-brand-tag"><i class="ti ti-tag"></i> <?= lc_sanitize($brandLabel) ?></span>
                            </div>
                        </div>
                    </div>
                    <div class="lc-agent-card-meta">
                        <div class="lc-agent-meta-item">
                            <span class="lc-agent-meta-label">Status</span>
                            <span class="lc-agent-meta-val"><span class="lc-status-dot <?= lc_sanitize($status) ?>"></span> <?= ucfirst($status) ?></span>
                        </div>
                        <div class="lc-agent-meta-item">
                            <span class="lc-agent-meta-label">Last seen</span>
                            <span class="lc-agent-meta-val"><?= $a['last_seen'] ? lc_time_span($a['last_seen']) : ' - ' ?></span>
                        </div>
                        <div class="lc-agent-meta-item">
                            <span class="lc-agent-meta-label">Account</span>
                            <span class="lc-agent-meta-val"><?= !empty($a['is_active']) ? 'Active' : 'Disabled' ?></span>
                        </div>
                    </div>
                    <div class="lc-agent-card-actions lc-agent-card-actions-row">
                        <button type="button" class="lc-btn lc-btn-secondary lc-btn-sm lc-agent-edit-toggle" data-target="<?= lc_sanitize($editPanelId) ?>" aria-expanded="<?= $isEditing ? 'true' : 'false' ?>">
                            <i class="ti ti-pencil"></i> Edit
                        </button>
                        <?php if (!$isSelf): ?>
                        <form method="post" class="lc-agent-toggle-form" onsubmit="return confirm('<?= !empty($a['is_active']) ? 'Disable' : 'Enable' ?> this agent?');">
                            <input type="hidden" name="action" value="toggle">
                            <input type="hidden" name="id" value="<?= (int) $a['id'] ?>">
                            <button type="submit" class="lc-btn <?= !empty($a['is_active']) ? 'lc-btn-danger' : 'lc-btn-primary' ?> lc-btn-sm">
                                <i class="ti ti-<?= !empty($a['is_active']) ? 'ban' : 'check' ?>"></i>
                                <?= !empty($a['is_active']) ? 'Disable' : 'Enable' ?>
                            </button>
                        </form>
                        <?php endif; ?>
                    </div>
