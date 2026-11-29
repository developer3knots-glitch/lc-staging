<?php
/** Split from typing.php part 2 */
function lc_typing_state_for_viewer(int $conversationId, string $viewerRole): array
{
    lc_ensure_typing_schema();
    $empty = ['peer_typing' => false, 'peer_name' => '', 'peer_typing_preview' => ''];
    try {
        $stmt = lc_db()->prepare('
            SELECT c.visitor_typing_at, c.agent_typing_at, c.status, c.visitor_typing_preview,
                   v.name AS visitor_name, a.name AS agent_name
            FROM conversations c
            JOIN visitors v ON v.id = c.visitor_id
            LEFT JOIN agents a ON a.id = c.agent_id
            WHERE c.id = ?
            LIMIT 1
        ');
        $stmt->execute([$conversationId]);
        $row = $stmt->fetch();
    } catch (Throwable $e) {
        $stmt = lc_db()->prepare('
            SELECT c.visitor_typing_at, c.agent_typing_at, c.status,
                   v.name AS visitor_name, a.name AS agent_name
            FROM conversations c
            JOIN visitors v ON v.id = c.visitor_id
            LEFT JOIN agents a ON a.id = c.agent_id
            WHERE c.id = ?
            LIMIT 1
        ');
        $stmt->execute([$conversationId]);
        $row = $stmt->fetch();
        if ($row) {
            $row['visitor_typing_preview'] = '';
        }
    }
    if (!$row || !in_array($row['status'] ?? '', ['waiting', 'active'], true)) {
        return $empty;
    }

    if ($viewerRole === 'agent') {
        $preview = lc_sanitize_typing_preview((string) ($row['visitor_typing_preview'] ?? ''));
        $active = lc_typing_heartbeat_is_active($row['visitor_typing_at'] ?? null) || $preview !== '';
        $name = trim((string) ($row['visitor_name'] ?? '')) ?: 'Visitor';
        return ['peer_typing' => $active, 'peer_name' => $name, 'peer_typing_preview' => $preview];
    }

    $active = lc_typing_heartbeat_is_active($row['agent_typing_at'] ?? null);
    $name = trim((string) ($row['agent_name'] ?? '')) ?: 'Agent';
    return ['peer_typing' => $active, 'peer_name' => $name, 'peer_typing_preview' => ''];
}
