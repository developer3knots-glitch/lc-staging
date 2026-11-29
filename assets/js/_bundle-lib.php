<?php
/**
 * Shared JS module bundler helpers.
 */
function lc_js_bundle_strip_umd(string $code): string
{
    $code = preg_replace('/^\xEF\xBB\xBF/', '', $code) ?? $code;
    for ($i = 0; $i < 20; $i++) {
        $code = preg_replace('/^\s+/', '', $code) ?? $code;
        if (preg_match('/^\/\*/', $code)) {
            $code = preg_replace('/^\/\*[\s\S]*?\*\//', '', $code, 1) ?? $code;
            continue;
        }
        if (preg_match('/^\/\//', $code)) {
            $code = preg_replace('/^\/\/[^\n]*\n?/', '', $code, 1) ?? $code;
            continue;
        }
        break;
    }
    $code = preg_replace(
        '/^\(function\s*\([^)]*\)\s*\{\s*(?:[\'"]use strict[\'"]\s*;\s*)?/',
        '',
        $code,
        1
    ) ?? $code;
    $code = preg_replace(
        '/\}\s*\)\s*\(\s*typeof\s+window\s*!==\s*[\'"]undefined[\'"]\s*\?\s*window\s*:\s*this\s*\)\s*;\s*$/',
        '',
        $code
    ) ?? $code;
    $code = preg_replace('/\}\s*\)\s*\(\s*(?:window|this)\s*\)\s*;\s*$/', '', $code) ?? $code;
    return rtrim($code) . "\n";
}

/** Conservative strip used by admin desk bundles (split mid-function fragments). */
function lc_js_bundle_strip_iife(string $code, bool $isLast = false): string
{
    $code = preg_replace('/^\xEF\xBB\xBF/', '', $code) ?? $code;
    // Peel one leading block comment so "(function () {" after the banner is visible
    $code = preg_replace('/^\s*\/\*[\s\S]*?\*\//', '', $code, 1) ?? $code;
    $code = preg_replace('/^\s+/', '', $code) ?? $code;
    // Only strip a matching outer IIFE when THIS chunk owns both open + close.
    // Do NOT strip trailing })(); on last chunk alone — that often closes a nested
    // (function initX(){ ... })(); started in an earlier part (e.g. admin-history).
    if (preg_match('/^\(function\s*\(\s*\)\s*\{\s*/', $code)) {
        $code = preg_replace('/^\(function\s*\(\s*\)\s*\{\s*(?:[\'"]use strict[\'"]\s*;\s*)?/', '', $code, 1) ?? $code;
        $code = preg_replace('/\}\s*\)\s*\(\s*\)\s*;\s*$/', '', $code) ?? $code;
    }
    return $code;
}

function lc_js_bundle_emit(string $dir, string $mode = 'iife'): void
{
    header('Content-Type: application/javascript; charset=utf-8');
    header('Cache-Control: public, max-age=60');
    $manPath = $dir . DIRECTORY_SEPARATOR . 'modules.json';
    $man = is_file($manPath) ? (json_decode((string) file_get_contents($manPath), true) ?: []) : [];

    if ($mode === 'umd') {
        echo "(function (global) {\n'use strict';\n";
    } else {
        echo "(function () {\n'use strict';\n";
    }

    $files = [];
    foreach ($man as $row) {
        $file = is_string($row) ? $row : ($row['file'] ?? '');
        if ($file === '' || strpos($file, '..') !== false) {
            continue;
        }
        $path = $dir . DIRECTORY_SEPARATOR . str_replace('/', DIRECTORY_SEPARATOR, $file);
        if (is_file($path)) {
            $files[] = [$file, $path];
        }
    }
    $n = count($files);
    foreach ($files as $i => [$file, $path]) {
        echo "\n/* ---- {$file} ---- */\n";
        $raw = (string) file_get_contents($path);
        echo $mode === 'umd' ? lc_js_bundle_strip_umd($raw) : lc_js_bundle_strip_iife($raw, $i === $n - 1);
        echo "\n";
    }

    if ($mode === 'umd') {
        echo "\n})(typeof window !== 'undefined' ? window : this);\n";
    } else {
        echo "\n})();\n";
    }
}
