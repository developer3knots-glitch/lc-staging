<?php
/**
 * Concatenate assets/js/admin-chat modules into one IIFE (CSP-safe classic script).
 * modules.json "file" may be nested: presence/badge.js, realtime/init.js, …
 */
header('Content-Type: application/javascript; charset=utf-8');
header('Cache-Control: public, max-age=60');

$dir = __DIR__ . '/admin-chat';
$manifestPath = $dir . '/modules.json';
if (!is_file($manifestPath)) {
    http_response_code(500);
    echo '/* missing admin-chat/modules.json */';
    exit;
}

$manifest = json_decode((string) file_get_contents($manifestPath), true);
if (!is_array($manifest) || !$manifest) {
    http_response_code(500);
    echo '/* invalid modules.json */';
    exit;
}

$root = realpath($dir);
if (!$root) {
    http_response_code(500);
    echo '/* missing admin-chat dir */';
    exit;
}

$parts = [];
foreach ($manifest as $row) {
    $rel = str_replace('\\', '/', (string) ($row['file'] ?? ''));
    $rel = preg_replace('#^admin-chat/#', '', $rel);
    $rel = ltrim($rel, '/');
    if ($rel === '' || strpos($rel, '..') !== false || !preg_match('/^[a-zA-Z0-9_.\-\/]+\.js$/', $rel)) {
        http_response_code(500);
        echo '/* bad module ' . $rel . ' */';
        exit;
    }
    $path = $root . DIRECTORY_SEPARATOR . str_replace('/', DIRECTORY_SEPARATOR, $rel);
    $real = realpath($path);
    if (!$real || strpos($real, $root) !== 0 || !is_file($real)) {
        http_response_code(500);
        echo '/* missing ' . $rel . ' */';
        exit;
    }
    $parts[] = rtrim((string) file_get_contents($real)) . "\n";
}

echo "/**\n * LiveChat admin-chat — assembled from assets/js/admin-chat\n */\n";
echo "(function () {\n";
echo "    'use strict';\n\n";
echo implode("\n", $parts);
echo "\n})();\n";
