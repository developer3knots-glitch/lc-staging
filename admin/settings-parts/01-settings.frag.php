<?php
require_once __DIR__ . '/../includes/auth.php';
$agent = lc_require_admin();
lc_ensure_blocking_schema();
lc_ensure_accounts_schema();

$message = '';
$error = '';
$accountId = lc_agent_account_id($agent);

// Flash messages from Post-Redirect-Get (avoids browser resubmit alert on refresh)
if (!empty($_SESSION['lc_settings_flash'])) {
    $flash = $_SESSION['lc_settings_flash'];
    unset($_SESSION['lc_settings_flash']);
    if (!empty($flash['message'])) {
        $message = (string) $flash['message'];
    }
    if (!empty($flash['error'])) {
        $error = (string) $flash['error'];
    }
}
$smtpTestSteps = [];
if (!empty($_SESSION['lc_smtp_test_steps']) && is_array($_SESSION['lc_smtp_test_steps'])) {
    $smtpTestSteps = $_SESSION['lc_smtp_test_steps'];
    unset($_SESSION['lc_smtp_test_steps']);
}

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $action = $_POST['action'] ?? '';
    $flashMessage = '';
    $flashError = '';
    $redirectHash = '';

    try {
        if ($action === 'save_system') {
            $poll = (int) ($_POST['poll_interval_ms'] ?? 1500);
            $poll = max(800, min(5000, $poll));
            lc_set_account_setting($accountId, 'auto_assign', isset($_POST['auto_assign']) ? '1' : '0');
            lc_set_account_setting($accountId, 'poll_interval_ms', (string) $poll);
            lc_set_account_setting($accountId, 'poll_disabled', isset($_POST['poll_disabled']) ? '1' : '0');
            if (function_exists('lc_set_setting')) {
                lc_set_setting('auto_assign', isset($_POST['auto_assign']) ? '1' : '0');
            }
            $inactOn = isset($_POST['inactivity_close_enabled']) ? '1' : '0';
            $closeMin = max(5, min(240, (int) ($_POST['inactivity_close_minutes'] ?? 15)));
            $warnMin = max(3, min(239, (int) ($_POST['inactivity_warn_minutes'] ?? 12)));
            if ($warnMin >= $closeMin) {
                $warnMin = max(3, $closeMin - 3);
            }
            lc_set_account_setting($accountId, 'inactivity_close_enabled', $inactOn);
            lc_set_account_setting($accountId, 'inactivity_close_minutes', (string) $closeMin);
            lc_set_account_setting($accountId, 'inactivity_warn_minutes', (string) $warnMin);
            $tz = function_exists('lc_validate_timezone')
                ? lc_validate_timezone(trim((string) ($_POST['admin_timezone'] ?? 'UTC')))
                : 'UTC';
            lc_set_account_setting($accountId, 'admin_timezone', $tz);
            $flashMessage = 'System settings saved successfully.';
        } elseif ($action === 'save_email') {
            $from = trim((string) ($_POST['mail_from'] ?? ''));
            $fromName = trim((string) ($_POST['mail_from_name'] ?? ''));
            $host = trim((string) ($_POST['smtp_host'] ?? ''));
            $user = trim((string) ($_POST['smtp_user'] ?? ''));
            $enabled = isset($_POST['smtp_enabled']);
            if (!$enabled && $host !== '' && $user !== '') {
                $enabled = true;
            }
            lc_set_account_setting($accountId, 'mail_from', $from);
            lc_set_account_setting($accountId, 'mail_from_name', $fromName);
            lc_set_account_setting($accountId, 'smtp_enabled', $enabled ? '1' : '0');
            lc_set_account_setting($accountId, 'smtp_host', $host);
            $port = (int) ($_POST['smtp_port'] ?? 587);
            lc_set_account_setting($accountId, 'smtp_port', (string) max(1, min(65535, $port)));
            lc_set_account_setting($accountId, 'smtp_user', $user);
            $newPass = (string) ($_POST['smtp_pass'] ?? '');
            if (trim($newPass) !== '') {
                lc_set_account_setting($accountId, 'smtp_pass', $newPass);
            }
            $enc = strtolower(trim((string) ($_POST['smtp_encryption'] ?? 'tls')));
            if (!in_array($enc, ['tls', 'ssl', 'none'], true)) {
                $enc = 'tls';
            }
            lc_set_account_setting($accountId, 'smtp_encryption', $enc);
            $flashMessage = $enabled
                ? 'Email / SMTP settings saved. SMTP is on.'
                : 'Email settings saved. Turn on “Use SMTP” to send via your mailbox.';
            $redirectHash = '#lc-settings-email';
        } elseif ($action === 'test_smtp') {
            $override = [
                'smtp_host' => trim((string) ($_POST['smtp_host'] ?? '')),
                'smtp_port' => trim((string) ($_POST['smtp_port'] ?? '')),
                'smtp_user' => trim((string) ($_POST['smtp_user'] ?? '')),
                'smtp_pass' => (string) ($_POST['smtp_pass'] ?? ''),
                'smtp_encryption' => trim((string) ($_POST['smtp_encryption'] ?? '')),
                'smtp_enabled' => '1',
            ];
            $result = function_exists('lc_mail_test_smtp')
                ? lc_mail_test_smtp($accountId, $override)
                : ['ok' => false, 'error' => 'SMTP test not available'];
            $_SESSION['lc_smtp_test_steps'] = $result['steps'] ?? [];
            if (!empty($result['ok'])) {
                $flashMessage = $result['detail'] ?? 'SMTP connection test passed.';
            } else {
                $flashError = $result['error'] ?? 'SMTP connection test failed.';
            }
            $redirectHash = '#lc-settings-email';
        } elseif ($action === 'test_email') {
            $testTo = strtolower(trim((string) ($_POST['test_email_to'] ?? '')));
            if ($testTo === '' || !filter_var($testTo, FILTER_VALIDATE_EMAIL)) {
                $flashError = 'Enter a valid test email address.';
            } else {
                $sent = lc_mail_send(
                    $testTo,
                    'LiveChat test email',
                    "This is a test email from your LiveChat admin.\nIf you received this, SMTP/mail is working.\n",
                    '<p>This is a <strong>test email</strong> from your LiveChat admin.</p><p>If you received this, mail delivery is working.</p>',
                    $accountId
                );
                if (!empty($sent['ok'])) {
                    $via = $sent['via'] ?? 'mail';
                    $flashMessage = 'Test email sent via ' . $via . ' to ' . $testTo . '. Check inbox and Spam.';
                } else {
                    $flashError = $sent['error'] ?? 'Test email failed.';
                }
            }
            $redirectHash = '#lc-settings-email';
        } elseif ($action === 'save_tickets') {
            $displayOn = isset($_POST['ticket_display_enabled']) ? '1' : '0';
            $resumeOn = isset($_POST['ticket_resume_enabled']) ? '1' : '0';
            lc_set_account_setting($accountId, 'ticket_display_enabled', $displayOn);
            lc_set_account_setting($accountId, 'ticket_resume_enabled', $resumeOn);
            if (function_exists('lc_set_setting')) {
                lc_set_setting('ticket_display_enabled', $displayOn);
                lc_set_setting('ticket_resume_enabled', $resumeOn);
            }
            $flashMessage = 'Ticket settings saved successfully.';
        } elseif ($action === 'save_countries') {
            $countryCodes = $_POST['blocked_countries'] ?? [];
            if (!is_array($countryCodes)) {
                $countryCodes = [];
            }
            lc_save_blocked_country_codes($countryCodes, $accountId);
            $flashMessage = 'Country block list updated.';
        } elseif ($action === 'block_ip') {
            $ip = trim((string) ($_POST['ip_address'] ?? ''));
            $reason = trim((string) ($_POST['ip_reason'] ?? ''));
            if ($ip === '' || !filter_var($ip, FILTER_VALIDATE_IP)) {
                $flashError = 'Enter a valid IP address.';
            } elseif (lc_is_local_ip($ip)) {
                $flashError = 'Local network IPs cannot be blocked.';
            } elseif (lc_block_ip($ip, (int) $agent['id'], $reason, $accountId)) {
                $flashMessage = 'IP ' . $ip . ' has been blocked.';
            } else {
                $flashError = 'Unable to block that IP.';
            }
        } elseif ($action === 'save_notifications') {
            $allowed = array_keys(lc_notify_sound_options());
            $map = [];
            foreach (array_keys(lc_notify_sound_events()) as $eventKey) {
                $val = (string) ($_POST['sound_' . $eventKey] ?? 'default');
                $map[$eventKey] = in_array($val, $allowed, true) ? $val : 'default';
            }
            lc_set_account_setting($accountId, 'notify_sounds', json_encode($map));
            $enabled = [];
            foreach (array_keys(lc_notify_sound_events()) as $eventKey) {
                $enabled[$eventKey] = !empty($_POST['notify_on_' . $eventKey]);
            }
            lc_set_account_setting($accountId, 'notify_enabled', json_encode($enabled));
            $flashMessage = 'Notification settings saved.';
            $redirectHash = '#lc-settings-notify';
        } elseif ($action === 'save_rail_order') {
            $posted = $_POST['rail_order'] ?? [];
            if (!is_array($posted) || !empty($_POST['rail_reset'])) {
                $posted = [];
            }
            $order = function_exists('lc_details_rail_normalize')
                ? lc_details_rail_normalize($posted)
                : [];
            $fieldPost = $_POST['rail_field'] ?? [];
            if (!is_array($fieldPost)) {
                $fieldPost = [];
