<?php
/** Split from web-push.php part 4 */
function lc_web_push_on_traffic(int $brandId, string $presence, array $extra): void
{
    $notify = !empty($extra['notify']) || !empty($extra['is_incoming']);
    if ($presence === 'left') {
        if ($notify) {
            $leftName = trim((string) ($extra['name'] ?? ''));
            if ($leftName === '') {
                $leftName = 'Visitor';
            }
            $leftId = (int) ($extra['visitor_id'] ?? 0);
            lc_web_push_to_agents(lc_web_push_agent_ids_for_brand($brandId), [
                'title' => 'Visitor left',
                'body' => $leftName . ' left the website',
                'tag' => 'lc-visitor-left-' . ($leftId > 0 ? $leftId : md5($leftName)),
                'url' => lc_web_push_admin_url('/admin/traffic.php'),
                'event' => 'visitor_left',
            ]);
        }
        return;
    }
    if (!$notify) {
        return;
    }
    if ($presence === 'chatting' && empty($extra['is_incoming'])) {
        return;
    }
    $name = trim((string) ($extra['name'] ?? ''));
    if ($name === '') {
        $name = 'Visitor';
    }
    $detail = trim((string) ($extra['page_path'] ?? ''));
    $visitorId = (int) ($extra['visitor_id'] ?? 0);
    $conversationId = (int) ($extra['conversation_id'] ?? 0);
    if ($presence === 'queued' || !empty($extra['is_incoming'])) {
        $returning = !empty($extra['returning']) || !empty($extra['continued']);
        $event = !empty($extra['continued'])
            ? 'chat_continued'
            : ($returning ? 'chat_return' : 'chat_new');
        lc_web_push_to_agents(lc_web_push_agent_ids_for_brand($brandId), [
            'title' => $returning ? 'Returning visitor' : 'Incoming chat',
            'body' => $returning
                ? ($name . ' started a chat again')
                : ($name . ' is waiting' . ($detail !== '' ? ' — ' . $detail : '')),
            'tag' => 'lc-incoming-' . ($conversationId > 0 ? $conversationId : $visitorId),
            'url' => lc_web_push_admin_url($conversationId > 0 ? '/admin/chats.php?id=' . $conversationId : '/admin/chats.php'),
            'event' => $event,
        ]);
        if (!empty($extra['queued'])) {
            lc_web_push_to_agents(lc_web_push_agent_ids_for_brand($brandId), [
                'title' => 'Chat waiting',
                'body' => $name . ' is waiting in the queue',
                'tag' => 'lc-queue-' . ($conversationId > 0 ? $conversationId : $visitorId),
                'url' => lc_web_push_admin_url($conversationId > 0 ? '/admin/chats.php?id=' . $conversationId : '/admin/chats.php'),
                'event' => 'queue_waiting',
            ]);
        }
        return;
    }
    if ($presence !== 'browsing') {
        return;
    }
    $landEvent = !empty($extra['is_new']) ? 'visitor_new' : 'visitor_return';
    lc_web_push_to_agents(lc_web_push_agent_ids_for_brand($brandId), [
        'title' => 'Visitor on site',
        'body' => $name . ($detail !== '' ? ' — ' . $detail : ' is browsing your website'),
        'tag' => 'lc-visitor-land-' . ($visitorId > 0 ? $visitorId : md5($name)),
        'url' => lc_web_push_admin_url('/admin/traffic.php'),
        'event' => $landEvent,
    ]);
}

function lc_web_push_on_chat_closed(int $conversationId): void
{
    if ($conversationId < 1 || !function_exists('lc_db')) {
        return;
    }
    try {
        $stmt = lc_db()->prepare('
            SELECT c.brand_id, v.name
            FROM conversations c
            LEFT JOIN visitors v ON v.id = c.visitor_id
            WHERE c.id = ?
            LIMIT 1
        ');
        $stmt->execute([$conversationId]);
        $row = $stmt->fetch();
        if (!$row) {
            return;
        }
        $name = trim((string) ($row['name'] ?? ''));
        if ($name === '') {
            $name = 'Visitor';
        }
        lc_web_push_to_agents(lc_web_push_agent_ids_for_brand((int) ($row['brand_id'] ?? 0)), [
            'title' => 'Chat closed',
            'body' => $name . ' closed the chat',
            'tag' => 'lc-chat-closed-' . $conversationId,
            'url' => lc_web_push_admin_url('/admin/chats.php?id=' . $conversationId),
            'event' => 'chat_closed',
        ]);
    } catch (Throwable $e) {
    }
}

function lc_web_push_on_transfer(int $conversationId, int $targetAgentId, array $extra): void
{
    if ($conversationId < 1 || $targetAgentId < 1) {
        return;
    }
    $name = trim((string) ($extra['name'] ?? ''));
    if ($name === '') {
        $name = 'Visitor';
    }
    $from = trim((string) ($extra['from_agent_name'] ?? ''));
    if ($from === '') {
        $from = 'An agent';
    }
    $note = trim(preg_replace('/\s+/', ' ', (string) ($extra['note'] ?? '')));
    if (function_exists('mb_substr') && mb_strlen($note) > 90) {
        $note = mb_substr($note, 0, 87) . '...';
    }
    $line = $from . ' transferred ' . $name;
    lc_web_push_to_agents([$targetAgentId], [
        'title' => 'Chat transferred to you',
        'body' => $line . ($note !== '' ? ' — ' . $note : ''),
        'tag' => 'lc-transfer-' . $conversationId,
        'url' => lc_web_push_admin_url('/admin/chats.php?id=' . $conversationId),
        'event' => 'chat_transfer',
    ]);
}
