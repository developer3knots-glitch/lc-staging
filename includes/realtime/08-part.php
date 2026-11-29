<?php
/** Split from realtime.php part 8 */
function lc_realtime_publish_chat_transfer(int $conversationId, int $targetAgentId, array $extra = []): void
{
    if ($conversationId < 1 || $targetAgentId < 1) {
        return;
    }
    $name = 'Visitor';
    if (function_exists('lc_get_conversation')) {
        $conv = lc_get_conversation($conversationId) ?: [];
        $visitorName = trim((string) ($conv['visitor_name'] ?? ''));
        if ($visitorName !== '') {
            $name = $visitorName;
        }
    }
    lc_realtime_publish(lc_realtime_channel_agent($targetAgentId), 'chat.transferred', array_merge([
        'conversation_id' => $conversationId,
        'target_agent_id' => $targetAgentId,
        'name' => $name,
        'notify' => true,
    ], $extra), 250);
    if (!function_exists('lc_realtime_defer')) {
        return;
    }
    lc_realtime_defer(static function () use ($conversationId, $targetAgentId, $name, $extra): void {
        try {
            if (!function_exists('lc_web_push_on_transfer')) {
                $file = __DIR__ . '/../web-push.php';
                if (is_file($file)) {
                    require_once $file;
                }
            }
            if (function_exists('lc_web_push_on_transfer')) {
                lc_web_push_on_transfer($conversationId, $targetAgentId, array_merge(['name' => $name], $extra));
            }
        } catch (Throwable $e) {
        }
    });
}
