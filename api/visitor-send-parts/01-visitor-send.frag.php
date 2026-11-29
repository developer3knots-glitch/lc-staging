<?php
require_once __DIR__ . '/../includes/functions.php';
require_once __DIR__ . '/../includes/realtime.php';
lc_cors_headers();

$input = json_decode(file_get_contents('php://input'), true) ?: $_POST;
$conversationId = (int) ($input['conversation_id'] ?? 0);
$message = trim($input['message'] ?? '');
$visitorUid = trim($input['visitor_uid'] ?? '');

if ($conversationId < 1 || $message === '' || $visitorUid === '') {
    lc_json(['success' => false, 'error' => 'Invalid request'], 400);
}

$ip = function_exists('lc_resolve_visitor_ip') ? lc_resolve_visitor_ip($input) : lc_client_ip();
$userAgent = $_SERVER['HTTP_USER_AGENT'] ?? '';

$security = lc_widget_security_check($input, $ip, $userAgent, true);
if ($security !== true) {
    $isIpBlock = (stripos((string) $security, 'Access restricted') !== false);
    lc_json([
        'success' => false,
        'error' => $security,
        'blocked' => $isIpBlock,
        'ip_blocked' => $isIpBlock,
    ], 403);
}

try {
    lc_ensure_security_schema();
    $db = lc_db();
    $chatToken = trim((string) ($input['chat_token'] ?? ''));
    $access = function_exists('lc_visitor_access_conversation')
        ? lc_visitor_access_conversation($conversationId, $visitorUid, $chatToken)
        : null;
    if ($access) {
        $conv = [
            'id' => (int) $access['id'],
            'visitor_id' => (int) $access['visitor_id'],
            'status' => (string) $access['status'],
            'agent_id' => (int) ($access['agent_id'] ?? 0),
            'brand_id' => (int) ($access['brand_id'] ?? 0),
        ];
    } else {
        $stmt = $db->prepare('
            SELECT c.id, c.visitor_id, c.status, c.agent_id, c.brand_id
            FROM conversations c
            JOIN visitors v ON v.id = c.visitor_id
            WHERE c.id = ? AND v.visitor_uid = ?
              AND c.status IN ("waiting","active","closed")
        ');
        $stmt->execute([$conversationId, $visitorUid]);
        $conv = $stmt->fetch();
    }
    if (!$conv) {
        lc_json(['success' => false, 'error' => 'Conversation not found'], 404);
    }

    $reopened = false;
    $status = (string) ($conv['status'] ?? '');
    // Soft-close continue: visitor types after agent close → same ticket back to waiting/connecting.
    if ($status === 'closed') {
        $reopened = lc_reopen_closed_for_visitor_continue($conversationId, (int) $conv['visitor_id']);
        if (!$reopened) {
            lc_json(['success' => false, 'error' => 'Conversation not found'], 404);
        }
        $status = 'waiting';
        $conv['agent_id'] = 0;

        // Tell agents IMMEDIATELY — do not defer (UI was stuck on CLOSED)
        if (function_exists('lc_realtime_publish_conversation_event')) {
            try {
                lc_realtime_publish_conversation_event($conversationId, 'conversation.updated', [
                    'status' => 'waiting',
                    'agent_id' => 0,
                    'reopened_by' => 'visitor',
                ]);
            } catch (Throwable $eRe) {
            }
        }
    }

    $visitorId = (int) $conv['visitor_id'];
    try {
        $db->prepare('UPDATE visitors SET last_seen = UTC_TIMESTAMP(), user_agent = COALESCE(?, user_agent) WHERE id = ?')
            ->execute([$userAgent !== '' ? $userAgent : null, $visitorId]);
    } catch (Throwable $e) {
    }

    $ins = $db->prepare('INSERT INTO messages (conversation_id, sender_type, sender_id, message) VALUES (?, ?, ?, ?)');
    $ins->execute([$conversationId, 'visitor', $visitorId, $message]);
    // Read before touch/typing. A later UPDATE makes PDO lastInsertId() return 0,
    // the widget never clears the pending bubble, and the visitor sees Retry.
    $messageId = (int) $db->query('SELECT LAST_INSERT_ID()')->fetchColumn();
    if ($messageId < 1) {
        $messageId = (int) $db->lastInsertId();
    }
    try {
        lc_touch_conversation($conversationId);
    } catch (Throwable $eTouch) {
    }

    // Publish bubble to agents FIRST — never block behind clear_typing's WS confirm.
    // Live test: clear_typing-before-publish made visitor-send 600–800ms and agent
    // paint ~900ms. Message must leave PHP before typing:false fanout.
    $plain = function_exists('lc_plain_text') ? lc_plain_text($message) : $message;
    $msgPayload = [
        'message_id' => $messageId,
        'message' => [
            'id' => $messageId,
            'sender_type' => 'visitor',
            'message' => $plain,
            'created_at' => gmdate('c'),
            'delivery_status' => 'sent',
            'is_read' => false,
            'is_delivered' => false,
        ],
    ];
    if (function_exists('lc_realtime_publish_conversation_event')) {
        try {
            // Fast staff paint: nowait + staff_only so burst sends are not serialized
            // behind a 1.2s confirmed curl / visitorDelivered retry. Widget already
            // painted the visitor bubble optimistically.
            lc_realtime_publish_conversation_event($conversationId, 'message.new', $msgPayload, [
                'peers_only' => true,
                'nowait' => true,
                'staff_only' => true,
            ]);
        } catch (Throwable $ePub) {
        }
    }
    // Anything after the insert must not turn a saved row into visitor Retry.
    try {
        lc_clear_typing($conversationId, 'visitor');
    } catch (Throwable $eClear) {
    }

    $publishStatus = $status !== '' ? $status : 'waiting';
    $publishReopened = $reopened;
    $publishIncoming = ($publishStatus === 'waiting');
