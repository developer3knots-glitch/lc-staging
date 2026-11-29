<?php
/** Split from realtime.php part 5 */
function lc_realtime_publish_fire_and_forget(string $url, string $payload): bool
{
    $parts = parse_url($url);
    if (!is_array($parts) || empty($parts['host'])) {
        return false;
    }
    $host = (string) $parts['host'];
    $scheme = strtolower((string) ($parts['scheme'] ?? 'http'));
    $port = (int) ($parts['port'] ?? ($scheme === 'https' ? 443 : 80));
    $path = (string) ($parts['path'] ?? '/');
    if (!empty($parts['query'])) {
        $path .= '?' . $parts['query'];
    }
    $target = ($scheme === 'https' ? 'ssl://' : '') . $host;

    $errno = 0;
    $errstr = '';
    $fp = @fsockopen($target, $port, $errno, $errstr, 0.2);
    if ($fp === false) {
        return false;
    }
    stream_set_timeout($fp, 0, 250000);
    $req = "POST {$path} HTTP/1.1\r\n"
        . "Host: {$host}\r\n"
        . "Content-Type: application/json\r\n"
        . 'X-LC-Secret: ' . lc_realtime_secret() . "\r\n"
        . 'Content-Length: ' . strlen($payload) . "\r\n"
        . "Connection: close\r\n\r\n"
        . $payload;
    $written = 0;
    $len = strlen($req);
    while ($written < $len) {
        $n = @fwrite($fp, substr($req, $written));
        if ($n === false || $n === 0) {
            @fclose($fp);
            return false;
        }
        $written += $n;
    }
    @fread($fp, 512);
    @fclose($fp);

    return true;
}

function lc_realtime_publish_conversation_event(int $conversationId, string $event, array $data = [], array $opts = []): void
{
    if ($conversationId < 1) {
        return;
    }
    $peersOnly = !empty($opts['peers_only']);
    $inboxOnly = !empty($opts['inbox_only']);
    $nowait = !empty($opts['nowait']);
    $staffOnly = !empty($opts['staff_only']);
    $payload = array_merge(['conversation_id' => $conversationId], $data);
    $conv = lc_get_conversation($conversationId);

    $brandId = (int) ($conv['brand_id'] ?? 0);
    $agentId = (int) ($conv['agent_id'] ?? ($data['agent_id'] ?? 0));
    $previousAgentId = (int) ($data['previous_agent_id'] ?? 0);
    $fanoutEvents = ['message.new', 'typing', 'message.receipts', 'message.reaction', 'conversation.updated'];
    $isFanout = in_array($event, $fanoutEvents, true);

    if (!$inboxOnly) {
        // Staff (assigned + supervisors + brand + conv) always; visitor for customer-visible events
        $peerChannels = function_exists('lc_realtime_staff_channels')
            ? lc_realtime_staff_channels($conversationId, $conv ?: [])
            : [lc_realtime_channel_conversation($conversationId)];
        if ($conv && $isFanout && !$staffOnly) {
            $visitorUid = trim((string) ($conv['visitor_uid'] ?? ''));
            if ($visitorUid === '' && (int) ($conv['visitor_id'] ?? 0) > 0 && $event !== 'message.receipts') {
                try {
                    $vStmt = lc_db()->prepare('SELECT visitor_uid FROM visitors WHERE id = ? LIMIT 1');
                    $vStmt->execute([(int) $conv['visitor_id']]);
                    $visitorUid = trim((string) ($vStmt->fetchColumn() ?: ''));
                } catch (Throwable $e) {
                    $visitorUid = '';
                }
            }
            if ($visitorUid !== '' && $event !== 'message.receipts') {
                array_unshift($peerChannels, lc_realtime_channel_visitor($visitorUid));
            }
            // Chat socket sits on conv:ID. Status (assign/join) must land there even
            // when the visitor: room was not in the login token yet.
            if ($event !== 'message.receipts') {
                $peerChannels[] = lc_realtime_channel_conversation($conversationId);
            }
            if ($previousAgentId > 0 && $previousAgentId !== $agentId) {
                $peerChannels[] = lc_realtime_channel_agent($previousAgentId);
            }
        } elseif ($conv && $isFanout && $staffOnly && $previousAgentId > 0 && $previousAgentId !== $agentId) {
            $peerChannels[] = lc_realtime_channel_agent($previousAgentId);
        }
        $peerChannels = lc_realtime_with_sender_agent($peerChannels, $data);
        if ($staffOnly) {
            // Drop visitor: rooms — visitor already painted optimistically; waiting
            // on visitorDelivered was the burst delay on agent inbox.
            $peerChannels = array_values(array_filter($peerChannels, static function ($ch) {
                return strpos((string) $ch, 'visitor:') !== 0;
            }));
        }
        $peerChannels = array_values(array_unique(array_filter($peerChannels)));
        if ($nowait) {
            lc_realtime_publish_channels_nowait($peerChannels, $event, $payload);
        } else {
            // Generous timeout — multi-supervisor fanout must not get truncated
            lc_realtime_publish_channels($peerChannels, $event, $payload, $peersOnly ? 200 : 220);
        }

        if ($peersOnly) {
            return;
        }
    } elseif (!$conv) {
        return;
    }

    // Inbox list noise — single multi-channel hop
    if (!$peersOnly) {
        $inboxChannels = [];
        if ($brandId > 0) {
            if ($isFanout && $event !== 'conversation.updated') {
                $inboxChannels[] = lc_realtime_channel_brand_inbox($brandId);
            }
        }
        if ($inboxChannels !== [] && $isFanout && $event !== 'conversation.updated') {
            lc_realtime_publish_channels($inboxChannels, $event, $payload, 120);
        }
        $changedChannels = function_exists('lc_realtime_staff_channels')
            ? lc_realtime_staff_channels($conversationId, $conv ?: [])
            : [];
        if ($previousAgentId > 0 && $previousAgentId !== $agentId) {
            $changedChannels[] = lc_realtime_channel_agent($previousAgentId);
        }
        if ($event === 'typing' || $event === 'message.receipts' || $event === 'message.reaction') {
            $changedChannels = [];
        }
        if ($changedChannels !== []) {
            $changedChannels = array_values(array_unique($changedChannels));
            lc_realtime_publish_channels($changedChannels, 'inbox.changed', $payload, 120);
        }
    }
}
