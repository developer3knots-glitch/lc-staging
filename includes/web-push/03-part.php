<?php
/** Split from web-push.php part 3 */
function lc_web_push_agent_ids_for_brand(int $brandId): array
{
    if ($brandId < 1 || !function_exists('lc_db')) {
        return [];
    }
    try {
        $brand = lc_db()->prepare('SELECT account_id FROM brands WHERE id = ? LIMIT 1');
        $brand->execute([$brandId]);
        $accountId = (int) ($brand->fetchColumn() ?: 0);
        if ($accountId < 1) {
            return [];
        }
        $sql = "SELECT id FROM agents WHERE is_active = 1 AND account_id = ? AND (brand_id IS NULL OR brand_id = ?)";
        $stmt = lc_db()->prepare($sql);
        $stmt->execute([$accountId, $brandId]);
        $ids = [];
        foreach ($stmt->fetchAll(PDO::FETCH_COLUMN) as $id) {
            $id = (int) $id;
            if ($id > 0) {
                $ids[] = $id;
            }
        }
        return $ids;
    } catch (Throwable $e) {
        return [];
    }
}

function lc_web_push_to_agents(array $agentIds, array $message): void
{
    $agentIds = array_values(array_unique(array_filter(array_map('intval', $agentIds))));
    if (!$agentIds) {
        return;
    }
    lc_web_push_ensure_schema();
    $event = (string) ($message['event'] ?? '');
    $events = isset($message['events']) && is_array($message['events']) ? $message['events'] : [];
    if (!$events && $event !== '') {
        $events = [$event];
    }
    if ($events) {
        $events = lc_web_push_enabled_events($agentIds, $events);
        if (!$events) {
            return;
        }
    }
    $payload = json_encode([
        'title' => mb_substr((string) ($message['title'] ?? 'Live chat'), 0, 80),
        'body' => mb_substr((string) ($message['body'] ?? ''), 0, 180),
        'tag' => mb_substr((string) ($message['tag'] ?? 'lc-push'), 0, 80),
        'url' => (string) ($message['url'] ?? ''),
        'silent' => $events !== [] && lc_web_push_events_all_silent($agentIds, $events),
    ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    if (!is_string($payload) || $payload === '') {
        return;
    }
    try {
        $marks = implode(',', array_fill(0, count($agentIds), '?'));
        $stmt = lc_db()->prepare("SELECT endpoint, p256dh, auth FROM agent_push_subscriptions WHERE origin = 'https://livechat.360cloud.site' AND agent_id IN ($marks)");
        $stmt->execute($agentIds);
        foreach ($stmt->fetchAll(PDO::FETCH_ASSOC) as $row) {
            lc_web_push_send_row($row, $payload);
        }
    } catch (Throwable $e) {
    }
}

function lc_web_push_admin_url(string $path): string
{
    if (function_exists('lc_notify_base_url')) {
        $base = rtrim(lc_notify_base_url(), '/');
    } elseif (function_exists('lc_base_url')) {
        $base = rtrim(lc_base_url(), '/');
    } else {
        $base = '';
    }
    return $base . $path;
}

function lc_web_push_event_is_silent(array $agentIds, string $event): bool
{
    if ($event === '' || !function_exists('lc_notify_sound_map') || !function_exists('lc_db')) {
        return false;
    }
    $agentIds = array_values(array_filter(array_map('intval', $agentIds)));
    if (!$agentIds) {
        return false;
    }
    try {
        $stmt = lc_db()->prepare('SELECT account_id FROM agents WHERE id = ? LIMIT 1');
        $stmt->execute([$agentIds[0]]);
        $accountId = (int) ($stmt->fetchColumn() ?: 0);
        if ($accountId < 1) {
            return false;
        }
        $map = lc_notify_sound_map($accountId);
        $sound = (string) ($map[$event] ?? 'default');
        return $sound === 'none' || $sound === 'off' || $sound === 'silent';
    } catch (Throwable $e) {
        return false;
    }
}

function lc_web_push_account_id(array $agentIds): int
{
    $agentIds = array_values(array_filter(array_map('intval', $agentIds)));
    if (!$agentIds || !function_exists('lc_db')) {
        return 0;
    }
    try {
        $stmt = lc_db()->prepare('SELECT account_id FROM agents WHERE id = ? LIMIT 1');
        $stmt->execute([$agentIds[0]]);
        return (int) ($stmt->fetchColumn() ?: 0);
    } catch (Throwable $e) {
        return 0;
    }
}

function lc_web_push_enabled_events(array $agentIds, array $events): array
{
    $events = array_values(array_filter(array_map('strval', $events)));
    if (!$events || !function_exists('lc_notify_event_enabled')) {
        return $events;
    }
    $accountId = lc_web_push_account_id($agentIds);
    if ($accountId < 1) {
        return $events;
    }
    $kept = [];
    foreach ($events as $event) {
        if (lc_notify_event_enabled($accountId, $event)) {
            $kept[] = $event;
        }
    }
    return $kept;
}

function lc_web_push_events_all_silent(array $agentIds, array $events): bool
{
    $events = array_values(array_filter(array_map('strval', $events)));
    if (!$events) {
        return false;
    }
    foreach ($events as $event) {
        if (!lc_web_push_event_is_silent($agentIds, $event)) {
            return false;
        }
    }
    return true;
}

function lc_web_push_on_visitor_message(int $conversationId, int $messageId): void
{
    if ($conversationId < 1 || $messageId < 1 || !function_exists('lc_db')) {
        return;
    }
    try {
        $stmt = lc_db()->prepare('
            SELECT c.brand_id, m.message, m.sender_type, v.name
            FROM messages m
            JOIN conversations c ON c.id = m.conversation_id
            LEFT JOIN visitors v ON v.id = c.visitor_id
            WHERE m.id = ? AND m.conversation_id = ?
            LIMIT 1
        ');
        $stmt->execute([$messageId, $conversationId]);
        $row = $stmt->fetch();
        if (!$row || (string) ($row['sender_type'] ?? '') !== 'visitor') {
            return;
        }
        $brandId = (int) ($row['brand_id'] ?? 0);
        $name = trim((string) ($row['name'] ?? ''));
        if ($name === '') {
            $name = 'Visitor';
        }
        $text = trim(preg_replace('/\s+/', ' ', (string) ($row['message'] ?? '')));
        if (function_exists('lc_plain_text')) {
            $text = trim(preg_replace('/\s+/', ' ', lc_plain_text($text)));
        }
        lc_web_push_to_agents(lc_web_push_agent_ids_for_brand($brandId), [
            'title' => 'New message',
            'body' => $name . ($text !== '' ? ' — ' . $text : ' sent a message'),
            'tag' => 'lc-msg-' . $messageId,
            'url' => lc_web_push_admin_url('/admin/chats.php?id=' . $conversationId),
            'event' => 'message_here',
            'events' => ['message_here', 'message_other'],
        ]);
    } catch (Throwable $e) {
    }
}
