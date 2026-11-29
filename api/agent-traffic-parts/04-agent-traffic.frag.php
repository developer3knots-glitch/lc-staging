        $conversationId = $row['conversation_id'] !== null ? (int) $row['conversation_id'] : null;
        $agentId = $row['agent_id'] !== null ? (int) $row['agent_id'] : 0;
        $agentName = (string) ($row['agent_name'] ?? '');
        $conversationStatusOut = $row['conversation_status'] ?? null;
        if ($mirrorChat && $sharedChat) {
            $conversationId = (int) $sharedChat['id'];
            $agentId = (int) $sharedChat['agent_id'];
            $agentName = (string) $sharedChat['agent_name'];
            $conversationStatusOut = (string) $sharedChat['conv_status'];
        }

        $visitors[] = [
            'visitor_id' => (int) $row['visitor_id'],
            'visitor_uid' => (string) ($row['visitor_uid'] ?? ''),
            'name' => $name,
            'initials' => lc_avatar_initials($name),
            'email' => (string) ($row['visitor_email'] ?? ''),
            'ip' => $ip,
            'ip_blocked' => $ipBlocked,
            'country' => $country,
            'country_code' => $countryCode,
            'device' => $device['device'] ?? 'Unknown',
            'device_os' => $device['os'] ?? 'Unknown',
            'device_browser' => $device['browser'] ?? 'Unknown',
            'device_label' => $device['label'] ?? 'Unknown',
            'page_url' => $pageUrl,
            'page_path' => $pagePath,
            'status' => $status,
            'activity_label' => $activity,
            'brand_id' => $resolvedBrandId,
            'brand_key' => $resolvedBrandKey,
            'start_chat_greeting' => !array_key_exists($resolvedBrandId, $greetingByBrand) || !empty($greetingByBrand[$resolvedBrandId]),
            'conversation_id' => $conversationId,
            'conversation_status' => $conversationStatusOut,
            'agent_id' => $agentId,
            'agent_name' => $agentName,
            'is_supervising' => $conversationId !== null && isset($supervisedIds[(int) $conversationId]),
            'brand_name' => (string) ($row['brand_name'] ?? ''),
            'time_on_pages_seconds' => $timeSec,
            'time_on_pages_label' => lc_format_duration_label($timeSec) ?: '0s',
            'last_seen' => !empty($row['last_seen']) ? lc_to_iso8601($row['last_seen']) : null,
            'returning' => lc_traffic_visitor_is_returning($row),
            'chat_url' => $conversationId
                ? lc_admin_url('chats', ['id' => (int) $conversationId])
                : null,
            'same_ip_chat_url' => ($ipBrandKey !== '' && isset($openByIpBrand[$ipBrandKey]) && (int) ($row['conversation_id'] ?? 0) !== $openByIpBrand[$ipBrandKey]['id'])
                ? lc_admin_url('chats', ['id' => $openByIpBrand[$ipBrandKey]['id']])
                : null,
        ];
    }

    lc_json([
        'success' => true,
        'tab' => $tab,
        'counts' => $counts,
        'visitors' => $visitors,
        'online_seconds' => $onlineSec,
    ]);
} catch (Throwable $e) {
    lc_json(['success' => false, 'error' => 'Server error'], 500);
}

/** Pakistan, USA, or everything else. Empty country counts as other. */
function lc_traffic_country_bucket(string $country): string
{
    $code = function_exists('lc_country_code_from_label')
        ? strtoupper(lc_country_code_from_label($country))
        : '';
    if ($code === '' && preg_match('/\(([A-Z]{2})\)\s*$/', $country, $m)) {
        $code = $m[1];
    }
    if ($code === '' && preg_match('/^[A-Za-z]{2}$/', trim($country))) {
        $code = strtoupper(trim($country));
    }
    if ($code === 'PK') {
        return 'pk';
    }
    if ($code === 'US') {
        return 'us';
    }
    $name = strtolower(trim($country));
    if ($name !== '' && str_contains($name, 'pakistan')) {
        return 'pk';
    }
    if ($name === 'usa' || $name === 'u.s.' || $name === 'u.s.a.' || str_contains($name, 'united states')) {
        return 'us';
    }

    return 'other';
}
