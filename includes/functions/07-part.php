<?php
/** Split from functions.php part 7 */
function lc_transfer_conversation(int $conversationId, array $actingAgent, int $targetAgentId, string $note = ''): array
{
    $conv = lc_get_conversation($conversationId);
    if (!$conv) {
        return ['ok' => false, 'error' => 'Conversation not found'];
    }
    if (!lc_agent_can_transfer_conversation($actingAgent, $conv)) {
        return ['ok' => false, 'error' => 'You cannot transfer this chat'];
    }
    if ($targetAgentId < 1) {
        return ['ok' => false, 'error' => 'Select an agent'];
    }
    if ($targetAgentId === (int) ($conv['agent_id'] ?? 0)) {
        return ['ok' => false, 'error' => 'Chat is already with this agent'];
    }

    $stmt = lc_db()->prepare('SELECT id, name, tagline, avatar, is_active, status, brand_id, role, last_seen FROM agents WHERE id = ? LIMIT 1');
    $stmt->execute([$targetAgentId]);
    $target = $stmt->fetch();
    if (!$target || !(int) $target['is_active']) {
        return ['ok' => false, 'error' => 'Agent not found'];
    }
    if (!in_array(($target['role'] ?? ''), ['agent', 'admin'], true)) {
        return ['ok' => false, 'error' => 'Transfer is only available to team members'];
    }
    $targetStatus = (string) ($target['status'] ?? '');
    if ($targetStatus !== 'online' && $targetStatus !== 'away') {
        // Brief offline from sweep/reconnect: revive if last_seen is fresh (5 min).
        $lastSeenRaw = (string) ($target['last_seen'] ?? '');
        $lastSeenTs = $lastSeenRaw !== '' ? strtotime($lastSeenRaw . ' UTC') : false;
        $fresh = $lastSeenTs !== false && (time() - $lastSeenTs) <= 300;
        if ($fresh) {
            try {
                lc_db()->prepare("UPDATE agents SET status = 'online', last_seen = UTC_TIMESTAMP() WHERE id = ?")
                    ->execute([$targetAgentId]);
                $target['status'] = 'online';
            } catch (Throwable $e) {
                return ['ok' => false, 'error' => 'Selected agent is not available (set status to Online or Away)'];
            }
        } else {
            return ['ok' => false, 'error' => 'Selected agent is not available (set status to Online or Away)'];
        }
    }

    $actingName = trim((string) ($actingAgent['name'] ?? '')) ?: 'Agent';
    $targetName = trim((string) ($target['name'] ?? '')) ?: 'Agent';
    $note = trim($note);
    $previousAgentId = (int) ($conv['agent_id'] ?? 0);

    // Resolve ticket + warm schema BEFORE the transaction. MySQL DDL (ALTER) inside
    // a transaction implicitly commits — then commit() throws and the API returns
    // "Server error" even though the transfer already saved.
    if (function_exists('lc_ensure_ticket_schema')) {
        lc_ensure_ticket_schema();
    }
    if (function_exists('lc_ensure_attachments_schema')) {
        lc_ensure_attachments_schema();
    }
    lc_ensure_conversation_transfer_schema();

    // Visitor-facing only — never include ticket ref or internal transfer notes.
    $transferMsg = $actingName . ' transferred this chat to ' . $targetName . '.';
    $joinMsg = $targetName . ' joined the chat.';

    $db = lc_db();
    $systemMsgId = 0;
    $joinMsgId = 0;
    $db->beginTransaction();
    try {
        $upd = $db->prepare("UPDATE conversations SET agent_id = ?, accepted_at = UTC_TIMESTAMP(), transferred_to_agent_id = ? WHERE id = ? AND status = 'active'");
        $upd->execute([$targetAgentId, $targetAgentId, $conversationId]);
        if (!$upd->rowCount()) {
            if ($db->inTransaction()) {
                $db->rollBack();
            }
            return ['ok' => false, 'error' => 'Transfer failed - chat may have been closed'];
        }

        // Insert system lines only — no realtime/schema helpers inside the transaction.
        $insSys = $db->prepare('INSERT INTO messages (conversation_id, sender_type, message) VALUES (?, ?, ?)');
        $insSys->execute([$conversationId, 'system', $transferMsg]);
        $systemMsgId = (int) $db->lastInsertId();
        $insJoin = $db->prepare('INSERT INTO messages (conversation_id, sender_type, sender_id, message) VALUES (?, ?, ?, ?)');
        $insJoin->execute([$conversationId, 'system', $targetAgentId, $joinMsg]);
        $joinMsgId = (int) $db->lastInsertId();
        $db->prepare('UPDATE conversations SET last_message_at = NOW() WHERE id = ?')->execute([$conversationId]);

        if ($db->inTransaction()) {
            $db->commit();
        }
    } catch (Throwable $e) {
        if ($db->inTransaction()) {
            $db->rollBack();
        }
        return ['ok' => false, 'error' => 'Server error'];
    }

    // Transfer note is agent-only (Internal Note panel) — never in the visitor transcript.
    if ($note !== '' && function_exists('lc_add_conversation_note')) {
        try {
            lc_add_conversation_note($conversationId, (int) ($actingAgent['id'] ?? 0), 'Transfer note: ' . $note);
        } catch (Throwable $e) {
        }
    }

    // Notify after commit so publish/schema never breaks the transfer response.
    try {
        if ($systemMsgId > 0 && function_exists('lc_realtime_publish_message')) {
            lc_realtime_publish_message($conversationId, $systemMsgId);
        }
        if ($joinMsgId > 0 && function_exists('lc_realtime_publish_message')) {
            lc_realtime_publish_message($conversationId, $joinMsgId);
        }
        if (function_exists('lc_realtime_publish_conversation_event')) {
            $agentInfo = null;
            if (function_exists('lc_agent_public')) {
                $agentInfo = lc_agent_public($targetName, $target['avatar'] ?? null, $target['tagline'] ?? null);
            }
            lc_realtime_publish_conversation_event($conversationId, 'conversation.updated', [
                'status' => 'active',
                'agent_id' => $targetAgentId,
                'previous_agent_id' => $previousAgentId,
                'agent' => $agentInfo,
                'transferred' => true,
            ]);
        }
        if (function_exists('lc_realtime_publish_chat_transfer')) {
            lc_realtime_publish_chat_transfer($conversationId, $targetAgentId, [
                'from_agent_id' => (int) ($actingAgent['id'] ?? 0),
                'from_agent_name' => $actingName,
                'note' => $note,
            ]);
        }
    } catch (Throwable $e) {
        // Transfer already persisted — never surface publish failures as transfer errors.
    }

    return ['ok' => true, 'agent_id' => $targetAgentId, 'agent_name' => $targetName];
}

function lc_reopen_if_visitor_returning(int $conversationId, int $visitorId): bool
{
    $stmt = lc_db()->prepare('
        SELECT c.id, c.status, c.closed_at,
               (SELECT message FROM messages WHERE conversation_id = c.id ORDER BY id DESC LIMIT 1) AS last_msg
        FROM conversations c
        WHERE c.id = ? AND c.visitor_id = ? AND c.status = "closed"
          AND c.closed_at >= DATE_SUB(NOW(), INTERVAL 90 SECOND)
        LIMIT 1
    ');
    $stmt->execute([$conversationId, $visitorId]);
    $conv = $stmt->fetch();
    if (!$conv) {
        return false;
    }

    $lastMsg = (string) ($conv['last_msg'] ?? '');
    if (stripos($lastMsg, 'left the page') === false) {
        return false;
    }

    lc_db()->prepare("UPDATE conversations SET status = 'active', closed_at = NULL WHERE id = ?")
        ->execute([$conversationId]);

    return true;
}

function lc_reopen_recent_visitor_close(int $conversationId, int $visitorId): ?array
{
    if (!lc_reopen_if_visitor_returning($conversationId, $visitorId)) {
        return null;
    }
    return ['id' => $conversationId, 'status' => 'active'];
}
