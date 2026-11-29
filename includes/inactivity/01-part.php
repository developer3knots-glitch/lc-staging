<?php
/** Split from inactivity.php part 1 */
function lc_inactivity_settings(?int $accountId = null): array
{
    $accountId = $accountId && $accountId > 0 ? $accountId : null;
    $enabledRaw = $accountId
        ? lc_account_setting($accountId, 'inactivity_close_enabled', '1')
        : lc_setting('inactivity_close_enabled', '1');
    $closeRaw = $accountId
        ? lc_account_setting($accountId, 'inactivity_close_minutes', '15')
        : lc_setting('inactivity_close_minutes', '15');
    $warnRaw = $accountId
        ? lc_account_setting($accountId, 'inactivity_warn_minutes', '12')
        : lc_setting('inactivity_warn_minutes', '12');

    $close = max(5, min(240, (int) $closeRaw));
    $warn = max(3, min(239, (int) $warnRaw));
    if ($warn >= $close) {
        $warn = max(3, $close - 3);
    }

    return [
        'enabled' => $enabledRaw === '1' || $enabledRaw === 1 || $enabledRaw === true,
        'close_minutes' => $close,
        'warn_minutes' => $warn,
    ];
}

function lc_conversation_account_id_from_row(array $conv): int
{
    $brandId = (int) ($conv['brand_id'] ?? 0);
    if ($brandId > 0 && function_exists('lc_get_brand')) {
        $brand = lc_get_brand($brandId);
        if ($brand) {
            return (int) ($brand['account_id'] ?? 0);
        }
    }
    return 0;
}

function lc_add_inactivity_system_message(int $conversationId, string $message): void
{
    if ($conversationId < 1 || $message === '') {
        return;
    }
    // IMPORTANT: do not use lc_add_system_message() — it calls lc_touch_conversation()
    // and would reset the idle timer forever after each warning.
    lc_db()->prepare('INSERT INTO messages (conversation_id, sender_type, message) VALUES (?, ?, ?)')
        ->execute([$conversationId, 'system', $message]);
    $messageId = (int) lc_db()->lastInsertId();
    if ($messageId > 0 && function_exists('lc_realtime_publish_message')) {
        lc_realtime_publish_message($conversationId, $messageId);
    }
}

function lc_inactivity_human_anchor(int $conversationId, array $conv = []): ?string
{
    if ($conversationId < 1) {
        return null;
    }
    $candidates = [];
    try {
        $stmt = lc_db()->prepare("
            SELECT MAX(created_at)
            FROM messages
            WHERE conversation_id = ?
              AND sender_type IN ('visitor', 'agent')
        ");
        $stmt->execute([$conversationId]);
        $human = $stmt->fetchColumn();
        if ($human) {
            $candidates[] = (string) $human;
        }

        $resumeStmt = lc_db()->prepare("
            SELECT MAX(created_at)
            FROM messages
            WHERE conversation_id = ?
              AND sender_type = 'system'
              AND (
                    message LIKE 'Visitor resumed this conversation%'
                 OR message LIKE '%continued this conversation%'
              )
        ");
        $resumeStmt->execute([$conversationId]);
        $resumedAt = $resumeStmt->fetchColumn();
        if ($resumedAt) {
            $candidates[] = (string) $resumedAt;
        }
    } catch (Throwable $e) {
    }

    if (!empty($conv['last_message_at'])) {
        $candidates[] = (string) $conv['last_message_at'];
    }
    if (!empty($conv['started_at'])) {
        $candidates[] = (string) $conv['started_at'];
    }

    if (!$candidates) {
        return null;
    }

    $best = null;
    $bestTs = 0;
    foreach ($candidates as $c) {
        $ts = strtotime($c);
        if ($ts !== false && $ts >= $bestTs) {
            $bestTs = $ts;
            $best = $c;
        }
    }
    return $best;
}

function lc_inactivity_idle_seconds_from_anchor(?string $anchor): int
{
    if (!$anchor) {
        return 0;
    }
    $ts = strtotime($anchor);
    if ($ts === false) {
        return 0;
    }
    return max(0, time() - $ts);
}

function lc_inactivity_already_warned(int $conversationId, ?string $since): bool
{
    if ($conversationId < 1) {
        return false;
    }
    try {
        $sql = "
            SELECT id FROM messages
            WHERE conversation_id = ?
              AND sender_type = 'system'
              AND message LIKE 'Are you still there%'
        ";
        $params = [$conversationId];
        if ($since) {
            $sql .= ' AND created_at >= ?';
            $params[] = $since;
        }
        $sql .= ' ORDER BY id DESC LIMIT 1';
        $stmt = lc_db()->prepare($sql);
        $stmt->execute($params);
        return (bool) $stmt->fetchColumn();
    } catch (Throwable $e) {
        return false;
    }
}
