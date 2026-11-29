    // Invite and inbox fanout run after the JSON response so a slow realtime
    // server cannot turn this request into an HTML fatal (invalid JSON in the browser).
    $inviteUids = [];
    if ($visitorUid !== '') {
        $inviteUids[$visitorUid] = true;
    }
    if ($ip !== '' && function_exists('lc_ip_usable_for_identity') && lc_ip_usable_for_identity($ip)) {
        try {
            $uidStmt = $db->prepare("
                SELECT DISTINCT visitor_uid FROM visitors
                WHERE ip_address = ?
                  AND visitor_uid IS NOT NULL AND TRIM(visitor_uid) != ''
                  AND last_seen >= DATE_SUB(UTC_TIMESTAMP(), INTERVAL 2 DAY)
                LIMIT 20
            ");
            $uidStmt->execute([$ip]);
            while ($u = $uidStmt->fetchColumn()) {
                $u = trim((string) $u);
                if ($u !== '') {
                    $inviteUids[$u] = true;
                }
            }
        } catch (Throwable $e) {
        }
    }
    $publishStart = static function () use (
        $inviteUids,
        $convId,
        $brandId,
        $brand,
        $agentPublic,
        $seedMessages,
        $greetingPayload,
        $pendingPublishIds,
        $startJoinMessage,
        $created,
        $visitorId,
        $visitorUid
    ): void {
        if (function_exists('lc_realtime_publish')) {
            $invitePayload = [
                'conversation_id' => $convId,
                'brand_id' => $brandId,
                'brand_key' => (string) ($brand['brand_key'] ?? ''),
                'agent' => $agentPublic,
                'proactive' => true,
                'messages' => $seedMessages,
                'greeting' => $greetingPayload,
            ];
            foreach (array_keys($inviteUids) as $uid) {
                lc_realtime_publish(lc_realtime_channel_visitor($uid), 'chat.invite', $invitePayload, 250);
            }
        }

        $startUpdate = [
            'status' => 'active',
            'agent' => $agentPublic,
            'agent_id' => (int) ($agentPublic['id'] ?? 0),
            'proactive' => true,
            'reopened_by' => 'agent',
        ];
        if (is_array($startJoinMessage) && !empty($startJoinMessage['id'])) {
            $startJoinMessage['agent_name'] = (string) ($agentPublic['name'] ?? $startJoinMessage['agent_name']);
            $startJoinMessage['agent_avatar'] = $agentPublic['avatar'] ?? null;
            $startJoinMessage['message'] = trim((string) $startJoinMessage['agent_name']) . ' joined the chat.';
            $startUpdate['message_id'] = (int) $startJoinMessage['id'];
            $startUpdate['message'] = $startJoinMessage;
        }
        lc_realtime_publish_conversation_event($convId, 'conversation.updated', $startUpdate);

        $messageIds = $pendingPublishIds;
        if ($created) {
            try {
                $welcomeId = (int) (lc_db()->query(
                    "SELECT id FROM messages WHERE conversation_id = {$convId} AND sender_type = 'system' ORDER BY id ASC LIMIT 1"
                )->fetchColumn() ?: 0);
                if ($welcomeId > 0 && !in_array($welcomeId, $messageIds, true)) {
                    array_unshift($messageIds, $welcomeId);
                }
            } catch (Throwable $e) {
            }
        }
        if (function_exists('lc_realtime_publish_message')) {
            foreach ($messageIds as $mid) {
                lc_realtime_publish_message($convId, (int) $mid);
            }
        }

        if (function_exists('lc_realtime_publish_traffic')) {
            lc_realtime_publish_traffic($brandId, 'chatting', [
                'visitor_id' => $visitorId,
                'visitor_uid' => $visitorUid,
                'conversation_id' => $convId,
                'notify' => false,
            ]);
        }
    };

    if (function_exists('lc_realtime_defer')) {
        lc_realtime_defer($publishStart);
    } else {
        $publishStart();
    }

    lc_json([
        'success' => true,
        'conversation_id' => $convId,
        'created' => $created,
        'chat_url' => lc_admin_url('chats', ['id' => $convId]),
        'agent_id' => (int) ($conv['agent_id'] ?? $agentId),
        'agent_name' => trim((string) ($conv['agent_name'] ?? ($agent['name'] ?? ''))) ?: 'Agent',
        'visitor_name' => trim((string) ($visitor['name'] ?? '')) ?: 'Visitor',
    ]);
} catch (Throwable $e) {
    error_log('agent-start-chat: ' . $e->getMessage() . ' in ' . $e->getFile() . ':' . $e->getLine());
    lc_json(['success' => false, 'error' => 'Server error'], 500);
}
