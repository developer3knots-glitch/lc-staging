<?php
/** Load page rows + chat timestamps for gclid visits-without-chat. */

function lc_gclid_load_visit_context(
    string $brandSql,
    array $brandParams,
    string $dateSql,
    array $dateParams
): array {
    $empty = [
        'pages' => [],
        'byVisitor' => [],
        'chatAtVisitor' => [],
        'chatAtIp' => [],
        'chatInWindow' => null,
    ];
    if ($brandSql === '' || !function_exists('lc_db')) {
        return $empty;
    }

    $gclidSql = "(pv2.page_url REGEXP '(^|[?&#])gclid=' OR IFNULL(pv2.referrer, '') REGEXP '(^|[?&#])gclid=')";
    $dateSqlInner = str_replace('pv.visited_at', 'pv2.visited_at', $dateSql);
    $sql = '
        SELECT
            pv.id,
            pv.visitor_id,
            v.ip_address AS ip,
            NULLIF(TRIM(v.name), \'\') AS visitor_name,
            NULLIF(TRIM(v.email), \'\') AS visitor_email,
            NULLIF(TRIM(v.country), \'\') AS country,
            pv.page_url,
            pv.page_title,
            pv.referrer,
            pv.visited_at,
            pv.duration_seconds,
            v.left_site_at,
            v.last_seen
        FROM visitor_page_views pv
        INNER JOIN visitors v ON v.id = pv.visitor_id
        INNER JOIN (
            SELECT DISTINCT pv2.visitor_id
            FROM visitor_page_views pv2
            INNER JOIN visitors v2 ON v2.id = pv2.visitor_id
            WHERE pv2.' . $brandSql . '
              AND v2.ip_address IS NOT NULL AND TRIM(v2.ip_address) <> \'\'
              ' . $dateSqlInner . '
              AND ' . $gclidSql . '
        ) g ON g.visitor_id = pv.visitor_id
        WHERE pv.' . $brandSql . '
          AND v.ip_address IS NOT NULL AND TRIM(v.ip_address) <> \'\'
          ' . $dateSql . '
        ORDER BY pv.visitor_id ASC, pv.visited_at ASC, pv.id ASC
        LIMIT 8000
    ';

    try {
        $stmt = lc_db()->prepare($sql);
        $stmt->execute(array_merge($brandParams, $dateParams, $brandParams, $dateParams));
        $pages = $stmt->fetchAll(PDO::FETCH_ASSOC) ?: [];
    } catch (Throwable $e) {
        return $empty;
    }
    if (!$pages) {
        return $empty;
    }

    $byVisitor = [];
    foreach ($pages as $page) {
        $visitorId = (int) ($page['visitor_id'] ?? 0);
        if ($visitorId < 1) {
            continue;
        }
        $byVisitor[$visitorId][] = $page;
    }

    $chatAtVisitor = [];
    $chatAtIp = [];
    $visitorIds = array_keys($byVisitor);
    $ips = [];
    $pageMin = null;
    $pageMax = null;
    foreach ($pages as $page) {
        $ip = trim((string) ($page['ip'] ?? ''));
        if ($ip !== '' && !in_array($ip, ['127.0.0.1', '::1', '0.0.0.0'], true)) {
            $ips[$ip] = true;
        }
        $pageTs = strtotime(trim((string) ($page['visited_at'] ?? '')) . ' UTC');
        if ($pageTs === false) {
            continue;
        }
        if ($pageMin === null || $pageTs < $pageMin) {
            $pageMin = $pageTs;
        }
        if ($pageMax === null || $pageTs > $pageMax) {
            $pageMax = $pageTs;
        }
    }
    $ipList = array_keys($ips);
    if ($visitorIds && $pageMin !== null && $pageMax !== null) {
        $visitorMarks = implode(',', array_fill(0, count($visitorIds), '?'));
        $chatWhere = "c.visitor_id IN ({$visitorMarks})";
        $chatParams = $visitorIds;
        if ($ipList) {
            $ipMarks = implode(',', array_fill(0, count($ipList), '?'));
            $chatWhere .= " OR v.ip_address IN ({$ipMarks}) OR c.client_ip IN ({$ipMarks})";
            $chatParams = array_merge($chatParams, $ipList, $ipList);
        }
        $convBrand = 'c.' . $brandSql;
        $msgDateParams = [
            gmdate('Y-m-d H:i:s', $pageMin - 10800),
            gmdate('Y-m-d H:i:s', $pageMax + 10800),
        ];
        try {
            $chatStmt = lc_db()->prepare("
                SELECT c.visitor_id, v.ip_address, c.client_ip, m.created_at
                FROM conversations c
                INNER JOIN visitors v ON v.id = c.visitor_id
                INNER JOIN messages m ON m.conversation_id = c.id
                WHERE ({$chatWhere})
                  AND {$convBrand}
                  AND m.created_at >= ? AND m.created_at <= ?
                  AND (
                    m.sender_type IN ('visitor', 'agent')
                    OR (
                      m.sender_type = 'system'
                      AND (
                        m.message LIKE '%joined the chat%'
                        OR m.message LIKE '%contacted by an agent%'
                      )
                    )
                  )
            ");
            $chatStmt->execute(array_merge($chatParams, $brandParams, $msgDateParams));
            foreach ($chatStmt->fetchAll(PDO::FETCH_ASSOC) as $chat) {
                $ts = strtotime(trim((string) ($chat['created_at'] ?? '')) . ' UTC');
                if ($ts === false) {
                    continue;
                }
                $cid = (int) ($chat['visitor_id'] ?? 0);
                if ($cid > 0) {
                    $chatAtVisitor[$cid][] = $ts;
                }
                foreach ([(string) ($chat['ip_address'] ?? ''), (string) ($chat['client_ip'] ?? '')] as $chatIp) {
                    $chatIp = trim($chatIp);
                    if ($chatIp !== '' && !in_array($chatIp, ['127.0.0.1', '::1', '0.0.0.0'], true)) {
                        $chatAtIp[$chatIp][] = $ts;
                    }
                }
            }
        } catch (Throwable $e) {
            $chatAtVisitor = [];
            $chatAtIp = [];
        }
    }

    $sortTimes = static function (array &$lists): void {
        foreach ($lists as &$times) {
            $times = array_values(array_unique($times));
            sort($times);
        }
        unset($times);
    };
    $sortTimes($chatAtVisitor);
    $sortTimes($chatAtIp);

    $chatInWindow = static function (array $times, int $start, int $end): bool {
        if (!$times || $end < $start) {
            return false;
        }
        $lo = 0;
        $hi = count($times) - 1;
        while ($lo <= $hi) {
            $mid = intdiv($lo + $hi, 2);
            if ($times[$mid] < $start) {
                $lo = $mid + 1;
            } elseif ($times[$mid] > $end) {
                $hi = $mid - 1;
            } else {
                return true;
            }
        }
        return false;
    };

    return [
        'pages' => $pages,
        'byVisitor' => $byVisitor,
        'chatAtVisitor' => $chatAtVisitor,
        'chatAtIp' => $chatAtIp,
        'chatInWindow' => $chatInWindow,
    ];
}
