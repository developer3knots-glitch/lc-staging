<?php
header('Content-Type: application/javascript; charset=utf-8');
$dir = __DIR__ . '/lc-chat-attachments';
$man = json_decode((string) file_get_contents($dir . '/modules.json'), true) ?: [];
$strip = static function (string $code): string {
    $code = preg_replace('/^\xEF\xBB\xBF/', '', $code) ?? $code;
    if (preg_match('/^\s*\(function\s*\([^)]*\)\s*\{\s*/', $code)) {
        $code = preg_replace('/^\s*\(function\s*\([^)]*\)\s*\{\s*/', '', $code, 1) ?? $code;
        $code = preg_replace('/\}\s*\)\s*\(\s*\)\s*;\s*$/', '', $code) ?? $code;
    }
    return $code;
};
echo "(function () {\n'use strict';\n";
foreach ($man as $row) {
    $file = is_string($row) ? $row : ($row['file'] ?? '');
    if ($file === '' || !is_file($dir . '/' . $file)) continue;
    echo "\n/* ---- {$file} ---- */\n";
    echo $strip((string) file_get_contents($dir . '/' . $file));
    echo "\n";
}
echo "\n})();\n";
