<?php
require_once __DIR__ . '/../includes/auth.php';
$superAdmin = lc_require_superadmin();

$userId = (int) ($_GET['id'] ?? $_POST['id'] ?? 0);
$editMode = !empty($_GET['edit']) || (($_POST['action'] ?? '') === 'save');
$allowedTabs = ['overview', 'agents', 'brands', 'chats'];
$activeTab = strtolower(trim((string) ($_GET['tab'] ?? 'overview')));
if (!in_array($activeTab, $allowedTabs, true)) {
    $activeTab = 'overview';
}

$message = '';
$error = '';

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $action = $_POST['action'] ?? '';
    $userId = (int) ($_POST['id'] ?? $userId);

    if ($action === 'save' && $userId > 0) {
        $result = lc_superadmin_update_user($userId, [
            'name' => trim($_POST['name'] ?? ''),
            'email' => trim($_POST['email'] ?? ''),
            'role' => $_POST['role'] ?? 'agent',
            'status' => $_POST['status'] ?? 'offline',
            'is_active' => isset($_POST['is_active']) ? 1 : 0,
            'password' => (string) ($_POST['password'] ?? ''),
        ]);
        if (!empty($result['success'])) {
            $message = 'User updated successfully.';
            $editMode = false;
        } else {
            $error = $result['error'] ?? 'Update failed.';
            $editMode = true;
        }
    } elseif ($action === 'delete' && $userId > 0) {
        $result = lc_superadmin_delete_user($userId);
        if (!empty($result['success'])) {
            header('Location: ' . lc_superadmin_url('', ['deleted' => 1]));
            exit;
        }
        $error = $result['error'] ?? 'Delete failed.';
    } elseif ($action === 'toggle' && $userId > 0) {
        $user = lc_superadmin_get_user($userId);
        if ($user) {
            $result = lc_superadmin_update_user($userId, [
                'name' => $user['name'],
                'email' => $user['email'],
                'role' => $user['role'],
                'status' => $user['status'],
                'is_active' => empty($user['is_active']) ? 1 : 0,
            ]);
            if (!empty($result['success'])) {
                $message = empty($user['is_active']) ? 'User activated.' : 'User disabled.';
            } else {
                $error = $result['error'] ?? 'Update failed.';
            }
        }
    }
}

$report = $userId > 0 ? lc_superadmin_user_report($userId) : null;
if (!$report) {
    header('Location: ' . lc_superadmin_url());
    exit;
}

$user = $report['user'];
$stats = $report['stats'];
$team = $report['team'] ?? [];
$brands = $report['brands'] ?? [];
$chats = $report['recent_chats'] ?? [];
$isOwner = !empty($user['owner_agent_id']) && (int) $user['owner_agent_id'] === (int) $user['id'];
$workspace = trim((string) ($user['company_name'] ?? ''));
if ($workspace === '') {
    $workspace = $user['account_id'] ? ('Workspace #' . (int) $user['account_id']) : 'Unassigned';
}

$teamCount = count($team);
$brandCount = count($brands);
$chatCount = count($chats);

$pageTitle = $editMode ? ('Edit · ' . $user['name']) : ('Report · ' . $user['name']);
$activeNav = 'users';
$pageSub = 'Workspace intelligence';
require __DIR__ . '/includes/header.php';

$tabUrl = static function (string $tab) use ($user): string {
    return lc_superadmin_url('user', ['id' => (int) $user['id'], 'tab' => $tab]);
};
?>

<?php if ($message): ?><div class="sa-alert sa-alert-ok"><i class="ti ti-circle-check"></i> <?= lc_sanitize($message) ?></div><?php endif; ?>
<?php if ($error): ?><div class="sa-alert sa-alert-err"><i class="ti ti-alert-circle"></i> <?= lc_sanitize($error) ?></div><?php endif; ?>

<div class="sa-toolbar">
    <div class="sa-toolbar-left">
        <a href="<?= lc_superadmin_url() ?>" class="sa-btn sa-btn-secondary sa-btn-sm"><i class="ti ti-arrow-left"></i> All users</a>
        <?php
        $ownerId = (int) ($user['owner_agent_id'] ?? 0);
        if ($ownerId > 0 && $ownerId !== (int) $user['id']):
        ?>
        <a href="<?= lc_superadmin_url('user', ['id' => $ownerId, 'tab' => 'agents']) ?>" class="sa-btn sa-btn-ghost sa-btn-sm">
            <i class="ti ti-users-group"></i> Back to workspace
        </a>
        <?php endif; ?>
    </div>
    <div class="sa-actions">
        <?php if (!$editMode): ?>
        <a href="<?= lc_superadmin_url('user', ['id' => (int) $user['id'], 'edit' => 1]) ?>" class="sa-btn sa-btn-primary sa-btn-sm"><i class="ti ti-pencil"></i> Edit user</a>
        <?php else: ?>
        <a href="<?= lc_superadmin_url('user', ['id' => (int) $user['id']]) ?>" class="sa-btn sa-btn-secondary sa-btn-sm"><i class="ti ti-report-analytics"></i> View report</a>
        <?php endif; ?>
        <form method="post" onsubmit="return confirm('<?= !empty($user['is_active']) ? 'Disable' : 'Enable' ?> this user?');">
            <input type="hidden" name="action" value="toggle">
            <input type="hidden" name="id" value="<?= (int) $user['id'] ?>">
            <button type="submit" class="sa-btn sa-btn-secondary sa-btn-sm">
                <i class="ti ti-<?= !empty($user['is_active']) ? 'ban' : 'check' ?>"></i>
                <?= !empty($user['is_active']) ? 'Disable' : 'Enable' ?>
            </button>
        </form>
        <form method="post" onsubmit="return confirm('Delete this user permanently?');">
            <input type="hidden" name="action" value="delete">
            <input type="hidden" name="id" value="<?= (int) $user['id'] ?>">
            <button type="submit" class="sa-btn sa-btn-danger sa-btn-sm"><i class="ti ti-trash"></i> Delete</button>
        </form>
    </div>
</div>

<section class="sa-hero sa-hero-report">
    <div class="sa-hero-inner">
        <div class="sa-hero-report-main">
            <div class="sa-hero-avatar"><?= lc_sanitize(strtoupper(substr($user['name'], 0, 1))) ?></div>
            <div>
                <div class="sa-eyebrow"><i class="ti ti-user-search"></i> <?= $isOwner ? 'User report' : 'Agent report' ?></div>
                <h2><?= lc_sanitize($user['name']) ?></h2>
                <p class="sa-hero-lead">
                    <?= lc_sanitize($user['email']) ?>
                    · <?= lc_sanitize(ucfirst((string) $user['role'])) ?>
                    <?php if ($isOwner): ?> · Owner<?php endif; ?>
                    · <?= lc_sanitize($workspace) ?>
                </p>
                <div class="sa-hero-pills">
                    <span class="sa-pill"><span class="sa-dot <?= lc_sanitize($user['status'] ?? 'offline') ?>"></span><?= lc_sanitize(ucfirst((string) ($user['status'] ?? 'offline'))) ?></span>
                    <span class="sa-pill"><?= !empty($user['is_active']) ? 'Account active' : 'Account disabled' ?></span>
                    <?php if ($isOwner): ?><span class="sa-pill is-accent">Workspace owner</span><?php endif; ?>
                </div>
            </div>
        </div>
        <div class="sa-stat-grid">
            <div class="sa-stat is-accent">
                <span class="sa-stat-val"><?= (int) $stats['chats_handled'] ?></span>
                <span class="sa-stat-label">Chats handled</span>
            </div>
            <div class="sa-stat">
                <span class="sa-stat-val"><?= (int) $stats['messages_sent'] ?></span>
                <span class="sa-stat-label">Messages</span>
            </div>
            <div class="sa-stat">
                <span class="sa-stat-val"><?= (int) $stats['chats_active'] ?></span>
                <span class="sa-stat-label">Active</span>
            </div>
            <div class="sa-stat">
                <span class="sa-stat-val"><?= (int) $stats['chats_closed'] ?></span>
                <span class="sa-stat-label">Closed</span>
            </div>
        </div>
    </div>
</section>
