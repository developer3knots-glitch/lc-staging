<?php
/** Split from functions.php part 4 */
function lc_drain_waiting_queue_for_agent(int $agentId, int $limit = 20): int
{
    $agentId = (int) $agentId;
    if ($agentId <= 0) {
        return 0;
    }
    $db = lc_db();
    $agentStmt = $db->prepare('SELECT id, account_id, brand_id, status, is_active FROM agents WHERE id = ? LIMIT 1');
    $agentStmt->execute([$agentId]);
    $agent = $agentStmt->fetch();
    if (!$agent || (int) ($agent['is_active'] ?? 0) !== 1 || (string) ($agent['status'] ?? '') !== 'online') {
        return 0;
    }

    $accountId = (int) ($agent['account_id'] ?? 0);
    $autoAssign = $accountId > 0
        ? lc_account_setting($accountId, 'auto_assign', '0')
        : lc_setting('auto_assign', '0');
    if ($autoAssign !== '1') {
        return 0;
    }

    $limit = max(1, min(50, (int) $limit));
    $agentBrandId = (int) ($agent['brand_id'] ?? 0);

    if ($accountId > 0 && $agentBrandId > 0) {
        $sql = "SELECT c.id FROM conversations c
                INNER JOIN brands b ON b.id = c.brand_id
                WHERE c.status = 'waiting' AND (c.agent_id IS NULL OR c.agent_id = 0)
                  AND b.account_id = ? AND c.brand_id = ?
                ORDER BY COALESCE(c.last_message_at, c.started_at) ASC, c.id ASC
                LIMIT {$limit}";
        $stmt = $db->prepare($sql);
        $stmt->execute([$accountId, $agentBrandId]);
    } elseif ($accountId > 0) {
        $sql = "SELECT c.id FROM conversations c
                INNER JOIN brands b ON b.id = c.brand_id
                WHERE c.status = 'waiting' AND (c.agent_id IS NULL OR c.agent_id = 0)
                  AND b.account_id = ?
                ORDER BY COALESCE(c.last_message_at, c.started_at) ASC, c.id ASC
                LIMIT {$limit}";
        $stmt = $db->prepare($sql);
        $stmt->execute([$accountId]);
    } else {
        $sql = "SELECT c.id FROM conversations c
                WHERE c.status = 'waiting' AND (c.agent_id IS NULL OR c.agent_id = 0)
                ORDER BY COALESCE(c.last_message_at, c.started_at) ASC, c.id ASC
                LIMIT {$limit}";
        $stmt = $db->query($sql);
    }

    $assigned = 0;
    while ($row = $stmt->fetch()) {
        if (lc_assign_agent((int) $row['id'])) {
            $assigned++;
        }
    }
    return $assigned;
}

function lc_add_agent_join_message(int $conversationId, int $agentId, bool $publishRealtime = true): int
{
    $stmt = lc_db()->prepare('SELECT name, avatar FROM agents WHERE id = ? LIMIT 1');
    $stmt->execute([$agentId]);
    $agent = $stmt->fetch();
    $name = $agent ? trim((string) $agent['name']) : 'Agent';
    if ($name === '') {
        $name = 'Agent';
    }
    $msg = lc_db()->prepare('INSERT INTO messages (conversation_id, sender_type, sender_id, message) VALUES (?, ?, ?, ?)');
    $msg->execute([$conversationId, 'system', $agentId, $name . ' joined the chat.']);
    $messageId = (int) lc_db()->query('SELECT LAST_INSERT_ID()')->fetchColumn();
    lc_touch_conversation($conversationId);
    if ($publishRealtime && $messageId > 0 && function_exists('lc_realtime_publish_message')) {
        lc_realtime_publish_message($conversationId, $messageId);
    }
    return $messageId;
}

function lc_add_agent_rejoin_message(int $conversationId, int $agentId, bool $publishRealtime = true): int
{
    $stmt = lc_db()->prepare('SELECT name, avatar FROM agents WHERE id = ? LIMIT 1');
    $stmt->execute([$agentId]);
    $agent = $stmt->fetch();
    $name = $agent ? trim((string) $agent['name']) : 'Agent';
    if ($name === '') {
        $name = 'Agent';
    }
    $msg = lc_db()->prepare('INSERT INTO messages (conversation_id, sender_type, sender_id, message) VALUES (?, ?, ?, ?)');
    $msg->execute([$conversationId, 'system', $agentId, $name . ' rejoined the chat.']);
    $messageId = (int) lc_db()->query('SELECT LAST_INSERT_ID()')->fetchColumn();
    lc_touch_conversation($conversationId);
    if ($publishRealtime && $messageId > 0 && function_exists('lc_realtime_publish_message')) {
        lc_realtime_publish_message($conversationId, $messageId);
    }
    return $messageId;
}

function lc_add_system_message(int $conversationId, string $message, bool $publishRealtime = true): int
{
    $stmt = lc_db()->prepare('INSERT INTO messages (conversation_id, sender_type, message) VALUES (?, ?, ?)');
    $stmt->execute([$conversationId, 'system', $message]);
    $messageId = (int) lc_db()->query('SELECT LAST_INSERT_ID()')->fetchColumn();
    lc_touch_conversation($conversationId);
    if ($publishRealtime && $messageId > 0 && function_exists('lc_realtime_publish_message')) {
        lc_realtime_publish_message($conversationId, $messageId);
    }
    return $messageId;
}

function lc_conversation_visitor_label(int $conversationId): string
{
    if ($conversationId < 1) {
        return 'Visitor';
    }
    try {
        $stmt = lc_db()->prepare('
            SELECT TRIM(COALESCE(v.name, ""))
            FROM conversations c
            JOIN visitors v ON v.id = c.visitor_id
            WHERE c.id = ?
            LIMIT 1
        ');
        $stmt->execute([$conversationId]);
        $name = trim((string) $stmt->fetchColumn());
        if ($name !== '') {
            return $name;
        }
    } catch (Throwable $e) {
    }

    return 'Visitor';
}

function lc_system_note_for_visitor(int $conversationId, string $actionRest): string
{
    $who = lc_conversation_visitor_label($conversationId);
    $actionRest = ltrim($actionRest);

    return $who . ($actionRest !== '' ? ' ' . $actionRest : '');
}

function lc_agent_can_access_conversation(array $agent, array $conv): bool
{
    if ((int) ($conv['agent_id'] ?? 0) === (int) $agent['id']) {
        return true;
    }

    $accountId = lc_agent_account_id($agent);
    $convBrandId = (int) ($conv['brand_id'] ?? 0);
    if ($accountId > 0 && $convBrandId > 0) {
        $brand = lc_get_brand($convBrandId);
        if (!$brand || (int) ($brand['account_id'] ?? 0) !== $accountId) {
            return false;
        }
    }

    $agentBrandId = lc_agent_brand_id($agent);
    if ($agentBrandId === null) {
        return true;
    }

    return $convBrandId === $agentBrandId;
}
