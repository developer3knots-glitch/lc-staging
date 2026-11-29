    $recentFormatted = [];
    foreach ($recent as $r) {
        $msg = $r['last_msg'] ?? '-';
        if (function_exists('lc_plain_text')) {
            $msg = lc_plain_text((string) $msg);
        }
        if (function_exists('mb_strimwidth')) {
            $msg = mb_strimwidth($msg, 0, 72, '...');
        } elseif (strlen($msg) > 72) {
            $msg = substr($msg, 0, 72) . '...';
        }
        $name = $r['visitor_name'] ?: 'Visitor';
        $device = function_exists('lc_parse_user_agent')
            ? lc_parse_user_agent((string) ($r['visitor_user_agent'] ?? ''))
            : ['device' => 'Unknown', 'os' => 'Unknown', 'browser' => 'Unknown', 'label' => 'Unknown'];
        $rAgentId = (int) ($r['agent_id'] ?? 0);
        $canSupervise = ($r['status'] === 'active' && $rAgentId > 0 && $rAgentId !== $agentId);
        $transferredToMe = ($r['status'] === 'active'
            && (int) ($r['transferred_to_agent_id'] ?? 0) === $agentId
            && $rAgentId === $agentId);
        $recentFormatted[] = [
            'id' => (int) $r['id'],
            'agent_id' => $rAgentId,
            'can_supervise' => $canSupervise,
            'is_supervising' => $canSupervise && isset($supervisedIds[(int) $r['id']]),
            'transferred_to_me' => $transferredToMe,
            'visitor_name' => $name,
            'visitor_initials' => lc_avatar_initials($name),
            'brand_name' => $r['brand_name'] ?? '',
            'visitor_ip' => $r['visitor_ip'] ?? '',
            'visitor_country' => lc_visitor_place_label($r),
            'device' => $device['device'] ?? 'Unknown',
            'device_os' => $device['os'] ?? 'Unknown',
            'device_browser' => $device['browser'] ?? 'Unknown',
            'device_label' => $device['label'] ?? 'Unknown',
            'status' => $r['status'],
            'unread' => (int) ($r['unread'] ?? 0),
            'last_msg' => $msg,
            'last_message_at' => $r['last_message_at'] ? lc_to_iso8601($r['last_message_at']) : null,
            'started_at' => !empty($r['started_at']) ? lc_to_iso8601($r['started_at']) : null,
            'chat_url' => lc_admin_url('chats', ['id' => (int) $r['id']]),
            'supervise_url' => lc_admin_url('chats', ['id' => (int) $r['id'], 'supervise' => 1]),
        ];
    }

    $teamFormatted = [];
    foreach ($onlineAgentsList as $teamAgent) {
        $teamFormatted[] = [
            'name' => $teamAgent['name'],
            'status' => $teamAgent['status'],
            'avatar_html' => lc_avatar_html($teamAgent['avatar'] ?? null, $teamAgent['name'], 'lc-avatar lc-avatar-sm'),
        ];
    }

    $db->prepare("UPDATE agents SET last_seen = NOW() WHERE id = ? AND status != 'offline'")->execute([$agentId]);

    lc_json([
        'success' => true,
        'stats' => [
            'waiting' => $waiting,
            'browsing' => $browsing,
            'customers_online' => $customersOnline,
            'active' => $activeAll,
            'closed_today' => $closedTodayAll,
            'started_today' => $startedTodayAll,
            'online_agents' => $onlineAgents,
            'total_agents' => $totalAgents,
            'unread' => $unread,
        ],
        'week' => [
            'scope' => $scope,
            'total' => $weekTotal,
            'previous_total' => $weekPreviousTotal,
            'delta' => $weekDelta,
            'waiting' => (int) $scopeCounts['waiting'],
            'active' => (int) $scopeCounts['active'],
            'closed_today' => (int) $scopeCounts['closed_today'],
            'started_today' => (int) $scopeCounts['started_today'],
            'unread' => (int) $scopeCounts['unread'],
        ],
        'activity' => $activityChart,
        'team' => $teamFormatted,
        'recent' => $recentFormatted,
    ]);
} catch (Throwable $e) {
    lc_json(['success' => false, 'error' => 'Server error'], 500);
}
