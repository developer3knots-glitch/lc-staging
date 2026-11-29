<?php
/** Split from realtime.php part 2 */
function lc_realtime_channel_brand_presence(int $brandId): string
{
    return 'brand:' . max(0, $brandId) . ':presence';
}

function lc_realtime_issue_token(array $claims, int $ttlSeconds = 3600): string
{
    $payload = array_merge($claims, [
        'iat' => time(),
        'exp' => time() + max(60, $ttlSeconds),
    ]);
    $json = json_encode($payload, JSON_UNESCAPED_SLASHES);
    if ($json === false) {
        return '';
    }
    $body = rtrim(strtr(base64_encode($json), '+/', '-_'), '=');
    $sig = hash_hmac('sha256', $body, lc_realtime_secret(), true);
    $sigBody = rtrim(strtr(base64_encode($sig), '+/', '-_'), '=');

    return $body . '.' . $sigBody;
}

function lc_realtime_verify_token(string $token): ?array
{
    $token = trim($token);
    if ($token === '' || !str_contains($token, '.')) {
        return null;
    }
    [$body, $sigBody] = explode('.', $token, 2);
    $expected = rtrim(strtr(base64_encode(hash_hmac('sha256', $body, lc_realtime_secret(), true)), '+/', '-_'), '=');
    if (!hash_equals($expected, $sigBody)) {
        return null;
    }
    $pad = strlen($body) % 4;
    if ($pad) {
        $body .= str_repeat('=', 4 - $pad);
    }
    $json = base64_decode(strtr($body, '-_', '+/'), true);
    if ($json === false) {
        return null;
    }
    try {
        $data = json_decode($json, true, 512, JSON_THROW_ON_ERROR);
    } catch (Throwable $e) {
        return null;
    }
    if (!is_array($data)) {
        return null;
    }
    $exp = (int) ($data['exp'] ?? 0);
    if ($exp < time()) {
        return null;
    }

    return $data;
}

function lc_realtime_agent_token(array $agent): string
{
    $agentId = (int) ($agent['id'] ?? 0);
    $brandId = lc_agent_brand_id($agent);
    $channels = [lc_realtime_channel_agent($agentId)];
    if ($brandId !== null && $brandId > 0) {
        $channels[] = lc_realtime_channel_brand_inbox($brandId);
    } else {
        $accountId = function_exists('lc_agent_account_id') ? lc_agent_account_id($agent) : 0;
        if ($accountId > 0) {
            try {
                $stmt = lc_db()->prepare('SELECT id FROM brands WHERE account_id = ? AND is_active = 1');
                $stmt->execute([$accountId]);
                foreach ($stmt->fetchAll() as $row) {
                    $channels[] = lc_realtime_channel_brand_inbox((int) $row['id']);
                }
            } catch (Throwable $e) {
            }
        }
    }

    return lc_realtime_issue_token([
        'role' => 'agent',
        'agent_id' => $agentId,
        'brand_id' => $brandId,
        'channels' => array_values(array_unique($channels)),
    ]);
}

function lc_realtime_channel_visitor(string $visitorUid): string
{
    return 'visitor:' . substr(preg_replace('/[^a-zA-Z0-9_-]/', '', $visitorUid), 0, 64);
}

function lc_realtime_visitor_token(string $visitorUid, int $conversationId, int $brandId = 0, int $agentId = 0): string
{
    $channels = [lc_realtime_channel_conversation($conversationId)];
    if ($visitorUid !== '') {
        $channels[] = lc_realtime_channel_visitor($visitorUid);
    }
    if (($brandId < 1 || $agentId < 1) && $conversationId > 0 && function_exists('lc_get_conversation')) {
        $conv = lc_get_conversation($conversationId) ?: [];
        if ($brandId < 1) {
            $brandId = (int) ($conv['brand_id'] ?? 0);
        }
        if ($agentId < 1) {
            $agentId = (int) ($conv['agent_id'] ?? 0);
        }
    }
    if ($brandId > 0) {
        $channels[] = lc_realtime_channel_brand_presence($brandId);
    }

    return lc_realtime_issue_token([
        'role' => 'visitor',
        'visitor_uid' => $visitorUid,
        'conversation_id' => $conversationId,
        'brand_id' => max(0, $brandId),
        // Assigned agent room — Node fans presence here so open-chat UI is instant
        'agent_id' => max(0, $agentId),
        'channels' => array_values(array_unique($channels)),
    ], 7200);
}

function lc_realtime_visitor_presence_token(string $visitorUid, int $brandId = 0): string
{
    $channels = [lc_realtime_channel_visitor($visitorUid)];
    if ($brandId > 0) {
        $channels[] = lc_realtime_channel_brand_presence($brandId);
    }

    return lc_realtime_issue_token([
        'role' => 'visitor',
        'visitor_uid' => $visitorUid,
        'conversation_id' => 0,
        'brand_id' => max(0, $brandId),
        'channels' => array_values(array_unique($channels)),
    ], 7200);
}

function lc_realtime_publish(string $channel, string $event, array $data = [], int $timeoutMs = 300): void
{
    lc_realtime_publish_channels([$channel], $event, $data, $timeoutMs);
}

function lc_realtime_staff_channels(int $conversationId, ?array $conv = null): array
{
    if ($conversationId < 1) {
        return [];
    }
    if ($conv === null) {
        $conv = function_exists('lc_get_conversation') ? (lc_get_conversation($conversationId) ?: []) : [];
    }
    // Staff-only rooms — never visitor conv: (notes / supervise must not hit the widget).
    $channels = [
        lc_realtime_channel_staff_conversation($conversationId),
    ];
    $brandId = (int) ($conv['brand_id'] ?? 0);
    $agentId = (int) ($conv['agent_id'] ?? 0);
    if ($brandId > 0) {
        $channels[] = lc_realtime_channel_brand_inbox($brandId);
    }
    if ($agentId > 0) {
        $channels[] = lc_realtime_channel_agent($agentId);
    }
    if (function_exists('lc_conversation_active_supervisor_ids')) {
        foreach (lc_conversation_active_supervisor_ids($conversationId) as $supId) {
            $supId = (int) $supId;
            if ($supId > 0 && $supId !== $agentId) {
                $channels[] = lc_realtime_channel_agent($supId);
            }
        }
    }
    return array_values(array_unique(array_filter($channels)));
}
