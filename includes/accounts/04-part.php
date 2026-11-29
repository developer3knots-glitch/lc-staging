<?php
/** Split from accounts.php part 4 */
function lc_register_workspace(string $companyName, string $adminName, string $email, string $password): array
{
    lc_ensure_brands_schema();
    lc_ensure_accounts_schema();

    $companyName = trim($companyName);
    $adminName = trim($adminName);
    $email = trim(strtolower($email));

    if ($companyName === '') {
        $companyName = $adminName !== '' ? ($adminName . "'s Workspace") : 'My Workspace';
    }
    if ($adminName === '' || $email === '' || $password === '') {
        return ['success' => false, 'error' => 'Name, email and password are required.'];
    }
    if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
        return ['success' => false, 'error' => 'Please enter a valid email address.'];
    }
    if (strlen($password) < 6) {
        return ['success' => false, 'error' => 'Password must be at least 6 characters.'];
    }

    $db = lc_db();
    $exists = $db->prepare('SELECT id FROM agents WHERE email = ? LIMIT 1');
    $exists->execute([$email]);
    if ($exists->fetch()) {
        return ['success' => false, 'error' => 'An account with this email already exists.'];
    }

    $slug = lc_unique_account_slug(lc_slug_key($companyName));
    $db->beginTransaction();
    try {
        $insAccount = $db->prepare('INSERT INTO accounts (company_name, slug, is_active) VALUES (?, ?, 1)');
        $insAccount->execute([$companyName, $slug]);
        $accountId = (int) $db->lastInsertId();

        $hash = password_hash($password, PASSWORD_DEFAULT);
        $insAgent = $db->prepare("INSERT INTO agents (account_id, name, email, `password`, role, status, brand_id, is_active) VALUES (?, ?, ?, ?, 'admin', 'offline', NULL, 1)");
        $insAgent->execute([$accountId, $adminName, $email, $hash]);
        $agentId = (int) $db->lastInsertId();
        if ($agentId < 1) {
            throw new RuntimeException('Agent insert failed');
        }

        $db->prepare('UPDATE accounts SET owner_agent_id = ? WHERE id = ?')->execute([$agentId, $accountId]);

        $brandKey = lc_unique_brand_key(lc_slug_key($companyName));
        $insBrand = $db->prepare('INSERT INTO brands (account_id, name, brand_key, widget_color, welcome_message, offline_message) VALUES (?, ?, ?, ?, ?, ?)');
        $insBrand->execute([
            $accountId,
            $companyName,
            $brandKey,
            '#6FD943',
            'Hi! How can we help you today?',
            'We are currently offline. Leave a message and we will get back to you.',
        ]);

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
        $setStmt = $db->prepare('INSERT INTO account_settings (account_id, setting_key, setting_value) VALUES (?, ?, ?)');
        foreach ($defaults as $k => $v) {
            $setStmt->execute([$accountId, $k, $v]);
        }

        $db->commit();
        return ['success' => true, 'account_id' => $accountId, 'agent_id' => $agentId];
    } catch (Throwable $e) {
        $db->rollBack();
        return ['success' => false, 'error' => 'Could not create account. Please try again.'];
    }
}

function lc_account_brand_ids(int $accountId): array
{
    if ($accountId < 1) {
        return [];
    }
    lc_ensure_accounts_schema();
    $stmt = lc_db()->prepare('SELECT id FROM brands WHERE account_id = ?');
    $stmt->execute([$accountId]);
    return array_map('intval', $stmt->fetchAll(PDO::FETCH_COLUMN));
}
