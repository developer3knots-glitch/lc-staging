<?php
/** Split from superadmin.php part 5 */
function lc_superadmin_platform_stats(): array
{
    $out = [
        'users' => 0,
        'workspaces' => 0,
        'brands' => 0,
        'chats' => 0,
        'active_chats' => 0,
        'waiting_chats' => 0,
        'messages' => 0,
        'online_agents' => 0,
    ];
    try {
        $pdo = lc_db();
        $out['users'] = (int) $pdo->query('SELECT COUNT(*) FROM accounts WHERE owner_agent_id IS NOT NULL')->fetchColumn();
        $out['workspaces'] = (int) $pdo->query('SELECT COUNT(*) FROM accounts')->fetchColumn();
        $out['brands'] = (int) $pdo->query('SELECT COUNT(*) FROM brands')->fetchColumn();
        $out['chats'] = (int) $pdo->query('SELECT COUNT(*) FROM conversations')->fetchColumn();
        $out['active_chats'] = (int) $pdo->query("SELECT COUNT(*) FROM conversations WHERE status = 'active'")->fetchColumn();
        $out['waiting_chats'] = (int) $pdo->query("SELECT COUNT(*) FROM conversations WHERE status = 'waiting'")->fetchColumn();
        $out['messages'] = (int) $pdo->query('SELECT COUNT(*) FROM messages')->fetchColumn();
        $out['online_agents'] = (int) $pdo->query("SELECT COUNT(*) FROM agents WHERE status = 'online' AND is_active = 1")->fetchColumn();
    } catch (Throwable $e) {
    }
    return $out;
}
