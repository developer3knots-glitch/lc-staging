        // 2) conversation.updated (staff + visitor) for inbox / soft-close state.
        lc_realtime_publish_conversation_event($conversationId, 'conversation.updated', $closePayload);
        if ($visitorUid !== '' && function_exists('lc_realtime_publish_channels')) {
            lc_realtime_publish_channels(
                [
                    lc_realtime_channel_visitor($visitorUid),
                    lc_realtime_channel_conversation($conversationId),
                ],
                'conversation.updated',
                $closePayload,
                300
            );
        }

        if (function_exists('lc_realtime_publish_staff_event')) {
            lc_realtime_publish_staff_event($conversationId, 'conversation.updated', $closePayload, 250);
            if ($closeMsgId > 0) {
                lc_realtime_publish_staff_event($conversationId, 'staff.message', [
                    'message_id' => $closeMsgId,
                    'message' => $closeMessage,
                ], 200);
            }
        }
    }

    $out = [
        'success' => true,
        'conversation_id' => $conversationId,
        'status' => 'closed',
        'closed_by' => 'agent',
    ];
    if ($closeMsgId > 0 && is_array($closeMessage)) {
        $out['message_id'] = $closeMsgId;
        $out['message'] = $closeMessage;
    }
    lc_json($out);
} catch (Throwable $e) {
    lc_json(['success' => false, 'error' => 'Server error: ' . $e->getMessage()], 500);
}
