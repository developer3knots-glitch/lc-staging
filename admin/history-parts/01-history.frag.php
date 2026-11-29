<?php
require_once __DIR__ . '/../includes/auth.php';
$agent = lc_require_auth();
lc_ensure_brands_schema();
lc_ensure_accounts_schema();

$db = lc_db();
$agentBrandId = lc_agent_brand_id($agent);
$accountId = lc_agent_account_id($agent);

$brandFilter = (int) ($_GET['brand'] ?? 0);
$agentFilter = (int) ($_GET['agent'] ?? 0);
$period = $_GET['period'] ?? 'week';
if (!in_array($period, ['today', 'week', 'month', 'overall'], true)) {
    $period = 'week';
}
$periodDays = $period === 'overall' ? 0 : ($period === 'today' ? 1 : ($period === 'month' ? 30 : 7));
$periodLabels = [
    'today' => 'Today',
    'week' => 'Last 7 days',
    'month' => 'Last 30 days',
    'overall' => 'Overall',
];

$scopeBrandId = $agentBrandId;
if ($scopeBrandId === null && $brandFilter > 0) {
    if ($accountId > 0) {
        $own = $db->prepare('SELECT id FROM brands WHERE id = ? AND account_id = ? LIMIT 1');
        $own->execute([$brandFilter, $accountId]);
        if ($own->fetch()) {
            $scopeBrandId = $brandFilter;
        }
    } else {
        $scopeBrandId = $brandFilter;
    }
}

$reportAgentId = $agentFilter > 0 ? $agentFilter : null;
$historyError = null;
$chart = [];
$heatmap = ['hours' => range(0, 23), 'slots' => [0, 3, 6, 9, 12, 15, 18, 21], 'days' => [], 'matrix' => [], 'max' => 1];
$totalChats = 0;
$agents = [];

try {
    $chart = lc_history_activity_chart($scopeBrandId, $periodDays, $accountId > 0 ? $accountId : null, $reportAgentId);
    $heatmap = lc_history_heatmap($scopeBrandId, $period === 'overall' ? 30 : $periodDays, $accountId > 0 ? $accountId : null, $reportAgentId);
    $totalChats = array_sum(array_map(static function ($b) {
        return (int) ($b['count'] ?? 0);
    }, $chart));
    $chartMax = $chart !== [] ? max(1, ...(array_map(static function ($b) {
        return (int) ($b['count'] ?? 0);
    }, $chart))) : 1;
    $chartY = lc_dashboard_chart_y_scale($chartMax);
    $chartTop = (int) $chartY['top'];
    $chartTicks = $chartY['ticks'];

    // Closed chats table loads via api/agent-history-closed.php (search + pagination).

    $agentsSql = 'SELECT id, name FROM agents WHERE is_active = 1';
    $agentsParams = [];
    if ($agentBrandId !== null) {
        $agentsSql .= ' AND (brand_id IS NULL OR brand_id = ?)';
        $agentsParams[] = $agentBrandId;
    } elseif ($accountId > 0) {
        $agentsSql .= ' AND account_id = ?';
        $agentsParams[] = $accountId;
    }
    $agentsSql .= ' ORDER BY name ASC';
    $agentsStmt = $db->prepare($agentsSql);
    $agentsStmt->execute($agentsParams);
    $agents = $agentsStmt->fetchAll();
} catch (Throwable $e) {
    $chartTop = 1;
    $chartTicks = [1, 0];
    $historyError = 'Unable to load report. Please refresh or contact support.';
}

$brands = $agentBrandId === null ? lc_get_all_brands(true, $accountId > 0 ? $accountId : null) : [];

$slotLabel = static function (int $hour): string {
    $ampm = $hour < 12 ? 'am' : 'pm';
    $h12 = $hour % 12;
    if ($h12 === 0) {
        $h12 = 12;
    }
    return $h12 . ':00 ' . $ampm;
};

$generatedAt = function_exists('lc_format_datetime_tz')
    ? lc_format_datetime_tz(gmdate('Y-m-d H:i:s'), null, 'd M Y \a\t h:i:s A')
    : date('d M Y \a\t h:i:s A');

$pageTitle = 'Total chats';
$activeNav = 'history';
$extraScripts = ['lc-chat-attachments.js'];
$extraScript = 'admin-history.js';
require __DIR__ . '/includes/header.php';
?>

<div class="lc-rpt" id="lc-total-chats-report"
     data-period="<?= lc_sanitize($period) ?>"
     data-total="<?= (int) $totalChats ?>">
    <?php if (!empty($historyError)): ?>
        <div class="lc-alert lc-alert-error"><i class="ti ti-alert-circle"></i> <?= lc_sanitize($historyError) ?></div>
    <?php endif; ?>

    <div class="lc-rpt-head">
        <div class="lc-rpt-title-wrap">
            <h1 class="lc-rpt-title">Total chats</h1>
        </div>
        <div class="lc-rpt-head-actions">
            <button type="button" class="lc-rpt-btn" id="lc-rpt-export-csv" title="Download breakdown as CSV"><i class="ti ti-download"></i> Export CSV</button>
        </div>
    </div>
