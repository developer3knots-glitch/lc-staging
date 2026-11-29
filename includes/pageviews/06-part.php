<?php
/** Split from pageviews.php part 6 */
function lc_update_last_page_view_duration(int $visitorId, int $brandId, string $pageUrl, int $durationSeconds): void
{
    lc_ensure_page_views_schema();
    $pageUrl = mb_substr($pageUrl, 0, 500);
    $durationSeconds = min(max($durationSeconds, 0), 86400);

    $db = lc_db();
    $stmt = $db->prepare('
        SELECT id, visited_at FROM visitor_page_views
        WHERE visitor_id = ? AND brand_id = ? AND page_url = ?
        ORDER BY id DESC LIMIT 1
    ');
    $stmt->execute([$visitorId, $brandId, $pageUrl]);
    $row = $stmt->fetch();
    if (!$row) {
        return;
    }
    $visitedTs = strtotime(trim((string) ($row['visited_at'] ?? '')) . ' UTC');
    if ($visitedTs === false || $visitedTs < (time() - ($durationSeconds + 180))) {
        return;
    }

    $upd = $db->prepare('
        UPDATE visitor_page_views
        SET duration_seconds = GREATEST(IFNULL(duration_seconds, 0), ?)
        WHERE id = ?
    ');
    $upd->execute([$durationSeconds, (int) $row['id']]);
}

function lc_get_visitor_page_journey(int $visitorId, int $brandId, int $limit = 50, int $sinceId = 0): array
{
    lc_ensure_page_views_schema();
    $limit = min(max($limit, 1), 100);

    $sql = '
        SELECT id, page_url, page_title, referrer, duration_seconds, visited_at
        FROM visitor_page_views
        WHERE visitor_id = ? AND brand_id = ?
    ';
    $params = [$visitorId, $brandId];
    if ($sinceId > 0) {
        $sql .= ' AND id > ?';
        $params[] = $sinceId;
    }
    $sql .= ' ORDER BY id ASC LIMIT ' . $limit;

    $stmt = lc_db()->prepare($sql);
    $stmt->execute($params);
    $rows = $stmt->fetchAll();

    $out = [];
    foreach ($rows as $row) {
        $url = (string) $row['page_url'];
        $path = $url;
        $parsed = parse_url($url);
        if (!empty($parsed['path'])) {
            $path = $parsed['path'];
            if (!empty($parsed['query'])) {
                $path .= '?' . $parsed['query'];
            }
        }

        $out[] = [
            'id' => (int) $row['id'],
            'page_url' => $url,
            'page_path' => $path,
            'page_title' => $row['page_title'] ?: $path,
            'referrer' => $row['referrer'],
            'duration_seconds' => $row['duration_seconds'] !== null ? (int) $row['duration_seconds'] : null,
            'duration_label' => lc_format_duration_label($row['duration_seconds']),
            'visited_at' => lc_to_iso8601($row['visited_at']),
        ];
    }

    return $out;
}

function lc_utc_ts_to_iso(int $ts): ?string
{
    if ($ts < 1) {
        return null;
    }
    $raw = gmdate('Y-m-d H:i:s', $ts);
    if (function_exists('lc_to_iso8601')) {
        return lc_to_iso8601($raw);
    }
    return $raw;
}

function lc_visitors_row_duration(array $row): array
{
    $none = ['seconds' => null, 'label' => '', 'live' => false, 'arrived_at' => null, 'left_at' => null];
    $visitedRaw = trim((string) ($row['visited_at'] ?? ''));
    $visitedTs = $visitedRaw !== '' ? strtotime($visitedRaw . ' UTC') : false;
    $startedRaw = trim((string) ($row['visit_started_at'] ?? ''));
    $startedTs = $startedRaw !== '' ? strtotime($startedRaw . ' UTC') : false;
    $leftRaw = trim((string) ($row['left_site_at'] ?? ''));
    $leftTs = $leftRaw !== '' ? strtotime($leftRaw . ' UTC') : false;
    $seenRaw = trim((string) ($row['last_seen'] ?? ''));
    $seenTs = $seenRaw !== '' ? strtotime($seenRaw . ' UTC') : false;
    $pageDur = (isset($row['duration_seconds']) && $row['duration_seconds'] !== null && $row['duration_seconds'] !== '')
        ? (int) $row['duration_seconds']
        : null;

    $now = time();
    $inCurrent = $startedTs !== false && $visitedTs !== false && $visitedTs >= ($startedTs - 5);
    if ($inCurrent) {
        $leftAfterStart = $leftTs !== false && $leftTs >= $startedTs;
        $live = false;
        if ($leftAfterStart) {
            $endTs = $leftTs;
        } else {
            $stale = $seenTs !== false && ($now - $seenTs) >= 20;
            $endTs = $stale ? $seenTs : $now;
            $live = !$stale;
        }
        $seconds = max(0, $endTs - $startedTs);
        return [
            'seconds' => $seconds,
            'label' => lc_format_duration_label($seconds) ?: '0s',
            'live' => $live,
            'arrived_at' => lc_utc_ts_to_iso((int) $startedTs),
            'left_at' => $live ? null : lc_utc_ts_to_iso((int) $endTs),
        ];
    }

    $arrivedAt = $visitedTs !== false ? lc_utc_ts_to_iso((int) $visitedTs) : null;
    if ($pageDur === null) {
        $none['arrived_at'] = $arrivedAt;
        return $none;
    }
    $pageDur = max(0, $pageDur);
    return [
        'seconds' => $pageDur,
        'label' => lc_format_duration_label($pageDur) ?: '0s',
        'live' => false,
        'arrived_at' => $arrivedAt,
        'left_at' => $visitedTs !== false ? lc_utc_ts_to_iso((int) $visitedTs + $pageDur) : null,
    ];
}
