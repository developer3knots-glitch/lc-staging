<?php
/** Split from blocking.php part 3 */
function lc_geo_finish_payload(array $row): array
{
    $city = trim((string) ($row['city'] ?? ''));
    $region = trim((string) ($row['region'] ?? ''));
    $country = trim((string) ($row['country'] ?? ''));
    if ($country === '') {
        $country = 'Unknown';
    }
    $parts = array_values(array_filter([$city, $region, $country !== 'Unknown' ? $country : '']));

    return [
        'country' => $country,
        'country_code' => strtoupper(trim((string) ($row['country_code'] ?? ''))),
        'city' => $city,
        'region' => $region,
        'lat' => isset($row['lat']) && $row['lat'] !== null ? (float) $row['lat'] : null,
        'lon' => isset($row['lon']) && $row['lon'] !== null ? (float) $row['lon'] : null,
        'label' => $parts ? implode(', ', $parts) : $country,
    ];
}

function lc_geo_payload_score(array $row): int
{
    $score = 0;
    if (trim((string) ($row['city'] ?? '')) !== '') {
        $score += 4;
    }
    if (trim((string) ($row['region'] ?? '')) !== '') {
        $score += 2;
    }
    $country = trim((string) ($row['country'] ?? ''));
    if ($country !== '' && strcasecmp($country, 'Unknown') !== 0) {
        $score += 1;
    }
    if (($row['lat'] ?? null) !== null && ($row['lon'] ?? null) !== null) {
        $score += 1;
    }

    return $score;
}

function lc_pick_best_geo_payload(?array $a, ?array $b): ?array
{
    return lc_pick_best_geo_payload_multi(array_values(array_filter([$a, $b])));
}

function lc_get_blocked_country_codes(?int $accountId = null): array
{
    if ($accountId === null) {
        $accountId = function_exists('lc_current_account_id') ? lc_current_account_id() : 0;
    }
    $raw = $accountId > 0
        ? lc_account_setting($accountId, 'blocked_countries', '')
        : lc_setting('blocked_countries', '');
    if ($raw === '') {
        return [];
    }
    $decoded = json_decode($raw, true);
    if (!is_array($decoded)) {
        return [];
    }

    $codes = [];
    foreach ($decoded as $code) {
        $code = strtoupper(trim((string) $code));
        if ($code !== '' && preg_match('/^[A-Z]{2}$/', $code)) {
            $codes[] = $code;
        }
    }

    return array_values(array_unique($codes));
}

function lc_save_blocked_country_codes(array $codes, ?int $accountId = null): void
{
    if ($accountId === null) {
        $accountId = function_exists('lc_current_account_id') ? lc_current_account_id() : 0;
    }
    $valid = array_keys(lc_country_list());
    $filtered = [];
    foreach ($codes as $code) {
        $code = strtoupper(trim((string) $code));
        if (in_array($code, $valid, true)) {
            $filtered[] = $code;
        }
    }
    $json = json_encode(array_values(array_unique($filtered)));
    if ($accountId > 0) {
        lc_set_account_setting($accountId, 'blocked_countries', $json);
    } else {
        lc_set_setting('blocked_countries', $json);
    }
}

function lc_is_country_blocked(string $countryCode, ?int $accountId = null): bool
{
    $countryCode = strtoupper(trim($countryCode));
    if ($countryCode === '') {
        return false;
    }

    return in_array($countryCode, lc_get_blocked_country_codes($accountId), true);
}

function lc_is_ip_blocked(string $ip, ?int $accountId = null): bool
{
    $ip = trim($ip);
    if ($ip === '' || !filter_var($ip, FILTER_VALIDATE_IP)) {
        return false;
    }

    lc_ensure_blocking_schema();
    if (function_exists('lc_ensure_accounts_schema')) {
        lc_ensure_accounts_schema();
    }
    $candidates = [$ip];
    if (function_exists('lc_ipv4_from_any')) {
        $v4 = lc_ipv4_from_any($ip);
        if (is_string($v4) && $v4 !== '' && $v4 !== $ip) {
            $candidates[] = $v4;
        }
    }
    $marks = implode(',', array_fill(0, count($candidates), '?'));
    if ($accountId !== null && $accountId > 0) {
        $stmt = lc_db()->prepare("SELECT id FROM blocked_ips WHERE ip_address IN ($marks) AND (account_id = ? OR account_id IS NULL) LIMIT 1");
        $stmt->execute(array_merge($candidates, [$accountId]));
    } else {
        $stmt = lc_db()->prepare("SELECT id FROM blocked_ips WHERE ip_address IN ($marks) LIMIT 1");
        $stmt->execute($candidates);
    }

    return (bool) $stmt->fetch();
}

function lc_widget_access_denied(string $ip, ?int $accountId = null): ?array
{
    if (lc_is_local_ip($ip)) {
        return null;
    }

    if (lc_is_ip_blocked($ip, $accountId)) {
        return ['type' => 'ip', 'detail' => $ip];
    }

    $geo = lc_resolve_geo($ip);
    if ($geo['country_code'] !== '' && lc_is_country_blocked($geo['country_code'], $accountId)) {
        return [
            'type' => 'country',
            'detail' => $geo['country_code'],
            'country_name' => lc_country_name($geo['country_code']),
        ];
    }

    return null;
}

function lc_block_ip(string $ip, ?int $agentId = null, string $reason = '', ?int $accountId = null): bool
{
    $ip = trim($ip);
    if (!filter_var($ip, FILTER_VALIDATE_IP)) {
        return false;
    }
    if (lc_is_local_ip($ip)) {
        return false;
    }

    lc_ensure_blocking_schema();
    if (function_exists('lc_ensure_accounts_schema')) {
        lc_ensure_accounts_schema();
    }
    if ($accountId === null) {
        $accountId = function_exists('lc_current_account_id') ? lc_current_account_id() : 0;
    }
    $reason = mb_substr(trim($reason), 0, 255);
    $stmt = lc_db()->prepare('
        INSERT INTO blocked_ips (account_id, ip_address, reason, blocked_by, created_at)
        VALUES (?, ?, ?, ?, UTC_TIMESTAMP())
        ON DUPLICATE KEY UPDATE
            reason = VALUES(reason),
            blocked_by = VALUES(blocked_by),
            account_id = COALESCE(account_id, VALUES(account_id)),
            created_at = UTC_TIMESTAMP()
    ');
    $stmt->execute([$accountId > 0 ? $accountId : null, $ip, $reason !== '' ? $reason : null, $agentId]);

    return true;
}
