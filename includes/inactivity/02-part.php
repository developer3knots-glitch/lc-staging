<?php
/** Split from inactivity.php part 2 */
function lc_apply_inactivity_to_conversation(int $conversationId, ?array $conv = null): ?string
{
    if ($conversationId < 1) {
        return null;
    }
    try {
        if (!$conv) {
            $conv = lc_get_conversation($conversationId);
        }
        if (!$conv) {
            return null;
        }
        $status = (string) ($conv['status'] ?? '');
        // Waiting = still "Connecting to live agent…" — visitor is queued, not idle.
        // Only auto-warn/close after an agent has joined (active).
        if ($status !== 'active') {
            return null;
        }
        $agentId = (int) ($conv['agent_id'] ?? 0);
        if ($agentId < 1) {
            return null;
        }

        $accountId = lc_conversation_account_id_from_row($conv);
        $settings = lc_inactivity_settings($accountId > 0 ? $accountId : null);
        if (empty($settings['enabled'])) {
            return null;
        }

        $anchor = lc_inactivity_human_anchor($conversationId, $conv);
        $idle = lc_inactivity_idle_seconds_from_anchor($anchor);
        $closeSec = (int) $settings['close_minutes'] * 60;
        $warnSec = (int) $settings['warn_minutes'] * 60;
        $db = lc_db();

        // Hard safety: never auto-close if a real visitor/agent message landed in the last 2 minutes
        // (covers reopen races + clock skew right after "continue this chat").
        $freshHuman = $db->prepare("
            SELECT id FROM messages
            WHERE conversation_id = ?
              AND sender_type IN ('visitor', 'agent')
              AND created_at >= DATE_SUB(NOW(), INTERVAL 2 MINUTE)
            LIMIT 1
        ");
        $freshHuman->execute([$conversationId]);
        if ($freshHuman->fetchColumn()) {
            return null;
        }

        if ($idle >= $closeSec) {
            $db->prepare("UPDATE conversations SET status = 'closed', agent_id = NULL, closed_at = COALESCE(closed_at, NOW()) WHERE id = ? AND status = 'active'")
                ->execute([$conversationId]);
            $dup = $db->prepare("
                SELECT id FROM messages
                WHERE conversation_id = ? AND sender_type = 'system'
                  AND message LIKE 'Chat closed automatically due to inactivity%'
                  AND created_at >= DATE_SUB(NOW(), INTERVAL 2 MINUTE)
                LIMIT 1
            ");
            $dup->execute([$conversationId]);
            if (!$dup->fetchColumn()) {
                lc_add_inactivity_system_message($conversationId, 'Chat closed automatically due to inactivity.');
            }
            if (function_exists('lc_clear_typing')) {
                try {
                    lc_clear_typing($conversationId);
                } catch (Throwable $e) {
                }
            }
            if (function_exists('lc_send_pending_transcript')) {
                try {
                    lc_send_pending_transcript($conversationId, true);
                } catch (Throwable $e) {
                }
            }
            if (function_exists('lc_realtime_publish_conversation_event')) {
                lc_realtime_publish_conversation_event($conversationId, 'conversation.updated', [
                    'status' => 'closed',
                    'closed_by' => 'inactivity',
                    'agent_id' => 0,
                ]);
            }
            return 'closed';
        }

        if ($idle >= $warnSec) {
            if (!lc_inactivity_already_warned($conversationId, $anchor)) {
                lc_add_inactivity_system_message(
                    $conversationId,
                    'Are you still there? This chat will close soon due to inactivity.'
                );
                if (function_exists('lc_realtime_publish_conversation_event')) {
                    lc_realtime_publish_conversation_event($conversationId, 'conversation.updated', [
                        'status' => $status,
                        'inactivity_warn' => true,
                    ]);
                }
                return 'warned';
            }
        }
    } catch (Throwable $e) {
        return null;
    }

    return null;
}

function lc_sweep_inactive_conversations(?int $accountId = null, int $limit = 40): array
{
    $out = ['warned' => 0, 'closed' => 0];
    $limit = max(1, min(100, $limit));
    $accountId = $accountId && $accountId > 0 ? $accountId : null;

    static $last = [];
    $key = $accountId ? ('a' . $accountId) : 'all';
    $now = time();
    if (isset($last[$key]) && ($now - $last[$key]) < 20) {
        return $out;
    }
    $last[$key] = $now;

    $settings = lc_inactivity_settings($accountId);
    if (empty($settings['enabled'])) {
        return $out;
    }

    $warnMin = (int) $settings['warn_minutes'];

    try {
        // Candidate by last visitor/agent message (ignore system bumps)
        $sql = "
            SELECT c.id, c.status, c.brand_id, c.last_message_at, c.started_at
            FROM conversations c
        ";
        $params = [];
        if ($accountId) {
            $sql .= ' INNER JOIN brands b ON b.id = c.brand_id AND b.account_id = ? ';
            $params[] = $accountId;
        }
        $sql .= "
            WHERE c.status = 'active'
              AND c.agent_id IS NOT NULL AND c.agent_id > 0
              AND GREATEST(
                    COALESCE(
                        (SELECT MAX(m.created_at) FROM messages m
                         WHERE m.conversation_id = c.id AND m.sender_type IN ('visitor','agent')),
                        c.started_at
                    ),
                    COALESCE(c.last_message_at, c.started_at),
                    COALESCE(
                        (SELECT MAX(m2.created_at) FROM messages m2
                         WHERE m2.conversation_id = c.id AND m2.sender_type = 'system'
                           AND (
                                m2.message LIKE 'Visitor resumed this conversation%'
                             OR m2.message LIKE '%continued this conversation%'
                           )),
                        c.started_at
                    )
                  ) <= DATE_SUB(NOW(), INTERVAL ? MINUTE)
            ORDER BY GREATEST(
                    COALESCE(
                        (SELECT MAX(m.created_at) FROM messages m
                         WHERE m.conversation_id = c.id AND m.sender_type IN ('visitor','agent')),
                        c.started_at
                    ),
                    COALESCE(c.last_message_at, c.started_at)
                  ) ASC
            LIMIT {$limit}
        ";
        $params[] = $warnMin;

        $stmt = lc_db()->prepare($sql);
        $stmt->execute($params);
        foreach ($stmt->fetchAll() as $row) {
            if (!$accountId) {
                $rowAccount = lc_conversation_account_id_from_row($row);
                $rowSettings = lc_inactivity_settings($rowAccount > 0 ? $rowAccount : null);
                if (empty($rowSettings['enabled'])) {
                    continue;
                }
            }
            $result = lc_apply_inactivity_to_conversation((int) $row['id'], $row);
            if ($result === 'closed') {
                $out['closed']++;
            } elseif ($result === 'warned') {
                $out['warned']++;
            }
        }
    } catch (Throwable $e) {
        return $out;
    }

    return $out;
}
