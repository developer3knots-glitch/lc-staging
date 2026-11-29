<?php
error_reporting(E_ALL);
ini_set('display_errors', '1');

$files = [
    'includes/functions.php',
    'includes/auth.php',
    'includes/realtime.php',
    'includes/pageviews.php',
    'includes/security.php',
    'includes/blocking.php',
    'includes/mail.php',
    'includes/ip-resume.php',
    'admin/index.php',
    'api/widget-init.php',
];

foreach ($files as $f) {
    echo "=== $f ===\n";
    try {
        // Don't fully run admin pages (they redirect); just lint-parse via php -l style include of loaders only
        if (str_starts_with($f, 'admin/') || str_starts_with($f, 'api/')) {
            $src = file_get_contents($f);
            if ($src === false) {
                throw new RuntimeException('unreadable');
            }
            echo "readable bytes " . strlen($src) . "\n";
            continue;
        }
        require_once $f;
        echo "ok\n";
    } catch (Throwable $e) {
        echo 'FAIL: ' . $e->getMessage() . ' @ ' . $e->getFile() . ':' . $e->getLine() . "\n";
    }
}
