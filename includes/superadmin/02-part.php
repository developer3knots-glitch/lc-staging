<?php
/** Split from superadmin.php part 2 */
function lc_superadmin_list_users(): array
{
    lc_ensure_superadmin_schema();
    if (function_exists('lc_ensure_accounts_schema')) {
        lc_ensure_accounts_schema();
    }
    try {
        // Workspace owners / primary users only — team agents stay inside each user's report.
        return lc_db()->query("
            SELECT
                a.id,
                a.name,
                a.email,
                a.role,
                a.status,
                a.is_active,
                a.last_seen,
                a.created_at,
                a.account_id,
                a.brand_id,
                a.avatar,
                acc.company_name,
                acc.slug AS account_slug,
                acc.owner_agent_id,
                acc.is_active AS account_is_active,
                acc.created_at AS account_created_at,
                (SELECT COUNT(*) FROM conversations c WHERE c.agent_id = a.id) AS chats_handled,
                (SELECT COUNT(*) FROM conversations c WHERE c.agent_id = a.id AND c.status = 'active') AS chats_active,
                (SELECT COUNT(*) FROM conversations c WHERE c.agent_id = a.id AND c.status = 'closed') AS chats_closed,
                (SELECT COUNT(*) FROM messages m WHERE m.sender_type = 'agent' AND m.sender_id = a.id) AS messages_sent,
                (SELECT COUNT(*) FROM agents ax WHERE ax.account_id = a.account_id) AS team_size,
                (SELECT COUNT(*) FROM brands b WHERE b.account_id = a.account_id) AS brands_count
            FROM agents a
            INNER JOIN accounts acc ON acc.id = a.account_id AND acc.owner_agent_id = a.id
            ORDER BY acc.id ASC, a.id ASC
        ")->fetchAll();
    } catch (Throwable $e) {
        return [];
    }
}

function lc_superadmin_get_user(int $id): ?array
{
    if ($id < 1) {
        return null;
    }
    lc_ensure_superadmin_schema();
    if (function_exists('lc_ensure_accounts_schema')) {
        lc_ensure_accounts_schema();
    }
    try {
        $stmt = lc_db()->prepare("
            SELECT
                a.*,
                acc.company_name,
                acc.slug AS account_slug,
                acc.owner_agent_id,
                acc.is_active AS account_is_active,
                acc.created_at AS account_created_at,
                b.name AS brand_name,
                b.brand_key
            FROM agents a
            LEFT JOIN accounts acc ON acc.id = a.account_id
            LEFT JOIN brands b ON b.id = a.brand_id
            WHERE a.id = ?
            LIMIT 1
        ");
        $stmt->execute([$id]);
        $row = $stmt->fetch();
        return $row ?: null;
    } catch (Throwable $e) {
        return null;
    }
}

function lc_superadmin_agent_report(int $agentId): ?array
{
    $agent = lc_superadmin_get_user($agentId);
    if (!$agent) {
        return null;
    }

    $pdo = lc_db();
    $stats = [
        'chats_total' => 0,
        'chats_active' => 0,
        'chats_waiting' => 0,
        'chats_closed' => 0,
        'messages_sent' => 0,
    ];

    try {
        $st = $pdo->prepare('SELECT COUNT(*) FROM conversations WHERE agent_id = ?');
        $st->execute([$agentId]);
        $stats['chats_total'] = (int) $st->fetchColumn();

        $st = $pdo->prepare("SELECT status, COUNT(*) AS c FROM conversations WHERE agent_id = ? GROUP BY status");
        $st->execute([$agentId]);
        foreach ($st->fetchAll() as $row) {
            $key = 'chats_' . $row['status'];
            if (isset($stats[$key])) {
                $stats[$key] = (int) $row['c'];
            }
        }

        $st = $pdo->prepare("SELECT COUNT(*) FROM messages WHERE sender_type = 'agent' AND sender_id = ?");
        $st->execute([$agentId]);
        $stats['messages_sent'] = (int) $st->fetchColumn();
    } catch (Throwable $e) {
    }

    $chats = [];
    try {
        $st = $pdo->prepare("
            SELECT c.id, c.status, c.started_at, c.accepted_at, c.last_message_at, c.closed_at,
                   v.name AS visitor_name, v.email AS visitor_email, v.country AS visitor_country,
                   b.name AS brand_name,
                   (SELECT message FROM messages WHERE conversation_id = c.id ORDER BY id DESC LIMIT 1) AS last_message,
                   (SELECT COUNT(*) FROM messages WHERE conversation_id = c.id AND sender_type = 'agent' AND sender_id = ?) AS agent_messages
            FROM conversations c
            LEFT JOIN visitors v ON v.id = c.visitor_id
            LEFT JOIN brands b ON b.id = c.brand_id
            WHERE c.agent_id = ?
            ORDER BY COALESCE(c.last_message_at, c.started_at) DESC
            LIMIT 200
        ");
        $st->execute([$agentId, $agentId]);
        $chats = $st->fetchAll() ?: [];
    } catch (Throwable $e) {
    }

    $logs = lc_superadmin_agent_activity_logs($agentId, 80);

    return [
        'agent' => $agent,
        'stats' => $stats,
        'chats' => $chats,
        'logs' => $logs,
    ];
}
