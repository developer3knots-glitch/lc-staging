<?php
/** Split from realtime.php part 1 */
function lc_realtime_local_config(): ?array
{
    static $cache = null;
    static $loaded = false;
    if ($loaded) {
        return $cache;
    }
    $loaded = true;
    $path = __DIR__ . '/../config.realtime.local.php';
    if (!is_file($path)) {
        $cache = null;

        return null;
    }
    $data = include $path;
    if (!is_array($data)) {
        $cache = null;

        return null;
    }
    $cache = $data;

    return $cache;
}

function lc_realtime_secret(): string
{
    $local = lc_realtime_local_config();
    if (!empty($local['secret'])) {
        return (string) $local['secret'];
    }
    if (defined('LC_REALTIME_SECRET') && LC_REALTIME_SECRET !== '') {
        return (string) LC_REALTIME_SECRET;
    }

    return hash('sha256', (defined('LC_DB_PASS') ? LC_DB_PASS : '') . '|lc-realtime');
}

function lc_realtime_mode(): string
{
    $local = lc_realtime_local_config();
    if (!empty($local['mode'])) {
        $mode = strtolower((string) $local['mode']);

        return $mode === 'ws' ? 'ws' : 'poll';
    }
    $mode = defined('LC_REALTIME_MODE') ? strtolower((string) LC_REALTIME_MODE) : 'poll';

    return $mode === 'ws' ? 'ws' : 'poll';
}

function lc_realtime_auto_ws_url(): string
{
    $fwdHost = trim((string) ($_SERVER['HTTP_X_FORWARDED_HOST'] ?? ''));
    if ($fwdHost !== '') {
        $fwdHost = trim(explode(',', $fwdHost)[0]);
    }
    $host = $fwdHost !== '' ? $fwdHost : (string) ($_SERVER['HTTP_HOST'] ?? '');
    $https = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off');
    $fwd = strtolower(trim(explode(',', (string) ($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? ''))[0]));
    if ($fwd === 'https' || $fwd === 'wss') {
        $https = true;
    }

    if ($host === '' || preg_match('/^(localhost|127\.0\.0\.1)(:\d+)?$/i', $host)) {
        return 'ws://127.0.0.1:6001';
    }

    return ($https ? 'wss' : 'ws') . '://' . $host . '/lc-realtime';
}

function lc_realtime_ws_url(): string
{
    $local = lc_realtime_local_config();
    if (!empty($local['ws_url'])) {
        $url = rtrim((string) $local['ws_url'], '/');
        if ($url === 'auto') {
            return lc_realtime_auto_ws_url();
        }

        return $url;
    }

    if (defined('LC_REALTIME_WS_URL') && LC_REALTIME_WS_URL !== '' && LC_REALTIME_WS_URL !== 'auto') {
        return rtrim((string) LC_REALTIME_WS_URL, '/');
    }

    return lc_realtime_auto_ws_url();
}

function lc_realtime_publish_url(): string
{
    $urls = lc_realtime_publish_urls();

    return $urls[0] ?? '';
}

function lc_realtime_publish_urls(): array
{
    $out = [];
    $local = lc_realtime_local_config();
    if (!empty($local['publish_urls']) && is_array($local['publish_urls'])) {
        foreach ($local['publish_urls'] as $u) {
            $u = rtrim((string) $u, '/');
            if ($u !== '' && !in_array($u, $out, true)) {
                $out[] = $u;
            }
        }
    }
    if (!empty($local['publish_url'])) {
        $u = rtrim((string) $local['publish_url'], '/');
        if ($u !== '' && !in_array($u, $out, true)) {
            array_unshift($out, $u);
        }
    }
    if (defined('LC_REALTIME_PUBLISH_URL') && LC_REALTIME_PUBLISH_URL !== '') {
        $u = rtrim((string) LC_REALTIME_PUBLISH_URL, '/');
        if ($u !== '' && !in_array($u, $out, true)) {
            $out[] = $u;
        }
    }
    // Last-resort: same host via nginx (works even when PHP cannot hit 127.0.0.1:6001)
    $ws = lc_realtime_ws_url();
    if ($ws !== '') {
        $parts = parse_url(str_replace(['wss://', 'ws://'], ['https://', 'http://'], $ws));
        if (!empty($parts['host'])) {
            $scheme = (!empty($parts['scheme']) && $parts['scheme'] === 'http') ? 'http' : 'https';
            $fallback = $scheme . '://' . $parts['host'] . '/lc-realtime/publish';
            if (!in_array($fallback, $out, true)) {
                $out[] = $fallback;
            }
        }
    }

    return $out;
}

function lc_realtime_client_config(?int $brandId = null): array
{
    $mode = lc_realtime_mode();
    $wsUrl = lc_realtime_ws_url();

    if ($mode === 'ws' && $wsUrl === '') {
        $mode = 'poll';
    }

    // Never open a WS to a different host than this page (stops livechat.* → erp 503 loops).
    if ($mode === 'ws' && $wsUrl !== '') {
        $reqHost = trim((string) ($_SERVER['HTTP_HOST'] ?? ''));
        if ($reqHost !== '') {
            $reqHost = strtolower(explode(':', $reqHost)[0]);
            $wsHost = strtolower((string) (parse_url($wsUrl, PHP_URL_HOST) ?: ''));
            if ($wsHost !== '' && $wsHost !== $reqHost) {
                $mode = 'poll';
                $wsUrl = '';
            }
        }
    }

    return [
        'mode' => $mode,
        'wsUrl' => $mode === 'ws' ? $wsUrl : '',
        // Legacy fields kept for old clients; browser poll loops are hard-disabled.
        'pollFallbackMs' => 0,
        'backupPollMs' => 0,
    ];
}

function lc_realtime_channel_conversation(int $conversationId): string
{
    return 'conv:' . max(0, $conversationId);
}

function lc_realtime_channel_staff_conversation(int $conversationId): string
{
    return 'staff:conv:' . max(0, $conversationId);
}

function lc_realtime_channel_agent(int $agentId): string
{
    return 'agent:' . max(0, $agentId);
}

function lc_realtime_channel_brand_inbox(int $brandId): string
{
    return 'brand:' . max(0, $brandId) . ':inbox';
}
