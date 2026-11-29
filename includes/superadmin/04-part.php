<?php
/** Split from superadmin.php part 4 */
function lc_superadmin_user_report(int $id): ?array
{
    $user = lc_superadmin_get_user($id);
    if (!$user) {
        return null;
    }

    $pdo = lc_db();
    $accountId = isset($user['account_id']) ? (int) $user['account_id'] : 0;

    $stats = [
        'chats_handled' => 0,
        'chats_waiting' => 0,
        'chats_active' => 0,
        'chats_closed' => 0,
        'messages_sent' => 0,
        'workspace_chats_total' => 0,
        'workspace_visitors' => 0,
        'team_size' => 0,
        'brands_count' => 0,
        'canned_count' => 0,
    ];

    try {
        $st = $pdo->prepare('SELECT COUNT(*) FROM conversations WHERE agent_id = ?');
        $st->execute([$id]);
        $stats['chats_handled'] = (int) $st->fetchColumn();

        $st = $pdo->prepare("SELECT status, COUNT(*) AS c FROM conversations WHERE agent_id = ? GROUP BY status");
        $st->execute([$id]);
        foreach ($st->fetchAll() as $row) {
            $key = 'chats_' . $row['status'];
            if (isset($stats[$key])) {
                $stats[$key] = (int) $row['c'];
            }
        }

        $st = $pdo->prepare("SELECT COUNT(*) FROM messages WHERE sender_type = 'agent' AND sender_id = ?");
        $st->execute([$id]);
        $stats['messages_sent'] = (int) $st->fetchColumn();

        if ($accountId > 0) {
            $st = $pdo->prepare('SELECT COUNT(*) FROM agents WHERE account_id = ?');
            $st->execute([$accountId]);
            $stats['team_size'] = (int) $st->fetchColumn();

            $st = $pdo->prepare('SELECT COUNT(*) FROM brands WHERE account_id = ?');
            $st->execute([$accountId]);
            $stats['brands_count'] = (int) $st->fetchColumn();

            $st = $pdo->prepare('SELECT COUNT(*) FROM canned_replies WHERE account_id = ?');
            $st->execute([$accountId]);
            $stats['canned_count'] = (int) $st->fetchColumn();

            $st = $pdo->prepare('SELECT COUNT(*) FROM conversations c INNER JOIN brands b ON b.id = c.brand_id WHERE b.account_id = ?');
            $st->execute([$accountId]);
            $stats['workspace_chats_total'] = (int) $st->fetchColumn();

            $st = $pdo->prepare('
                SELECT COUNT(DISTINCT c.visitor_id)
                FROM conversations c
                INNER JOIN brands b ON b.id = c.brand_id
                WHERE b.account_id = ?
            ');
            $st->execute([$accountId]);
            $stats['workspace_visitors'] = (int) $st->fetchColumn();
        }
    } catch (Throwable $e) {
    }

    $recentChats = lc_superadmin_agent_chats($id, 20);

    $team = [];
    $brands = [];
    if ($accountId > 0) {
        try {
            $st = $pdo->prepare('SELECT id, name, email, role, status, is_active, last_seen FROM agents WHERE account_id = ? ORDER BY id ASC');
            $st->execute([$accountId]);
            $team = $st->fetchAll();
        } catch (Throwable $e) {
        }
        try {
            $st = $pdo->prepare('SELECT id, name, brand_key, widget_color, is_active, created_at FROM brands WHERE account_id = ? ORDER BY id ASC');
            $st->execute([$accountId]);
            $brands = $st->fetchAll();
        } catch (Throwable $e) {
        }
    }

    return [
        'user' => $user,
        'stats' => $stats,
        'recent_chats' => $recentChats,
        'team' => $team,
        'brands' => $brands,
    ];
}

function lc_superadmin_update_user(int $id, array $data): array
{
    $user = lc_superadmin_get_user($id);
    if (!$user) {
        return ['success' => false, 'error' => 'User not found.'];
    }

    $name = trim((string) ($data['name'] ?? $user['name']));
    $email = strtolower(trim((string) ($data['email'] ?? $user['email'])));
    $role = (($data['role'] ?? $user['role']) === 'admin') ? 'admin' : 'agent';
    $status = (string) ($data['status'] ?? $user['status']);
    if (!in_array($status, ['online', 'away', 'offline'], true)) {
        $status = 'offline';
    }
    $isActive = !empty($data['is_active']) ? 1 : 0;
    $password = (string) ($data['password'] ?? '');

    if ($name === '' || $email === '') {
        return ['success' => false, 'error' => 'Name and email are required.'];
    }
    if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
        return ['success' => false, 'error' => 'Invalid email address.'];
    }

    try {
        $pdo = lc_db();
        $chk = $pdo->prepare('SELECT id FROM agents WHERE email = ? AND id != ? LIMIT 1');
        $chk->execute([$email, $id]);
        if ($chk->fetch()) {
            return ['success' => false, 'error' => 'Email already used by another user.'];
        }

        if ($password !== '') {
            if (strlen($password) < 6) {
                return ['success' => false, 'error' => 'Password must be at least 6 characters.'];
            }
            $pdo->prepare('UPDATE agents SET name = ?, email = ?, role = ?, status = ?, is_active = ?, password = ? WHERE id = ?')
                ->execute([$name, $email, $role, $status, $isActive, password_hash($password, PASSWORD_DEFAULT), $id]);
        } else {
            $pdo->prepare('UPDATE agents SET name = ?, email = ?, role = ?, status = ?, is_active = ? WHERE id = ?')
                ->execute([$name, $email, $role, $status, $isActive, $id]);
        }

        return ['success' => true];
    } catch (Throwable $e) {
        return ['success' => false, 'error' => 'Could not update user.'];
    }
}

function lc_superadmin_delete_user(int $id): array
{
    $user = lc_superadmin_get_user($id);
    if (!$user) {
        return ['success' => false, 'error' => 'User not found.'];
    }

    try {
        $pdo = lc_db();
        $accountId = isset($user['account_id']) ? (int) $user['account_id'] : 0;

        // If account owner, hand ownership to another admin/agent in same workspace
        if ($accountId > 0 && (int) ($user['owner_agent_id'] ?? 0) === $id) {
            $next = $pdo->prepare("SELECT id FROM agents WHERE account_id = ? AND id != ? ORDER BY (role = 'admin') DESC, id ASC LIMIT 1");
            $next->execute([$accountId, $id]);
            $nextId = (int) $next->fetchColumn();
            $pdo->prepare('UPDATE accounts SET owner_agent_id = ? WHERE id = ?')
                ->execute([$nextId > 0 ? $nextId : null, $accountId]);
        }

        $pdo->prepare('UPDATE canned_replies SET created_by = NULL WHERE created_by = ?')->execute([$id]);
        $pdo->prepare('DELETE FROM agents WHERE id = ?')->execute([$id]);

        return ['success' => true];
    } catch (Throwable $e) {
        return ['success' => false, 'error' => 'Could not delete user. They may still be linked to records.'];
    }
}
