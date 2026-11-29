    // If the open chat is still missing from the tab query, append it so the
    // left list never goes empty while Supervise Mode is open in the center.
    if ($selectedId > 0) {
        $haveSelected = false;
        foreach ($conversations as $row) {
            if ((int) ($row['id'] ?? 0) === $selectedId) {
                $haveSelected = true;
                break;
            }
        }
        if (!$haveSelected) {
            try {
                $one = $db->prepare("
                    SELECT c.id, c.status, c.agent_id, c.visitor_id, c.brand_id, c.page_url, c.last_message_at, c.started_at, c.ticket_reference,
                           c.is_returning, c.prior_chat_count, {$transferSelect}
                           v.name AS visitor_name, v.email AS visitor_email, v.phone AS visitor_phone, v.visitor_uid,
                           v.ip_address AS visitor_ip, v.country AS visitor_country,
                           v.last_seen AS visitor_last_seen,
                           v.left_site_at AS visitor_left_site_at,
                           v.widget_open AS visitor_widget_open,
                           v.page_visible AS visitor_page_visible,
                           v.window_focused AS visitor_window_focused,
                           v.presence_ts AS visitor_presence_ts,
                           a.name AS agent_name, b.name AS brand_name, b.brand_key,
                           (SELECT message FROM messages WHERE conversation_id = c.id AND sender_type IN ('visitor','agent') ORDER BY id DESC LIMIT 1) AS last_message,
                           0 AS unread
                    FROM conversations c
                    JOIN visitors v ON v.id = c.visitor_id
                    LEFT JOIN agents a ON a.id = c.agent_id
                    LEFT JOIN brands b ON b.id = c.brand_id
                    WHERE c.id = ?
                    LIMIT 1
                ");
                $one->execute([$selectedId]);
                $extra = $one->fetch(PDO::FETCH_ASSOC);
                // Always keep the open selected thread — including after agent close —
                // so the center pane does not flash empty "Select a chat".
                if ($extra) {
                    $conversations[] = $extra;
                    $extraAgent = (int) ($extra['agent_id'] ?? 0);
                    if ($extraAgent > 0 && $extraAgent !== $agentId && ($extra['status'] ?? '') === 'active') {
                        $supervisedConvIds[$selectedId] = true;
                    }
                }
            } catch (Throwable $e) {
            }
        }
    }

    foreach ($conversations as &$row) {
        $row['reference'] = $row['ticket_reference'] ?: lc_conversation_reference((int) $row['id'], $row['started_at'] ?? null);
        unset($row['ticket_reference']);
        if (function_exists('lc_format_api_datetimes')) {
            $row = lc_format_api_datetimes($row, ['started_at', 'accepted_at', 'closed_at', 'last_message_at', 'visitor_last_seen', 'visitor_left_site_at']);
        }
        if (function_exists('lc_enrich_returning_visitor_flags')) {
            $row = lc_enrich_returning_visitor_flags($row);
        }
        if (function_exists('lc_visitor_engagement_status')) {
            $row['visitor_presence'] = lc_visitor_engagement_status($row);
        }
        $assignedAgentId = (int) ($row['agent_id'] ?? 0);
        $cid = (int) ($row['id'] ?? 0);
        $row['is_supervising'] = ($assignedAgentId > 0 && $assignedAgentId !== $agentId && ($row['status'] ?? '') === 'active' && isset($supervisedConvIds[$cid]));
    }
    unset($row);

    // One row per public IP (active preferred); different IPs stay separate
    if (function_exists('lc_dedupe_inbox_conversations_by_ip')) {
        $conversations = lc_dedupe_inbox_conversations_by_ip($conversations);
    }

    // Mark blocked IPs so the inbox can show a BLOCKED badge
    $accountIdForBlock = lc_agent_account_id($agent);
    $blockedIpCache = [];
    foreach ($conversations as &$row) {
        $ip = trim((string) ($row['visitor_ip'] ?? ''));
        if ($ip === '') {
            $row['ip_blocked'] = false;
            continue;
        }
        if (!array_key_exists($ip, $blockedIpCache)) {
            $blockedIpCache[$ip] = function_exists('lc_is_ip_blocked')
                ? lc_is_ip_blocked($ip, $accountIdForBlock > 0 ? $accountIdForBlock : null)
                : false;
        }
        $row['ip_blocked'] = !empty($blockedIpCache[$ip]);
    }
    unset($row);

    // Only touch messages when inbox actually shows unread visitor mail
    $deliverIds = [];
    foreach ($conversations as $row) {
        if ((int) ($row['unread'] ?? 0) > 0) {
            $deliverIds[] = (int) $row['id'];
        }
    }
    if ($deliverIds) {
        lc_mark_inbox_messages_delivered($deliverIds);
    }

    $agentBrandId = lc_agent_brand_id($agent);
    $accountId = lc_agent_account_id($agent);

    lc_json([
        'success' => true,
        'conversations' => $conversations,
        'waiting_count' => lc_waiting_count($agentBrandId, $accountId),
        'unread_total' => lc_unread_count_for_agent($agentId),
    ]);
} catch (Throwable $e) {
    lc_json(['success' => false, 'error' => 'Server error'], 500);
}
