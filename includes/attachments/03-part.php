<?php
/** Split from attachments.php part 3 */
function lc_format_message_row(array $row, ?string $chatToken = null): array
{
    $msg = [
        'id' => (int) $row['id'],
        'sender_type' => $row['sender_type'],
        'message' => (function_exists('lc_plain_text') ? lc_plain_text((string) ($row['message'] ?? '')) : (string) ($row['message'] ?? '')),
        'created_at' => $row['created_at'] ?? null,
    ];

    if ($row['sender_type'] === 'visitor' || $row['sender_type'] === 'agent') {
        $msg['sender_id'] = (int) ($row['sender_id'] ?? 0);
        $status = function_exists('lc_message_delivery_status')
            ? lc_message_delivery_status($row)
            : (!empty($row['is_read']) ? 'read' : 'sent');
        $msg['delivery_status'] = $status;
        $msg['is_read'] = $status === 'read';
        $msg['is_delivered'] = $status === 'delivered' || $status === 'read';
    }
    if (!empty($row['agent_name'])) {
        $msg['agent_name'] = $row['agent_name'];
    }
    if (($row['sender_type'] ?? '') === 'agent' || array_key_exists('agent_avatar', $row)) {
        $agentLabel = trim((string) ($row['agent_name'] ?? ''));
        if ($agentLabel === '') {
            $agentLabel = 'Agent';
        }
        $msg['agent_avatar'] = function_exists('lc_resolve_message_agent_avatar')
            ? lc_resolve_message_agent_avatar($row, $agentLabel)
            : lc_avatar_meta($row['agent_avatar'] ?? null, $agentLabel);
    }

    if (lc_message_has_attachment($row)) {
        $msg['attachment'] = [
            'kind' => $row['attachment_kind'],
            'name' => $row['attachment_original_name'],
            'mime' => $row['attachment_mime'],
            'size' => (int) ($row['attachment_size'] ?? 0),
            'url' => lc_chat_attachment_url((int) $row['id'], $chatToken),
        ];
    }

    if ($msg['sender_type'] === 'system' && lc_message_is_agent_join($msg['message'])) {
        $agentName = $row['agent_name'] ?? null;
        $isRejoin = (bool) preg_match('/re-?joined the chat\.?$/i', (string) $msg['message']);
        if (!$agentName && preg_match('/^(.+?)\s+re-?joined the chat\.?$/i', $msg['message'], $match)) {
            $agentName = trim($match[1]);
        } elseif (!$agentName && preg_match('/^(.+?)\s+joined the chat\.?$/i', $msg['message'], $match)) {
            $agentName = trim($match[1]);
        }
        $agentName = $agentName ?: 'Agent';
        $msg['event'] = $isRejoin ? 'agent_rejoin' : 'agent_join';
        $msg['agent_name'] = $agentName;
        $msg['agent_avatar'] = function_exists('lc_resolve_message_agent_avatar')
            ? lc_resolve_message_agent_avatar($row, $agentName)
            : lc_avatar_meta($row['agent_avatar'] ?? null, $agentName);
    }

    if ($msg['sender_type'] === 'system' && preg_match('/^(.+?)\s+took over the chat from/iu', $msg['message'], $takeoverMatch)) {
        $takerName = trim((string) $takeoverMatch[1]);
        if ($takerName !== '') {
            $msg['agent_name'] = $takerName;
            $msg['agent_avatar'] = function_exists('lc_resolve_message_agent_avatar')
                ? lc_resolve_message_agent_avatar($row, $takerName)
                : lc_avatar_meta($row['agent_avatar'] ?? null, $takerName);
        }
    }

    if (!empty($msg['created_at'])) {
        $iso = lc_to_iso8601($msg['created_at']);
        if ($iso !== null) {
            $msg['created_at'] = $iso;
        }
    }

    return $msg;
}

function lc_fetch_message_by_id(int $messageId): ?array
{
    $stmt = lc_db()->prepare('
        SELECT m.*, a.name AS agent_name, a.avatar AS agent_avatar
        FROM messages m
        LEFT JOIN agents a ON a.id = m.sender_id AND m.sender_type = "agent"
        WHERE m.id = ?
        LIMIT 1
    ');
    $stmt->execute([$messageId]);
    $row = $stmt->fetch();
    return $row ?: null;
}

function lc_attachment_message_select_sql(): string
{
    return 'm.id, m.sender_type, m.message, m.created_at, m.sender_id, m.is_read,
            m.delivered_at, m.read_at,
            m.attachment_path, m.attachment_original_name, m.attachment_mime, m.attachment_size, m.attachment_kind';
}

function lc_serve_chat_attachment(int $messageId, ?string $chatToken, ?array $agent, bool $isSuperAdmin = false, ?string $visitorUid = null): void
{
    lc_ensure_attachments_schema();
    $stmt = lc_db()->prepare('
        SELECT m.*, c.access_token, c.agent_id, c.brand_id, c.status AS conv_status,
               v.visitor_uid
        FROM messages m
        JOIN conversations c ON c.id = m.conversation_id
        JOIN visitors v ON v.id = c.visitor_id
        WHERE m.id = ?
        LIMIT 1
    ');
    $stmt->execute([$messageId]);
    $row = $stmt->fetch();
    if (!$row || empty($row['attachment_path'])) {
        http_response_code(404);
        exit('Not found');
    }

    $allowed = false;
    if ($isSuperAdmin) {
        $allowed = true;
    } elseif ($agent) {
        $conv = lc_get_conversation((int) $row['conversation_id']);
        if ($conv && lc_agent_can_view_conversation($agent, $conv)) {
            $allowed = true;
        }
    } elseif ($chatToken !== null && $chatToken !== '' && hash_equals((string) ($row['access_token'] ?? ''), $chatToken)) {
        $allowed = true;
    } elseif ($visitorUid !== null && $visitorUid !== '' && hash_equals((string) ($row['visitor_uid'] ?? ''), $visitorUid)) {
        // Widget <img> requests often omit token; allow owner visitor_uid as fallback
        $allowed = true;
    }

    if (!$allowed) {
        http_response_code(403);
        exit('Forbidden');
    }

    $path = __DIR__ . '/../' . ltrim((string) $row['attachment_path'], '/');
    if (!is_file($path)) {
        http_response_code(404);
        exit('Not found');
    }

    $mime = (string) ($row['attachment_mime'] ?: 'application/octet-stream');
    $name = (string) ($row['attachment_original_name'] ?: basename($path));
    $size = (int) filesize($path);

    header('Content-Type: ' . $mime);
    header('Content-Length: ' . $size);
    header('X-Content-Type-Options: nosniff');
    header('Cache-Control: private, max-age=86400');
    if ($row['attachment_kind'] === 'document'
        && stripos($mime, 'pdf') === false) {
        header('Content-Disposition: attachment; filename="' . str_replace('"', '', $name) . '"');
    } else {
        header('Content-Disposition: inline; filename="' . str_replace('"', '', $name) . '"');
    }

    readfile($path);
    exit;
}
