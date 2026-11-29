<?php
/** Split from realtime.php part 6 */
function lc_realtime_publish_message(int $conversationId, int $messageId, array $opts = []): void
{
    if ($conversationId < 1 || $messageId < 1) {
        return;
    }
    if (function_exists('lc_ensure_attachments_schema')) {
        static $schemaOk = false;
        if (!$schemaOk) {
            lc_ensure_attachments_schema();
            $schemaOk = true;
        }
    }

    $stmt = lc_db()->prepare('
        SELECT ' . lc_attachment_message_select_sql() . ',
               CASE WHEN m.sender_type IN ("agent", "system") THEN a.name ELSE NULL END AS agent_name,
               CASE WHEN m.sender_type IN ("agent", "system") THEN a.avatar ELSE NULL END AS agent_avatar
        FROM messages m
        LEFT JOIN agents a ON a.id = m.sender_id
        WHERE m.id = ? AND m.conversation_id = ?
        LIMIT 1
    ');
    $stmt->execute([$messageId, $conversationId]);
    $row = $stmt->fetch();
    if (!$row) {
        lc_realtime_publish_conversation_event($conversationId, 'message.new', ['message_id' => $messageId], ['peers_only' => true]);

        return;
    }

    $liveMessage = lc_format_message_row($row);
    // Slim WS body — keep compact avatar meta (url/initials/color), never base64 blobs.
    $wsMessage = [
        'id' => (int) ($liveMessage['id'] ?? $messageId),
        'sender_type' => (string) ($liveMessage['sender_type'] ?? ''),
        'message' => (string) ($liveMessage['message'] ?? ''),
        'created_at' => $liveMessage['created_at'] ?? null,
    ];
    if (!empty($liveMessage['agent_name'])) {
        $wsMessage['agent_name'] = (string) $liveMessage['agent_name'];
    }
    if (!empty($liveMessage['sender_id'])) {
        $wsMessage['sender_id'] = (int) $liveMessage['sender_id'];
    }
    if (!empty($liveMessage['attachment'])) {
        $wsMessage['attachment'] = $liveMessage['attachment'];
    }
    // Live agent/system bubbles need the photo URL — stripping it forced IH initials.
    if (!empty($liveMessage['agent_avatar']) && is_array($liveMessage['agent_avatar'])) {
        $av = $liveMessage['agent_avatar'];
        $url = trim((string) ($av['url'] ?? ''));
        if ($url !== '' && strncmp($url, 'data:', 5) !== 0) {
            $wsMessage['agent_avatar'] = [
                'url' => $url,
                'initials' => (string) ($av['initials'] ?? ''),
                'color' => (string) ($av['color'] ?? ''),
            ];
        } elseif (!empty($av['initials']) || !empty($av['color'])) {
            $wsMessage['agent_avatar'] = [
                'url' => '',
                'initials' => (string) ($av['initials'] ?? ''),
                'color' => (string) ($av['color'] ?? ''),
            ];
        }
    }

    $msgPayload = [
        'message_id' => $messageId,
        'message' => $wsMessage,
        'hidden_from_visitor' => (
            ($row['sender_type'] ?? '') === 'system'
            && function_exists('lc_message_hidden_from_visitor')
            && lc_message_hidden_from_visitor((string) ($row['message'] ?? ''))
        ),
    ];

    // 0) Visitor-first hop — staff "delivered" on the big fanout used to mask visitor misses.
    // Keep this small (visitor: + conv:) and slightly longer timeout so the widget paints
    // without waiting for visitor-poll.php.
    $visitorUid = '';
    if ($conv = (function_exists('lc_get_conversation') ? lc_get_conversation($conversationId) : null)) {
        $visitorUid = trim((string) ($conv['visitor_uid'] ?? ''));
        if ($visitorUid === '' && (int) ($conv['visitor_id'] ?? 0) > 0) {
            try {
                $vStmt = lc_db()->prepare('SELECT visitor_uid FROM visitors WHERE id = ? LIMIT 1');
                $vStmt->execute([(int) $conv['visitor_id']]);
                $visitorUid = trim((string) ($vStmt->fetchColumn() ?: ''));
            } catch (Throwable $e) {
                $visitorUid = '';
            }
        }
    }
    $visitorChannels = [];
    $visitorPayload = null;
    if ($visitorUid !== '' && (string) ($row['sender_type'] ?? '') !== 'visitor') {
        $visitorChannels = [
            lc_realtime_channel_visitor($visitorUid),
            lc_realtime_channel_conversation($conversationId),
        ];
        $visitorPayload = array_merge([
            'conversation_id' => $conversationId,
            'visitor_uid' => $visitorUid,
        ], $msgPayload);
        lc_realtime_publish_channels($visitorChannels, 'message.new', $visitorPayload, 400);
    }

    // 1) Staff peers — nowait so agent-send HTTP is not stuck behind a second
    //    confirmed fanout after the visitor hop already ran.
    lc_realtime_publish_conversation_event($conversationId, 'message.new', $msgPayload, [
        'peers_only' => true,
        'nowait' => true,
        'staff_only' => true,
    ]);

    // 2) Same path notes use (proven for supervisor↔agent) — agent bubbles must land here
    if (function_exists('lc_realtime_publish_staff_event')) {
        lc_realtime_publish_staff_event($conversationId, 'staff.message', $msgPayload, 120);
    }

    // 3) If visitor socket missed the first hops (reconnect race after pm2 restart),
    //    fire one deferred visitor-only republish.
    $vd = (int) (($GLOBALS['lc_last_realtime_publish']['visitorDelivered'] ?? -1));
    if ($visitorPayload !== null && $vd < 1 && function_exists('lc_realtime_defer')) {
        $deferredChannels = $visitorChannels;
        $deferredPayload = $visitorPayload;
        lc_realtime_defer(static function () use ($deferredChannels, $deferredPayload): void {
            lc_realtime_publish_channels($deferredChannels, 'message.new', $deferredPayload, 400);
        });
    }

    // Inbox list / badges a tick later (no duplicate peer events).
    // alert=message is only for a follow-up in a chat that is already active.
    $alertMessage = (($opts['alert'] ?? '') === 'message' && (string) ($row['sender_type'] ?? '') === 'visitor');
    $inboxPayload = $msgPayload;
    if ($alertMessage) {
        $inboxPayload['alert'] = 'message';
    }
    $pushFollowUp = static function () use ($conversationId, $messageId, $alertMessage): void {
        if (!$alertMessage) {
            return;
        }
        try {
            if (!function_exists('lc_web_push_on_visitor_message')) {
                $file = __DIR__ . '/../web-push.php';
                if (is_file($file)) {
                    require_once $file;
                }
            }
            if (function_exists('lc_web_push_on_visitor_message')) {
                lc_web_push_on_visitor_message($conversationId, $messageId);
            }
        } catch (Throwable $e) {
        }
    };
    if (function_exists('lc_realtime_defer')) {
        lc_realtime_defer(static function () use ($conversationId, $inboxPayload, $pushFollowUp): void {
            lc_realtime_publish_conversation_event($conversationId, 'message.new', $inboxPayload, ['inbox_only' => true]);
            $pushFollowUp();
        });
    } else {
        lc_realtime_publish_conversation_event($conversationId, 'message.new', $inboxPayload, ['inbox_only' => true]);
        $pushFollowUp();
    }
}

function lc_realtime_publish_typing(int $conversationId, string $role, bool $typing, array $extra = []): void
{
    // Typing must never wait on visitorDelivered confirm — that serialized
    // visitor-send (clear_typing) and typing.php behind 350–1200ms curls.
    // Visitor typing → staff rooms only. Agent typing → include visitor peer.
    $opts = [
        'peers_only' => true,
        'nowait' => true,
    ];
    if ($role === 'visitor') {
        $opts['staff_only'] = true;
    }
    lc_realtime_publish_conversation_event($conversationId, 'typing', array_merge([
        'role' => $role,
        'typing' => $typing,
    ], $extra), $opts);
}
