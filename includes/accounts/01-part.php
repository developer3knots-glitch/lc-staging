<?php
/** Split from accounts.php part 1 */
function lc_accounts_table_exists(): bool
{
    try {
        lc_db()->query('SELECT 1 FROM accounts LIMIT 1');
        return true;
    } catch (Throwable $e) {
        return false;
    }
}

function lc_ensure_accounts_schema(): void
{
    static $done = false;
    static $running = false;
    if ($done || $running) {
        return;
    }
    $running = true;

    try {
        $pdo = lc_db();
        if (!lc_accounts_table_exists()) {
            $sqlFile = __DIR__ . '/../install/upgrade_accounts.sql';
            $sql = is_file($sqlFile) ? (string) file_get_contents($sqlFile) : '';
            if ($sql === '') {
                $pdo->exec("CREATE TABLE IF NOT EXISTS `accounts` (
                    `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
                    `company_name` VARCHAR(160) NOT NULL,
                    `slug` VARCHAR(80) NOT NULL,
                    `owner_agent_id` INT UNSIGNED NULL,
                    `is_active` TINYINT(1) NOT NULL DEFAULT 1,
                    `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                    PRIMARY KEY (`id`),
                    UNIQUE KEY `idx_account_slug` (`slug`)
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");
            } else {
                foreach (array_filter(array_map('trim', explode(';', $sql))) as $statement) {
                    if ($statement !== '') {
                        try {
                            $pdo->exec($statement);
                        } catch (Throwable $e) {
                        }
                    }
                }
            }
        }

        // Always ensure account_settings exists (partial migrations may create accounts only)
        try {
            $pdo->exec("CREATE TABLE IF NOT EXISTS `account_settings` (
                `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
                `account_id` INT UNSIGNED NOT NULL,
                `setting_key` VARCHAR(80) NOT NULL,
                `setting_value` TEXT NULL,
                PRIMARY KEY (`id`),
                UNIQUE KEY `idx_account_setting` (`account_id`, `setting_key`),
                KEY `idx_account_settings_account` (`account_id`)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");
        } catch (Throwable $e) {
        }
        try {
            $pdo->exec('ALTER TABLE account_settings ADD UNIQUE KEY `idx_account_setting` (`account_id`, `setting_key`)');
        } catch (Throwable $e) {
        }

        try {
            $pdo->exec('ALTER TABLE agents ADD COLUMN account_id INT UNSIGNED NULL AFTER id');
        } catch (Throwable $e) {
        }
        try {
            $pdo->exec('ALTER TABLE brands ADD COLUMN account_id INT UNSIGNED NULL AFTER id');
        } catch (Throwable $e) {
        }
        try {
            $pdo->exec('ALTER TABLE canned_replies ADD COLUMN account_id INT UNSIGNED NULL AFTER id');
        } catch (Throwable $e) {
        }
        try {
            $pdo->exec('ALTER TABLE agents ADD INDEX idx_agent_account (account_id)');
        } catch (Throwable $e) {
        }
        try {
            $pdo->exec('ALTER TABLE brands ADD INDEX idx_brand_account (account_id)');
        } catch (Throwable $e) {
        }
        try {
            $pdo->exec('ALTER TABLE canned_replies ADD INDEX idx_canned_account (account_id)');
        } catch (Throwable $e) {
        }

        try {
            $pdo->exec('ALTER TABLE blocked_ips ADD COLUMN account_id INT UNSIGNED NULL AFTER id');
        } catch (Throwable $e) {
        }
        try {
            $pdo->exec('ALTER TABLE blocked_ips DROP INDEX uniq_ip');
        } catch (Throwable $e) {
        }
        try {
            $pdo->exec('ALTER TABLE blocked_ips ADD UNIQUE KEY uniq_account_ip (account_id, ip_address)');
        } catch (Throwable $e) {
        }
        try {
            $pdo->exec('ALTER TABLE blocked_ips ADD INDEX idx_blocked_account (account_id)');
        } catch (Throwable $e) {
        }

        try {
            lc_migrate_legacy_account();
        } catch (Throwable $e) {
        }
    } catch (Throwable $e) {
        // Never break admin login on schema setup
    }

    $done = true;
    $running = false;
}
