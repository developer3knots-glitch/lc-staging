<?php
require_once __DIR__ . '/../includes/auth.php';
$currentAgent = lc_require_admin();
lc_ensure_brands_schema();
lc_ensure_accounts_schema();
if (function_exists('lc_ensure_agent_tagline_schema')) {
    lc_ensure_agent_tagline_schema();
}

$db = lc_db();
$accountId = lc_agent_account_id($currentAgent);
$brands = lc_get_all_brands(true, $accountId > 0 ? $accountId : null);
$message = '';
$error = '';
$presets = lc_avatar_presets();
$openEditId = (int) ($_GET['edit'] ?? 0);

$lcAgentTagline = static function (string $raw): string {
    $t = trim($raw);
    if ($t === '') {
        return '';
    }
    if (function_exists('mb_substr')) {
        return mb_substr($t, 0, 120);
    }
    return substr($t, 0, 120);
};

/**
 * Load agent row only if it belongs to this account (tenant scope).
 */
$lcLoadScopedAgent = static function (PDO $db, int $id, int $accountId): ?array {
    if ($id < 1) {
        return null;
    }
    if ($accountId > 0) {
        $stmt = $db->prepare('SELECT * FROM agents WHERE id = ? AND account_id = ? LIMIT 1');
        $stmt->execute([$id, $accountId]);
    } else {
        $stmt = $db->prepare('SELECT * FROM agents WHERE id = ? LIMIT 1');
        $stmt->execute([$id]);
    }
    $row = $stmt->fetch();
    return $row ?: null;
};

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $action = $_POST['action'] ?? '';
    if ($action === 'add') {
        $name = trim($_POST['name'] ?? '');
        $tagline = $lcAgentTagline((string) ($_POST['tagline'] ?? ''));
        $email = trim($_POST['email'] ?? '');
        $pass = $_POST['password'] ?? '';
        $role = $_POST['role'] === 'admin' ? 'admin' : 'agent';
        $brandId = !empty($_POST['brand_id']) ? (int) $_POST['brand_id'] : null;
        if ($role === 'admin') {
            $brandId = null;
        }
        if ($brandId && $accountId > 0) {
            $chk = $db->prepare('SELECT id FROM brands WHERE id = ? AND account_id = ? LIMIT 1');
            $chk->execute([$brandId, $accountId]);
            if (!$chk->fetch()) {
                $brandId = null;
                $error = 'Invalid brand selection.';
            }
        }
        if ($error === '' && $name && $email && $pass) {
            if (strlen($pass) < 6) {
                $error = 'Password must be at least 6 characters.';
            } elseif (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
                $error = 'Please enter a valid email address.';
            } else {
                $dup = $db->prepare('SELECT id FROM agents WHERE email = ? LIMIT 1');
                $dup->execute([$email]);
                if ($dup->fetch()) {
                    $error = 'This email is already registered.';
                } else {
                    $avatar = lc_avatar_resolve_from_request($_POST, $_FILES);
                    $stmt = $db->prepare('INSERT INTO agents (account_id, name, tagline, email, password, role, brand_id, avatar) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
                    $stmt->execute([
                        $accountId > 0 ? $accountId : null,
                        $name,
                        $tagline !== '' ? $tagline : null,
                        $email,
                        password_hash($pass, PASSWORD_DEFAULT),
                        $role,
                        $brandId,
                        $avatar,
                    ]);
                    $message = 'Team member added successfully.';
                }
            }
        } elseif ($error === '') {
            $error = 'Name, email and password are required.';
        }
    } elseif ($action === 'edit' && !empty($_POST['id'])) {
        $id = (int) $_POST['id'];
        $openEditId = $id;
        $existing = $lcLoadScopedAgent($db, $id, $accountId);
        if (!$existing) {
            $error = 'Agent not found.';
        } else {
            $name = trim($_POST['name'] ?? '');
            $tagline = $lcAgentTagline((string) ($_POST['tagline'] ?? ''));
            $email = trim($_POST['email'] ?? '');
            $pass = (string) ($_POST['password'] ?? '');
            $passConfirm = (string) ($_POST['password_confirm'] ?? '');
            $role = ($_POST['role'] ?? '') === 'admin' ? 'admin' : 'agent';
            $brandId = !empty($_POST['brand_id']) ? (int) $_POST['brand_id'] : null;

            // Protect own account: keep admin so you cannot lock yourself out of this page
            $isSelf = $id === (int) ($currentAgent['id'] ?? 0);
            if ($isSelf) {
                $role = 'admin';
                $brandId = null;
            } elseif ($role === 'admin') {
                $brandId = null;
            }

            if ($brandId && $accountId > 0) {
                $chk = $db->prepare('SELECT id FROM brands WHERE id = ? AND account_id = ? LIMIT 1');
                $chk->execute([$brandId, $accountId]);
                if (!$chk->fetch()) {
                    $brandId = null;
                    $error = 'Invalid brand selection.';
                }
            }

            if ($error === '' && ($name === '' || $email === '')) {
                $error = 'Name and email are required.';
            } elseif ($error === '' && !filter_var($email, FILTER_VALIDATE_EMAIL)) {
                $error = 'Please enter a valid email address.';
            } elseif ($error === '' && $pass !== '') {
                if (strlen($pass) < 6) {
                    $error = 'Password must be at least 6 characters.';
                } elseif ($pass !== $passConfirm) {
                    $error = 'Password confirmation does not match.';
                }
            }

            if ($error === '') {
                $dup = $db->prepare('SELECT id FROM agents WHERE email = ? AND id != ? LIMIT 1');
                $dup->execute([$email, $id]);
                if ($dup->fetch()) {
                    $error = 'This email is already used by another agent.';
                }
            }

            if ($error === '') {
                $avatar = (string) ($existing['avatar'] ?? '');
                $uploaded = lc_avatar_save_upload($_FILES['avatar_upload'] ?? []);
                if ($uploaded) {
                    $avatar = $uploaded;
                } elseif (!empty($_POST['avatar_preset'])) {
                    $preset = trim((string) $_POST['avatar_preset']);
                    if (isset($presets[$preset])) {
                        $avatar = 'preset:' . $preset;
                    }
                }

                $taglineDb = $tagline !== '' ? $tagline : null;
                if ($pass !== '') {
                    $sql = 'UPDATE agents SET name = ?, tagline = ?, email = ?, password = ?, role = ?, brand_id = ?, avatar = ? WHERE id = ?';
                    $params = [$name, $taglineDb, $email, password_hash($pass, PASSWORD_DEFAULT), $role, $brandId, $avatar, $id];
                } else {
                    $sql = 'UPDATE agents SET name = ?, tagline = ?, email = ?, role = ?, brand_id = ?, avatar = ? WHERE id = ?';
                    $params = [$name, $taglineDb, $email, $role, $brandId, $avatar, $id];
                }
                if ($accountId > 0) {
                    $sql .= ' AND account_id = ?';
                    $params[] = $accountId;
                }
                $db->prepare($sql)->execute($params);
