<?php
/** Split from functions.php part 12 */
function lc_visitor_detail_stats(int $visitorId, int $brandId = 0): array
{
    $db = lc_db();
    $chatCount = 0;
    $ip = '';
    try {
        $ipStmt = $db->prepare('SELECT ip_address, ipv4_address FROM visitors WHERE id = ? LIMIT 1');
        $ipStmt->execute([$visitorId]);
        $ipRow = $ipStmt->fetch(PDO::FETCH_ASSOC) ?: [];
        foreach (['ip_address', 'ipv4_address'] as $ipKey) {
            $candidate = trim((string) ($ipRow[$ipKey] ?? ''));
            if ($candidate !== '' && filter_var($candidate, FILTER_VALIDATE_IP)) {
                $ip = $candidate;
                break;
            }
        }
    } catch (Throwable $e) {
        $ip = '';
    }

    if ($ip !== '') {
        $accountId = 0;
        if ($brandId > 0) {
            try {
                $accountStmt = $db->prepare('SELECT account_id FROM brands WHERE id = ? LIMIT 1');
                $accountStmt->execute([$brandId]);
                $accountId = (int) $accountStmt->fetchColumn();
            } catch (Throwable $e) {
                $accountId = 0;
            }
        }
        $chatSql = '
            SELECT COUNT(*)
            FROM conversations c
            JOIN visitors v ON v.id = c.visitor_id
            WHERE COALESCE(NULLIF(TRIM(c.client_ip), \'\'), v.ip_address) = ?
        ';
        $chatParams = [$ip];
        if ($accountId > 0) {
            $chatSql .= ' AND c.brand_id IN (SELECT id FROM brands WHERE account_id = ?)';
            $chatParams[] = $accountId;
        }
        $stmt = $db->prepare($chatSql);
        $stmt->execute($chatParams);
        $chatCount = (int) $stmt->fetchColumn();
    } else {
        $chatSql = 'SELECT COUNT(*) FROM conversations WHERE visitor_id = ?';
        $chatParams = [$visitorId];
        if ($brandId > 0) {
            $chatSql .= ' AND brand_id = ?';
            $chatParams[] = $brandId;
        }
        $stmt = $db->prepare($chatSql);
        $stmt->execute($chatParams);
        $chatCount = (int) $stmt->fetchColumn();
    }

    $pageCount = 0;
    $referrer = '';
    try {
        $pageSql = 'SELECT COUNT(*) FROM visitor_page_views WHERE visitor_id = ?';
        $pageParams = [$visitorId];
        if ($brandId > 0) {
            $pageSql .= ' AND brand_id = ?';
            $pageParams[] = $brandId;
        }
        $stmt = $db->prepare($pageSql);
        $stmt->execute($pageParams);
        $pageCount = (int) $stmt->fetchColumn();

        $refSql = 'SELECT referrer FROM visitor_page_views WHERE visitor_id = ? AND referrer IS NOT NULL AND referrer != \'\'';
        $refParams = [$visitorId];
        if ($brandId > 0) {
            $refSql .= ' AND brand_id = ?';
            $refParams[] = $brandId;
        }
        $refSql .= ' ORDER BY id ASC LIMIT 1';
        $stmt = $db->prepare($refSql);
        $stmt->execute($refParams);
        $referrer = trim((string) $stmt->fetchColumn());
    } catch (Throwable $e) {
    }

    return [
        'chat_count' => $chatCount,
        'page_count' => $pageCount,
        'referrer' => $referrer,
    ];
}

function lc_unread_count_for_agent(int $agentId): int
{
    $stmt = lc_db()->prepare("
        SELECT COUNT(*) FROM messages m
        JOIN conversations c ON c.id = m.conversation_id
        WHERE c.agent_id = ? AND c.status = 'active'
          AND m.sender_type = 'visitor' AND m.is_read = 0
    ");
    $stmt->execute([$agentId]);
    return (int) $stmt->fetchColumn();
}

function lc_waiting_count(?int $brandId = null, ?int $accountId = null): int
{
    return lc_dashboard_conversation_count_by_ip('waiting', $brandId, $accountId);
}

function lc_dashboard_conversation_count_by_ip(
    string $status,
    ?int $brandId = null,
    ?int $accountId = null,
    ?int $agentId = null,
    bool $closedTodayOnly = false
): int {
    lc_ensure_brands_schema();
    $status = strtolower(trim($status));
    if (!in_array($status, ['waiting', 'active', 'closed'], true)) {
        return 0;
    }

    $sql = 'SELECT COUNT(*)
        FROM conversations c
        WHERE c.status = ?';
    $params = [$status];

    if ($closedTodayOnly && $status === 'closed') {
        $sql .= ' AND DATE(c.closed_at) = CURDATE()';
    }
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

function lc_active_count(?int $brandId = null, ?int $accountId = null, ?int $agentId = null): int
{
    return lc_dashboard_conversation_count_by_ip('active', $brandId, $accountId, $agentId);
}

function lc_closed_today_count(?int $brandId = null, ?int $accountId = null, ?int $agentId = null): int
{
    return lc_dashboard_conversation_count_by_ip('closed', $brandId, $accountId, $agentId, true);
}

function lc_dashboard_chart_y_scale(int $maxValue): array
{
    $maxValue = max(1, $maxValue);
    $rawStep = $maxValue / 4;
    $mag = 10 ** (int) floor(log10(max($rawStep, 1)));
    $norm = $rawStep / $mag;
    if ($norm <= 1) {
        $step = 1 * $mag;
    } elseif ($norm <= 2) {
        $step = 2 * $mag;
    } elseif ($norm <= 5) {
        $step = 5 * $mag;
    } else {
        $step = 10 * $mag;
    }
    $step = max(1, (int) round($step));
    $top = (int) (ceil($maxValue / $step) * $step);
    if ($top < $maxValue) {
        $top += $step;
    }
    if ($top === $maxValue) {
        $top += $step;
    }

    $ticks = [];
    for ($v = $top; $v >= 0; $v -= $step) {
        $ticks[] = (int) $v;
    }
    if ($ticks === [] || end($ticks) !== 0) {
        $ticks[] = 0;
    }

    return ['top' => $top, 'ticks' => $ticks];
}
