    $listStmt = $db->prepare("
        SELECT
            pv.id,
            v.id AS visitor_id,
            v.ip_address AS ip,
            NULLIF(TRIM(v.name), '') AS visitor_name,
            NULLIF(TRIM(v.country), '') AS country,
            pv.page_url,
            pv.page_title,
            pv.referrer,
            pv.visited_at,
            pv.duration_seconds,
            v.visit_started_at,
            v.left_site_at,
            v.last_seen,
            (
                SELECT COUNT(*)
                FROM visitor_page_views c
                INNER JOIN visitors cv ON cv.id = c.visitor_id
                WHERE cv.ip_address = v.ip_address
                  AND c.{$brandSql}
                  AND c.id <= pv.id
            ) AS click_no
        FROM visitor_page_views pv
        INNER JOIN visitors v ON v.id = pv.visitor_id
        WHERE {$scopedWhere}
        ORDER BY pv.id DESC
        LIMIT 200
    ");
    $listStmt->execute(array_merge($brandParams, $scopeParams));

    $visitors = [];
    $gclidView = $view === 'gclid' || $view === 'gclid_chat';
    if ($view === 'gclid') {
        $visitors = $gclidPack['rows'] ?? [];
    } elseif ($view === 'gclid_chat') {
        $visitors = $gclidPack['chatted_rows'] ?? [];
    }
    foreach ($gclidView ? [] : $listStmt->fetchAll() as $row) {
        $url = (string) ($row['page_url'] ?? '');
        $referrer = (string) ($row['referrer'] ?? '');
        $gclid = function_exists('lc_extract_gclid') ? lc_extract_gclid($url) : '';
        if ($gclid === '' && function_exists('lc_extract_gclid')) {
            $gclid = lc_extract_gclid($referrer);
        }
        $name = trim((string) ($row['visitor_name'] ?? ''));
        if ($name === '') {
            $name = 'Visitor';
        }
        $duration = lc_visitors_row_duration($row);
        $visitors[] = [
            'id' => (int) $row['id'],
            'visitor_id' => (int) ($row['visitor_id'] ?? 0),
            'ip' => (string) $row['ip'],
            'name' => $name,
            'initials' => function_exists('lc_avatar_initials') ? lc_avatar_initials($name) : 'V',
            'country' => (string) ($row['country'] ?? ''),
            'clicks' => (int) $row['click_no'],
            'page_url' => $url,
            'page_path' => $pagePath($url),
            'page_title' => (string) ($row['page_title'] ?? ''),
            'gclid' => $gclid,
            'visited_at' => !empty($row['visited_at']) ? lc_to_iso8601($row['visited_at']) : null,
            'arrived_at' => $duration['arrived_at'] ?? null,
            'left_at' => $duration['left_at'] ?? null,
            'duration_seconds' => $duration['seconds'],
            'duration_label' => $duration['label'],
            'duration_live' => $duration['live'],
        ];
    }

    $baseWhere = "pv.{$brandSql} AND v.ip_address IS NOT NULL AND TRIM(v.ip_address) <> ''";
    $accountTodayStart = $todayLocal->setTime(0, 0, 0);
    $accountTodayEnd = $accountTodayStart->modify('+1 day');
    $todayWhere = "{$baseWhere} AND pv.visited_at >= ? AND pv.visited_at < ? {$searchSql}";
    $todayParams = array_merge($brandParams, [
        $accountTodayStart->setTimezone(new DateTimeZone('UTC'))->format('Y-m-d H:i:s'),
        $accountTodayEnd->setTimezone(new DateTimeZone('UTC'))->format('Y-m-d H:i:s'),
    ], $searchParams);
    $todayStmt = $db->prepare("
        SELECT COUNT(*) FROM visitor_page_views pv
        INNER JOIN visitors v ON v.id = pv.visitor_id
        WHERE {$todayWhere}
    ");
    $todayStmt->execute($todayParams);
    $todayClicks = (int) $todayStmt->fetchColumn();

    $tzOffset = $todayLocal->format('P');
    $sameDay = $rangeStart !== null && $fromDay === $toDay;
    $bucketSql = $sameDay
        ? "HOUR(CONVERT_TZ(pv.visited_at, '+00:00', " . $db->quote($tzOffset) . '))'
        : "DATE(CONVERT_TZ(pv.visited_at, '+00:00', " . $db->quote($tzOffset) . '))';
    $seriesStmt = $db->prepare("
        SELECT {$bucketSql} AS bucket, COUNT(*) AS clicks
        FROM visitor_page_views pv
        INNER JOIN visitors v ON v.id = pv.visitor_id
        WHERE {$scopedWhere}
        GROUP BY {$bucketSql}
        ORDER BY bucket ASC
    ");
    $seriesStmt->execute($scopeParams);
    $bucketMap = [];
    foreach ($seriesStmt->fetchAll() as $bucketRow) {
        $bucketMap[(string) $bucketRow['bucket']] = (int) $bucketRow['clicks'];
    }

    $series = [];
    if ($rangeStart !== null && $sameDay) {
        $hourNow = (int) $todayLocal->format('G');
        $lastHour = $fromDay === $todayLocal->format('Y-m-d') ? $hourNow : 23;
        for ($hour = 0; $hour <= $lastHour; $hour++) {
            $series[] = [
                'label' => $hour . ':00',
                'tick' => (string) $hour,
                'clicks' => $bucketMap[(string) $hour] ?? 0,
            ];
        }
    } elseif ($rangeStart !== null) {
        $span = (int) $rangeStart->diff($rangeEnd)->days;
        $cursor = $span > 120 ? $rangeEnd->modify('-120 days') : $rangeStart;
        $step = $span > 18 ? (int) ceil($span / 12) : 1;
        $index = 0;
        while ($cursor < $rangeEnd) {
            $key = $cursor->format('Y-m-d');
            $series[] = [
                'label' => $cursor->format('D j M'),
                'tick' => ($index % $step) === 0 ? $cursor->format('j M') : '',
                'clicks' => $bucketMap[$key] ?? 0,
            ];
            $cursor = $cursor->modify('+1 day');
            $index++;
        }
    } else {
        for ($i = 13; $i >= 0; $i--) {
            $day = $todayLocal->modify('-' . $i . ' days');
            $key = $day->format('Y-m-d');
            $series[] = [
                'label' => $day->format('D j M'),
                'tick' => $day->format('j'),
                'clicks' => $bucketMap[$key] ?? 0,
            ];
        }
    }

    $pageStmt = $db->prepare("
        SELECT pv.page_url, MAX(pv.page_title) AS page_title, COUNT(*) AS clicks
        FROM visitor_page_views pv
        INNER JOIN visitors v ON v.id = pv.visitor_id
        WHERE {$scopedWhere}
        GROUP BY pv.page_url
        ORDER BY clicks DESC
        LIMIT 6
    ");
    $pageStmt->execute($scopeParams);
    $pages = [];
    foreach ($pageStmt->fetchAll() as $pageRow) {
        $url = (string) ($pageRow['page_url'] ?? '');
        $pages[] = [
            'label' => trim((string) ($pageRow['page_title'] ?? '')) !== '' ? (string) $pageRow['page_title'] : $pagePath($url),
            'path' => $pagePath($url),
            'clicks' => (int) $pageRow['clicks'],
        ];
    }
