    $pageBrandByVisitor = [];
    $needBrand = [];
    foreach ($rows as $row) {
        if ((int) ($row['conversation_brand_id'] ?? 0) > 0) {
            continue;
        }
        $vid = (int) ($row['visitor_id'] ?? 0);
        if ($vid > 0) {
            $needBrand[$vid] = true;
        }
    }
    if ($needBrand) {
        try {
            $ids = array_keys($needBrand);
            $marks = implode(',', array_fill(0, count($ids), '?'));
            $brandLookup = $db->prepare("
                SELECT pv.visitor_id, pv.brand_id, b2.brand_key
                FROM visitor_page_views pv
                INNER JOIN (
                    SELECT visitor_id, MAX(id) AS max_id
                    FROM visitor_page_views
                    WHERE visitor_id IN ({$marks}) AND {$brandSql}
                    GROUP BY visitor_id
                ) latest ON latest.max_id = pv.id
                INNER JOIN brands b2 ON b2.id = pv.brand_id
            ");
            $brandLookup->execute(array_merge($ids, $brandParams));
            foreach ($brandLookup->fetchAll(PDO::FETCH_ASSOC) as $hit) {
                $pageBrandByVisitor[(int) $hit['visitor_id']] = [
                    'id' => (int) ($hit['brand_id'] ?? 0),
                    'key' => (string) ($hit['brand_key'] ?? ''),
                ];
            }
        } catch (Throwable $e) {
            $pageBrandByVisitor = [];
        }
    }
    if (function_exists('lc_traffic_collapse_browser_twins')) {
        $rows = lc_traffic_collapse_browser_twins($rows, $pageBrandByVisitor);
    }

    $blockedSet = [];
    $blockIps = [];
    foreach ($rows as $row) {
        foreach ([
            $row['visitor_ip'] ?? '',
            $row['visitor_ipv4'] ?? '',
            $row['conversation_client_ip'] ?? '',
        ] as $candidateIp) {
            $candidateIp = trim((string) $candidateIp);
            if ($candidateIp !== '' && filter_var($candidateIp, FILTER_VALIDATE_IP)) {
                $blockIps[$candidateIp] = true;
            }
        }
    }
    if ($blockIps && function_exists('lc_ensure_blocking_schema')) {
        lc_ensure_blocking_schema();
        try {
            $ips = array_keys($blockIps);
            $marks = implode(',', array_fill(0, count($ips), '?'));
            if ($accountId > 0) {
                $blockStmt = $db->prepare("SELECT ip_address FROM blocked_ips WHERE ip_address IN ({$marks}) AND (account_id = ? OR account_id IS NULL)");
                $blockStmt->execute(array_merge($ips, [$accountId]));
            } else {
                $blockStmt = $db->prepare("SELECT ip_address FROM blocked_ips WHERE ip_address IN ({$marks})");
                $blockStmt->execute($ips);
            }
            foreach ($blockStmt->fetchAll(PDO::FETCH_COLUMN) as $blockedIp) {
                $blockedSet[trim((string) $blockedIp)] = true;
            }
        } catch (Throwable $e) {
            $blockedSet = [];
        }
    }

    $counts = [
        'all' => 0,
        'chatting' => 0,
        'queued' => 0,
        'browsing' => 0,
        'left' => 0,
    ];

    $trafficBrandId = static function (array $scan) use ($pageBrandByVisitor): int {
        $bid = (int) ($scan['conversation_brand_id'] ?? 0);
        if ($bid > 0) {
            return $bid;
        }
        $vid = (int) ($scan['visitor_id'] ?? 0);

        return (int) ($pageBrandByVisitor[$vid]['id'] ?? 0);
    };

    // Same public IP on two brands stays two chats. Mirror only inside one brand.
    $openByIpBrand = [];
    foreach ($rows as $scan) {
        $scanIp = trim((string) ($scan['visitor_ip'] ?? ''));
        $scanBrand = $trafficBrandId($scan);
        $scanStatus = (string) ($scan['conversation_status'] ?? '');
        $scanConvId = (int) ($scan['conversation_id'] ?? 0);
        if ($scanIp === '' || $scanBrand < 1 || $scanConvId < 1 || !in_array($scanStatus, ['waiting', 'active'], true)) {
            continue;
        }
        $scanKey = $scanIp . ':' . $scanBrand;
        $scanRank = $scanStatus === 'active' ? 2 : 1;
        $known = $openByIpBrand[$scanKey] ?? null;
        if ($known === null || $scanRank > $known['rank'] || ($scanRank === $known['rank'] && $scanConvId > $known['id'])) {
            $openByIpBrand[$scanKey] = [
                'id' => $scanConvId,
                'rank' => $scanRank,
                'conv_status' => $scanStatus,
                'agent_id' => (int) ($scan['agent_id'] ?? 0),
                'agent_name' => (string) ($scan['agent_name'] ?? ''),
            ];
        }
    }

    $visitBursts = [];
    if (function_exists('lc_traffic_current_visit_bursts')) {
        $longVisitIds = [];
        foreach ($rows as $row) {
            $vid = (int) ($row['visitor_id'] ?? 0);
            $startedRaw = trim((string) ($row['visit_started_at'] ?? ''));
            $startedTs = $startedRaw !== '' ? strtotime($startedRaw . ' UTC') : false;
            if ($vid > 0 && $startedTs !== false && (time() - $startedTs) > 1200) {
                $longVisitIds[] = $vid;
            }
        }
        $visitBursts = lc_traffic_current_visit_bursts($longVisitIds);
    }

    $greetingByBrand = [];
    if (function_exists('lc_ensure_brand_widget_columns')) {
        lc_ensure_brand_widget_columns();
    }
    try {
        if ($accountId > 0) {
            $greetStmt = $db->prepare('SELECT id, start_chat_greeting FROM brands WHERE account_id = ?');
            $greetStmt->execute([$accountId]);
        } else {
            $greetStmt = $db->query('SELECT id, start_chat_greeting FROM brands');
        }
        foreach ($greetStmt->fetchAll(PDO::FETCH_ASSOC) as $greetRow) {
            $greetingByBrand[(int) ($greetRow['id'] ?? 0)] = (int) ($greetRow['start_chat_greeting'] ?? 1) === 1;
        }
    } catch (Throwable $e) {
        $greetingByBrand = [];
    }
