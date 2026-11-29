<?php
/** Split from brand.php part 1 */
function lc_brands_table_exists(): bool
{
    try {
        lc_db()->query('SELECT 1 FROM brands LIMIT 1');
        return true;
    } catch (Throwable $e) {
        return false;
    }
}

function lc_ensure_brand_widget_columns(): void
{
    static $done = false;
    if ($done) {
        return;
    }
    $done = true;
    if (!lc_brands_table_exists()) {
        return;
    }
    try {
        lc_db()->exec("ALTER TABLE brands ADD COLUMN widget_theme VARCHAR(10) NOT NULL DEFAULT 'dark'");
    } catch (Throwable $e) {
    }
    try {
        lc_db()->exec('ALTER TABLE brands ADD COLUMN start_chat_greeting TINYINT(1) NOT NULL DEFAULT 1');
    } catch (Throwable $e) {
    }
    try {
        lc_db()->exec("ALTER TABLE brands ADD COLUMN start_chat_greeting_message VARCHAR(1000) NOT NULL DEFAULT 'Hello How are you doing?'");
    } catch (Throwable $e) {
    }
    try {
        // 1 = show “Keep chatting?” sheet before minimize; 0 = minimize immediately
        lc_db()->exec('ALTER TABLE brands ADD COLUMN minimize_confirm_enabled TINYINT(1) NOT NULL DEFAULT 1');
    } catch (Throwable $e) {
    }
    if (function_exists('lc_ensure_brand_prechat_columns')) {
        lc_ensure_brand_prechat_columns();
    }
}

function lc_brand_minimize_confirm_enabled(array $brand): bool
{
    lc_ensure_brand_widget_columns();
    if (!array_key_exists('minimize_confirm_enabled', $brand)) {
        return true;
    }

    return (int) $brand['minimize_confirm_enabled'] === 1;
}

function lc_brand_start_chat_greeting_enabled(array $brand): bool
{
    lc_ensure_brand_widget_columns();
    if (!array_key_exists('start_chat_greeting', $brand)) {
        return true;
    }

    return (int) $brand['start_chat_greeting'] === 1;
}

function lc_brand_start_chat_greeting_message(array $brand): string
{
    lc_ensure_brand_widget_columns();
    if (!array_key_exists('start_chat_greeting_message', $brand)) {
        return 'Hello How are you doing?';
    }
    $text = trim((string) $brand['start_chat_greeting_message']);
    if (function_exists('mb_substr')) {
        return mb_substr($text, 0, 1000);
    }

    return substr($text, 0, 1000);
}

function lc_ensure_brands_schema(): void
{
    if (lc_brands_table_exists()) {
        lc_ensure_brand_widget_columns();
        return;
    }

    $pdo = lc_db();
    $pdo->exec(file_get_contents(__DIR__ . '/../install/upgrade_brands.sql'));

    try {
        $pdo->exec('ALTER TABLE conversations ADD COLUMN brand_id INT UNSIGNED NULL AFTER visitor_id');
    } catch (Throwable $e) {
        // column may exist
    }
    try {
        $pdo->exec('ALTER TABLE conversations ADD INDEX idx_brand (brand_id)');
    } catch (Throwable $e) {
    }
    try {
        $pdo->exec('ALTER TABLE agents ADD COLUMN brand_id INT UNSIGNED NULL AFTER role');
    } catch (Throwable $e) {
    }
    try {
        $pdo->exec('ALTER TABLE canned_replies ADD COLUMN brand_id INT UNSIGNED NULL AFTER message');
    } catch (Throwable $e) {
    }

    $defaultId = (int) $pdo->query("SELECT id FROM brands WHERE brand_key = 'default' LIMIT 1")->fetchColumn();
    if ($defaultId) {
        $pdo->exec("UPDATE conversations SET brand_id = {$defaultId} WHERE brand_id IS NULL");
    }
}

function lc_slug_key(string $name): string
{
    $key = strtolower(trim(preg_replace('/[^a-z0-9]+/', '-', $name), '-'));
    if ($key === '') {
        $key = 'brand-' . substr(bin2hex(random_bytes(4)), 0, 8);
    }
    return $key;
}

function lc_unique_brand_key(string $base, ?int $excludeId = null): string
{
    $db = lc_db();
    $key = $base;
    $n = 1;
    while (true) {
        $sql = 'SELECT id FROM brands WHERE brand_key = ?';
        $params = [$key];
        if ($excludeId) {
            $sql .= ' AND id != ?';
            $params[] = $excludeId;
        }
        $stmt = $db->prepare($sql);
        $stmt->execute($params);
        if (!$stmt->fetch()) {
            return $key;
        }
        $key = $base . '-' . $n;
        $n++;
    }
}

function lc_get_brand(int $id): ?array
{
    $stmt = lc_db()->prepare('SELECT * FROM brands WHERE id = ? LIMIT 1');
    $stmt->execute([$id]);
    $row = $stmt->fetch();
    return $row ?: null;
}

function lc_get_brand_by_key(string $key): ?array
{
    $stmt = lc_db()->prepare('SELECT * FROM brands WHERE brand_key = ? AND is_active = 1 LIMIT 1');
    $stmt->execute([$key]);
    $row = $stmt->fetch();
    return $row ?: null;
}

function lc_get_all_brands(bool $activeOnly = false, ?int $accountId = null): array
{
    lc_ensure_brands_schema();
    if (function_exists('lc_ensure_accounts_schema')) {
        lc_ensure_accounts_schema();
    }
    $sql = 'SELECT * FROM brands';
    $where = [];
    $params = [];
    if ($accountId !== null && $accountId > 0) {
        $where[] = 'account_id = ?';
        $params[] = $accountId;
    }
    if ($activeOnly) {
        $where[] = 'is_active = 1';
    }
    if ($where) {
        $sql .= ' WHERE ' . implode(' AND ', $where);
    }
    $sql .= ' ORDER BY name ASC';
    if ($params) {
        $stmt = lc_db()->prepare($sql);
        $stmt->execute($params);
        return $stmt->fetchAll();
    }
    return lc_db()->query($sql)->fetchAll();
}
