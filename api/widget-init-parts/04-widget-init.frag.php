        if ($initialMessage !== '') {
            $vMsg = $db->prepare('INSERT INTO messages (conversation_id, sender_type, sender_id, message) VALUES (?, ?, ?, ?)');
            $vMsg->execute([$convId, 'visitor', $visitorId, $initialMessage]);
            $visitorMsgId = (int) $db->lastInsertId();
        }
        lc_touch_conversation($convId);
        // Start a new chat stays in the queue. The agent Assigns, then joins.
        $assignedId = 0;
        if (!$forceNew) {
            $assignedId = lc_assign_agent($convId);
        }
        $status = $assignedId ? 'active' : 'waiting';
        $alertIncoming = true;

        if (function_exists('lc_detect_returning_visitor') && function_exists('lc_mark_conversation_returning')) {
            $det = lc_detect_returning_visitor($ip, $email !== '' ? $email : $visitorEmail, $brandId, $convId);
            if (!empty($det['is_returning'])) {
                lc_mark_conversation_returning($convId, (int) ($det['prior_count'] ?? 1), (string) ($det['match_by'] ?? ''));
            }
        }
    } else {
        $convId = (int) $conv['id'];
        $status = (string) ($conv['status'] ?? '');

        // Soft-close continue: same IP/day closed ticket + new visitor message → waiting/connecting.
        if ($status === 'closed' && $initialMessage !== '') {
            $didReopen = function_exists('lc_reopen_closed_for_visitor_continue')
                && lc_reopen_closed_for_visitor_continue($convId, $visitorId);
            if (!$didReopen) {
                $db->prepare("UPDATE conversations SET status = 'waiting', agent_id = NULL, closed_at = NULL, last_message_at = NOW() WHERE id = ? AND status = 'closed'")
                    ->execute([$convId]);
            }
            $status = 'waiting';
            $alertContinued = true;
        }

        if ($initialMessage !== '') {
            $vMsg = $db->prepare('INSERT INTO messages (conversation_id, sender_type, sender_id, message) VALUES (?, ?, ?, ?)');
            $vMsg->execute([$convId, 'visitor', $visitorId, $initialMessage]);
            $visitorMsgId = (int) $db->lastInsertId();
            lc_touch_conversation($convId);

            // Never leave a visitor message stuck on a closed row (race / missed reopen).
            $curStatus = (string) ($db->query("SELECT status FROM conversations WHERE id = {$convId}")->fetchColumn() ?: '');
            if ($curStatus === 'closed') {
                $db->prepare("UPDATE conversations SET status = 'waiting', agent_id = NULL, closed_at = NULL, last_message_at = NOW() WHERE id = ?")
                    ->execute([$convId]);
                $status = 'waiting';
            } elseif ($curStatus === 'waiting' || $curStatus === 'active') {
                $status = $curStatus;
            }
        }
        // Claimed / continued thread still waiting → try auto-assign now.
        // Remember the alert first: assign can flip waiting → active before agents are told.
        if ($status === 'waiting' || $alertContinued) {
            $alertIncoming = true;
        } elseif ($initialMessage !== '' && $status === 'active' && $visitorMsgId > 0) {
            $alertMessageId = $visitorMsgId;
        }
        if ($status === 'waiting') {
            $assignedId = lc_assign_agent($convId);
            if ($assignedId) {
                $status = 'active';
            }
        }
    }

    if (!empty($prechatChecked['answers']) && function_exists('lc_prechat_answers_note')) {
        $prechatNote = lc_prechat_answers_note($prechatChecked['answers']);
        if ($prechatNote !== '') {
            try {
                $db->prepare('INSERT INTO messages (conversation_id, sender_type, message) VALUES (?, ?, ?)')
                    ->execute([$convId, 'system', $prechatNote]);
            } catch (Throwable $e) {
            }
        }
    }

    // Reuse existing token when possible — rotating on every init causes Invalid session
    // for concurrent resumes / same-IP tabs that still hold the previous token.
    $chatTokenIn = trim((string) ($input['chat_token'] ?? ''));
    $chatToken = function_exists('lc_ensure_chat_token')
        ? lc_ensure_chat_token($convId, $chatTokenIn, false)
        : lc_issue_chat_token($convId);
    $online = lc_get_online_agents_count($brandId);

    $visitorRow = $db->prepare('SELECT ip_address, country FROM visitors WHERE id = ?');
    $visitorRow->execute([$visitorId]);
    $visitorInfo = $visitorRow->fetch();

    $agentInfo = null;
    if (function_exists('lc_ensure_agent_tagline_schema')) {
        lc_ensure_agent_tagline_schema();
    }
    $assignedAgentId = 0;
    $agentStmt = $db->prepare('
        SELECT c.agent_id, a.name, a.avatar, a.tagline
        FROM conversations c
        LEFT JOIN agents a ON a.id = c.agent_id
        WHERE c.id = ?
        LIMIT 1
    ');
    $agentStmt->execute([$convId]);
    $agentRow = $agentStmt->fetch();
    $assignedAgentId = (int) ($agentRow['agent_id'] ?? 0);
    if ($agentRow && !empty($agentRow['name'])) {
        $agentInfo = lc_agent_public($agentRow['name'], $agentRow['avatar'] ?? null, $agentRow['tagline'] ?? null);
    }

    // Status is returned in JSON; push WS/inbox after response so widget isn't blocked.
    // Do not re-broadcast closed on every page reload (causes blank/ended flicker).
    $initStatus = $status;
    $initAgentInfo = $agentInfo;
    if ($status !== 'closed') {
        if (function_exists('lc_realtime_defer')) {
            lc_realtime_defer(static function () use ($convId, $initStatus, $initAgentInfo, $alertIncoming, $alertContinued, $alertMessageId): void {
                lc_realtime_publish_conversation_event($convId, 'conversation.updated', [
                    'status' => $initStatus,
                    'agent' => $initAgentInfo,
                    'agent_id' => $initStatus === 'waiting' ? 0 : null,
                ]);
                if ($alertIncoming && function_exists('lc_realtime_publish_incoming_chat')) {
                    lc_realtime_publish_incoming_chat($convId, [
                        'continued' => $alertContinued,
                        'allow_active' => true,
                    ]);
                } elseif ($alertMessageId > 0 && function_exists('lc_realtime_publish_message')) {
                    lc_realtime_publish_message($convId, $alertMessageId, ['alert' => 'message']);
                }
            });
        } else {
            lc_realtime_publish_conversation_event($convId, 'conversation.updated', [
                'status' => $status,
                'agent' => $agentInfo,
                'agent_id' => $status === 'waiting' ? 0 : null,
            ]);
            if ($alertIncoming && function_exists('lc_realtime_publish_incoming_chat')) {
                lc_realtime_publish_incoming_chat($convId, [
                    'continued' => $alertContinued,
                    'allow_active' => true,
                ]);
            } elseif ($alertMessageId > 0 && function_exists('lc_realtime_publish_message')) {
                lc_realtime_publish_message($convId, $alertMessageId, ['alert' => 'message']);
            }
        }
    }

    $closedBy = ($status === 'closed' && function_exists('lc_conversation_closed_by'))
        ? lc_conversation_closed_by($convId)
        : '';
