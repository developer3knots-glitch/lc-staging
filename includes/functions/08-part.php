<?php
/** Split from functions.php part 8 */
function lc_reopen_closed_for_visitor_continue(int $conversationId, int $visitorId): bool
{
    if ($conversationId < 1 || $visitorId < 1) {
        return false;
    }
    try {
        $db = lc_db();
        $stmt = $db->prepare('SELECT id, status, agent_id FROM conversations WHERE id = ? AND visitor_id = ? LIMIT 1');
        $stmt->execute([$conversationId, $visitorId]);
        $row = $stmt->fetch();
        if (!$row) {
            return false;
        }
        $status = (string) ($row['status'] ?? '');
        if ($status === 'closed') {
            $upd = $db->prepare("UPDATE conversations SET status = 'waiting', agent_id = NULL, closed_at = NULL, last_message_at = NOW() WHERE id = ? AND status = 'closed'");
            $upd->execute([$conversationId]);
            lc_clear_conversation_transfer_flag($conversationId);
            if ($upd->rowCount() < 1) {
                $check = $db->prepare('SELECT status FROM conversations WHERE id = ? AND visitor_id = ? LIMIT 1');
                $check->execute([$conversationId, $visitorId]);
                $st = (string) ($check->fetchColumn() ?: '');
                return $st === 'waiting' || $st === 'active';
            }
            return true;
        }

        // Already open: if waiting but stale agent_id left behind after a close race, clear it
        if ($status === 'waiting' && (int) ($row['agent_id'] ?? 0) > 0) {
            $db->prepare('UPDATE conversations SET agent_id = NULL WHERE id = ? AND status = \'waiting\'')
                ->execute([$conversationId]);
        }
        return true;
    } catch (Throwable $e) {
        return false;
    }
}

function lc_find_resumable_conversation(int $visitorId, int $brandId): ?array
{
    $stmt = lc_db()->prepare("
        SELECT id, status FROM conversations
        WHERE visitor_id = ? AND brand_id = ? AND status IN ('waiting','active')
        ORDER BY id DESC LIMIT 1
    ");
    $stmt->execute([$visitorId, $brandId]);
    $conv = $stmt->fetch();
    if ($conv) {
        return $conv;
    }

    $stmt = lc_db()->prepare("
        SELECT id FROM conversations
        WHERE visitor_id = ? AND brand_id = ? AND status = 'closed'
          AND closed_at >= DATE_SUB(NOW(), INTERVAL 90 SECOND)
        ORDER BY id DESC LIMIT 1
    ");
    $stmt->execute([$visitorId, $brandId]);
    $closed = $stmt->fetch();
    if ($closed && lc_reopen_if_visitor_returning((int) $closed['id'], $visitorId)) {
        return ['id' => (int) $closed['id'], 'status' => 'active'];
    }

    return null;
}

function lc_is_visitor_session_close_message(string $message): bool
{
    $t = trim($message);
    if ($t === '') {
        return false;
    }
    // Warning only — must never act as a session floor
    if (stripos($t, 'will close soon due to inactivity') !== false
        || stripos($t, 'Are you still there') === 0) {
        return false;
    }
    return (bool) preg_match(
        '/closed the live chat|closed the chat|Chat closed|Chat ended|left the page|Chat closed automatically due to inactivity|ended this chat|Merged \d+ earlier chat/i',
        $t
    );
}

function lc_conversation_closed_by(int $conversationId): string
{
    if ($conversationId < 1) {
        return '';
    }
    try {
        $stmt = lc_db()->prepare("
            SELECT message FROM messages
            WHERE conversation_id = ? AND sender_type = 'system'
            ORDER BY id DESC
            LIMIT 40
        ");
        $stmt->execute([$conversationId]);
        while ($row = $stmt->fetch(PDO::FETCH_ASSOC)) {
            $text = (string) ($row['message'] ?? '');
            if (stripos($text, 'continued this conversation') !== false
                || stripos($text, 'Visitor returned') !== false
                || stripos($text, 'returned. Previous conversation') !== false) {
                // Newer continue means older closes are not the current end state
                return '';
            }
            if (!lc_is_visitor_session_close_message($text)) {
                continue;
            }
            if (preg_match('/chat closed by agent|closed the chat\.?$/i', $text)) {
                return 'agent';
            }
            if (preg_match('/closed automatically due to inactivity/i', $text)) {
                return 'inactivity';
            }
            if (preg_match('/left the page/i', $text)) {
                return 'leave';
            }
            // "{Name} closed the live chat." is visitor self-close
            if (preg_match('/(?:visitor\s+)?closed the live chat/i', $text)) {
                return 'visitor';
            }
            return 'remote';
        }
    } catch (Throwable $e) {
        return '';
    }
    return '';
}

function lc_visitor_visible_message_floor(int $conversationId, string $reference = ''): int
{
    return 0;
}

function lc_message_hidden_from_visitor(string $message): bool
{
    $t = trim($message);
    if ($t === '') {
        return false;
    }
    // Presence transcript lines are agent-only (visitor must not see minimize spam).
    if (preg_match(
        '/^Visitor (minimized the chat \(still on website\)|maximized the chat|returned to the tab|returned to the window|is active in chat|switched tab|switched window|left the website|appears disconnected)\.?$/iu',
        $t
    )) {
        return true;
    }
    // Internal / agent-only notices (never show in visitor widget)
    return (bool) preg_match(
        '/Merged \d+ earlier chat|transcript requested|IP blocked|visitor IP was blocked|moved to history after visitor IP|assigned to|transferred to|was contacted by an agent/i',
        $t
    );
}

function lc_sanitize_system_message_for_visitor(string $message): string
{
    $t = trim($message);
    if ($t === '') {
        return $t;
    }
    // Agent-only presence transcript lines — never show in the visitor widget.
    if (preg_match(
        '/^Visitor (minimized the chat \(still on website\)|maximized the chat|returned to the tab|returned to the window|is active in chat|switched tab|switched window|left the website|appears disconnected)\.?$/iu',
        $t
    )) {
        return '';
    }
    if (preg_match('/^(.+?\s+transferred this chat to\s+.+?)(?:\.|\s|$)/iu', $t, $m)) {
        $base = rtrim(trim($m[1]), '.');
        return $base . '.';
    }
    return $t;
}
