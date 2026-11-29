<?php
require_once __DIR__ . '/../includes/auth.php';
$superAdmin = lc_require_superadmin();

$message = '';
$error = '';

if (!empty($_GET['deleted'])) {
    $message = 'User deleted.';
}

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $action = $_POST['action'] ?? '';
    $userId = (int) ($_POST['user_id'] ?? 0);

    if ($action === 'toggle' && $userId > 0) {
        $user = lc_superadmin_get_user($userId);
        if ($user) {
            $newActive = empty($user['is_active']) ? 1 : 0;
            $result = lc_superadmin_update_user($userId, [
                'name' => $user['name'],
                'email' => $user['email'],
                'role' => $user['role'],
                'status' => $user['status'],
                'is_active' => $newActive,
            ]);
            if (!empty($result['success'])) {
                $message = $newActive ? 'User activated.' : 'User disabled.';
            } else {
                $error = $result['error'] ?? 'Update failed.';
            }
        }
    } elseif ($action === 'delete' && $userId > 0) {
        $result = lc_superadmin_delete_user($userId);
        if (!empty($result['success'])) {
            $message = 'User deleted.';
        } else {
            $error = $result['error'] ?? 'Delete failed.';
        }
    }
}

$users = lc_superadmin_list_users();
$platform = lc_superadmin_platform_stats();

$pageTitle = 'Monitoring';
$activeNav = 'users';
require __DIR__ . '/includes/header.php';
?>

<?php if ($message): ?><div class="sa-alert sa-alert-ok"><i class="ti ti-circle-check"></i> <?= lc_sanitize($message) ?></div><?php endif; ?>
<?php if ($error): ?><div class="sa-alert sa-alert-err"><i class="ti ti-alert-circle"></i> <?= lc_sanitize($error) ?></div><?php endif; ?>

<section class="sa-hero">
    <div class="sa-hero-inner">
        <div>
            <div class="sa-eyebrow"><i class="ti ti-shield-lock"></i> Platform console</div>
            <h2>User monitoring</h2>
            <p class="sa-hero-lead">Watch every workspace operator — open full reports, edit accounts, or remove access in one place.</p>
        </div>
        <div class="sa-stat-grid">
            <div class="sa-stat is-accent">
                <span class="sa-stat-val"><?= (int) $platform['users'] ?></span>
                <span class="sa-stat-label">Users</span>
            </div>
            <div class="sa-stat">
                <span class="sa-stat-val"><?= (int) $platform['workspaces'] ?></span>
                <span class="sa-stat-label">Workspaces</span>
            </div>
            <div class="sa-stat">
                <span class="sa-stat-val"><?= (int) $platform['chats'] ?></span>
                <span class="sa-stat-label">All chats</span>
            </div>
            <div class="sa-stat">
                <span class="sa-stat-val"><?= (int) $platform['online_agents'] ?></span>
                <span class="sa-stat-label">Online now</span>
            </div>
        </div>
    </div>
</section>

<div class="sa-pulse-row">
    <div class="sa-pulse">
        <div class="sa-pulse-top"><i class="ti ti-message-circle"></i></div>
        <strong><?= (int) $platform['active_chats'] ?></strong>
        <span>Active chats</span>
    </div>
    <div class="sa-pulse">
        <div class="sa-pulse-top"><i class="ti ti-hourglass is-warn"></i></div>
        <strong><?= (int) $platform['waiting_chats'] ?></strong>
        <span>Waiting queue</span>
    </div>
    <div class="sa-pulse">
        <div class="sa-pulse-top"><i class="ti ti-mail is-blue"></i></div>
        <strong><?= (int) $platform['messages'] ?></strong>
        <span>Messages</span>
    </div>
    <div class="sa-pulse">
        <div class="sa-pulse-top"><i class="ti ti-tags is-rose"></i></div>
        <strong><?= (int) $platform['brands'] ?></strong>
        <span>Brands</span>
    </div>
</div>
