<?php
/** Split from functions.php part 14 */
function lc_history_heatmap(?int $brandId, int $days = 7, ?int $accountId = null, ?int $agentId = null): array
{
    $days = max(1, min(30, $days));
    $end = new DateTimeImmutable('today');
    $start = $end->modify('-' . ($days - 1) . ' days');
    $hours = range(0, 23);
    $slots = [0, 3, 6, 9, 12, 15, 18, 21];

    $dayList = [];
    for ($i = 0; $i < $days; $i++) {
        $dayList[] = $start->modify("+{$i} days")->format('Y-m-d');
    }

    $params = [
        $start->format('Y-m-d') . ' 00:00:00',
        $end->format('Y-m-d') . ' 23:59:59',
    ];
    $brandFilter = '';
    if ($brandId !== null) {
        $brandFilter = ' AND c.brand_id = ?';
        $params[] = $brandId;
    } elseif ($accountId !== null && $accountId > 0) {
        $brandFilter = ' AND c.brand_id IN (SELECT id FROM brands WHERE account_id = ?)';
        $params[] = $accountId;
    }
    $agentFilter = '';
    if ($agentId !== null && $agentId > 0) {
        $agentFilter = ' AND c.agent_id = ?';
        $params[] = $agentId;
    }

    $stmt = lc_db()->prepare("
        SELECT DATE(c.started_at) AS day,
               HOUR(c.started_at) AS hour,
               COUNT(*) AS cnt
        FROM conversations c
        WHERE c.started_at >= ? AND c.started_at <= ? {$brandFilter}{$agentFilter}
        GROUP BY DATE(c.started_at), HOUR(c.started_at)
    ");
    $stmt->execute($params);

    $matrix = [];
    $max = 0;
    foreach ($dayList as $day) {
        $matrix[$day] = [];
        foreach ($hours as $hour) {
            $matrix[$day][$hour] = 0;
        }
    }
    foreach ($stmt->fetchAll() as $row) {
        $day = (string) ($row['day'] ?? '');
        $hour = (int) ($row['hour'] ?? 0);
        $cnt = (int) ($row['cnt'] ?? 0);
        if (!isset($matrix[$day]) || $hour < 0 || $hour > 23) {
            continue;
        }
        $matrix[$day][$hour] = $cnt;
        if ($cnt > $max) {
            $max = $cnt;
        }
    }

    return [
        'hours' => $hours,
        'slots' => $slots,
        'days' => $dayList,
        'matrix' => $matrix,
        'max' => max(1, $max),
    ];
}

function lc_dashboard_activity_total(?int $brandId, int $days = 7, ?int $accountId = null, ?int $agentId = null, int $endOffsetDays = 0): int
{
    lc_ensure_brands_schema();
    $days = max(2, min(14, $days));
    $endOffsetDays = max(0, min(60, $endOffsetDays));
    $end = (new DateTimeImmutable('today', new DateTimeZone('UTC')))->modify('-' . $endOffsetDays . ' days');
    $start = $end->modify('-' . ($days - 1) . ' days');

    $params = [
        $start->format('Y-m-d') . ' 00:00:00',
        $end->format('Y-m-d') . ' 23:59:59',
    ];
    $brandFilter = '';
    if ($brandId !== null) {
        $brandFilter = ' AND c.brand_id = ?';
        $params[] = $brandId;
    } elseif ($accountId !== null && $accountId > 0) {
        $brandFilter = ' AND c.brand_id IN (SELECT id FROM brands WHERE account_id = ?)';
        $params[] = $accountId;
    }
    $agentFilter = '';
    if ($agentId !== null && $agentId > 0) {
        $agentFilter = ' AND c.agent_id = ?';
        $params[] = $agentId;
    }

    $stmt = lc_db()->prepare("
        SELECT COUNT(*)
        FROM conversations c
        WHERE c.started_at >= ? AND c.started_at <= ? {$brandFilter}{$agentFilter}
    ");
    $stmt->execute($params);

    return (int) $stmt->fetchColumn();
}

function lc_dashboard_scope_counts(?int $brandId, ?int $accountId, ?int $agentId, int $viewerAgentId): array
{
    return [
        'waiting' => lc_waiting_count($brandId, $accountId),
        'active' => lc_active_count($brandId, $accountId, $agentId),
        'closed_today' => lc_closed_today_count($brandId, $accountId, $agentId),
        'started_today' => lc_dashboard_started_today($brandId, $accountId, $agentId),
        'unread' => lc_unread_count_for_agent($viewerAgentId),
    ];
}

function lc_dashboard_online_agents(?int $brandId, int $limit = 8, ?int $accountId = null): array
{
    lc_ensure_brands_schema();
    if ($brandId !== null) {
        $sql = "SELECT name, status, avatar FROM agents WHERE is_active = 1 AND (brand_id IS NULL OR brand_id = ?)";
        $params = [$brandId];
        if ($accountId !== null && $accountId > 0) {
            $sql .= ' AND account_id = ?';
            $params[] = $accountId;
        }
        $sql .= " ORDER BY FIELD(status, 'online', 'away', 'offline'), name ASC LIMIT ?";
        $stmt = lc_db()->prepare($sql);
        $i = 1;
        foreach ($params as $p) {
            $stmt->bindValue($i++, (int) $p, PDO::PARAM_INT);
        }
        $stmt->bindValue($i, $limit, PDO::PARAM_INT);
        $stmt->execute();
    } elseif ($accountId !== null && $accountId > 0) {
        $stmt = lc_db()->prepare("
            SELECT name, status, avatar FROM agents
            WHERE is_active = 1 AND account_id = ?
            ORDER BY FIELD(status, 'online', 'away', 'offline'), name ASC
            LIMIT ?
        ");
        $stmt->bindValue(1, $accountId, PDO::PARAM_INT);
        $stmt->bindValue(2, $limit, PDO::PARAM_INT);
        $stmt->execute();
    } else {
        $stmt = lc_db()->prepare("
            SELECT name, status, avatar FROM agents
            WHERE is_active = 1
            ORDER BY FIELD(status, 'online', 'away', 'offline'), name ASC
            LIMIT ?
        ");
        $stmt->bindValue(1, $limit, PDO::PARAM_INT);
        $stmt->execute();
    }

    return $stmt->fetchAll();
}

function lc_dashboard_started_today(?int $brandId, ?int $accountId = null, ?int $agentId = null): int
{
    lc_ensure_brands_schema();
    $params = [];
    $sql = 'SELECT COUNT(*)
        FROM conversations c
        WHERE DATE(c.started_at) = CURDATE()';
    if ($brandId !== null) {
        $sql .= ' AND c.brand_id = ?';
        $params[] = $brandId;
    } elseif ($accountId !== null && $accountId > 0) {
        $sql .= ' AND c.brand_id IN (SELECT id FROM brands WHERE account_id = ?)';
        $params[] = $accountId;
    }
    if ($agentId !== null && $agentId > 0) {
        $sql .= ' AND c.agent_id = ?';
        $params[] = $agentId;
    }
    $stmt = lc_db()->prepare($sql);
    $stmt->execute($params);
    return (int) $stmt->fetchColumn();
}
