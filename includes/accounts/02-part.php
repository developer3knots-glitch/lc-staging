<?php
/** Split from accounts.php part 2 */
function lc_migrate_legacy_account(): void
{
    $pdo = lc_db();
    if ((int) $pdo->query('SELECT COUNT(*) FROM accounts')->fetchColumn() > 0) {
        $firstId = (int) $pdo->query('SELECT id FROM accounts ORDER BY id ASC LIMIT 1')->fetchColumn();
        if ($firstId > 0) {
            // Orphan brands/settings stay with primary workspace
            $pdo->prepare('UPDATE brands SET account_id = ? WHERE account_id IS NULL')->execute([$firstId]);
            $pdo->prepare('UPDATE canned_replies SET account_id = ? WHERE account_id IS NULL')->execute([$firstId]);
            try {
                $pdo->prepare('UPDATE blocked_ips SET account_id = ? WHERE account_id IS NULL')->execute([$firstId]);
            } catch (Throwable $e) {
            }
            // Team agents without account join primary; signup admins are repaired below
            $pdo->prepare("UPDATE agents SET account_id = ? WHERE account_id IS NULL AND role = 'agent'")->execute([$firstId]);
        }
        lc_repair_non_owner_admin_workspaces();
        return;
    }

    $owner = $pdo->query("SELECT id, name FROM agents WHERE role = 'admin' ORDER BY id ASC LIMIT 1")->fetch();
    if (!$owner) {
        $owner = $pdo->query('SELECT id, name FROM agents ORDER BY id ASC LIMIT 1')->fetch();
    }
    if (!$owner) {
        return;
    }

    $company = 'Primary Workspace';
    try {
        $site = $pdo->query("SELECT setting_value FROM settings WHERE setting_key = 'site_name' LIMIT 1")->fetchColumn();
        if (is_string($site) && trim($site) !== '') {
            $company = trim($site);
        }
    } catch (Throwable $e) {
    }

    $slug = lc_unique_account_slug(lc_slug_key($company));
    $ins = $pdo->prepare('INSERT INTO accounts (company_name, slug, owner_agent_id, is_active) VALUES (?, ?, ?, 1)');
    $ins->execute([$company, $slug, (int) $owner['id']]);
    $accountId = (int) $pdo->lastInsertId();

    // Owner + team agents only — other admins get their own workspace in repair
    $pdo->prepare('UPDATE agents SET account_id = ? WHERE id = ?')->execute([$accountId, (int) $owner['id']]);
    $pdo->prepare("UPDATE agents SET account_id = ? WHERE account_id IS NULL AND role = 'agent'")->execute([$accountId]);
    $pdo->prepare('UPDATE brands SET account_id = ? WHERE account_id IS NULL')->execute([$accountId]);
    $pdo->prepare('UPDATE canned_replies SET account_id = ? WHERE account_id IS NULL')->execute([$accountId]);
    try {
        $pdo->prepare('UPDATE blocked_ips SET account_id = ? WHERE account_id IS NULL')->execute([$accountId]);
    } catch (Throwable $e) {
    }

    $keys = ['auto_assign', 'poll_interval_ms', 'prechat_form_enabled', 'ticket_display_enabled', 'ticket_resume_enabled', 'blocked_countries', 'inactivity_close_enabled', 'inactivity_close_minutes', 'inactivity_warn_minutes'];
    foreach ($keys as $key) {
        try {
            $val = $pdo->prepare('SELECT setting_value FROM settings WHERE setting_key = ? LIMIT 1');
            $val->execute([$key]);
            $row = $val->fetchColumn();
            if ($row !== false && $row !== null) {
                $pdo->prepare('INSERT IGNORE INTO account_settings (account_id, setting_key, setting_value) VALUES (?, ?, ?)')
                    ->execute([$accountId, $key, (string) $row]);
            }
        } catch (Throwable $e) {
        }
    }


    // Force manual assign once more (v2): inbox poll was still auto-joining when setting stayed on.
    try {
        $mig = $pdo->prepare("SELECT setting_value FROM settings WHERE setting_key = 'manual_assign_migrated_v2' LIMIT 1");
        $mig->execute();
        $flag = (string) ($mig->fetchColumn() ?: '0');
        if ($flag !== '1') {
            try { $pdo->exec("UPDATE account_settings SET setting_value = '0' WHERE setting_key = 'auto_assign'"); } catch (Throwable $e) {}
            try { $pdo->exec("UPDATE settings SET setting_value = '0' WHERE setting_key = 'auto_assign'"); } catch (Throwable $e) {}
            try {
                $pdo->prepare("INSERT INTO settings (setting_key, setting_value) VALUES ('auto_assign', '0')
                    ON DUPLICATE KEY UPDATE setting_value = '0'")->execute();
            } catch (Throwable $e) {}
            try {
                $pdo->prepare("INSERT INTO settings (setting_key, setting_value) VALUES ('manual_assign_migrated_v2', '1')
                    ON DUPLICATE KEY UPDATE setting_value = '1'")->execute();
            } catch (Throwable $e) {
                try {
                    $pdo->prepare("INSERT IGNORE INTO settings (setting_key, setting_value) VALUES ('manual_assign_migrated_v2', '1')")->execute();
                } catch (Throwable $e2) {}
            }
        }
    } catch (Throwable $e) {
    }
    lc_repair_non_owner_admin_workspaces();
}

function lc_repair_non_owner_admin_workspaces(): void
{
    static $done = false;
    if ($done) {
        return;
    }
    $done = true;

    try {
        $pdo = lc_db();
        $admins = $pdo->query("SELECT id, name, email, account_id FROM agents WHERE role = 'admin' AND is_active = 1")->fetchAll();
        foreach ($admins as $admin) {
            try {
                $accountId = isset($admin['account_id']) ? (int) $admin['account_id'] : 0;
                if ($accountId > 0) {
                    $stmt = $pdo->prepare('SELECT owner_agent_id FROM accounts WHERE id = ? LIMIT 1');
                    $stmt->execute([$accountId]);
                    $ownerId = (int) $stmt->fetchColumn();
                    if ($ownerId === (int) $admin['id']) {
                        continue;
                    }
                }
                lc_create_workspace_for_existing_agent($admin);
            } catch (Throwable $e) {
            }
        }
    } catch (Throwable $e) {
    }
}

function lc_create_workspace_for_existing_agent(array $agent): int
{
    try {
        lc_ensure_brands_schema();
        $pdo = lc_db();
        $agentId = (int) $agent['id'];
        if ($agentId < 1) {
            return 0;
        }
        $name = trim((string) ($agent['name'] ?? 'Workspace'));
        $company = $name !== '' ? ($name . ' Workspace') : 'My Workspace';
        $slug = lc_unique_account_slug(lc_slug_key($company . '-' . $agentId));

        $ins = $pdo->prepare('INSERT INTO accounts (company_name, slug, owner_agent_id, is_active) VALUES (?, ?, ?, 1)');
        $ins->execute([$company, $slug, $agentId]);
        $accountId = (int) $pdo->lastInsertId();
        if ($accountId < 1) {
            return 0;
        }

        $pdo->prepare('UPDATE agents SET account_id = ?, brand_id = NULL WHERE id = ?')->execute([$accountId, $agentId]);
        $pdo->prepare('UPDATE accounts SET owner_agent_id = ? WHERE id = ?')->execute([$agentId, $accountId]);

        try {
            $brandKey = lc_unique_brand_key(lc_slug_key($company . '-' . $agentId));
            $pdo->prepare('INSERT INTO brands (account_id, name, brand_key, widget_color, welcome_message, offline_message) VALUES (?, ?, ?, ?, ?, ?)')
                ->execute([
                    $accountId,
                    $company,
                    $brandKey,
                    '#6FD943',
                    'Hi! How can we help you today?',
                    'We are currently offline. Leave a message and we will get back to you.',
                ]);
        } catch (Throwable $e) {
            // Brand optional — agent still has workspace
        }

        $defaults = [
            'auto_assign' => '0',
            'poll_interval_ms' => '1500',
            'inactivity_close_enabled' => '1',
            'inactivity_close_minutes' => '15',
            'inactivity_warn_minutes' => '12',
            'prechat_form_enabled' => '0',
            'ticket_display_enabled' => '0',
            'ticket_resume_enabled' => '0',
            'blocked_countries' => '[]',
        ];
        try {
            $setStmt = $pdo->prepare('INSERT INTO account_settings (account_id, setting_key, setting_value) VALUES (?, ?, ?)');
            foreach ($defaults as $k => $v) {
                $setStmt->execute([$accountId, $k, $v]);
            }
        } catch (Throwable $e) {
        }

        return $accountId;
    } catch (Throwable $e) {
        return 0;
    }
}
