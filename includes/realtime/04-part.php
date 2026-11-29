<?php
/** Split from realtime.php part 4 */
function lc_realtime_publish_channels(array $channels, string $event, array $data = [], int $timeoutMs = 200, bool $retryEmpty = true, bool $fast = false): void
{
    if (lc_realtime_mode() !== 'ws') {
        return;
    }
    $urls = lc_realtime_publish_urls();
    if ($urls === []) {
        return;
    }

    $payload = lc_realtime_publish_payload($channels, $event, $data);
    if ($payload === '') {
        return;
    }

    $headers = [
        'Content-Type: application/json',
        'X-LC-Secret: ' . lc_realtime_secret(),
    ];

    // Confirmed curl — wait for Node delivered count; retry if nobody got it
    // (or message.new with 0 visitors — staff alone used to fake success).
    // Visitor hops need more headroom — fat payloads / busy event-loop used to
    // time out at 200–400ms and never reach the widget (receipts still arrived).
    $expectsVisitor = false;
    foreach ($channels as $chName) {
        if (strpos((string) $chName, 'visitor:') === 0) {
            $expectsVisitor = true;
            break;
        }
    }
    if ($fast) {
        // Burst / presence path: brief confirm, then fire-and-forget on timeout.
        $timeoutMs = max(60, min(180, $timeoutMs > 0 ? $timeoutMs : 100));
        $retryEmpty = false;
    } elseif ($expectsVisitor || $event === 'message.new') {
        // Keep a confirm window, but do not always force 1.2s — that serialized
        // every visitor/agent send behind Node even when the frame already left.
        $timeoutMs = max(250, min(1200, max($timeoutMs, 350)));
    } else {
        $timeoutMs = max(80, min(500, $timeoutMs));
    }
    $connectMs = max(40, min(400, (int) floor($timeoutMs * 0.4)));

    $doPublish = static function (string $url) use ($payload, $headers, $timeoutMs, $connectMs): array {
        if (!function_exists('curl_init')) {
            return ['delivered' => -1, 'visitorDelivered' => -1, 'url' => $url];
        }
        $ch = curl_init($url);
        if ($ch === false) {
            return ['delivered' => -1, 'visitorDelivered' => -1, 'url' => $url];
        }
        $curlOpts = [
            CURLOPT_POST => true,
            CURLOPT_POSTFIELDS => $payload,
            CURLOPT_HTTPHEADER => $headers,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_NOSIGNAL => 1,
        ];
        // Public https fallback may use a self-hosted cert on some panels
        if (stripos($url, 'https://') === 0) {
            $curlOpts[CURLOPT_SSL_VERIFYPEER] = false;
            $curlOpts[CURLOPT_SSL_VERIFYHOST] = 0;
        }
        if (defined('CURLOPT_TIMEOUT_MS')) {
            $curlOpts[CURLOPT_TIMEOUT_MS] = $timeoutMs;
            $curlOpts[CURLOPT_CONNECTTIMEOUT_MS] = $connectMs;
        } else {
            $curlOpts[CURLOPT_TIMEOUT] = 1;
            $curlOpts[CURLOPT_CONNECTTIMEOUT] = 1;
        }
        curl_setopt_array($ch, $curlOpts);
        $body = curl_exec($ch);
        $code = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);
        if ($code < 200 || $code >= 300 || !is_string($body) || $body === '') {
            return ['delivered' => -1, 'visitorDelivered' => -1, 'url' => $url];
        }
        $decoded = json_decode($body, true);
        if (!is_array($decoded)) {
            return ['delivered' => -1, 'visitorDelivered' => -1, 'url' => $url];
        }
        return [
            'delivered' => (int) ($decoded['delivered'] ?? -1),
            'visitorDelivered' => (int) ($decoded['visitorDelivered'] ?? -1),
            'url' => $url,
        ];
    };

    $result = ['delivered' => -1, 'visitorDelivered' => -1, 'url' => $urls[0]];
    foreach ($urls as $tryUrl) {
        $result = $doPublish($tryUrl);
        $deliveredTry = (int) ($result['delivered'] ?? -1);
        $visitorTry = (int) ($result['visitorDelivered'] ?? -1);
        // Staff-only success (delivered>0, visitorDelivered=0) is NOT done when
        // this hop targets a visitor — keep trying the next publish URL.
        if ($deliveredTry < 0) {
            continue;
        }
        if ($expectsVisitor && $visitorTry < 1) {
            continue;
        }
        break;
    }
    $delivered = (int) ($result['delivered'] ?? -1);
    $visitorDelivered = (int) ($result['visitorDelivered'] ?? -1);
    $url = (string) ($result['url'] ?? $urls[0]);
    $shouldRetry = $retryEmpty && (
        $delivered === 0
        || ($expectsVisitor && $delivered >= 0 && $visitorDelivered === 0)
    );
    if ($shouldRetry) {
        usleep(50000);
        $result = $doPublish($url);
        $delivered = (int) ($result['delivered'] ?? -1);
        $visitorDelivered = (int) ($result['visitorDelivered'] ?? -1);
        // Second short retry — common after pm2 restart while visitor re-auths
        if ($expectsVisitor && $visitorDelivered < 1 && $delivered >= 0) {
            usleep(100000);
            $result = $doPublish($url);
            $delivered = (int) ($result['delivered'] ?? -1);
            $visitorDelivered = (int) ($result['visitorDelivered'] ?? -1);
        }
        // If loopback still yields 0 visitors, try next URL once
        if ($expectsVisitor && $visitorDelivered < 1) {
            foreach ($urls as $tryUrl) {
                if ($tryUrl === $url) {
                    continue;
                }
                $alt = $doPublish($tryUrl);
                if ((int) ($alt['visitorDelivered'] ?? -1) > $visitorDelivered) {
                    $result = $alt;
                    $delivered = (int) ($alt['delivered'] ?? -1);
                    $visitorDelivered = (int) ($alt['visitorDelivered'] ?? -1);
                    $url = (string) ($alt['url'] ?? $tryUrl);
                    break;
                }
            }
        }
    }
    // Fast/nowait path used to treat delivered:0 as success and skip retry.
    // Agent reconnect / staff:conv subscribe races then left the bubble only in DB
    // until a later poll — and Pure-WS mode no longer polls. One short retry.
    if ($fast && $delivered === 0 && $event === 'message.new') {
        usleep(40000);
        $result = $doPublish($url);
        $delivered = (int) ($result['delivered'] ?? -1);
        $visitorDelivered = (int) ($result['visitorDelivered'] ?? -1);
        if ($delivered < 1) {
            // Still nobody on the rooms — push once more without waiting; client dedupes.
            lc_realtime_publish_fire_and_forget($url, $payload);
        }
    }

    $prev = (isset($GLOBALS['lc_last_realtime_publish']) && is_array($GLOBALS['lc_last_realtime_publish']))
        ? $GLOBALS['lc_last_realtime_publish']
        : null;
    $mergedVisitor = $visitorDelivered;
    if ($prev && isset($prev['visitorDelivered'])) {
        $mergedVisitor = max((int) $prev['visitorDelivered'], $visitorDelivered);
    }
    $GLOBALS['lc_last_realtime_publish'] = [
        'event' => $event,
        'delivered' => $delivered,
        'visitorDelivered' => $mergedVisitor,
        'expectsVisitor' => $expectsVisitor || !empty($prev['expectsVisitor']),
        'channelCount' => count($channels),
        'channels' => array_values(array_map('strval', $channels)),
        'publishConfigured' => true,
        'publishHost' => (string) (parse_url($url, PHP_URL_HOST) ?: ''),
        'publishUrl' => $url,
    ];
    if ($delivered >= 0) {
        return;
    }

    // Curl timed out or never connected. One short non-blocking write so the
    // other browser still gets the event. A duplicate frame is safe: clients
    // dedupe by message id. Do not open a second blocking curl (that fatal'd
    // Start chat when Node was slow).
    if (lc_realtime_publish_fire_and_forget($url, $payload)) {
        return;
    }

    $ctx = stream_context_create([
        'http' => [
            'method' => 'POST',
            'header' => implode("\r\n", $headers),
            'content' => $payload,
            'timeout' => 1,
            'ignore_errors' => true,
        ],
    ]);
    @file_get_contents($url, false, $ctx);
}
