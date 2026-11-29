<?php
/** Split from realtime.php part 3 */
function lc_realtime_publish_staff_event(int $conversationId, string $event, array $data = [], int $timeoutMs = 200): void
{
    if ($conversationId < 1 || $event === '') {
        return;
    }
    $conv = function_exists('lc_get_conversation') ? lc_get_conversation($conversationId) : null;
    if (!$conv) {
        return;
    }
    $payload = array_merge(['conversation_id' => $conversationId], $data);
    $channels = lc_realtime_with_sender_agent(lc_realtime_staff_channels($conversationId, $conv), $data);
    // After agent-close nulls agent_id, still hit the agent who just closed / was assigned
    $previousAgentId = (int) ($data['previous_agent_id'] ?? 0);
    if ($previousAgentId > 0) {
        $channels[] = lc_realtime_channel_agent($previousAgentId);
    }
    $hintAgentId = (int) ($data['agent_id'] ?? 0);
    if ($hintAgentId > 0) {
        $channels[] = lc_realtime_channel_agent($hintAgentId);
    }
    lc_realtime_publish_channels(
        array_values(array_unique(array_filter($channels))),
        $event,
        $payload,
        $timeoutMs
    );
}

function lc_realtime_with_sender_agent(array $channels, array $data): array
{
    $message = (isset($data['message']) && is_array($data['message'])) ? $data['message'] : [];
    $senderType = (string) ($message['sender_type'] ?? ($data['sender_type'] ?? ''));
    $senderId = (int) ($message['sender_id'] ?? ($data['sender_id'] ?? 0));
    if ($senderType === 'agent' && $senderId > 0) {
        $channels[] = lc_realtime_channel_agent($senderId);
    }

    return array_values(array_unique(array_filter($channels)));
}

function lc_realtime_publish_payload(array $channels, string $event, array $data = []): string
{
    $clean = [];
    foreach ($channels as $ch) {
        $ch = trim((string) $ch);
        if ($ch !== '' && !isset($clean[$ch])) {
            $clean[$ch] = true;
        }
    }
    $channelList = array_keys($clean);
    if ($channelList === [] || $event === '') {
        return '';
    }

    $payload = json_encode([
        'channels' => $channelList,
        'channel' => $channelList[0],
        'event' => $event,
        'data' => $data,
        'ts' => time(),
    ], JSON_UNESCAPED_SLASHES | (defined('JSON_INVALID_UTF8_SUBSTITUTE') ? JSON_INVALID_UTF8_SUBSTITUTE : 0));
    if ($payload === false) {
        // Keep message body — only scrub non-UTF8 leaves; never publish message_id-only
        // (that forced clients onto poll and dropped live agent bubbles for supervisors).
        array_walk_recursive($data, static function (&$v): void {
            if (is_string($v)) {
                $v = preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F]/', '', $v) ?? $v;
            }
        });
        $payload = json_encode([
            'channels' => $channelList,
            'channel' => $channelList[0],
            'event' => $event,
            'data' => $data,
            'ts' => time(),
        ], JSON_UNESCAPED_SLASHES | (defined('JSON_INVALID_UTF8_SUBSTITUTE') ? JSON_INVALID_UTF8_SUBSTITUTE : 0));
    }
    return is_string($payload) ? $payload : '';
}

function lc_realtime_publish_channels_nowait(array $channels, string $event, array $data = []): void
{
    // Fast hop: never inflate to the 1.2s message.new confirm window.
    lc_realtime_publish_channels($channels, $event, $data, 100, false, true);
}
