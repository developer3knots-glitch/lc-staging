<?php
/**
 * Shared JS module bundler helpers — strips split IIFE/UMD wrappers then
 * re-wraps once so parts can be concatenated safely.
 */
function lc_js_bundle_strip(string $code, bool $isLast = false): string
{
    $code = preg_replace('/^\xEF\xBB\xBF/', '', $code) ?? $code;

    // Peel leading comments/whitespace until code or IIFE starts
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

    $hadOpen = false;
    if (preg_match('/^\(function\s*\([^)]*\)\s*\{/', $code)) {
        $code = preg_replace(
            '/^\(function\s*\([^)]*\)\s*\{\s*(?:[\'"]use strict[\'"]\s*;\s*)?/',
            '',
            $code,
            1
        ) ?? $code;
        $hadOpen = true;
    }

    // UMD close: })(typeof window !== 'undefined' ? window : this);
    $umdClose = '/\}\s*\)\s*\(\s*typeof\s+window\s*!==\s*[\'"]undefined[\'"]\s*\?\s*window\s*:\s*this\s*\)\s*;\s*$/';
    if (preg_match($umdClose, $code)) {
        $code = preg_replace($umdClose, '', $code) ?? $code;
    } elseif ($hadOpen) {
        // Same-file IIFE: strip matching })(); / })(window);
        $code = preg_replace(
            '/\}\s*\)\s*\(\s*(?:window|this|globalThis)?\s*\)\s*;\s*$/',
            '',
            $code
        ) ?? $code;
    } elseif ($isLast) {
        // Final chunk may hold only the original outer close
        $code = preg_replace('/\}\s*\)\s*\(\s*\)\s*;\s*$/', '', $code) ?? $code;
    }

    return rtrim($code) . "\n";
}

/**
 * Emit a CSP-safe classic script from modules.json under $dir.
 * @param string $dir Absolute path to modules folder
 * @param string $mode 'iife' => (function(){...})();  'umd' => (function(global){...})(window);
 */
function lc_js_bundle_emit(string $dir, string $mode = 'iife'): void
{
    header('Content-Type: application/javascript; charset=utf-8');
    header('Cache-Control: public, max-age=60');
    $manPath = $dir . DIRECTORY_SEPARATOR . 'modules.json';
    $man = is_file($manPath) ? (json_decode((string) file_get_contents($manPath), true) ?: []) : [];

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

    if ($mode === 'umd') {
        echo "(function (global) {\n'use strict';\n";
    } else {
        echo "(function () {\n'use strict';\n";
    }

    $n = count($files);
    foreach ($files as $i => [$file, $path]) {
        echo "\n/* ---- {$file} ---- */\n";
        echo lc_js_bundle_strip((string) file_get_contents($path), $i === $n - 1);
    }

    if ($mode === 'umd') {
        echo "\n})(typeof window !== 'undefined' ? window : this);\n";
    } else {
        echo "\n})();\n";
    }
}
