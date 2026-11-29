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

$tab = strtolower(trim((string) ($_GET['tab'] ?? 'all')));
$allowedTabs = ['all', 'chatting', 'queued', 'browsing', 'left'];
if (!in_array($tab, $allowedTabs, true)) {
    $tab = 'all';
}

$q = trim((string) ($_GET['q'] ?? ''));
$brandFilter = (int) ($_GET['brand'] ?? 0);
$countryFilter = strtolower(trim((string) ($_GET['country'] ?? '')));
if (!in_array($countryFilter, ['pk', 'us', 'other'], true)) {
    $countryFilter = '';
}
$onlineSec = 120; // background tabs throttle the 15s ping to about a minute
$leftSec = 86400;

try {
    $db = lc_db();
    if (function_exists('lc_ensure_conversation_client_ip_schema')) {
        lc_ensure_conversation_client_ip_schema();
    }
    if (function_exists('lc_ensure_visitor_ipv4_schema')) {
        lc_ensure_visitor_ipv4_schema();
    }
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
        lc_json([
            'success' => true,
            'tab' => $tab,
            'counts' => ['all' => 0, 'chatting' => 0, 'queued' => 0, 'browsing' => 0, 'left' => 0],
            'visitors' => [],
            'online_seconds' => $onlineSec,
        ]);
    }

    $searchSql = '';
    $searchParams = [];
    if ($q !== '') {
        $searchSql = ' AND (v.name LIKE ? OR v.email LIKE ? OR v.ip_address LIKE ? OR v.country LIKE ? OR v.page_url LIKE ?)';
        $like = '%' . $q . '%';
        $searchParams = [$like, $like, $like, $like, $like];
    }

    if ($tab === 'left') {
        $presenceSql = "(
            c.id IS NULL
            AND (
                v.left_site_at IS NOT NULL
                OR v.last_seen < DATE_SUB(UTC_TIMESTAMP(), INTERVAL {$onlineSec} SECOND)
            )
            AND v.last_seen >= DATE_SUB(UTC_TIMESTAMP(), INTERVAL {$leftSec} SECOND)
        )";
    } else {
        $presenceSql = "(
            c.id IS NOT NULL
            OR (
                v.left_site_at IS NULL
                AND v.last_seen >= DATE_SUB(UTC_TIMESTAMP(), INTERVAL {$onlineSec} SECOND)
            )
        )";
    }

    $sql = "
        SELECT
            v.id AS visitor_id,
            v.visitor_uid,
            v.name AS visitor_name,
            v.email AS visitor_email,
            v.ip_address AS visitor_ip,
            v.ipv4_address AS visitor_ipv4,
            v.country AS visitor_country,
            v.user_agent AS visitor_user_agent,
            v.page_url,
            v.last_seen,
            v.left_site_at,
            v.visit_started_at,
            v.created_at AS visitor_created_at,
            v.return_known,
            c.id AS conversation_id,
            c.status AS conversation_status,
            c.brand_id AS conversation_brand_id,
            c.agent_id,
            c.started_at AS chat_started_at,
            c.page_url AS chat_page_url,
            c.client_ip AS conversation_client_ip,
            a.name AS agent_name,
            b.name AS brand_name,
            b.brand_key,
            TIMESTAMPDIFF(SECOND, v.last_seen, UTC_TIMESTAMP()) AS seconds_since_seen
        FROM visitors v
        LEFT JOIN (
            SELECT c1.id, c1.visitor_id, c1.status, c1.brand_id, c1.agent_id, c1.started_at, c1.page_url, c1.client_ip
            FROM conversations c1
            INNER JOIN (
                SELECT visitor_id, MAX(id) AS max_id
                FROM conversations
                WHERE status IN ('waiting', 'active')
                  AND {$brandSql}
                GROUP BY visitor_id
            ) latest ON latest.max_id = c1.id
        ) c ON c.visitor_id = v.id
        LEFT JOIN agents a ON a.id = c.agent_id
        LEFT JOIN brands b ON b.id = c.brand_id
        WHERE (
            EXISTS (
                SELECT 1 FROM visitor_page_views pv2
                WHERE pv2.visitor_id = v.id AND pv2.{$brandSql}
            )
            OR EXISTS (
                SELECT 1 FROM conversations cx
                WHERE cx.visitor_id = v.id AND cx.{$brandSql}
            )
        )
        AND {$presenceSql}
        {$searchSql}
        ORDER BY
            COALESCE(v.visit_started_at, v.created_at) DESC,
            v.id DESC
        LIMIT 200
    ";

    // Placeholder order: open-chat filter, EXISTS pv, EXISTS cx, search
    $execParams = array_merge(
        $brandParams,
        $brandParams,
        $brandParams,
        $searchParams
    );

    $stmt = $db->prepare($sql);
    $stmt->execute($execParams);
    $rows = $stmt->fetchAll();
    if (function_exists('lc_heal_visitor_loopback_ips')) {
        lc_heal_visitor_loopback_ips($rows);
    }
    if (function_exists('lc_traffic_rows_one_per_uid')) {
        $rows = lc_traffic_rows_one_per_uid($rows);
    }
