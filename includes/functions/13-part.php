<?php
/** Split from functions.php part 13 */
function lc_dashboard_visitor_identity_sql(string $visitorAlias = 'v', string $conversationAlias = 'c'): string
{
    $v = $visitorAlias;
    $c = $conversationAlias;

    return "CASE
        WHEN {$v}.ip_address IS NOT NULL
         AND TRIM({$v}.ip_address) <> ''
         AND {$v}.ip_address NOT IN ('0.0.0.0', '127.0.0.1', '::1')
        THEN CONCAT('ip:', {$v}.ip_address, ':', DATE({$c}.started_at))
        ELSE CONCAT('vid:', {$c}.visitor_id, ':', DATE({$c}.started_at))
    END";
}

function lc_dashboard_activity_chart(?int $brandId, int $days = 7, ?int $accountId = null, ?int $agentId = null, int $endOffsetDays = 0): array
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
        SELECT DATE(c.started_at) AS day, COUNT(*) AS cnt
        FROM conversations c
        WHERE c.started_at >= ? AND c.started_at <= ? {$brandFilter}{$agentFilter}
        GROUP BY DATE(c.started_at)
    ");
    $stmt->execute($params);

    $rows = [];
    foreach ($stmt->fetchAll() as $row) {
        $rows[$row['day']] = (int) $row['cnt'];
    }

    $chart = [];
    for ($i = 0; $i < $days; $i++) {
        $d = $start->modify("+{$i} days");
        $key = $d->format('Y-m-d');
        $chart[] = [
            'label' => $d->format('D'),
            'full_label' => $d->format('M j'),
            'count' => $rows[$key] ?? 0,
            'iso' => $key,
        ];
    }

    return $chart;
}

function lc_history_activity_chart_overall(?int $brandId, ?int $accountId = null, ?int $agentId = null): array
{
    lc_ensure_brands_schema();
    $brandFilter = '';
    $params = [];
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
        SELECT DATE_FORMAT(c.started_at, '%Y-%m-01') AS month_start, COUNT(*) AS cnt
        FROM conversations c
        WHERE c.started_at IS NOT NULL {$brandFilter}{$agentFilter}
        GROUP BY DATE_FORMAT(c.started_at, '%Y-%m-01')
        ORDER BY month_start ASC
    ");
    $stmt->execute($params);
    $rows = [];
    foreach ($stmt->fetchAll() as $row) {
        $rows[(string) $row['month_start']] = (int) $row['cnt'];
    }

    $end = new DateTimeImmutable('first day of this month');
    $startKey = $rows ? (string) array_key_first($rows) : $end->format('Y-m-01');
    $start = DateTimeImmutable::createFromFormat('Y-m-d', $startKey) ?: $end;
    $start = $start->modify('first day of this month');

    $chart = [];
    $cursor = $start;
    $guard = 0;
    while ($cursor <= $end && $guard < 120) {
        $key = $cursor->format('Y-m-01');
        $chart[] = [
            'label' => $cursor->format('M y'),
            'full_label' => $cursor->format('F Y'),
            'header' => $cursor->format("M 'y"),
            'count' => $rows[$key] ?? 0,
            'iso' => $key,
        ];
        $cursor = $cursor->modify('+1 month');
        $guard++;
    }

    return $chart;
}

function lc_history_activity_chart(?int $brandId, int $days = 7, ?int $accountId = null, ?int $agentId = null): array
{
    lc_ensure_brands_schema();
    if ($days === 0) {
        return lc_history_activity_chart_overall($brandId, $accountId, $agentId);
    }
    $days = max(1, min(30, $days));
    $end = new DateTimeImmutable('today');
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
        SELECT DATE(c.started_at) AS day, COUNT(*) AS cnt
        FROM conversations c
        WHERE c.started_at >= ? AND c.started_at <= ? {$brandFilter}{$agentFilter}
        GROUP BY DATE(c.started_at)
    ");
    $stmt->execute($params);
    $rows = [];
    foreach ($stmt->fetchAll() as $row) {
        $rows[(string) $row['day']] = (int) $row['cnt'];
    }

    $chart = [];
    for ($i = 0; $i < $days; $i++) {
        $d = $start->modify("+{$i} days");
        $key = $d->format('Y-m-d');
        $chart[] = [
            'label' => $d->format('j M'),
            'full_label' => $d->format('j M Y'),
            'header' => $d->format("j M 'y"),
            'count' => $rows[$key] ?? 0,
            'iso' => $key,
        ];
    }

    return $chart;
}
