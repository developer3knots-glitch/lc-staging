<?php
/** Split from blocking.php part 4 */
function lc_unblock_ip(string $ip, ?int $accountId = null): bool
{
    $ip = trim($ip);
    if ($ip === '') {
        return false;
    }

    lc_ensure_blocking_schema();
    if (function_exists('lc_ensure_accounts_schema')) {
        lc_ensure_accounts_schema();
    }
    if ($accountId === null) {
        $accountId = function_exists('lc_current_account_id') ? lc_current_account_id() : 0;
    }
    if ($accountId > 0) {
        $stmt = lc_db()->prepare('DELETE FROM blocked_ips WHERE ip_address = ? AND account_id = ?');
        $stmt->execute([$ip, $accountId]);
    } else {
        $stmt = lc_db()->prepare('DELETE FROM blocked_ips WHERE ip_address = ?');
        $stmt->execute([$ip]);
    }

    return $stmt->rowCount() > 0;
}

function lc_get_blocked_ips(?int $accountId = null): array
{
    lc_ensure_blocking_schema();
    if (function_exists('lc_ensure_accounts_schema')) {
        lc_ensure_accounts_schema();
    }
    if ($accountId === null) {
        $accountId = function_exists('lc_current_account_id') ? lc_current_account_id() : 0;
    }
    if ($accountId > 0) {
        $stmt = lc_db()->prepare('
            SELECT b.id, b.ip_address, b.reason, b.created_at, a.name AS blocked_by_name
            FROM blocked_ips b
            LEFT JOIN agents a ON a.id = b.blocked_by
            WHERE b.account_id = ?
            ORDER BY b.created_at DESC
            LIMIT 200
        ');
        $stmt->execute([$accountId]);
        return $stmt->fetchAll();
    }

    $stmt = lc_db()->query('
        SELECT b.id, b.ip_address, b.reason, b.created_at, a.name AS blocked_by_name
        FROM blocked_ips b
        LEFT JOIN agents a ON a.id = b.blocked_by
        ORDER BY b.created_at DESC
        LIMIT 200
    ');

    return $stmt->fetchAll();
}

function lc_widget_block_check(string $ip, ?int $accountId = null)
{
    $denied = lc_widget_access_denied($ip, $accountId);
    if ($denied === null) {
        return true;
    }
    if ($denied['type'] === 'ip') {
        return 'Access restricted.';
    }

    return 'Chat is not available in your region.';
}
