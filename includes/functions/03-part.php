<?php
/** Split from functions.php part 3 */
function lc_notify_enabled_map(int $accountId): array
{
    $raw = function_exists('lc_account_setting')
        ? lc_account_setting($accountId, 'notify_enabled', '')
        : lc_setting('notify_enabled', '');
    $saved = json_decode($raw, true);
    if (!is_array($saved)) {
        $saved = [];
    }
    $out = [];
    foreach (array_keys(lc_notify_sound_events()) as $key) {
        if (!array_key_exists($key, $saved)) {
            $out[$key] = true;
            continue;
        }
        $out[$key] = $saved[$key] === true || $saved[$key] === 1 || $saved[$key] === '1';
    }
    return $out;
}

function lc_notify_event_enabled(int $accountId, string $event): bool
{
    if ($event === '') {
        return true;
    }
    $map = lc_notify_enabled_map($accountId);
    return !array_key_exists($event, $map) || $map[$event] === true;
}

function lc_sweep_stale_agent_presence(int $staleSec = 300): void
{
    // 5 min grace: brief WS reconnect / tab blur must not kill transfer targets.
    $staleSec = max(180, min(900, $staleSec));
    try {
        lc_db()->prepare("
            UPDATE agents
            SET status = 'offline'
            WHERE status IN ('online', 'away')
              AND (last_seen IS NULL OR last_seen < DATE_SUB(UTC_TIMESTAMP(), INTERVAL {$staleSec} SECOND))
        ")->execute();
    } catch (Throwable $e) {
    }
}

function lc_get_online_agents_count(?int $brandId = null, ?int $accountId = null): int
{
    lc_sweep_stale_agent_presence();
    lc_ensure_brands_schema();
    if (function_exists('lc_ensure_accounts_schema')) {
        lc_ensure_accounts_schema();
    }
    if ($brandId !== null) {
        $sql = "SELECT COUNT(*) FROM agents WHERE status = 'online' AND is_active = 1 AND (brand_id IS NULL OR brand_id = ?)";
        $params = [$brandId];
        if ($accountId !== null && $accountId > 0) {
            $sql .= ' AND account_id = ?';
            $params[] = $accountId;
        }
        $stmt = lc_db()->prepare($sql);
        $stmt->execute($params);
        return (int) $stmt->fetchColumn();
    }
    if ($accountId !== null && $accountId > 0) {
        $stmt = lc_db()->prepare("SELECT COUNT(*) FROM agents WHERE status = 'online' AND is_active = 1 AND account_id = ?");
        $stmt->execute([$accountId]);
        return (int) $stmt->fetchColumn();
    }
    $stmt = lc_db()->query("SELECT COUNT(*) FROM agents WHERE status = 'online' AND is_active = 1");
    return (int) $stmt->fetchColumn();
}

function lc_assign_agent(int $conversationId): ?int
{
    lc_ensure_brands_schema();
    if (function_exists('lc_ensure_accounts_schema')) {
        lc_ensure_accounts_schema();
    }
    $conv = lc_db()->prepare('SELECT c.id, c.status, c.agent_id, c.brand_id, b.account_id FROM conversations c LEFT JOIN brands b ON b.id = c.brand_id WHERE c.id = ?');
    $conv->execute([$conversationId]);
    $row = $conv->fetch();
    if (!$row) {
        return null;
    }
    // Already assigned — do not steal
    if ((string) ($row['status'] ?? '') === 'active' && (int) ($row['agent_id'] ?? 0) > 0) {
        return (int) $row['agent_id'];
    }
    if ((string) ($row['status'] ?? '') !== 'waiting') {
        return null;
    }

    $brandId = $row['brand_id'] !== null ? (int) $row['brand_id'] : null;
    $accountId = $row['account_id'] !== null ? (int) $row['account_id'] : 0;

    $autoAssign = $accountId > 0
        ? lc_account_setting($accountId, 'auto_assign', '0')
        : lc_setting('auto_assign', '0');
    if ($autoAssign !== '1') {
        return null;
    }

    $agentId = lc_pick_online_agent_for_assign($brandId, $accountId);
    if (!$agentId) {
        // No online agent — visitor stays waiting/unassigned until someone joins
        return null;
    }

    $upd = lc_db()->prepare("UPDATE conversations SET agent_id = ?, status = 'active', accepted_at = NOW() WHERE id = ? AND status = 'waiting' AND (agent_id IS NULL OR agent_id = 0)");
    $upd->execute([$agentId, $conversationId]);
    lc_clear_conversation_transfer_flag($conversationId);
    if ($upd->rowCount()) {
        lc_add_agent_join_message($conversationId, $agentId);
        if (function_exists('lc_realtime_publish_conversation_event')) {
            $agentStmt = lc_db()->prepare('SELECT name, avatar, tagline FROM agents WHERE id = ? LIMIT 1');
            $agentStmt->execute([$agentId]);
            $agentRow = $agentStmt->fetch() ?: [];
            lc_realtime_publish_conversation_event($conversationId, 'conversation.updated', [
                'status' => 'active',
                'agent_id' => $agentId,
                'agent' => function_exists('lc_agent_public')
                    ? lc_agent_public((string) ($agentRow['name'] ?? ''), $agentRow['avatar'] ?? null, $agentRow['tagline'] ?? null)
                    : null,
            ]);
        }
        return $agentId;
    }
    return null;
}

function lc_pick_online_agent_for_assign(?int $brandId, int $accountId = 0): ?int
{
    $db = lc_db();
    $sql = "SELECT a.id,
                   (SELECT COUNT(*) FROM conversations c
                     WHERE c.agent_id = a.id AND c.status = 'active') AS load_count
            FROM agents a
            WHERE a.status = 'online' AND a.is_active = 1";
    $params = [];
    if ($brandId) {
        $sql .= ' AND (a.brand_id IS NULL OR a.brand_id = ?)';
        $params[] = (int) $brandId;
    }
    if ($accountId > 0) {
        $sql .= ' AND a.account_id = ?';
        $params[] = $accountId;
    }
    $sql .= ' ORDER BY load_count ASC, a.id ASC LIMIT 1';
    $stmt = $params ? $db->prepare($sql) : $db->query($sql);
    if ($params) {
        $stmt->execute($params);
    }
    $agent = $stmt->fetch();
    return $agent ? (int) $agent['id'] : null;
}
