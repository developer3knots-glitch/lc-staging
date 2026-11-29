<?php
/** Split from ip-resume.php part 4 */
function lc_visitor_access_conversation(int $conversationId, string $visitorUid, string $chatToken = ''): ?array
{
    if ($conversationId < 1) {
        return null;
    }
    $db = lc_db();
    $stmt = $db->prepare('
        SELECT c.id, c.status, c.agent_id, c.visitor_id, c.started_at, c.brand_id,
               v.visitor_uid, v.ip_address
        FROM conversations c
        JOIN visitors v ON v.id = c.visitor_id
        WHERE c.id = ?
        LIMIT 1
    ');
    $stmt->execute([$conversationId]);
    $row = $stmt->fetch();
    if (!$row) {
        return null;
    }

    $ownerUid = trim((string) ($row['visitor_uid'] ?? ''));
    $visitorUid = trim($visitorUid);
    if ($visitorUid !== '' && $ownerUid === $visitorUid) {
        return $row;
    }

    if ($visitorUid !== '' && $chatToken !== ''
        && function_exists('lc_validate_chat_token')
        && lc_validate_chat_token($conversationId, $chatToken)) {
        try {
            $db->prepare('UPDATE visitors SET visitor_uid = ?, last_seen = NOW() WHERE id = ?')
                ->execute([$visitorUid, (int) $row['visitor_id']]);
            $row['visitor_uid'] = $visitorUid;
        } catch (Throwable $e) {
        }
        return $row;
    }

    return null;
}

function lc_normalize_visitor_email(string $email): string
{
    $email = strtolower(trim($email));
    if ($email === '' || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
        return '';
    }

    return $email;
}

function lc_normalize_visitor_phone(string $phone): string
{
    $phone = trim($phone);
    if ($phone === '') {
        return '';
    }
    $phone = preg_replace('/[^\d+]/', '', $phone) ?? '';
    $phone = preg_replace('/(?!^)\+/', '', $phone) ?? $phone;
    if ($phone === '' || strlen($phone) < 7 || strlen($phone) > 20) {
        return '';
    }
    return $phone;
}

function lc_ensure_visitor_phone_schema(): void
{
    static $done = false;
    if ($done) {
        return;
    }
    $done = true;
    try {
        lc_db()->query('SELECT phone FROM visitors LIMIT 1');
    } catch (Throwable $e) {
        try {
            lc_db()->exec('ALTER TABLE visitors ADD COLUMN phone VARCHAR(40) NULL AFTER email');
        } catch (Throwable $e2) {
        }
    }
}

function lc_conversation_identity_row(?array $row): ?array
{
    if (!$row) {
        return null;
    }

    return [
        'id' => (int) $row['id'],
        'status' => (string) $row['status'],
        'agent_id' => $row['agent_id'] !== null ? (int) $row['agent_id'] : null,
        'visitor_id' => (int) $row['visitor_id'],
    ];
}

function lc_find_conversation_by_email(string $email, int $brandId): ?array
{
    $email = lc_normalize_visitor_email($email);
    if ($brandId < 1 || $email === '') {
        return null;
    }

    $stmt = lc_db()->prepare("
        SELECT c.id, c.status, c.agent_id, c.visitor_id
        FROM conversations c
        JOIN visitors v ON v.id = c.visitor_id
        WHERE LOWER(TRIM(v.email)) = ? AND c.brand_id = ?
        ORDER BY COALESCE(c.last_message_at, c.started_at) DESC, c.id DESC
        LIMIT 1
    ");
    $stmt->execute([$email, $brandId]);

    return lc_conversation_identity_row($stmt->fetch() ?: null);
}

function lc_find_conversation_for_visitor(string $ip, int $brandId, string $email = ''): ?array
{
    return lc_find_conversation_by_ip($ip, $brandId) ?: lc_find_conversation_by_email($email, $brandId);
}

function lc_mark_latest_visitor_message_unread(int $conversationId): void
{
    if ($conversationId < 1) {
        return;
    }

    lc_db()->prepare('
        UPDATE messages SET is_read = 0
        WHERE id = (
            SELECT id FROM (
                SELECT id FROM messages
                WHERE conversation_id = ? AND sender_type = \'visitor\'
                ORDER BY id DESC LIMIT 1
            ) t
        )
    ')->execute([$conversationId]);
}

function lc_resume_conversation_by_ip(array $conv, int $currentVisitorId): array
{
    $convId = (int) $conv['id'];
    $db = lc_db();
    $visitorChanged = (int) ($conv['visitor_id'] ?? 0) !== $currentVisitorId;
    if ($visitorChanged && $currentVisitorId > 0) {
        $db->prepare('UPDATE conversations SET visitor_id = ? WHERE id = ?')->execute([$currentVisitorId, $convId]);
    }

    $status = (string) ($conv['status'] ?? '');
    $wasClosed = $status === 'closed';
    if ($wasClosed) {
        // Re-enter queue; auto-assign (if enabled) picks an online agent below.
        $status = 'waiting';
        $db->prepare('UPDATE conversations SET status = ?, agent_id = NULL, accepted_at = NULL, closed_at = NULL WHERE id = ?')
            ->execute([$status, $convId]);
        if (function_exists('lc_clear_transcript_request')) {
            lc_clear_transcript_request($convId);
        }
        lc_add_system_message($convId, lc_system_note_for_visitor($convId, 'returned. Previous conversation is open again.'));
    }

    if ($wasClosed || $visitorChanged) {
        lc_mark_latest_visitor_message_unread($convId);
        lc_touch_conversation($convId);
    }

    if ($wasClosed && function_exists('lc_assign_agent')) {
        $assignedId = lc_assign_agent($convId);
        if ($assignedId) {
            $status = 'active';
        }
    }

    return ['id' => $convId, 'status' => $status];
}
