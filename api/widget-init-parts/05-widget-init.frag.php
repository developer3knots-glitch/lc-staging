    // Recent transcript for current visitor session only (floor hides closed rounds
    // until the visitor continues — then only the resumed session is returned).
    $initMessages = [];
    try {
        $floorId = function_exists('lc_visitor_visible_message_floor')
            ? lc_visitor_visible_message_floor($convId, '')
            : 0;
        $mStmt = $db->prepare("
            SELECT " . lc_attachment_message_select_sql() . ",
                   a.name AS agent_name, a.avatar AS agent_avatar
            FROM messages m
            LEFT JOIN agents a ON a.id = m.sender_id AND m.sender_type IN ('agent', 'system')
            WHERE m.conversation_id = ?
              AND m.id >= ?
            ORDER BY m.id DESC
            LIMIT 80
        ");
        $mStmt->execute([$convId, max(1, $floorId)]);
        while ($mrow = $mStmt->fetch(PDO::FETCH_ASSOC)) {
            $text = (string) ($mrow['message'] ?? '');
            if ($text !== '' && function_exists('lc_message_hidden_from_visitor')
                && lc_message_hidden_from_visitor($text)) {
                continue;
            }
            if ($text !== '' && function_exists('lc_sanitize_system_message_for_visitor')
                && ($mrow['sender_type'] ?? '') === 'system') {
                $mrow['message'] = lc_sanitize_system_message_for_visitor($text);
                if (trim((string) $mrow['message']) === '') {
                    continue;
                }
            }
            if (function_exists('lc_format_message_row')) {
                $initMessages[] = lc_format_message_row($mrow, $chatToken);
            } else {
                $agentName = trim((string) ($mrow['agent_name'] ?? ''));
                $initMessages[] = [
                    'id' => (int) ($mrow['id'] ?? 0),
                    'sender_type' => (string) ($mrow['sender_type'] ?? 'system'),
                    'message' => (string) ($mrow['message'] ?? ''),
                    'created_at' => (string) ($mrow['created_at'] ?? ''),
                    'agent_name' => $agentName !== '' ? $agentName : null,
                    'agent_avatar' => ($agentName !== '' && function_exists('lc_agent_public'))
                        ? (lc_agent_public($agentName, $mrow['agent_avatar'] ?? null)['avatar'] ?? null)
                        : null,
                ];
            }
        }
    } catch (Throwable $e) {
        $initMessages = [];
    }
    if ($initMessages) {
        $initMessages = array_reverse($initMessages);
    }
    if ($initMessages && function_exists('lc_hydrate_message_reactions')) {
        $initMessages = lc_hydrate_message_reactions($initMessages);
    }

    lc_json([
        'success' => true,
        'conversation_id' => $convId,
        'reference' => lc_ticket_display_enabled($brandAccountId > 0 ? $brandAccountId : null)
            ? lc_conversation_reference($convId)
            : '',
        'chat_token' => $chatToken,
        'visitor_id' => $visitorId,
        'visitor_uid' => $visitorUid,
        'visitor_uid_rotated' => $visitorUidRotated,
        'brand_id' => $brandId,
        'brand_key' => $brand['brand_key'],
        'status' => $status,
        'closed_by' => $closedBy,
        'agents_online' => $online,
        'agent' => $agentInfo,
        'messages' => $initMessages,
        'settings' => $brandSettings,
        'attachments' => lc_attachment_public_config(),
        'visitor_ip' => $visitorInfo['ip_address'] ?? $ip,
        'visitor_country' => $visitorInfo['country'] ?? '',
        'ticket_display_enabled' => lc_ticket_display_enabled($brandAccountId > 0 ? $brandAccountId : null),
        'ticket_resume_enabled' => lc_ticket_resume_enabled($brandAccountId > 0 ? $brandAccountId : null),
        'realtime' => lc_realtime_client_config($brandId),
        'realtime_token' => lc_realtime_mode() === 'ws'
            ? lc_realtime_visitor_token($visitorUid, $convId, $brandId, $assignedAgentId)
            : '',
    ]);
} catch (Throwable $e) {
    lc_json(['success' => false, 'error' => 'Server error'], 500);
}
