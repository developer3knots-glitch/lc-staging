<?php
require_once __DIR__ . '/../includes/auth.php';
require_once __DIR__ . '/../includes/pageviews.php';
$agent = lc_require_auth();
lc_ensure_brands_schema();

$db = lc_db();
$agentBrandId = lc_agent_brand_id($agent);
$accountId = lc_agent_account_id($agent);
if (function_exists('lc_sweep_inactive_conversations')) {
    try {
        lc_sweep_inactive_conversations($accountId > 0 ? $accountId : null);
    } catch (Throwable $e) {
    }
}
[$brandSql, $brandParams] = lc_brand_sql_filter($agent, 'c');

$waiting = lc_waiting_count($agentBrandId, $accountId);
$customersOnline = function_exists('lc_customers_online_count')
    ? lc_customers_online_count($agentBrandId, $accountId)
    : (function_exists('lc_browsing_visitors_count')
        ? lc_browsing_visitors_count($agentBrandId, $accountId)
        : 0);
$active = lc_active_count($agentBrandId, $accountId);
$closedToday = lc_closed_today_count($agentBrandId, $accountId);
$startedToday = lc_dashboard_started_today($agentBrandId, $accountId);
$activityChart = lc_dashboard_activity_chart($agentBrandId, 7, $accountId);
$weekPreviousTotal = lc_dashboard_activity_total($agentBrandId, 7, $accountId, null, 7);
$chartCounts = array_column($activityChart, 'count');
$chartMax = $chartCounts !== [] ? max(1, ...(array_map('intval', $chartCounts))) : 1;
$chartY = lc_dashboard_chart_y_scale($chartMax);
$chartTop = (int) $chartY['top'];
$chartTicks = $chartY['ticks'];
$onlineAgentsList = lc_dashboard_online_agents($agentBrandId, 8, $accountId);

$onlineAgents = lc_get_online_agents_count($agentBrandId, $accountId);
if ($agentBrandId === null) {
    if ($accountId > 0) {
        $stmt = $db->prepare('SELECT COUNT(*) FROM agents WHERE is_active = 1 AND account_id = ?');
        $stmt->execute([$accountId]);
        $totalAgents = (int) $stmt->fetchColumn();
        $brands = lc_get_all_brands(true, $accountId);
    } else {
        $totalAgents = (int) $db->query('SELECT COUNT(*) FROM agents WHERE is_active = 1')->fetchColumn();
        $brands = lc_get_all_brands(true);
    }
} else {
    $stmt = $db->prepare('SELECT COUNT(*) FROM agents WHERE is_active = 1 AND (brand_id IS NULL OR brand_id = ?)' . ($accountId > 0 ? ' AND account_id = ?' : ''));
    $params = [$agentBrandId];
    if ($accountId > 0) {
        $params[] = $accountId;
    }
    $stmt->execute($params);
    $totalAgents = (int) $stmt->fetchColumn();
    $brands = [];
}
$unread = lc_unread_count_for_agent((int) $agent['id']);
lc_ensure_visitor_geo_schema();

$waitingSql = "
    SELECT c.id, v.name AS visitor_name, c.last_message_at, b.name AS brand_name,
           v.country AS visitor_country, v.geo_city AS visitor_geo_city, v.geo_region AS visitor_geo_region,
           (SELECT message FROM messages WHERE conversation_id = c.id ORDER BY id DESC LIMIT 1) AS last_msg
    FROM conversations c
    JOIN visitors v ON v.id = c.visitor_id
    LEFT JOIN brands b ON b.id = c.brand_id
    WHERE c.status = 'waiting' {$brandSql}
    ORDER BY COALESCE(c.last_message_at, c.started_at) ASC
    LIMIT 8
";
$stmt = $db->prepare($waitingSql);
$stmt->execute($brandParams);
$waitingChats = $stmt->fetchAll();
foreach ($waitingChats as &$waitingRow) {
    $waitingRow['visitor_country'] = lc_visitor_place_label($waitingRow);
}
unset($waitingRow);

if (is_file(__DIR__ . '/../includes/ip-resume.php')) {
    require_once __DIR__ . '/../includes/ip-resume.php';
}
if (function_exists('lc_ensure_conversation_client_ip_schema')) {
    try { lc_ensure_conversation_client_ip_schema(); } catch (Throwable $e) {}
}
if (function_exists('lc_merge_same_ip_conversations')) {
    try { lc_merge_same_ip_conversations(); } catch (Throwable $e) {}
}
$agentId = (int) $agent['id'];
if (function_exists('lc_ensure_conversation_transfer_schema')) {
    lc_ensure_conversation_transfer_schema();
}
$homeTransferSelect = 'NULL AS transferred_to_agent_id,';
try {
    if ($db->query("SHOW COLUMNS FROM conversations LIKE 'transferred_to_agent_id'")->fetch()) {
        $homeTransferSelect = 'c.transferred_to_agent_id,';
    }
} catch (Throwable $e) {
}
$recentSql = "
    SELECT c.id, c.status, c.agent_id, c.visitor_id, c.brand_id, v.name AS visitor_name, c.last_message_at, c.started_at, b.name AS brand_name,
               COALESCE(NULLIF(TRIM(c.client_ip), ''), v.ip_address) AS visitor_ip, v.country AS visitor_country,
               v.geo_city AS visitor_geo_city, v.geo_region AS visitor_geo_region, v.email AS visitor_email,
               v.user_agent AS visitor_user_agent, {$homeTransferSelect}
           (SELECT message FROM messages WHERE conversation_id = c.id ORDER BY id DESC LIMIT 1) AS last_msg,
           (CASE
                WHEN c.agent_id = ? OR (c.status = 'waiting' AND c.agent_id IS NULL) THEN
                    (SELECT COUNT(*) FROM messages WHERE conversation_id = c.id AND sender_type = 'visitor' AND is_read = 0)
                ELSE 0
            END) AS unread
    FROM conversations c
    JOIN visitors v ON v.id = c.visitor_id
    LEFT JOIN brands b ON b.id = c.brand_id
    WHERE 1=1 {$brandSql}
    ORDER BY COALESCE(c.last_message_at, c.started_at) DESC
    LIMIT 40
";
$stmt = $db->prepare($recentSql);
$stmt->execute(array_merge([$agentId], $brandParams));
$recent = $stmt->fetchAll();
if (function_exists('lc_dedupe_inbox_conversations_by_ip')) {
    $recent = lc_dedupe_inbox_conversations_by_ip($recent);
}
$recent = array_slice($recent, 0, 20);
foreach ($recent as &$recentRow) {
    $recentRow['visitor_country'] = lc_visitor_place_label($recentRow);
}
unset($recentRow);

$homeSupervisedIds = [];
if (function_exists('lc_ensure_supervisors_schema')) {
    lc_ensure_supervisors_schema();
    try {
        $supStmt = $db->prepare('
            SELECT conversation_id
            FROM conversation_supervisors
            WHERE agent_id = ? AND dismissed_at IS NULL
        ');
        $supStmt->execute([$agentId]);
        foreach ($supStmt->fetchAll(PDO::FETCH_COLUMN) as $supConvId) {
            $homeSupervisedIds[(int) $supConvId] = true;
        }
    } catch (Throwable $e) {
        $homeSupervisedIds = [];
    }
}

$hour = (int) date('G');
if ($hour < 12) {
    $greeting = 'Good morning';
} elseif ($hour < 17) {
    $greeting = 'Good afternoon';
} else {
    $greeting = 'Good evening';
}

$statusBadge = static function (string $status): string {
    $cls = $status === 'waiting' ? 'waiting' : ($status === 'closed' ? 'closed' : 'active');
    return '<span class="lc-badge lc-badge-' . $cls . '">' . lc_sanitize(ucfirst($status)) . '</span>';
};

$pageTitle = 'Home';
$activeNav = 'dashboard';
$extraScripts = ['admin-home-avatar.js'];
$extraScript = 'admin-dashboard.js';
$avatarPresets = lc_avatar_presets();
$agentAvatarPreset = lc_avatar_preset_id($agent['avatar'] ?? null) ?: '';
$agentAvatarUpload = '';
if (lc_avatar_is_upload($agent['avatar'] ?? null)) {
    $uploadPath = __DIR__ . '/../' . ($agent['avatar'] ?? '');
    if (is_file($uploadPath)) {
        $agentAvatarUpload = (string) $agent['avatar'];
    }
}
$weekTotal = lc_dashboard_activity_total($agentBrandId, 7, $accountId);
$weekDelta = $weekTotal - (int) $weekPreviousTotal;
$agentFirst = trim(explode(' ', (string) ($agent['name'] ?? 'there'))[0]);
require __DIR__ . '/includes/header.php';
?>
