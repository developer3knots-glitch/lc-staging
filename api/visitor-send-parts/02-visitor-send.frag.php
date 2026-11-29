    // Assign / inbox AFTER the bubble (and after reopen event already sent)
    if (function_exists('lc_realtime_defer')) {
        lc_realtime_defer(static function () use ($conversationId, $publishStatus, $publishReopened, $publishIncoming, $msgPayload, $messageId): void {
            try {
                $db = lc_db();
                $alertIncoming = $publishIncoming;
                $status = (string) ($db->query("SELECT status FROM conversations WHERE id = {$conversationId}")->fetchColumn() ?: $publishStatus);
                if ($status === 'closed') {
                    $db->prepare("UPDATE conversations SET status = 'waiting', agent_id = NULL, closed_at = NULL, last_message_at = NOW() WHERE id = ?")
                        ->execute([$conversationId]);
                    $status = 'waiting';
                    $alertIncoming = true;
                    if (function_exists('lc_realtime_publish_conversation_event')) {
                        lc_realtime_publish_conversation_event($conversationId, 'conversation.updated', [
                            'status' => 'waiting',
                            'agent_id' => 0,
                            'reopened_by' => 'visitor',
                        ]);
                    }
                }
                // Soft-continue after close must stay Unassigned — agent Assigns manually.
                // Auto-assign only for brand-new waiting chats, not visitor reopen.
                if ($status === 'waiting' && !$publishReopened && function_exists('lc_assign_agent')) {
                    lc_assign_agent($conversationId);
                    $status = (string) ($db->query("SELECT status FROM conversations WHERE id = {$conversationId}")->fetchColumn() ?: $status);
                }
                if (function_exists('lc_realtime_publish_conversation_event')) {
                    // Refresh status for agents (waiting or auto-assigned active)
                    if (!$publishReopened || $status !== 'waiting') {
                        lc_realtime_publish_conversation_event($conversationId, 'conversation.updated', [
                            'status' => $status,
                            'agent_id' => ($status === 'waiting') ? 0 : null,
                            'reopened_by' => $publishReopened ? 'visitor' : null,
                        ]);
                    }
                    $inboxPayload = $msgPayload;
                    if (!$alertIncoming && $status === 'active') {
                        $inboxPayload['alert'] = 'message';
                    }
                    lc_realtime_publish_conversation_event($conversationId, 'message.new', $inboxPayload, [
                        'inbox_only' => true,
                    ]);
                }
                if ($alertIncoming && function_exists('lc_realtime_publish_incoming_chat')) {
                    lc_realtime_publish_incoming_chat($conversationId, [
                        'continued' => $publishReopened,
                        'allow_active' => true,
                    ]);
                } elseif (!$alertIncoming && $status === 'active') {
                    if (!function_exists('lc_web_push_on_visitor_message')) {
                        $pushFile = __DIR__ . '/../includes/web-push.php';
                        if (is_file($pushFile)) {
                            require_once $pushFile;
                        }
                    }
                    if (function_exists('lc_web_push_on_visitor_message')) {
                        lc_web_push_on_visitor_message($conversationId, $messageId);
                    }
                }
            } catch (Throwable $e) {
            }
        });
    } else {
        if ($status === 'waiting' && !$reopened && function_exists('lc_assign_agent')) {
            lc_assign_agent($conversationId);
            $status = (string) ($db->query("SELECT status FROM conversations WHERE id = {$conversationId}")->fetchColumn() ?: $status);
        }
        if (function_exists('lc_realtime_publish_conversation_event')) {
            if (!$reopened || $status !== 'waiting') {
                lc_realtime_publish_conversation_event($conversationId, 'conversation.updated', [
                    'status' => $status,
                    'agent_id' => ($status === 'waiting') ? 0 : null,
                    'reopened_by' => $reopened ? 'visitor' : null,
                ]);
            }
            $inboxPayload = $msgPayload;
            if (!$publishIncoming && $status === 'active') {
                $inboxPayload['alert'] = 'message';
            }
            lc_realtime_publish_conversation_event($conversationId, 'message.new', $inboxPayload, [
                'inbox_only' => true,
            ]);
        }
        if ($publishIncoming && function_exists('lc_realtime_publish_incoming_chat')) {
            lc_realtime_publish_incoming_chat($conversationId, [
                'continued' => $reopened,
                'allow_active' => true,
            ]);
        } elseif (!$publishIncoming && $status === 'active') {
            if (!function_exists('lc_web_push_on_visitor_message')) {
                $pushFile = __DIR__ . '/../includes/web-push.php';
                if (is_file($pushFile)) {
                    require_once $pushFile;
                }
            }
            if (function_exists('lc_web_push_on_visitor_message')) {
                lc_web_push_on_visitor_message($conversationId, $messageId);
            }
        }
    }

    lc_json([
        'success' => true,
        'message_id' => $messageId,
        'status' => $publishStatus,
        'reopened' => $reopened,
    ]);
} catch (Throwable $e) {
    lc_json(['success' => false, 'error' => 'Server error'], 500);
}
