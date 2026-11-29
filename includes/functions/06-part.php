<?php
/** Split from functions.php part 6 */
function lc_get_transferable_agents(array $agent, int $conversationId): array
{
    $conv = lc_get_conversation($conversationId);
    if (!$conv || !lc_agent_can_transfer_conversation($agent, $conv)) {
        return [];
    }

    lc_ensure_brands_schema();

    $excludeIds = [(int) $agent['id']];
    if ((int) ($conv['agent_id'] ?? 0) > 0) {
        $excludeIds[] = (int) $conv['agent_id'];
    }
    $excludeIds = array_values(array_unique($excludeIds));

    $placeholders = implode(',', array_fill(0, count($excludeIds), '?'));
    // Include agents with fresh last_seen even if a stale sweep briefly marked them offline.
    $sql = "
        SELECT a.id, a.name, a.email, a.status, a.avatar, a.role, a.brand_id, b.name AS brand_name
        FROM agents a
        LEFT JOIN brands b ON b.id = a.brand_id
        WHERE a.is_active = 1
          AND a.role IN ('agent', 'admin')
          AND a.id NOT IN ({$placeholders})
          AND (
                a.status IN ('online', 'away')
             OR a.last_seen >= DATE_SUB(UTC_TIMESTAMP(), INTERVAL 300 SECOND)
          )
    ";
    $params = $excludeIds;
    $accountId = lc_agent_account_id($agent);
    if ($accountId > 0) {
        $sql .= ' AND a.account_id = ?';
        $params[] = $accountId;
    }
    $sql .= " ORDER BY FIELD(a.status, 'online', 'away', 'offline'), a.name ASC";

    $stmt = lc_db()->prepare($sql);
    $stmt->execute($params);
    $rows = $stmt->fetchAll();

    foreach ($rows as &$row) {
        $row['can_receive'] = true;
        // UI: treat recent presence as available even if status string is stale offline
        if (($row['status'] ?? '') === 'offline') {
            $row['status'] = 'away';
        }
    }
    unset($row);

    return $rows;
}

function lc_ensure_conversation_transfer_schema(): void
{
    static $done = false;
    if ($done) {
        return;
    }
    $done = true;
    try {
        $pdo = lc_db();
        $has = $pdo->query("SHOW COLUMNS FROM conversations LIKE 'transferred_to_agent_id'")->fetch();
        if (!$has) {
            $pdo->exec('ALTER TABLE conversations ADD COLUMN transferred_to_agent_id INT UNSIGNED NULL DEFAULT NULL');
        }
    } catch (Throwable $e) {
    }
}

function lc_clear_conversation_transfer_flag(int $conversationId): void
{
    if ($conversationId < 1) {
        return;
    }
    try {
        lc_ensure_conversation_transfer_schema();
        lc_db()->prepare('UPDATE conversations SET transferred_to_agent_id = NULL WHERE id = ? AND transferred_to_agent_id IS NOT NULL')
            ->execute([$conversationId]);
    } catch (Throwable $e) {
    }
}
