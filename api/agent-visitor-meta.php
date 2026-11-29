<?php
/** GENERATED from agent-visitor-meta-parts — edit parts then: node tools/build-php-from-parts.mjs api/agent-visitor-meta.php */
require_once __DIR__ . '/../includes/auth.php';
require_once __DIR__ . '/../includes/pageviews.php';
require_once __DIR__ . '/../includes/ip-resume.php';
if (is_file(__DIR__ . '/../includes/attachments.php')) {
    require_once __DIR__ . '/../includes/attachments.php';
}

$agent = lc_auth_agent();
if (!$agent) {
    lc_json(['success' => false, 'error' => 'Unauthorized'], 401);
}

lc_ensure_accounts_schema();
$agent = lc_ensure_agent_workspace($agent);
lc_ensure_brands_schema();
lc_ensure_page_views_schema();
if (function_exists('lc_ensure_visitor_phone_schema')) {
    lc_ensure_visitor_phone_schema();
}
if (function_exists('lc_ensure_visitor_geo_schema')) {
    lc_ensure_visitor_geo_schema();
}
if (function_exists('lc_ensure_visitor_ipv4_schema')) {
    lc_ensure_visitor_ipv4_schema();
}
if (function_exists('lc_ensure_ticket_schema')) {
    lc_ensure_ticket_schema();
}

$visitorId = (int) ($_GET['visitor_id'] ?? 0);
$ipQuery = trim((string) ($_GET['ip'] ?? ''));
if ($visitorId < 1 && !preg_match('/^[0-9a-fA-F:.]{3,45}$/', $ipQuery)) {
    lc_json(['success' => false, 'error' => 'Invalid visitor'], 400);
}

try {
    $db = lc_db();
    $agentBrandId = lc_agent_brand_id($agent);
    $accountId = lc_agent_account_id($agent);

    if ($agentBrandId !== null) {
        $scopeSql = 'brand_id = ?';
        $scopeParams = [$agentBrandId];
    } elseif ($accountId > 0) {
        $scopeSql = 'brand_id IN (SELECT id FROM brands WHERE account_id = ?)';
        $scopeParams = [$accountId];
    } else {
        lc_json(['success' => false, 'error' => 'Forbidden'], 403);
    }

    if ($visitorId < 1) {
        $find = $db->prepare("
            SELECT v.id
            FROM visitors v
            WHERE v.ip_address = ?
              AND (
                EXISTS (
                    SELECT 1 FROM visitor_page_views pv
                    WHERE pv.visitor_id = v.id AND pv.{$scopeSql}
                )
                OR EXISTS (
                    SELECT 1 FROM conversations c
                    WHERE c.visitor_id = v.id AND c.{$scopeSql}
                )
              )
            ORDER BY v.last_seen DESC, v.id DESC
            LIMIT 1
        ");
        $find->execute(array_merge([$ipQuery], $scopeParams, $scopeParams));
        $visitorId = (int) $find->fetchColumn();
        if ($visitorId < 1) {
            lc_json(['success' => false, 'error' => 'Not found'], 404);
        }
    }

    $access = $db->prepare("
        SELECT v.id
        FROM visitors v
        WHERE v.id = ?
          AND (
            EXISTS (
                SELECT 1 FROM visitor_page_views pv
                WHERE pv.visitor_id = v.id AND pv.{$scopeSql}
            )
            OR EXISTS (
                SELECT 1 FROM conversations c
                WHERE c.visitor_id = v.id AND c.{$scopeSql}
            )
          )
        LIMIT 1
    ");
    $access->execute(array_merge([$visitorId], $scopeParams, $scopeParams));
    if (!$access->fetch()) {
        lc_json(['success' => false, 'error' => 'Not found'], 404);
    }

    $visitorStmt = $db->prepare('
        SELECT id, name, email, phone, ip_address, ipv4_address, country, user_agent, page_url, last_seen, created_at,
               geo_city, geo_region, geo_lat, geo_lon, geo_source, geo_rev
        FROM visitors
        WHERE id = ?
        LIMIT 1
    ');
    $visitorStmt->execute([$visitorId]);
    $visitor = $visitorStmt->fetch(PDO::FETCH_ASSOC);
    if (!$visitor) {
        lc_json(['success' => false, 'error' => 'Not found'], 404);
    }

    $convStmt = $db->prepare("
        SELECT c.id, c.status, c.started_at, c.ticket_reference, c.page_url, c.brand_id,
               a.name AS agent_name, b.name AS brand_name
        FROM conversations c
        LEFT JOIN agents a ON a.id = c.agent_id
        LEFT JOIN brands b ON b.id = c.brand_id
        WHERE c.visitor_id = ? AND c.{$scopeSql}
        ORDER BY CASE WHEN c.status IN ('waiting', 'active') THEN 0 ELSE 1 END, c.id DESC
        LIMIT 1
    ");
    $convStmt->execute(array_merge([$visitorId], $scopeParams));
    $conv = $convStmt->fetch(PDO::FETCH_ASSOC) ?: null;
    if (!$conv) {
        $ipForChat = trim((string) ($visitor['ip_address'] ?? $ipQuery));
        if ($ipForChat !== '') {
            $ipConv = $db->prepare("
                SELECT c.id, c.status, c.started_at, c.ticket_reference, c.page_url, c.brand_id,
                       a.name AS agent_name, b.name AS brand_name
                FROM conversations c
                INNER JOIN visitors v ON v.id = c.visitor_id
                LEFT JOIN agents a ON a.id = c.agent_id
                LEFT JOIN brands b ON b.id = c.brand_id
                WHERE v.ip_address = ? AND c.{$scopeSql}
                ORDER BY CASE WHEN c.status IN ('waiting', 'active') THEN 0 ELSE 1 END, c.id DESC
                LIMIT 1
            ");
            $ipConv->execute(array_merge([$ipForChat], $scopeParams));
            $conv = $ipConv->fetch(PDO::FETCH_ASSOC) ?: null;
        }
    }

    $pageStmt = $db->prepare("
        SELECT id, page_url, page_title, referrer, duration_seconds, visited_at
        FROM visitor_page_views
        WHERE visitor_id = ? AND {$scopeSql}
        ORDER BY id DESC
        LIMIT 40
    ");
    $pageStmt->execute(array_merge([$visitorId], $scopeParams));
    $pageRows = array_reverse($pageStmt->fetchAll(PDO::FETCH_ASSOC) ?: []);

    $pages = [];
    foreach ($pageRows as $row) {
        $url = (string) ($row['page_url'] ?? '');
        $path = $url;
        $parsed = $url !== '' ? parse_url($url) : false;
        if (is_array($parsed) && !empty($parsed['path'])) {
            $path = $parsed['path'];
            if (!empty($parsed['query'])) {
                $path .= '?' . $parsed['query'];
            }
        }
        $pages[] = [
            'page_url' => $url,
            'page_path' => $path,
            'page_title' => (string) ($row['page_title'] ?: $path),
            'referrer' => (string) ($row['referrer'] ?? ''),
            'visited_at' => !empty($row['visited_at']) && function_exists('lc_to_iso8601') ? lc_to_iso8601($row['visited_at']) : null,
        ];
    }

    $brandId = $conv ? (int) ($conv['brand_id'] ?? 0) : 0;
    $stats = function_exists('lc_visitor_detail_stats')
        ? lc_visitor_detail_stats($visitorId, $brandId)
        : ['chat_count' => 0, 'page_count' => count($pages), 'referrer' => ''];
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
