<?php
require_once __DIR__ . '/../includes/auth.php';
require_once __DIR__ . '/../includes/pageviews.php';

$agent = lc_auth_agent();
if (!$agent) {
    lc_json(['success' => false, 'error' => 'Unauthorized'], 401);
}

lc_ensure_accounts_schema();
$agent = lc_ensure_agent_workspace($agent);
lc_ensure_brands_schema();
lc_ensure_page_views_schema();

$q = trim((string) ($_GET['q'] ?? ''));
$brandFilter = (int) ($_GET['brand'] ?? 0);
$ip = trim((string) ($_GET['ip'] ?? ''));
$range = strtolower(trim((string) ($_GET['range'] ?? '7d')));
if (!in_array($range, ['today', '7d', '30d', 'all'], true)) {
    $range = '7d';
}
$view = strtolower(trim((string) ($_GET['view'] ?? 'all')));
if (!in_array($view, ['gclid', 'gclid_chat'], true)) {
    $view = 'all';
}

try {
    $db = lc_db();
    $agentBrandId = lc_agent_brand_id($agent);
    $accountId = lc_agent_account_id($agent);

    $scopeBrandId = $agentBrandId;
    if ($scopeBrandId === null && $brandFilter > 0 && $accountId > 0) {
        $own = $db->prepare('SELECT id FROM brands WHERE id = ? AND account_id = ? LIMIT 1');
        $own->execute([$brandFilter, $accountId]);
        if ($own->fetch()) {
            $scopeBrandId = $brandFilter;
        }
    }

    $brandParams = [];
    if ($scopeBrandId !== null) {
        $brandSql = 'brand_id = ?';
        $brandParams[] = $scopeBrandId;
    } elseif ($accountId > 0) {
        $brandSql = 'brand_id IN (SELECT id FROM brands WHERE account_id = ?)';
        $brandParams[] = $accountId;
    } else {
        lc_json(['success' => true, 'stats' => ['ips' => 0, 'clicks' => 0], 'visitors' => [], 'clicks' => []]);
    }

    $pagePath = static function (string $pageUrl): string {
        if ($pageUrl === '') {
            return '';
        }
        $parsed = parse_url($pageUrl);
        if (!is_array($parsed) || empty($parsed['path'])) {
            return $pageUrl;
        }
        $path = (string) $parsed['path'];
        if (!empty($parsed['query'])) {
            $path .= '?' . $parsed['query'];
        }
        return $path;
    };

    if ($ip !== '') {
        if (!preg_match('/^[0-9a-fA-F:.]{3,45}$/', $ip)) {
            lc_json(['success' => false, 'error' => 'Invalid IP'], 400);
        }
        $stmt = $db->prepare("
            SELECT pv.id, pv.page_url, pv.page_title, pv.referrer, pv.visited_at, pv.duration_seconds,
                   NULLIF(TRIM(v.name), '') AS visitor_name
            FROM visitor_page_views pv
            INNER JOIN visitors v ON v.id = pv.visitor_id
            WHERE v.ip_address = ? AND pv.{$brandSql}
            ORDER BY pv.id DESC
            LIMIT 80
        ");
        $stmt->execute(array_merge([$ip], $brandParams));
        $clicks = [];
        foreach ($stmt->fetchAll() as $row) {
            $url = (string) ($row['page_url'] ?? '');
            $clicks[] = [
                'id' => (int) $row['id'],
                'page_url' => $url,
                'page_path' => $pagePath($url),
                'page_title' => (string) ($row['page_title'] ?? ''),
                'referrer' => (string) ($row['referrer'] ?? ''),
                'visited_at' => !empty($row['visited_at']) ? lc_to_iso8601($row['visited_at']) : null,
                'duration_seconds' => $row['duration_seconds'] !== null ? (int) $row['duration_seconds'] : null,
                'name' => (string) ($row['visitor_name'] ?? ''),
            ];
        }
        lc_json(['success' => true, 'ip' => $ip, 'clicks' => $clicks]);
    }

    $tzName = function_exists('lc_account_timezone') ? lc_account_timezone($accountId > 0 ? $accountId : null) : 'UTC';
    try {
        $tz = new DateTimeZone($tzName);
    } catch (Throwable $e) {
        $tz = new DateTimeZone('UTC');
    }
    $todayLocal = new DateTimeImmutable('now', $tz);
    $fromIn = trim((string) ($_GET['from'] ?? ''));
    $toIn = trim((string) ($_GET['to'] ?? ''));
    $fromDay = null;
    $toDay = null;
    if (preg_match('/^\d{4}-\d{2}-\d{2}$/', $fromIn) && preg_match('/^\d{4}-\d{2}-\d{2}$/', $toIn)) {
        $fromDay = $fromIn;
        $toDay = $toIn;
        if ($fromDay > $toDay) {
            $swap = $fromDay;
            $fromDay = $toDay;
            $toDay = $swap;
        }
        $range = 'custom';
    } elseif ($range === 'today') {
        $fromDay = $toDay = $todayLocal->format('Y-m-d');
    } elseif ($range === '30d') {
        $fromDay = $todayLocal->modify('-29 days')->format('Y-m-d');
        $toDay = $todayLocal->format('Y-m-d');
    } elseif ($range === '7d') {
        $fromDay = $todayLocal->modify('-6 days')->format('Y-m-d');
        $toDay = $todayLocal->format('Y-m-d');
    }

    $dateSql = '';
    $dateParams = [];
    $rangeStart = null;
    $rangeEnd = null;
    if ($fromDay !== null && $toDay !== null) {
        $rangeStart = new DateTimeImmutable($fromDay . ' 00:00:00', $tz);
        $rangeEnd = (new DateTimeImmutable($toDay . ' 00:00:00', $tz))->modify('+1 day');
        $dateSql = ' AND pv.visited_at >= ? AND pv.visited_at < ?';
        $dateParams = [
            $rangeStart->setTimezone(new DateTimeZone('UTC'))->format('Y-m-d H:i:s'),
            $rangeEnd->setTimezone(new DateTimeZone('UTC'))->format('Y-m-d H:i:s'),
        ];
    }

    $searchSql = '';
    $searchParams = [];
    if ($q !== '') {
        $searchSql = ' AND (v.ip_address LIKE ? OR v.name LIKE ? OR v.email LIKE ? OR pv.page_url LIKE ? OR pv.page_title LIKE ?)';
        $like = '%' . $q . '%';
        $searchParams = [$like, $like, $like, $like, $like];
    }
    $scopedWhere = "pv.{$brandSql} AND v.ip_address IS NOT NULL AND TRIM(v.ip_address) <> '' {$dateSql} {$searchSql}";
    $scopeParams = array_merge($brandParams, $dateParams, $searchParams);
    $gclidPack = function_exists('lc_gclid_visits_without_chat')
        ? lc_gclid_visits_without_chat($brandSql, $brandParams, $dateSql, $dateParams, $q, 500)
        : ['count' => 0, 'rows' => []];
    $gclidVisitors = (int) ($gclidPack['count'] ?? 0);
    $gclidChatted = (int) ($gclidPack['chatted_count'] ?? 0);

    $statsStmt = $db->prepare("
        SELECT COUNT(DISTINCT v.ip_address) AS ips, COUNT(pv.id) AS clicks
        FROM visitor_page_views pv
        INNER JOIN visitors v ON v.id = pv.visitor_id
        WHERE {$scopedWhere}
    ");
    $statsStmt->execute($scopeParams);
    $statsRow = $statsStmt->fetch() ?: ['ips' => 0, 'clicks' => 0];
