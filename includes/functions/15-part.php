<?php
/** Split from functions.php part 15 */
function lc_ensure_message_receipts_schema(): void
{
    static $done = false;
    if ($done) {
        return;
    }
    $done = true;
    $pdo = lc_db();
    try {
        $pdo->exec('ALTER TABLE messages ADD COLUMN delivered_at DATETIME NULL DEFAULT NULL AFTER is_read');
    } catch (Throwable $e) {
    }
    try {
        $pdo->exec('ALTER TABLE messages ADD COLUMN read_at DATETIME NULL DEFAULT NULL AFTER delivered_at');
    } catch (Throwable $e) {
    }
    try {
        // Backfill older read messages
        $pdo->exec('UPDATE messages SET delivered_at = COALESCE(delivered_at, created_at), read_at = COALESCE(read_at, created_at) WHERE is_read = 1 AND (delivered_at IS NULL OR read_at IS NULL)');
    } catch (Throwable $e) {
    }
}

function lc_message_delivery_status(array $row): string
{
    $isRead = !empty($row['read_at']) || (int) ($row['is_read'] ?? 0) === 1;
    if ($isRead) {
        return 'read';
    }
    if (!empty($row['delivered_at'])) {
        return 'delivered';
    }
    return 'sent';
}

function lc_mark_messages_delivered(int $conversationId, string $peerSenderType): int
{
    if ($conversationId < 1 || !in_array($peerSenderType, ['visitor', 'agent'], true)) {
        return 0;
    }
    lc_ensure_message_receipts_schema();
    try {
        $stmt = lc_db()->prepare('
            UPDATE messages
            SET delivered_at = COALESCE(delivered_at, NOW())
            WHERE conversation_id = ? AND sender_type = ? AND delivered_at IS NULL
        ');
        $stmt->execute([$conversationId, $peerSenderType]);
        return (int) $stmt->rowCount();
    } catch (Throwable $e) {
        return 0;
    }
}

function lc_mark_messages_read(int $conversationId, string $peerSenderType): int
{
    if ($conversationId < 1 || !in_array($peerSenderType, ['visitor', 'agent'], true)) {
        return 0;
    }
    lc_ensure_message_receipts_schema();
    try {
        $stmt = lc_db()->prepare('
            UPDATE messages
            SET delivered_at = COALESCE(delivered_at, NOW()),
                read_at = COALESCE(read_at, NOW()),
                is_read = 1
            WHERE conversation_id = ?
              AND sender_type = ?
              AND (is_read = 0 OR read_at IS NULL OR delivered_at IS NULL)
        ');
        $stmt->execute([$conversationId, $peerSenderType]);
        return (int) $stmt->rowCount();
    } catch (Throwable $e) {
        try {
            $stmt = lc_db()->prepare('UPDATE messages SET is_read = 1 WHERE conversation_id = ? AND sender_type = ? AND is_read = 0');
            $stmt->execute([$conversationId, $peerSenderType]);
            return (int) $stmt->rowCount();
        } catch (Throwable $e2) {
            return 0;
        }
    }
}

function lc_realtime_publish_message_receipts(int $conversationId, string $ownSenderType): void
{
    if ($conversationId < 1 || !in_array($ownSenderType, ['visitor', 'agent'], true)) {
        return;
    }
    if (!function_exists('lc_realtime_publish_conversation_event')) {
        return;
    }
    $receipts = lc_fetch_message_receipts($conversationId, $ownSenderType, 40);
    if (!$receipts) {
        return;
    }
    $payload = [
        'conversation_id' => $conversationId,
        'for' => $ownSenderType,
        'receipts' => $receipts,
    ];
    // Agent ticks live on staff:conv + agent: (desk no longer relies on visitor conv: alone).
    // Visitor ticks stay on visitor:/conv:. Always fan out — never early-return past staff rooms.
    if ($ownSenderType === 'agent') {
        if (function_exists('lc_realtime_publish_conversation_event')) {
            lc_realtime_publish_conversation_event($conversationId, 'message.receipts', [
                'for' => 'agent',
                'receipts' => $receipts,
            ], ['staff_only' => true, 'peers_only' => true]);
        }
        if (function_exists('lc_realtime_publish')) {
            // Keep conv: as a secondary hop for older admin tabs still joined there.
            lc_realtime_publish(lc_realtime_channel_conversation($conversationId), 'message.receipts', $payload, 120);
        }
        return;
    }
    if (function_exists('lc_realtime_publish')) {
        $conv = function_exists('lc_get_conversation') ? (lc_get_conversation($conversationId) ?: []) : [];
        lc_realtime_publish(lc_realtime_channel_conversation($conversationId), 'message.receipts', $payload, 120);
        $visitorId = (int) ($conv['visitor_id'] ?? 0);
        if ($visitorId > 0) {
            try {
                $vStmt = lc_db()->prepare('SELECT visitor_uid FROM visitors WHERE id = ? LIMIT 1');
                $vStmt->execute([$visitorId]);
                $visitorUid = trim((string) ($vStmt->fetchColumn() ?: ''));
                if ($visitorUid !== '') {
                    lc_realtime_publish(lc_realtime_channel_visitor($visitorUid), 'message.receipts', $payload, 120);
                }
            } catch (Throwable $e) {
            }
        }
        return;
    }
    lc_realtime_publish_conversation_event($conversationId, 'message.receipts', [
        'for' => $ownSenderType,
        'receipts' => $receipts,
    ]);
}

function lc_fetch_message_receipts(int $conversationId, string $ownSenderType, int $limit = 80): array
{
    if ($conversationId < 1 || !in_array($ownSenderType, ['visitor', 'agent'], true)) {
        return [];
    }
    lc_ensure_message_receipts_schema();
    try {
        $stmt = lc_db()->prepare('
            SELECT id, is_read, delivered_at, read_at
            FROM messages
            WHERE conversation_id = ? AND sender_type = ?
            ORDER BY id DESC
            LIMIT ' . (int) max(1, min(200, $limit)) . '
        ');
        $stmt->execute([$conversationId, $ownSenderType]);
        $out = [];
        foreach ($stmt->fetchAll() as $row) {
            $status = lc_message_delivery_status($row);
            $out[] = [
                'id' => (int) $row['id'],
                'delivery_status' => $status,
                'is_read' => $status === 'read',
                'is_delivered' => $status === 'delivered' || $status === 'read',
            ];
        }
        return array_reverse($out);
    } catch (Throwable $e) {
        return [];
    }
}

function lc_mark_inbox_messages_delivered(array $conversationIds): void
{
    $ids = array_values(array_filter(array_map('intval', $conversationIds), static function ($id) {
        return $id > 0;
    }));
    if (!$ids) {
        return;
    }
    lc_ensure_message_receipts_schema();
    try {
        $placeholders = implode(',', array_fill(0, count($ids), '?'));
        lc_db()->prepare("
            UPDATE messages
            SET delivered_at = COALESCE(delivered_at, NOW())
            WHERE conversation_id IN ($placeholders)
              AND sender_type = 'visitor'
              AND delivered_at IS NULL
        ")->execute($ids);
    } catch (Throwable $e) {
    }
}
