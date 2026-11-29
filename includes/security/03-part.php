<?php
/** Split from security.php part 3 */
function lc_widget_security_check(array $input, string $ip, ?string $userAgent, bool $isSend = false)
{
    $accountId = null;
    $brandKey = trim((string) ($input['brand'] ?? $input['brand_key'] ?? ''));
    if ($brandKey !== '') {
        $brand = lc_get_brand_by_key($brandKey);
        if ($brand && isset($brand['account_id'])) {
            $accountId = (int) $brand['account_id'];
        }
    }
    $block = lc_widget_block_check($ip, $accountId > 0 ? $accountId : null);
    if ($block !== true) {
        return $block;
    }

    // Bot / honeypot checks intentionally disabled — real visitors must never see
    // "Automated access blocked." (autofill, odd UAs, headless browsers, etc.).

    // Send: generous per conversation (real chatters burst), IP is only a spam backstop.
    // Init: settings sync + resume share this bucket — keep it high enough for one visitor.
    if ($isSend) {
        $convId = (int) ($input['conversation_id'] ?? 0);
        $uid = trim((string) ($input['visitor_uid'] ?? ''));
        $sendKey = $convId > 0
            ? ('conv:' . $convId . ':send')
            : ('uid:' . ($uid !== '' ? $uid : $ip) . ':send');
        if (!lc_rate_limit($sendKey, 90, 60)) {
            return 'Too many requests. Please wait a moment.';
        }
        // Shared office / NAT IP backstop (not the primary throttle)
        if (!lc_rate_limit('ip:' . $ip . ':send', 180, 60)) {
            return 'Too many requests. Please wait a moment.';
        }
    } else {
        if (!lc_rate_limit('ip:' . $ip . ':init', 90, 60)) {
            return 'Too many requests. Please wait a moment.';
        }
    }

    if ($isSend) {
        $token = trim((string) ($input['chat_token'] ?? ''));
        $convId = (int) ($input['conversation_id'] ?? 0);
        if (!lc_validate_chat_token($convId, $token)) {
            return 'Invalid session. Please refresh the chat.';
        }

        // Do not gate on widget_loaded_at — clock skew + first-message delay
        // made the visitor see a spinning clock / "Please wait" on every fast send.

        $msg = trim((string) ($input['message'] ?? ''));
        if (strlen($msg) > 2000) {
            return 'Message too long.';
        }
        if (preg_match('/(https?:\/\/[^\s]+){4,}/i', $msg)) {
            return 'Message looks like spam.';
        }
    }

    return true;
}

function lc_widget_upload_security_check(array $input, string $ip, ?string $userAgent): bool|string
{
    $accountId = null;
    $brandKey = trim((string) ($input['brand'] ?? $input['brand_key'] ?? ''));
    if ($brandKey !== '') {
        $brand = lc_get_brand_by_key($brandKey);
        if ($brand && !empty($brand['account_id'])) {
            $accountId = (int) $brand['account_id'];
        }
    }
    $block = lc_widget_block_check($ip, $accountId > 0 ? $accountId : null);
    if ($block !== true) {
        return $block;
    }

    if (!lc_rate_limit('ip:' . $ip . ':upload', 12, 60)) {
        return 'Too many uploads. Please wait a moment.';
    }

    $token = trim((string) ($input['chat_token'] ?? ''));
    $convId = (int) ($input['conversation_id'] ?? 0);
    if (!lc_validate_chat_token($convId, $token)) {
        return 'Invalid session. Please refresh the chat.';
    }

    return true;
}

function lc_widget_ticket_resume_security_check(array $input, string $ip, ?string $userAgent): bool|string
{
    $accountId = null;
    $brandKey = trim((string) ($input['brand'] ?? $input['brand_key'] ?? ''));
    if ($brandKey !== '') {
        $brand = lc_get_brand_by_key($brandKey);
        if ($brand && !empty($brand['account_id'])) {
            $accountId = (int) $brand['account_id'];
        }
    }
    $block = lc_widget_block_check($ip, $accountId > 0 ? $accountId : null);
    if ($block !== true) {
        return $block;
    }

    if (!lc_rate_limit('ip:' . $ip . ':ticket_resume', 8, 60)) {
        return 'Too many attempts. Please wait a moment.';
    }

    return true;
}

function lc_ensure_visitor_ipv4_schema(): void
{
    static $done = false;
    if ($done) {
        return;
    }
    $done = true;
    try {
        lc_db()->exec('ALTER TABLE visitors ADD COLUMN ipv4_address VARCHAR(45) NULL');
    } catch (Throwable $e) {
    }
}

function lc_ensure_visitor_ip_history_schema(): void
{
    static $done = false;
    if ($done) {
        return;
    }
    $done = true;
    try {
        lc_db()->exec("
            CREATE TABLE IF NOT EXISTS visitor_ip_history (
                id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
                visitor_id INT UNSIGNED NOT NULL,
                ip_address VARCHAR(45) NOT NULL,
                first_seen DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                last_seen DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                UNIQUE KEY uniq_visitor_ip (visitor_id, ip_address),
                KEY idx_visitor_ip_hist_visitor (visitor_id)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
        ");
    } catch (Throwable $e) {
    }
}
