    $countryStmt = $db->prepare("
        SELECT COALESCE(NULLIF(TRIM(v.country), ''), 'Unknown') AS country, COUNT(*) AS clicks
        FROM visitor_page_views pv
        INNER JOIN visitors v ON v.id = pv.visitor_id
        WHERE {$scopedWhere}
        GROUP BY COALESCE(NULLIF(TRIM(v.country), ''), 'Unknown')
        ORDER BY clicks DESC
        LIMIT 5
    ");
    $countryStmt->execute($scopeParams);
    $countries = [];
    foreach ($countryStmt->fetchAll() as $countryRow) {
        $countries[] = [
            'label' => (string) $countryRow['country'],
            'clicks' => (int) $countryRow['clicks'],
        ];
    }

    $ips = (int) ($statsRow['ips'] ?? 0);
    $clicks = (int) ($statsRow['clicks'] ?? 0);
    lc_json([
        'success' => true,
        'stats' => [
            'ips' => $ips,
            'clicks' => $clicks,
            'today' => $todayClicks,
            'avg' => $ips > 0 ? round($clicks / $ips, 1) : 0,
            'gclid' => $gclidVisitors,
            'gclid_chat' => $gclidChatted,
        ],
        'report' => [
            'range' => $range,
            'from' => $fromDay,
            'to' => $toDay,
            'series' => $series,
            'pages' => $pages,
            'countries' => $countries,
        ],
        'visitors' => $visitors,
    ]);
} catch (Throwable $e) {
    lc_json(['success' => false, 'error' => 'Server error'], 500);
}
