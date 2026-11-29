            }
            $fields = function_exists('lc_details_rail_visibility_from_post')
                ? lc_details_rail_visibility_from_post($fieldPost, !empty($_POST['rail_reset']))
                : [];
            lc_set_account_setting($accountId, 'details_rail_order', json_encode($order));
            lc_set_account_setting($accountId, 'details_rail_fields', json_encode($fields));
            $flashMessage = !empty($_POST['rail_reset'])
                ? 'Customer sidebar reset to the default order.'
                : 'Customer sidebar saved.';
            $redirectHash = '#lc-settings-sidebar';
        } elseif ($action === 'unblock_ip') {
            $ip = trim((string) ($_POST['ip_address'] ?? ''));
            if ($ip !== '' && lc_unblock_ip($ip, $accountId)) {
                $flashMessage = 'IP ' . $ip . ' has been unblocked.';
            } else {
                $flashError = 'IP not found in block list.';
            }
        }
    } catch (Throwable $e) {
        $flashError = 'Could not save settings. Please try again.';
        error_log('LiveChat settings save error: ' . $e->getMessage());
    }

    $_SESSION['lc_settings_flash'] = [
        'message' => $flashMessage,
        'error' => $flashError,
    ];
    header('Location: ' . lc_admin_url('settings') . $redirectHash);
    exit;
}

$blockedCountries = lc_get_blocked_country_codes($accountId);
$blockedIps = lc_get_blocked_ips($accountId);
$allCountries = lc_country_list();
asort($allCountries);

$pollMs = (int) lc_account_setting($accountId, 'poll_interval_ms', '1500');
$pollDisabled = lc_account_setting($accountId, 'poll_disabled', '0') === '1';
$autoAssign = lc_account_setting($accountId, 'auto_assign', '0') === '1';
$inactivityCloseEnabled = lc_account_setting($accountId, 'inactivity_close_enabled', '1') === '1';
$inactivityCloseMinutes = (int) lc_account_setting($accountId, 'inactivity_close_minutes', '15');
$inactivityWarnMinutes = (int) lc_account_setting($accountId, 'inactivity_warn_minutes', '12');
if ($inactivityCloseMinutes < 5) { $inactivityCloseMinutes = 15; }
if ($inactivityWarnMinutes < 3 || $inactivityWarnMinutes >= $inactivityCloseMinutes) {
    $inactivityWarnMinutes = max(3, $inactivityCloseMinutes - 3);
}
$ticketDisplayEnabled = lc_ticket_display_enabled($accountId);
$ticketResumeEnabled = lc_ticket_resume_enabled($accountId);
$adminTimezone = function_exists('lc_account_timezone') ? lc_account_timezone($accountId) : 'UTC';
$timezoneOptions = function_exists('lc_timezone_options') ? lc_timezone_options() : ['UTC' => 'UTC'];
$mailSettings = function_exists('lc_mail_settings') ? lc_mail_settings($accountId) : [];
$mailFrom = $mailSettings['mail_from'] ?? '';
$mailFromName = $mailSettings['mail_from_name'] ?? '';
$smtpEnabled = ($mailSettings['smtp_enabled'] ?? '0') === '1';
$smtpHost = $mailSettings['smtp_host'] ?? '';
$smtpPort = $mailSettings['smtp_port'] ?? '587';
$smtpUser = $mailSettings['smtp_user'] ?? '';
$smtpEnc = $mailSettings['smtp_encryption'] ?? 'tls';
$smtpPassSet = trim((string) ($mailSettings['smtp_pass'] ?? '')) !== '';

$pageTitle = 'Settings';
$activeNav = 'settings';
$extraScript = 'admin-settings.js';
require __DIR__ . '/includes/header.php';
?>

<div class="lc-settings-page">
    <?php if ($message): ?><div class="lc-alert lc-alert-success lc-settings-alert"><i class="ti ti-circle-check"></i> <?= lc_sanitize($message) ?></div><?php endif; ?>
    <?php if ($error): ?><div class="lc-alert lc-alert-error lc-settings-alert"><i class="ti ti-alert-circle"></i> <?= lc_sanitize($error) ?></div><?php endif; ?>

    <div class="lc-hero lc-hero-pro lc-hero-settings">
        <div class="lc-hero-glow lc-hero-glow-1"></div>
        <div class="lc-hero-glow lc-hero-glow-2"></div>
        <div class="lc-hero-main">
            <div class="lc-hero-eyebrow"><i class="ti ti-adjustments"></i> Control Center</div>
            <h1 class="lc-hero-title">Settings</h1>
            <p class="lc-hero-sub">One section at a time. Widget look and the pre-chat form are set separately on each brand.</p>
            <div class="lc-hero-actions">
                <a href="<?= lc_admin_url('brands') ?>" class="lc-hero-chip"><i class="ti ti-tags"></i> Brand widgets</a>
                <a href="#lc-settings-security" class="lc-hero-chip"><i class="ti ti-shield"></i> Security</a>
            </div>
        </div>
        <div class="lc-hero-metrics lc-hero-metrics-4">
            <div class="lc-hero-metric">
                <span class="lc-hero-metric-val"><?= $pollDisabled ? 'Off' : $pollMs ?></span>
                <span class="lc-hero-metric-label"><?= $pollDisabled ? 'Poll disabled' : 'Poll (ms)' ?></span>
            </div>
            <div class="lc-hero-metric is-accent">
                <span class="lc-hero-metric-val"><?= count($blockedCountries) ?></span>
                <span class="lc-hero-metric-label">Countries</span>
            </div>
            <div class="lc-hero-metric">
                <span class="lc-hero-metric-val"><?= count($blockedIps) ?></span>
                <span class="lc-hero-metric-label">Blocked IPs</span>
            </div>
            <div class="lc-hero-metric">
                <span class="lc-hero-metric-val"><?= $ticketDisplayEnabled ? 'On' : 'Off' ?></span>
                <span class="lc-hero-metric-label">Ticket ID</span>
            </div>
        </div>
    </div>

    <div class="lc-settings-shell">
    <nav class="lc-settings-nav" aria-label="Settings sections">
        <a href="#lc-settings-system" class="lc-settings-nav-link is-active"><i class="ti ti-settings"></i> System</a>
        <a href="#lc-settings-notify" class="lc-settings-nav-link"><i class="ti ti-bell"></i> Notifications</a>
        <a href="#lc-settings-sidebar" class="lc-settings-nav-link"><i class="ti ti-layout-sidebar-right"></i> Sidebar</a>
        <a href="#lc-settings-email" class="lc-settings-nav-link"><i class="ti ti-mail"></i> Email</a>
        <a href="#lc-settings-tickets" class="lc-settings-nav-link"><i class="ti ti-ticket"></i> Tickets</a>
        <a href="#lc-settings-geo" class="lc-settings-nav-link"><i class="ti ti-world-off"></i> Countries</a>
        <a href="#lc-settings-security" class="lc-settings-nav-link"><i class="ti ti-ban"></i> IP Block</a>
    </nav>
