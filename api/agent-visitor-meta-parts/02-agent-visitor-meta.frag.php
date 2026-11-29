    $geo = function_exists('lc_visitor_geo_payload')
        ? lc_visitor_geo_payload([
            'visitor_country' => $visitor['country'] ?? '',
            'visitor_geo_city' => $visitor['geo_city'] ?? '',
            'visitor_geo_region' => $visitor['geo_region'] ?? '',
            'visitor_geo_lat' => $visitor['geo_lat'] ?? null,
            'visitor_geo_lon' => $visitor['geo_lon'] ?? null,
            'geo_source' => $visitor['geo_source'] ?? '',
        ])
        : ['label' => (string) ($visitor['country'] ?? ''), 'city' => '', 'region' => '', 'country' => (string) ($visitor['country'] ?? ''), 'lat' => null, 'lon' => null, 'source' => 'ip'];
    $placeMissing = trim((string) ($geo['city'] ?? '')) === ''
        || trim((string) ($geo['region'] ?? '')) === ''
        || (int) ($visitor['geo_rev'] ?? 0) < 2;
    if ($placeMissing && function_exists('lc_refresh_visitor_geo')) {
        $geoIp = trim((string) ($visitor['ipv4_address'] ?? ''));
        if ($geoIp === '') {
            $geoIp = trim((string) ($visitor['ip_address'] ?? ''));
        }
        $fresh = lc_refresh_visitor_geo($visitorId, $geoIp);
        if (trim((string) ($fresh['label'] ?? '')) !== '' && strcasecmp((string) $fresh['label'], 'Unknown') !== 0) {
            $geo = $fresh;
        }
    }

    $name = trim((string) ($visitor['name'] ?? ''));
    if ($name === '') {
        $name = 'Visitor';
    }

    $ticket = '';
    if ($conv) {
        $ticket = trim((string) ($conv['ticket_reference'] ?? ''));
        if ($ticket === '' && function_exists('lc_conversation_reference')) {
            $ticket = lc_conversation_reference((int) $conv['id'], $conv['started_at'] ?? null);
        }
    }

    $createdTs = !empty($visitor['created_at']) ? strtotime((string) $visitor['created_at'] . ' UTC') : false;
    $returning = ((int) ($stats['chat_count'] ?? 0) > 1)
        || ($createdTs !== false && (time() - $createdTs) > 180);

    $messages = [];
    $notes = [];
    if ($conv) {
        if (function_exists('lc_ensure_attachments_schema')) {
            lc_ensure_attachments_schema();
        }
        $selectSql = function_exists('lc_attachment_message_select_sql')
            ? lc_attachment_message_select_sql()
            : 'm.id, m.sender_type, m.sender_id, m.message, m.created_at, m.is_read';
        $msgStmt = $db->prepare("
            SELECT {$selectSql},
                   CASE WHEN m.sender_type = 'agent' THEN a.name ELSE NULL END AS agent_name
            FROM messages m
            LEFT JOIN agents a ON a.id = m.sender_id AND m.sender_type = 'agent'
            WHERE m.conversation_id = ?
            ORDER BY m.id DESC
            LIMIT 300
        ");
        $msgStmt->execute([(int) $conv['id']]);
        $msgRows = array_reverse($msgStmt->fetchAll(PDO::FETCH_ASSOC) ?: []);
        foreach ($msgRows as $msg) {
            if (function_exists('lc_format_message_row')) {
                $formatted = lc_format_message_row($msg);
                if (!empty($formatted['created_at']) && function_exists('lc_to_iso8601')) {
                    $formatted['created_at'] = lc_to_iso8601($formatted['created_at']);
                }
                $messages[] = $formatted;
                continue;
            }
            $messages[] = [
                'id' => (int) ($msg['id'] ?? 0),
                'sender_type' => (string) ($msg['sender_type'] ?? 'system'),
                'message' => (string) ($msg['message'] ?? ''),
                'agent_name' => (string) ($msg['agent_name'] ?? ''),
                'created_at' => !empty($msg['created_at']) && function_exists('lc_to_iso8601') ? lc_to_iso8601($msg['created_at']) : null,
            ];
        }
        if (function_exists('lc_get_conversation_notes')) {
            $notes = lc_get_conversation_notes((int) $conv['id']);
        }
    }

    $device = function_exists('lc_parse_user_agent')
        ? lc_parse_user_agent((string) ($visitor['user_agent'] ?? ''))
        : [];
    $deviceLabel = trim(implode(' · ', array_filter([
        (string) ($device['device'] ?? ''),
        (string) ($device['browser'] ?? ''),
        (string) ($device['os'] ?? ''),
    ], static function ($part) {
        return $part !== '' && strcasecmp($part, 'Unknown') !== 0;
    })));

    lc_json([
        'success' => true,
        'visitor' => [
            'visitor_id' => $visitorId,
            'name' => $name,
            'initials' => function_exists('lc_avatar_initials') ? lc_avatar_initials($name) : 'V',
            'email' => (string) ($visitor['email'] ?? ''),
            'phone' => (string) ($visitor['phone'] ?? ''),
            'ip' => (string) ($visitor['ip_address'] ?? ''),
            'country' => (string) ($visitor['country'] ?? ''),
            'page_url' => (string) ($visitor['page_url'] ?: ($conv['page_url'] ?? '')),
            'last_seen' => !empty($visitor['last_seen']) && function_exists('lc_to_iso8601') ? lc_to_iso8601($visitor['last_seen']) : null,
            'returning' => $returning,
            'referrer' => (string) ($stats['referrer'] ?? ''),
            'brand_name' => $conv ? (string) ($conv['brand_name'] ?? '') : '',
            'agent_name' => $conv ? (string) ($conv['agent_name'] ?? '') : '',
            'ticket' => $ticket,
            'conversation_id' => $conv ? (int) $conv['id'] : null,
            'conversation_status' => $conv ? (string) ($conv['status'] ?? '') : '',
            'started_at' => $conv && !empty($conv['started_at']) && function_exists('lc_to_iso8601') ? lc_to_iso8601($conv['started_at']) : null,
            'chat_count' => (int) ($stats['chat_count'] ?? 0),
            'page_count' => (int) ($stats['page_count'] ?? count($pages)),
            'chat_url' => $conv ? lc_admin_url('chats', ['id' => (int) $conv['id']]) : '',
            'device' => $deviceLabel,
            'clicks' => count($pages),
            'geo' => $geo,
            'pages' => $pages,
            'messages' => $messages,
            'notes' => $notes,
        ],
    ]);
} catch (Throwable $e) {
    lc_json(['success' => false, 'error' => 'Server error'], 500);
}
