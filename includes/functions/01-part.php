<?php
/** Split from functions.php part 1 */
function lc_cors_headers(): void
{
    // Always emit from PHP — never depend on nginx/aaPanel/client-site CORS config.
    if (function_exists('lc_emit_cors_headers')) {
        lc_emit_cors_headers();
    } elseif (!headers_sent()) {
        header_remove('Access-Control-Allow-Origin');
        header('Access-Control-Allow-Origin: *');
        header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
        header('Access-Control-Allow-Headers: Content-Type, Authorization, X-Requested-With, ngrok-skip-browser-warning');
        header('Access-Control-Max-Age: 86400');
        header('Vary: Origin');
    }
    if (($_SERVER['REQUEST_METHOD'] ?? '') === 'OPTIONS') {
        http_response_code(204);
        exit;
    }
}

function lc_json(array $data, int $code = 200): void
{
    // Drop any prior notices/BOM so fetch().json() / JSON.parse never fails
    while (ob_get_level() > 0) {
        @ob_end_clean();
    }
    // Re-assert CORS on every JSON response (covers fatals recovered mid-request).
    if (function_exists('lc_cors_headers')) {
        lc_cors_headers();
    }
    if (!headers_sent()) {
        http_response_code($code);
        header('Content-Type: application/json; charset=utf-8');
        header('Connection: close');
    }
    $body = json_encode($data);
    if ($body === false) {
        $body = '{"success":false,"error":"Server error"}';
        if (!headers_sent()) {
            http_response_code(500);
        }
    }
    // Content-Length lets Apache/nginx release the client before shutdown work
    // (realtime fanout) — critical so the widget clock clears immediately.
    if (!headers_sent()) {
        header('Content-Length: ' . strlen($body));
    }
    echo $body;
    if (function_exists('fastcgi_finish_request')) {
        @fastcgi_finish_request();
    } elseif (function_exists('litespeed_finish_request')) {
        @litespeed_finish_request();
    } else {
        if (function_exists('session_write_close')) {
            @session_write_close();
        }
        @flush();
    }
    exit;
}

function lc_input(string $key, $default = null)
{
    return $_POST[$key] ?? $_GET[$key] ?? $default;
}

function lc_sanitize(?string $value): string
{
    $value = trim(lc_plain_text((string) $value));
    return htmlspecialchars($value, ENT_QUOTES, 'UTF-8');
}

function lc_plain_text(?string $text): string
{
    return strtr((string) $text, [
        "\u{2014}" => '-',
        "\u{2013}" => '-',
        "\u{2012}" => '-',
        "\u{2026}" => '...',
        "\u{00A0}" => ' ',
        "\u{2018}" => "'",
        "\u{2019}" => "'",
        "\u{201C}" => '"',
        "\u{201D}" => '"',
        "\u{00B7}" => '|',
        "\u{2192}" => '->',
        "\u{FFFD}" => '',
    ]);
}

function lc_preview(?string $text, int $width = 72): string
{
    $text = trim(lc_plain_text($text));
    if ($text === '') {
        return '-';
    }
    if (function_exists('mb_strimwidth')) {
        return mb_strimwidth($text, 0, $width, '...', 'UTF-8');
    }
    if (strlen($text) > $width) {
        return rtrim(substr($text, 0, max(0, $width - 3))) . '...';
    }
    return $text;
}

function lc_base_url(): string
{
    static $resolved = null;
    if ($resolved !== null) {
        return $resolved;
    }

    if (PHP_SAPI === 'cli') {
        if (defined('LC_PUBLIC_BASE_URL') && LC_PUBLIC_BASE_URL !== '') {
            $resolved = rtrim((string) LC_PUBLIC_BASE_URL, '/');
            return $resolved;
        }
        $resolved = defined('LC_BASE_URL') ? rtrim((string) LC_BASE_URL, '/') : '';
        return $resolved;
    }

    $protocol = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') ? 'https' : 'http';
    if (!empty($_SERVER['HTTP_X_FORWARDED_PROTO'])) {
        $fwd = strtolower(trim(explode(',', (string) $_SERVER['HTTP_X_FORWARDED_PROTO'])[0]));
        if ($fwd === 'http' || $fwd === 'https') {
            $protocol = $fwd;
        }
    }
    $host = (string) ($_SERVER['HTTP_HOST'] ?? '');
    $scriptDir = str_replace('\\', '/', dirname($_SERVER['SCRIPT_NAME'] ?? ''));
    $basePath = preg_replace('#/(admin|api|widget|install|superadmin)(/.*)?$#', '', $scriptDir);
    $basePath = rtrim((string) $basePath, '/');

    if ($host !== '' && $host !== 'localhost' && $host !== '127.0.0.1') {
        // Production hosts always use HTTPS
        if (stripos($host, '3knotsdigital.com') !== false) {
            $protocol = 'https';
        }
        $resolved = $protocol . '://' . $host . $basePath;
        return $resolved;
    }

    if (defined('LC_PUBLIC_BASE_URL') && LC_PUBLIC_BASE_URL !== '') {
        $resolved = rtrim((string) LC_PUBLIC_BASE_URL, '/');
        return $resolved;
    }

    $resolved = defined('LC_BASE_URL') ? rtrim((string) LC_BASE_URL, '/') : ($protocol . '://localhost' . $basePath);
    return $resolved;
}

function lc_notify_base_url(): string
{
    return 'https://livechat.360cloud.site';
}

function lc_url(string $path = '', array $query = []): string
{
    $path = trim(str_replace('\\', '/', $path), '/');
    if ($path === '' || $path === 'index') {
        $path = 'index.php';
    } elseif (substr($path, -4) !== '.php') {
        if (substr($path, -6) === '/index') {
            $path .= '.php';
        } else {
            $path .= '.php';
        }
    }

    $url = rtrim(lc_base_url(), '/') . '/' . $path;

    $query = array_filter($query, static function ($value) {
        return $value !== null && $value !== '';
    });
    if ($query !== []) {
        $url .= '?' . http_build_query($query);
    }

    return $url;
}
