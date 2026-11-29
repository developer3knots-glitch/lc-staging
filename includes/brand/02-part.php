<?php
/** Split from brand.php part 2 */
function lc_agent_brand_id(array $agent): ?int
{
    if ($agent['role'] === 'admin') {
        return null;
    }
    return isset($agent['brand_id']) && $agent['brand_id'] !== null ? (int) $agent['brand_id'] : null;
}

function lc_brand_sql_filter(array $agent, string $alias = 'c'): array
{
    $brandId = lc_agent_brand_id($agent);
    if ($brandId !== null) {
        $accountId = function_exists('lc_agent_account_id') ? lc_agent_account_id($agent) : 0;
        if ($accountId > 0) {
            return [" AND {$alias}.brand_id = ? AND {$alias}.brand_id IN (SELECT id FROM brands WHERE account_id = ?)", [$brandId, $accountId]];
        }
        return [" AND {$alias}.brand_id = ?", [$brandId]];
    }
    $accountId = function_exists('lc_agent_account_id') ? lc_agent_account_id($agent) : 0;
    if ($accountId > 0) {
        return [" AND {$alias}.brand_id IN (SELECT id FROM brands WHERE account_id = ?)", [$accountId]];
    }
    // Never unscoped for multi-tenant safety
    return [' AND 1=0', []];
}

function lc_brand_embed_code(array $brand): string
{
    $url = LC_BASE_URL;
    $key = $brand['brand_key'];
    // Force cache bust when embed changes (coming-soon pages often pin old ?v=).
    $embedVer = max(50, (int) (@filemtime(dirname(__DIR__) . '/widget/embed.js') ?: time()));
    $timeVer = @filemtime(dirname(__DIR__) . '/assets/js/lc-time.js') ?: 1;
    return '<script src="' . $url . '/assets/js/lc-time.js?v=' . (int) $timeVer . '"></script>' . "\n"
        . '<script src="' . $url . '/widget/embed.js?v=' . $embedVer . '" charset="utf-8" data-site="' . $url . '" data-brand="' . htmlspecialchars($key, ENT_QUOTES) . '"></script>';
}

function lc_brand_settings(array $brand): array
{
    lc_ensure_brand_widget_columns();
    $accountId = isset($brand['account_id']) ? (int) $brand['account_id'] : 0;
    $poll = $accountId > 0
        ? (int) lc_account_setting($accountId, 'poll_interval_ms', '1500')
        : (int) lc_setting('poll_interval_ms', '1500');
    return [
        'site_name' => $brand['name'],
        'brand_id' => (int) ($brand['id'] ?? 0),
        'widget_color' => $brand['widget_color'] ?? '#6FD943',
        'widget_theme' => in_array(strtolower((string) ($brand['widget_theme'] ?? 'dark')), ['light', 'dark'], true)
            ? strtolower((string) $brand['widget_theme'])
            : 'dark',
        'offline_message' => $brand['offline_message'] ?? '',
        'welcome_message' => $brand['welcome_message'] ?? '',
        'brand_key' => $brand['brand_key'],
        'poll_interval_ms' => $poll,
        'ticket_display_enabled' => lc_ticket_display_enabled($accountId > 0 ? $accountId : null),
        'ticket_resume_enabled' => lc_ticket_resume_enabled($accountId > 0 ? $accountId : null),
        'prechat_form_enabled' => function_exists('lc_brand_prechat_enabled')
            ? lc_brand_prechat_enabled($brand)
            : lc_prechat_form_enabled($accountId > 0 ? $accountId : null),
        'prechat_form' => function_exists('lc_brand_prechat_config')
            ? lc_brand_prechat_config($brand)
            : null,
        'minimize_confirm_enabled' => function_exists('lc_brand_minimize_confirm_enabled')
            ? lc_brand_minimize_confirm_enabled($brand)
            : true,
    ];
}
