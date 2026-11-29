<?php
/** Split from security.php part 1 */
function lc_ensure_security_schema(): void
{
    static $done = false;
    if ($done) {
        return;
    }
    $done = true;
    $pdo = lc_db();
    try {
        $pdo->exec('ALTER TABLE conversations ADD COLUMN access_token VARCHAR(64) NULL AFTER page_url');
    } catch (Throwable $e) {
    }
    try {
        $pdo->exec('ALTER TABLE conversations ADD COLUMN opened_at DATETIME NULL AFTER access_token');
    } catch (Throwable $e) {
    }
    $pdo->exec("CREATE TABLE IF NOT EXISTS api_rate_limits (
        id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        rate_key VARCHAR(120) NOT NULL UNIQUE,
        hits INT UNSIGNED NOT NULL DEFAULT 1,
        window_start DATETIME NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
}

function lc_valid_public_ipv4(?string $ip): ?string
{
    $ip = trim((string) $ip);
    if ($ip === '' || !filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_IPV4 | FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE)) {
        return null;
    }

    return $ip;
}

function lc_ipv4_from_any(string $ip): ?string
{
    $ip = trim($ip);
    $public = lc_valid_public_ipv4($ip);
    if ($public !== null) {
        return $public;
    }
    if (stripos($ip, ':') !== false && preg_match('/(?:\:ffff:)?(\d{1,3}(?:\.\d{1,3}){3})$/i', $ip, $m)) {
        return lc_valid_public_ipv4($m[1]);
    }

    return null;
}

function lc_header_ips(string $header): array
{
    if (empty($_SERVER[$header])) {
        return [];
    }
    $ips = [];
    foreach (explode(',', (string) $_SERVER[$header]) as $part) {
        $ip = trim($part);
        if ($ip !== '' && filter_var($ip, FILTER_VALIDATE_IP)) {
            $ips[] = $ip;
        }
    }

    return $ips;
}

function lc_first_public_ip(array $ips): string
{
    foreach ($ips as $ip) {
        $v4 = lc_ipv4_from_any($ip);
        if ($v4 !== null) {
            return $v4;
        }
        if (filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_IPV6 | FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE)) {
            return $ip;
        }
    }

    return '';
}

function lc_client_ip(): string
{
    // Cloudflare on: CF-Connecting-IP is the visitor. Do not replace that
    // with X-Real-IP / REMOTE_ADDR, those are often the Cloudflare edge.
    // Cloudflare off: the first public address in X-Forwarded-For, X-Real-IP,
    // then REMOTE_ADDR. IPv4 wins inside a chain; IPv6 is used when that is
    // the only public address.
    $trusted = array_merge(
        lc_header_ips('HTTP_CF_CONNECTING_IP'),
        lc_header_ips('HTTP_TRUE_CLIENT_IP')
    );
    if ($trusted) {
        $cf = lc_best_public_ip(...$trusted);
        if ($cf !== '') {
            return $cf;
        }
    }

    foreach (['HTTP_X_FORWARDED_FOR', 'HTTP_X_REAL_IP', 'REMOTE_ADDR'] as $header) {
        $ip = lc_first_public_ip(lc_header_ips($header));
        if ($ip !== '') {
            return $ip;
        }
    }

    return '0.0.0.0';
}

function lc_resolve_visitor_ip(array $input = []): string
{
    $reported = lc_valid_public_ipv4($input['public_ipv4'] ?? '');
    if ($reported !== null) {
        return $reported;
    }

    return lc_client_ip();
}

function lc_is_local_ip(string $ip): bool
{
    return $ip === '127.0.0.1' || $ip === '::1' || $ip === '0.0.0.0' || str_starts_with($ip, '192.168.') || str_starts_with($ip, '10.');
}

function lc_resolve_country(string $ip): string
{
    return lc_resolve_geo($ip)['country'];
}

function lc_widget_honeypot_hit(array $input): bool
{
    foreach (['lc_hp', 'website_url', 'company_website'] as $key) {
        if (trim((string) ($input[$key] ?? '')) !== '') {
            return true;
        }
    }
    return false;
}

function lc_is_bot_user_agent(?string $ua): bool
{
    if ($ua === null || trim($ua) === '') {
        return true;
    }
    $ua = strtolower($ua);
    $bots = [
        'bot', 'crawl', 'spider', 'slurp', 'curl', 'wget', 'python-requests',
        'scrapy', 'headless', 'phantom', 'selenium', 'httpclient', 'java/',
        'libwww', 'postman', 'insomnia', 'ahrefs', 'semrush', 'bytespider',
    ];
    foreach ($bots as $needle) {
        if (str_contains($ua, $needle)) {
            return true;
        }
    }
    return false;
}
