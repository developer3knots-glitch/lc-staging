<?php
/** Split from accounts.php part 3 */
function lc_ensure_agent_workspace(array $agent): array
{
    try {
        lc_ensure_accounts_schema();
        $accountId = isset($agent['account_id']) ? (int) $agent['account_id'] : 0;
        if ($accountId > 0) {
            if (($agent['role'] ?? '') === 'admin') {
                $stmt = lc_db()->prepare('SELECT owner_agent_id FROM accounts WHERE id = ? LIMIT 1');
                $stmt->execute([$accountId]);
                $ownerId = (int) $stmt->fetchColumn();
                if ($ownerId > 0 && $ownerId !== (int) $agent['id']) {
                    $newId = lc_create_workspace_for_existing_agent($agent);
                    if ($newId > 0) {
                        $agent['account_id'] = $newId;
                    }
                }
            }
            return $agent;
        }

        if (($agent['role'] ?? '') === 'agent') {
            $firstId = (int) lc_db()->query('SELECT id FROM accounts ORDER BY id ASC LIMIT 1')->fetchColumn();
            if ($firstId > 0) {
                lc_db()->prepare('UPDATE agents SET account_id = ? WHERE id = ?')->execute([$firstId, (int) $agent['id']]);
                $agent['account_id'] = $firstId;
                return $agent;
            }
        }

        $newId = lc_create_workspace_for_existing_agent($agent);
        if ($newId > 0) {
            $agent['account_id'] = $newId;
        }
    } catch (Throwable $e) {
    }

    return $agent;
}

function lc_unique_account_slug(string $base): string
{
    $db = lc_db();
    $key = $base !== '' ? $base : 'workspace';
    $n = 1;
    $candidate = $key;
    while (true) {
        $stmt = $db->prepare('SELECT id FROM accounts WHERE slug = ? LIMIT 1');
        $stmt->execute([$candidate]);
        if (!$stmt->fetch()) {
            return $candidate;
        }
        $candidate = $key . '-' . $n;
        $n++;
    }
}

function lc_agent_account_id(?array $agent): int
{
    if (!$agent) {
        return 0;
    }
    return isset($agent['account_id']) && $agent['account_id'] !== null ? (int) $agent['account_id'] : 0;
}

function lc_current_account_id(): int
{
    $agent = function_exists('lc_auth_agent') ? lc_auth_agent() : null;
    return lc_agent_account_id($agent ?: null);
}

function lc_get_account(int $id): ?array
{
    lc_ensure_accounts_schema();
    $stmt = lc_db()->prepare('SELECT * FROM accounts WHERE id = ? LIMIT 1');
    $stmt->execute([$id]);
    $row = $stmt->fetch();
    return $row ?: null;
}

function &lc_account_setting_cache(): array
{
    static $cache = [];
    return $cache;
}

function lc_account_setting_cache_set(int $accountId, string $key, string $value): void
{
    $cache = &lc_account_setting_cache();
    $cache[$accountId . ':' . $key] = $value;
}

function lc_account_setting(int $accountId, string $key, $default = ''): string
{
    if ($accountId < 1) {
        return lc_setting($key, $default);
    }
    lc_ensure_accounts_schema();
    $cache = &lc_account_setting_cache();
    $ck = $accountId . ':' . $key;
    if (array_key_exists($ck, $cache)) {
        return $cache[$ck];
    }
    try {
        $stmt = lc_db()->prepare('SELECT setting_value FROM account_settings WHERE account_id = ? AND setting_key = ? LIMIT 1');
        $stmt->execute([$accountId, $key]);
        $row = $stmt->fetch();
        if ($row) {
            $cache[$ck] = (string) $row['setting_value'];
            return $cache[$ck];
        }
    } catch (Throwable $e) {
    }
    // Fallback to global defaults for first-time keys
    $fallback = lc_setting($key, $default);
    $cache[$ck] = (string) $fallback;
    return $cache[$ck];
}

function lc_set_account_setting(int $accountId, string $key, string $value): void
{
    if ($accountId < 1) {
        lc_set_setting($key, $value);
        return;
    }
    lc_ensure_accounts_schema();
    try {
        $stmt = lc_db()->prepare('
            INSERT INTO account_settings (account_id, setting_key, setting_value)
            VALUES (?, ?, ?)
            ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)
        ');
        $stmt->execute([$accountId, $key, $value]);
    } catch (Throwable $e) {
        // Table missing unique key / race: update then insert, then fall back to global settings
        try {
            $upd = lc_db()->prepare('UPDATE account_settings SET setting_value = ? WHERE account_id = ? AND setting_key = ?');
            $upd->execute([$value, $accountId, $key]);
            if ($upd->rowCount() < 1) {
                $ins = lc_db()->prepare('INSERT INTO account_settings (account_id, setting_key, setting_value) VALUES (?, ?, ?)');
                $ins->execute([$accountId, $key, $value]);
            }
        } catch (Throwable $e2) {
            lc_set_setting($key, $value);
        }
    }
    lc_account_setting_cache_set($accountId, $key, $value);
}
