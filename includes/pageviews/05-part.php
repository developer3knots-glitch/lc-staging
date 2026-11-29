<?php
/** Split from pageviews.php part 5 */
function lc_visitor_returned_by_message(int $visitorId, int $brandId = 0, int $clientTs = 0): ?array
{
    if ($visitorId < 1) {
        return null;
    }
    lc_ensure_visitor_presence_schema();
    $stored = 0;
    try {
        $stmt = lc_db()->prepare('SELECT presence_ts FROM visitors WHERE id = ? LIMIT 1');
        $stmt->execute([$visitorId]);
        $stored = lc_normalize_presence_ts((int) ($stmt->fetchColumn() ?: 0));
    } catch (Throwable $e) {
        $stored = 0;
    }
    $clientTs = lc_normalize_presence_ts($clientTs);
    if ($clientTs < 1) {
        $clientTs = lc_presence_now_ms();
    }
    $presenceTs = $clientTs;
    if ($stored > 0 && $presenceTs <= $stored) {
        $presenceTs = $stored + 1;
    }

    lc_mark_visitor_on_site($visitorId);
    lc_set_visitor_engagement_flags($visitorId, true, true, $presenceTs, true);
    lc_note_visitor_presence_ts($visitorId, $presenceTs);

    $presence = lc_visitor_engagement_status([
        'left_site_at' => null,
        'widget_open' => 1,
        'page_visible' => 1,
        'window_focused' => 1,
        'last_seen' => gmdate('Y-m-d H:i:s'),
        'presence_ts' => $presenceTs,
    ]);
    $presence['left_site'] = false;
    $presence['presence_ts'] = $presenceTs;
    if ((string) ($presence['status'] ?? '') === 'left') {
        $presence['status'] = 'active';
        $presence['label'] = 'Active';
    }
    if (function_exists('lc_realtime_publish_visitor_presence')) {
        lc_realtime_publish_visitor_presence($visitorId, $presence, $brandId > 0 ? $brandId : null);
    }
    return $presence;
}

function lc_browsing_visitors_count(?int $brandId = null, ?int $accountId = null, int $onlineSec = 120): int
{
    return lc_on_site_visitors_count($brandId, $accountId, $onlineSec, false);
}

function lc_customers_online_count(?int $brandId = null, ?int $accountId = null, int $onlineSec = 120): int
{
    return lc_on_site_visitors_count($brandId, $accountId, $onlineSec, true);
}

function lc_on_site_visitors_count(?int $brandId = null, ?int $accountId = null, int $onlineSec = 120, bool $includeOpenChats = true): int
{
    lc_ensure_brands_schema();
    lc_ensure_page_views_schema();
    $onlineSec = max(5, min(300, $onlineSec));
    $db = lc_db();

    $brandSql = '1=1';
    $params = [];
    if ($brandId !== null && $brandId > 0) {
        $brandSql = 'brand_id = ?';
        $params[] = $brandId;
    } elseif ($accountId !== null && $accountId > 0) {
        $brandSql = 'brand_id IN (SELECT id FROM brands WHERE account_id = ?)';
        $params[] = $accountId;
    } else {
        return 0;
    }

    $excludeOpen = '';
    if (!$includeOpenChats) {
        $excludeOpen = "
          AND NOT EXISTS (
            SELECT 1 FROM conversations c
            WHERE c.visitor_id = v.id
              AND c.{$brandSql}
              AND c.status IN ('waiting', 'active')
              AND DATE(c.started_at) = CURDATE()
          )
        ";
    }

    // Open chats: also count if last_seen is a bit older (poll/WS gaps) but not left.
    $presenceSql = "v.last_seen >= DATE_SUB(UTC_TIMESTAMP(), INTERVAL {$onlineSec} SECOND)";
    if ($includeOpenChats) {
        $presenceSql = "(
            v.last_seen >= DATE_SUB(UTC_TIMESTAMP(), INTERVAL {$onlineSec} SECOND)
            OR EXISTS (
                SELECT 1 FROM conversations co
                WHERE co.visitor_id = v.id
                  AND co.{$brandSql}
                  AND co.status IN ('waiting', 'active')
                  AND DATE(co.started_at) = CURDATE()
                  AND v.last_seen >= DATE_SUB(UTC_TIMESTAMP(), INTERVAL 180 SECOND)
            )
        )";
    }

    $sql = "
        SELECT COUNT(*) FROM visitors v
        WHERE v.left_site_at IS NULL
          AND {$presenceSql}
          AND (
            EXISTS (
                SELECT 1 FROM visitor_page_views pv
                WHERE pv.visitor_id = v.id AND pv.{$brandSql}
            )
            OR EXISTS (
                SELECT 1 FROM conversations cx
                WHERE cx.visitor_id = v.id AND cx.{$brandSql}
            )
          )
          {$excludeOpen}
    ";

    $exec = $params;
    if ($includeOpenChats) {
        // brandSql in: presence OR, EXISTS pv, EXISTS cx
        $exec = array_merge($params, $params, $params);
    } else {
        // brandSql in: EXISTS pv, EXISTS cx, NOT EXISTS open
        $exec = array_merge($params, $params, $params);
    }

    try {
        $stmt = $db->prepare($sql);
        $stmt->execute($exec);
        return (int) $stmt->fetchColumn();
    } catch (Throwable $e) {
        return 0;
    }
}

function lc_record_visitor_page_view(int $visitorId, int $brandId, string $pageUrl, ?string $title, ?string $referrer): void
{
    lc_ensure_page_views_schema();
    $pageUrl = mb_substr($pageUrl, 0, 500);

    $db = lc_db();
    $dup = $db->prepare('
        SELECT id FROM visitor_page_views
        WHERE visitor_id = ? AND brand_id = ? AND page_url = ?
          AND visited_at >= DATE_SUB(NOW(), INTERVAL 3 SECOND)
        LIMIT 1
    ');
    $dup->execute([$visitorId, $brandId, $pageUrl]);
    if ($dup->fetch()) {
        return;
    }

    $ins = $db->prepare('
        INSERT INTO visitor_page_views (visitor_id, brand_id, page_url, page_title, referrer, visited_at)
        VALUES (?, ?, ?, ?, ?, NOW())
    ');
    $ins->execute([
        $visitorId,
        $brandId,
        $pageUrl,
        $title !== null && $title !== '' ? mb_substr($title, 0, 255) : null,
        $referrer !== null && $referrer !== '' ? mb_substr($referrer, 0, 500) : null,
    ]);
}
