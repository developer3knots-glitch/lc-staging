<?php
require_once __DIR__ . '/../includes/auth.php';
$ipResume = __DIR__ . '/../includes/ip-resume.php';
if (is_file($ipResume)) {
    require_once $ipResume;
}
$agent = lc_auth_agent();
if (!$agent) {
    lc_json(['success' => false, 'error' => 'Unauthorized'], 401);
}
lc_release_session();

$conversationId = (int) ($_GET['conversation_id'] ?? 0);
$lastId = (int) ($_GET['last_id'] ?? 0);
// full=1 only on first open (client) - loads continuous prior conversation history
$fullLoad = (int) ($_GET['full'] ?? 0) === 1;
// prior=1 returns history threads only (fast first paint of current chat, then history)
$priorOnly = (int) ($_GET['prior'] ?? 0) === 1;

if ($conversationId < 1) {
    lc_json(['success' => false, 'error' => 'Invalid conversation'], 400);
}

try {
    lc_ensure_attachments_schema();
    lc_ensure_message_receipts_schema();
    if (function_exists('lc_ensure_visitor_phone_schema')) {
        lc_ensure_visitor_phone_schema();
    }
    if (function_exists('lc_ensure_returning_visitor_schema')) {
        lc_ensure_returning_visitor_schema();
    }
    $conv = lc_get_conversation($conversationId);
    if (!$conv) {
        lc_json(['success' => false, 'error' => 'Not found'], 404);
    }
    if (function_exists('lc_enrich_returning_visitor_flags')) {
        $conv = lc_enrich_returning_visitor_flags($conv);
    }

    if (!lc_agent_can_view_conversation($agent, $conv)) {
        lc_json(['success' => false, 'error' => 'Forbidden'], 403);
    }
    if (function_exists('lc_apply_inactivity_to_conversation')) {
        try {
            lc_apply_inactivity_to_conversation($conversationId, $conv);
            $conv = lc_get_conversation($conversationId) ?: $conv;
            if (function_exists('lc_enrich_returning_visitor_flags')) {
                $conv = lc_enrich_returning_visitor_flags($conv);
            }
        } catch (Throwable $e) {
        }
    }

    $messages = [];
    if (!$priorOnly) {
        $stmt = lc_db()->prepare('
            SELECT ' . lc_attachment_message_select_sql() . ',
                   CASE WHEN m.sender_type = "agent" THEN a.name ELSE NULL END AS agent_name,
                   CASE WHEN m.sender_type = "agent" THEN a.avatar ELSE NULL END AS agent_avatar
            FROM messages m
            LEFT JOIN agents a ON a.id = m.sender_id
            WHERE m.conversation_id = ? AND m.id > ?
            ORDER BY m.id ASC
        ');
        $stmt->execute([$conversationId, $lastId]);
        $rows = $stmt->fetchAll();
        foreach ($rows as $row) {
            $messages[] = lc_format_message_row($row);
        }
        if (function_exists('lc_hydrate_message_reactions')) {
            $messages = lc_hydrate_message_reactions($messages);
        }
    }

    $cursorStmt = lc_db()->prepare('SELECT COALESCE(MAX(id), 0) FROM messages WHERE conversation_id = ?');
    $cursorStmt->execute([$conversationId]);
    $messageCursor = (int) $cursorStmt->fetchColumn();

    // Visitor messages stay "sent" while in queue/waiting.
    // Mark as delivered/read ONLY after an agent has actively joined/accepted the conversation.
    $visitorReceiptChanged = 0;
    $convStatus = (string) ($conv['status'] ?? '');
    $convAgentId = (int) ($conv['agent_id'] ?? 0);
    $agentId = (int) ($agent['id'] ?? 0);
    $isAgentJoined = ($convStatus === 'active' && $convAgentId > 0 && ($convAgentId === $agentId || (string) ($agent['role'] ?? '') === 'admin'));

    if (!$priorOnly && $isAgentJoined) {
        $visitorReceiptChanged += lc_mark_messages_delivered($conversationId, 'visitor');
        $visitorReceiptChanged += lc_mark_messages_read($conversationId, 'visitor');
    }
    if ($visitorReceiptChanged > 0 && function_exists('lc_realtime_publish_message_receipts')) {
        lc_realtime_publish_message_receipts($conversationId, 'visitor');
    }

    $payload = [
        'success' => true,
        'conversation' => array_merge(
            (function () use ($conv) {
            $formattedConv = lc_format_api_conversation($conv) ?? [];
            $visitorId = (int) ($conv['visitor_id'] ?? 0);
            $brandId = (int) ($conv['brand_id'] ?? 0);
            if ($brandId < 1 && function_exists('lc_get_brand_by_key')) {
                lc_ensure_brands_schema();
                $defaultBrand = lc_get_brand_by_key('default');
                $brandId = $defaultBrand ? (int) $defaultBrand['id'] : 0;
            }
            if ($visitorId > 0 && function_exists('lc_visitor_detail_stats')) {
                $formattedConv['visitor_stats'] = lc_visitor_detail_stats($visitorId, $brandId);
            }
            if (!empty($conv['visitor_last_seen'])) {
                $formattedConv['visitor_last_seen'] = lc_to_iso8601($conv['visitor_last_seen']);
            }
            if (!empty($conv['visitor_left_site_at']) && function_exists('lc_to_iso8601')) {
                $formattedConv['visitor_left_site_at'] = lc_to_iso8601($conv['visitor_left_site_at']);
            }
            // Active/Tab/Minimized are WS-only — DB widget_open lags → false Minimized flash.
            // HTTP may only seed Left (and left_site) for inbox/poll.
            if (isset($conv['visitor_presence']) && is_array($conv['visitor_presence'])) {
                $vp = $conv['visitor_presence'];
                $st = strtolower((string) ($vp['status'] ?? ''));
                if ($st === 'left' || !empty($vp['left_site'])) {
                    $formattedConv['visitor_presence'] = $vp;
                }
            } elseif (function_exists('lc_visitor_engagement_status')) {
                $vp = lc_visitor_engagement_status($conv);
                $st = strtolower((string) ($vp['status'] ?? ''));
                if ($st === 'left' || !empty($vp['left_site'])) {
                    $formattedConv['visitor_presence'] = $vp;
                }
            }
            if ($visitorId > 0 && function_exists('lc_visitor_geo_payload')) {
                $geo = lc_visitor_geo_payload([
                    'visitor_country' => $conv['visitor_country'] ?? '',
                    'visitor_geo_city' => $conv['visitor_geo_city'] ?? null,
                    'visitor_geo_region' => $conv['visitor_geo_region'] ?? null,
                    'visitor_geo_lat' => $conv['visitor_geo_lat'] ?? null,
                    'visitor_geo_lon' => $conv['visitor_geo_lon'] ?? null,
                    'geo_source' => $conv['visitor_geo_source'] ?? null,
                ]);
                $placeMissing = trim((string) ($geo['city'] ?? '')) === ''
                    || trim((string) ($geo['region'] ?? '')) === ''
                    || (int) ($conv['visitor_geo_rev'] ?? 0) < 2;
                if ($placeMissing && function_exists('lc_refresh_visitor_geo')) {
                    $geoIp = trim((string) ($conv['visitor_ipv4'] ?? ''));
                    if ($geoIp === '') {
                        $geoIp = trim((string) ($conv['visitor_ip'] ?? ''));
                    }
                    $fresh = lc_refresh_visitor_geo($visitorId, $geoIp);
                    if (trim((string) ($fresh['label'] ?? '')) !== '' && strcasecmp((string) $fresh['label'], 'Unknown') !== 0) {
                        $geo = $fresh;
                    }
                }
                $formattedConv['visitor_geo'] = $geo;
            }
            return $formattedConv;
        })(),
            ['ip_blocked' => lc_is_ip_blocked((string) ($conv['visitor_ip'] ?? ''))]
        ),
        'messages' => $messages,
        'reactions' => function_exists('lc_conversation_reactions') ? lc_conversation_reactions($conversationId) : [],
        'message_cursor' => $messageCursor,
        'receipts' => lc_fetch_message_receipts($conversationId, 'agent'),
        'notes' => function_exists('lc_get_conversation_notes') ? lc_get_conversation_notes($conversationId) : [],
        'can_compose' => lc_agent_can_handle_conversation($agent, $conv)
            && !(
                function_exists('lc_is_ip_blocked')
                && lc_is_ip_blocked(
                    (string) ($conv['visitor_ip'] ?? ''),
                    (function_exists('lc_agent_account_id') ? lc_agent_account_id($agent) : 0) ?: null
                )
            ),
        'is_assigned' => (int) ($conv['agent_id'] ?? 0) === (int) $agent['id'],
        'assigned_agent_id' => (int) ($conv['agent_id'] ?? 0),
        'assigned_agent_name' => (string) ($conv['agent_name'] ?? ''),

    ];

    $typing = lc_typing_state_for_viewer($conversationId, 'agent');
    $payload['peer_typing'] = !empty($typing['peer_typing']);
    $payload['peer_typing_name'] = $typing['peer_name'] ?? '';
    $payload['peer_typing_preview'] = $typing['peer_typing_preview'] ?? '';

    // Prior history only on dedicated prior=1 (after fast first paint of current chat).
    if ($priorOnly) {
        $payload['prior_threads'] = lc_agent_prior_threads_with_messages(
            (string) ($conv['visitor_ip'] ?? ''),
            $conversationId,
            $agent,
            (int) ($conv['visitor_id'] ?? 0),
            12,
            (int) ($conv['brand_id'] ?? 0)
        );
    }

    lc_json($payload);
} catch (Throwable $e) {
    lc_json(['success' => false, 'error' => 'Server error'], 500);
}
