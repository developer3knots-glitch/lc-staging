        $conv = lc_get_conversation($convId);
        $created = true;
    } else {
        $convId = (int) $conv['id'];
        $otherAgent = (int) ($conv['agent_id'] ?? 0);
        if ($otherAgent > 0 && $otherAgent !== $agentId && ($conv['status'] ?? '') === 'active') {
            // Already with another agent — open that chat read-only path for this agent if allowed
            if (!lc_agent_can_view_conversation($agent, $conv)) {
                lc_json(['success' => false, 'error' => 'Visitor is already chatting with another agent'], 409);
            }
        } else {
            $db->prepare("
                UPDATE conversations
                SET status = 'active',
                    agent_id = ?,
                    accepted_at = COALESCE(accepted_at, UTC_TIMESTAMP()),
                    closed_at = NULL,
                    last_message_at = UTC_TIMESTAMP()
                WHERE id = ?
            ")->execute([$agentId, $convId]);
            $keptTransfer = (int) ($conv['transferred_to_agent_id'] ?? 0) === $agentId
                && (int) ($conv['agent_id'] ?? 0) === $agentId;
            if (!$keptTransfer && function_exists('lc_clear_conversation_transfer_flag')) {
                lc_clear_conversation_transfer_flag($convId);
            }
            $conv = lc_get_conversation($convId);
        }
    }

    $convId = (int) ($conv['id'] ?? 0);
    if ($convId < 1) {
        lc_json(['success' => false, 'error' => 'Chat unavailable'], 500);
    }

    // Join / audit notes: insert quietly first — publish AFTER invite so visitor
    // isn't blocked waiting on multi-channel message fanout.
    $pendingPublishIds = [];
    $greetingPayload = null;
    $startJoinMessage = null;
    $currentAgent = (int) ($conv['agent_id'] ?? 0);
    if ($currentAgent === $agentId) {
        // Fresh join line for both Start chat and the pencil button.
        // Skip only when this request is a double-click and the latest row is already that join.
        $tail = $db->prepare('SELECT id, sender_id, message FROM messages WHERE conversation_id = ? ORDER BY id DESC LIMIT 1');
        $tail->execute([$convId]);
        $tailRow = $tail->fetch(PDO::FETCH_ASSOC) ?: null;
        $tailText = (string) ($tailRow['message'] ?? '');
        $justJoined = $tailRow
            && (int) ($tailRow['sender_id'] ?? 0) === $agentId
            && preg_match('/joined the chat/i', $tailText);
        $joinId = $justJoined ? (int) $tailRow['id'] : lc_add_agent_join_message($convId, $agentId, false);
        if ($joinId > 0 && !in_array($joinId, $pendingPublishIds, true)) {
            $pendingPublishIds[] = $joinId;
        }
        if ($joinId > 0) {
            $joinName = trim((string) ($agent['name'] ?? 'Agent'));
            if ($joinName === '') {
                $joinName = 'Agent';
            }
            $startJoinMessage = [
                'id' => $joinId,
                'sender_type' => 'system',
                'sender_id' => $agentId,
                'message' => $joinName . ' joined the chat.',
                'agent_name' => $joinName,
                'created_at' => gmdate('c'),
                'event' => 'agent_join',
            ];
        }
        if ($created) {
            // Agent-only audit note (hidden from visitor widget)
            $noteId = lc_add_system_message($convId, 'Visitor was contacted by an agent.', false);
            if ($noteId > 0) {
                $pendingPublishIds[] = $noteId;
            }
        }
        $sendGreeting = !empty($input['greeting']) && (string) $input['greeting'] !== '0' && $input['greeting'] !== false;
        $greetingText = function_exists('lc_brand_start_chat_greeting_message')
            ? lc_brand_start_chat_greeting_message($brand)
            : 'Hello How are you doing?';
        if ($sendGreeting && function_exists('lc_brand_start_chat_greeting_enabled') && !lc_brand_start_chat_greeting_enabled($brand)) {
            $sendGreeting = false;
        }
        if ($sendGreeting && $greetingText === '') {
            $sendGreeting = false;
        }
        if ($sendGreeting) {
            $greet = $db->prepare('INSERT INTO messages (conversation_id, sender_type, sender_id, message) VALUES (?, ?, ?, ?)');
            $greet->execute([$convId, 'agent', $agentId, $greetingText]);
            $greetId = (int) $db->lastInsertId();
            if ($greetId > 0) {
                $pendingPublishIds[] = $greetId;
                $greetingPayload = [
                    'id' => $greetId,
                    'sender_type' => 'agent',
                    'sender_id' => $agentId,
                    'message' => $greetingText,
                    'agent_name' => (string) ($agent['name'] ?? 'Agent'),
                    'agent_avatar' => null,
                ];
                if (function_exists('lc_touch_conversation')) {
                    lc_touch_conversation($convId);
                }
            }
        }
    }

    if (function_exists('lc_mark_visitor_on_site')) {
        lc_mark_visitor_on_site($visitorId);
    }

    $agentPublic = lc_agent_public(
        (string) ($agent['name'] ?? 'Agent'),
        $agent['avatar'] ?? null,
        $agent['tagline'] ?? null
    );
    if (is_array($greetingPayload)) {
        $greetingPayload['agent_name'] = (string) ($agentPublic['name'] ?? $greetingPayload['agent_name']);
        $greetingPayload['agent_avatar'] = $agentPublic['avatar'] ?? null;
    }

    // Seed transcript for the visitor widget (paint immediately on chat.invite —
    // do not wait for widget-init + poll, which left a blank Admin header).
    $seedMessages = [];
    try {
        $seedStmt = $db->prepare("
            SELECT m.id, m.sender_type, m.sender_id, m.message, m.created_at,
                   a.name AS agent_name, a.avatar AS agent_avatar
            FROM messages m
            LEFT JOIN agents a ON a.id = m.sender_id AND m.sender_type IN ('agent', 'system')
            WHERE m.conversation_id = ?
            ORDER BY m.id DESC
            LIMIT 30
        ");
        $seedStmt->execute([$convId]);
        $seedRows = array_reverse($seedStmt->fetchAll(PDO::FETCH_ASSOC) ?: []);
        foreach ($seedRows as $srow) {
            $text = (string) ($srow['message'] ?? '');
            if ($text !== '' && function_exists('lc_message_hidden_from_visitor')
                && lc_message_hidden_from_visitor($text)) {
                continue;
            }
            $agentName = trim((string) ($srow['agent_name'] ?? ''));
            if ($agentName === '' && preg_match('/^(.+?)\s+joined the chat\.?$/i', $text, $joinMatch)) {
                $agentName = trim((string) $joinMatch[1]);
            }
            $seedRow = [
                'id' => (int) ($srow['id'] ?? 0),
                'sender_type' => (string) ($srow['sender_type'] ?? 'system'),
                'message' => $text,
                'created_at' => (string) ($srow['created_at'] ?? ''),
                'agent_name' => $agentName !== '' ? $agentName : null,
                'agent_avatar' => function_exists('lc_agent_public') && $agentName !== ''
                    ? (lc_agent_public($agentName, $srow['agent_avatar'] ?? null)['avatar'] ?? null)
                    : null,
            ];
            if ($agentName !== '' && preg_match('/joined the chat\.?$/i', $text)) {
                $seedRow['event'] = 'agent_join';
            }
            $seedMessages[] = $seedRow;
        }
    } catch (Throwable $e) {
        $seedMessages = [];
    }
