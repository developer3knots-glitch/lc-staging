<?php
/** Split from datetime.php part 2 */
function lc_account_timezone(?int $accountId = null): string
{
    if (($accountId === null || $accountId < 1) && function_exists('lc_current_account_id')) {
        $accountId = lc_current_account_id();
    }
    $tz = 'UTC';
    if ($accountId > 0 && function_exists('lc_account_setting')) {
        $tz = (string) lc_account_setting($accountId, 'admin_timezone', 'UTC');
    } elseif (function_exists('lc_get_setting')) {
        $tz = (string) lc_get_setting('admin_timezone', 'UTC');
    }
    return lc_validate_timezone($tz);
}

function lc_timezone_for_conversation(array $conv, ?array $agent = null): string
{
    if ($agent !== null && function_exists('lc_agent_account_id')) {
        $aid = lc_agent_account_id($agent);
        if ($aid > 0) {
            return lc_account_timezone($aid);
        }
    }
    $brandId = (int) ($conv['brand_id'] ?? 0);
    if ($brandId > 0) {
        static $brandAccounts = [];
        if (!array_key_exists($brandId, $brandAccounts)) {
            try {
                $stmt = lc_db()->prepare('SELECT account_id FROM brands WHERE id = ? LIMIT 1');
                $stmt->execute([$brandId]);
                $brandAccounts[$brandId] = (int) $stmt->fetchColumn();
            } catch (Throwable $e) {
                $brandAccounts[$brandId] = 0;
            }
        }
        if ($brandAccounts[$brandId] > 0) {
            return lc_account_timezone($brandAccounts[$brandId]);
        }
    }
    return lc_account_timezone(null);
}

function lc_format_datetime_tz($value, ?string $timezone = null, string $pattern = 'Y-m-d H:i'): string
{
    $iso = lc_to_iso8601($value);
    if ($iso === null) {
        return '';
    }
    $timezone = lc_validate_timezone($timezone ?? lc_account_timezone());
    try {
        $dt = new DateTimeImmutable($iso);
        $dt = $dt->setTimezone(new DateTimeZone($timezone));
        $label = $dt->format('T');
        if ($label === '' || $label === 'GMT' || $label === 'UTC') {
            $label = $timezone;
        }
        return $dt->format($pattern) . ' ' . $label;
    } catch (Throwable $e) {
        return (string) $value;
    }
}

function lc_timezone_short_label(string $timezone): string
{
    $timezone = lc_validate_timezone($timezone);
    try {
        $dt = new DateTimeImmutable('now', new DateTimeZone($timezone));
        $label = $dt->format('T');
        if ($label === '' || $label === 'GMT') {
            return $timezone === 'UTC' ? 'UTC' : $timezone;
        }
        return $label;
    } catch (Throwable $e) {
        return $timezone;
    }
}

function lc_format_transcript_timestamp($value, ?string $timezone = null, bool $full = false): string
{
    $iso = lc_to_iso8601($value);
    if ($iso === null) {
        return '';
    }
    $timezone = lc_validate_timezone($timezone ?? lc_account_timezone());
    try {
        $dt = new DateTimeImmutable($iso);
        $dt = $dt->setTimezone(new DateTimeZone($timezone));
        if ($full) {
            return $dt->format('D, d M Y H:i:s') . ' ' . lc_timezone_short_label($timezone);
        }
        return $dt->format('H:i');
    } catch (Throwable $e) {
        return (string) $value;
    }
}
