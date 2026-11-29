<?php
/** Split from mail.php part 2 */
function lc_mail_settings(?int $accountId = null): array
{
    $defaults = [
        'mail_from' => '',
        'mail_from_name' => '',
        'smtp_enabled' => '0',
        'smtp_host' => '',
        'smtp_port' => '587',
        'smtp_user' => '',
        'smtp_pass' => '',
        'smtp_encryption' => 'tls',
    ];

    if ($accountId === null && function_exists('lc_current_account_id')) {
        $accountId = (int) lc_current_account_id();
    }
    if ($accountId && $accountId > 0 && function_exists('lc_account_setting')) {
        foreach (array_keys($defaults) as $key) {
            $defaults[$key] = (string) lc_account_setting($accountId, $key, $defaults[$key]);
        }
    }

    // Config.php overrides (highest priority when defined)
    if (defined('LC_MAIL_FROM') && is_string(LC_MAIL_FROM) && LC_MAIL_FROM !== '') {
        $defaults['mail_from'] = LC_MAIL_FROM;
    }
    if (defined('LC_MAIL_FROM_NAME') && is_string(LC_MAIL_FROM_NAME) && LC_MAIL_FROM_NAME !== '') {
        $defaults['mail_from_name'] = LC_MAIL_FROM_NAME;
    }
    if (defined('LC_SMTP_HOST') && is_string(LC_SMTP_HOST) && LC_SMTP_HOST !== '') {
        $defaults['smtp_enabled'] = '1';
        $defaults['smtp_host'] = LC_SMTP_HOST;
    }
    if (defined('LC_SMTP_PORT')) {
        $defaults['smtp_port'] = (string) (int) LC_SMTP_PORT;
    }
    if (defined('LC_SMTP_USER') && is_string(LC_SMTP_USER)) {
        $defaults['smtp_user'] = LC_SMTP_USER;
    }
    if (defined('LC_SMTP_PASS') && is_string(LC_SMTP_PASS) && LC_SMTP_PASS !== '') {
        $defaults['smtp_pass'] = LC_SMTP_PASS;
    }
    if (defined('LC_SMTP_ENCRYPTION') && is_string(LC_SMTP_ENCRYPTION)) {
        $defaults['smtp_encryption'] = strtolower(LC_SMTP_ENCRYPTION);
    }

    return $defaults;
}

function lc_mail_from_address(?int $accountId = null): string
{
    $s = lc_mail_settings($accountId);
    $from = trim($s['mail_from']);
    if ($from !== '' && filter_var($from, FILTER_VALIDATE_EMAIL)) {
        return strtolower($from);
    }
    $host = preg_replace('/:\d+$/', '', (string) ($_SERVER['HTTP_HOST'] ?? 'localhost'));
    $host = strtolower(trim($host));
    if ($host === '' || $host === 'localhost' || filter_var($host, FILTER_VALIDATE_IP)) {
        $host = '3knotsdigital.com';
    }
    if (substr_count($host, '.') >= 2 && strpos($host, 'livechat.') === 0) {
        $host = substr($host, strlen('livechat.'));
    }
    return 'noreply@' . $host;
}

function lc_mail_from_name(?int $accountId = null, ?string $brandName = null): string
{
    // Transcript emails: prefer the widget/conversation brand name
    $brand = trim((string) ($brandName ?? ''));
    if ($brand !== '') {
        return $brand;
    }
    $s = lc_mail_settings($accountId);
    $name = trim($s['mail_from_name']);
    if ($name !== '') {
        return $name;
    }
    if (defined('LC_APP_NAME')) {
        return (string) LC_APP_NAME;
    }
    return 'LiveChat Support';
}

function lc_mail_send(string $to, string $subject, string $textBody, string $htmlBody = '', ?int $accountId = null, ?string $fromNameOverride = null): array
{
    $to = trim($to);
    if ($to === '' || !filter_var($to, FILTER_VALIDATE_EMAIL)) {
        return ['ok' => false, 'error' => 'Invalid email address'];
    }

    $fromEmail = lc_mail_from_address($accountId);
    $fromName = lc_mail_from_name($accountId, $fromNameOverride);
    $subject = trim(preg_replace('/[\r\n]+/', ' ', $subject));
    if ($subject === '') {
        $subject = 'Chat transcript';
    }

    $settings = lc_mail_settings($accountId);
    $useSmtp = ($settings['smtp_enabled'] === '1' || $settings['smtp_enabled'] === 'true')
        && trim($settings['smtp_host']) !== '';

    if ($useSmtp) {
        $smtp = lc_mail_send_smtp($to, $subject, $textBody, $htmlBody, $fromEmail, $fromName, $settings);
        if (!empty($smtp['ok'])) {
            return ['ok' => true, 'via' => 'smtp'];
        }
        // Fall through to mail() only if SMTP hard-failed and host empty was not the case
        if (!empty($smtp['error'])) {
            return $smtp;
        }
    }

    return lc_mail_send_php($to, $subject, $textBody, $htmlBody, $fromEmail, $fromName);
}
