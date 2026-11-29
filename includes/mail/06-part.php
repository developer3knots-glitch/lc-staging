<?php
/** Split from mail.php part 6 */
function lc_build_chat_transcript(int $conversationId, bool $visitorView = false, ?string $timezone = null): array
{
    if ($conversationId < 1) {
        return ['ok' => false, 'error' => 'Invalid conversation'];
    }

    $db = lc_db();
    $stmt = $db->prepare('
        SELECT c.id, c.status, c.started_at, c.brand_id, c.visitor_id,
               v.name AS visitor_name, v.email AS visitor_email,
               b.name AS brand_name
        FROM conversations c
        JOIN visitors v ON v.id = c.visitor_id
        LEFT JOIN brands b ON b.id = c.brand_id
        WHERE c.id = ?
        LIMIT 1
    ');
    $stmt->execute([$conversationId]);
    $conv = $stmt->fetch();
    if (!$conv) {
        return ['ok' => false, 'error' => 'Conversation not found'];
    }

    $brandColor = '#f59e0b';
    try {
        $brandId = (int) ($conv['brand_id'] ?? 0);
        if ($brandId > 0 && function_exists('lc_get_brand')) {
            $brandRow = lc_get_brand($brandId);
            if ($brandRow && !empty($brandRow['widget_color'])) {
                $brandColor = lc_mail_safe_hex_color((string) $brandRow['widget_color']);
            }
        }
    } catch (Throwable $e) {
    }

    if ($timezone === null && function_exists('lc_timezone_for_conversation')) {
        $timezone = lc_timezone_for_conversation($conv);
    }
    if ($timezone === null) {
        $timezone = function_exists('lc_account_timezone') ? lc_account_timezone() : 'UTC';
    }
    $timezone = function_exists('lc_validate_timezone') ? lc_validate_timezone($timezone) : 'UTC';

    $reference = function_exists('lc_conversation_reference')
        ? lc_conversation_reference($conversationId, $conv['started_at'] ?? null)
        : '';

    $afterId = 0;
    if ($visitorView && function_exists('lc_visitor_visible_message_floor')) {
        $floorId = lc_visitor_visible_message_floor($conversationId, $reference);
        $afterId = max(0, $floorId - 1);
    }

    if (function_exists('lc_ensure_attachments_schema')) {
        try {
            lc_ensure_attachments_schema();
        } catch (Throwable $e) {
            // continue without attachment columns if migrate fails
        }
    }

    // Keep SELECT simple so missing receipt columns cannot break export
    $sql = '
        SELECT m.id, m.sender_type, m.message, m.created_at, m.sender_id,
               m.attachment_path, m.attachment_original_name, m.attachment_kind,
               ag.name AS agent_name
        FROM messages m
        LEFT JOIN agents ag ON ag.id = m.sender_id AND m.sender_type = \'agent\'
        WHERE m.conversation_id = ? AND m.id > ?
        ORDER BY m.id ASC
        LIMIT 800
    ';
    try {
        $msgStmt = $db->prepare($sql);
        $msgStmt->execute([$conversationId, $afterId]);
        $rows = $msgStmt->fetchAll();
    } catch (Throwable $e) {
        // Fallback without attachment columns (older DBs)
        $msgStmt = $db->prepare('
            SELECT m.id, m.sender_type, m.message, m.created_at, m.sender_id,
                   ag.name AS agent_name
            FROM messages m
            LEFT JOIN agents ag ON ag.id = m.sender_id AND m.sender_type = \'agent\'
            WHERE m.conversation_id = ? AND m.id > ?
            ORDER BY m.id ASC
            LIMIT 800
        ');
        $msgStmt->execute([$conversationId, $afterId]);
        $rows = $msgStmt->fetchAll();
    }

    $lines = [];
    $htmlParts = [];
    $transcriptMsgIndex = 0;
    foreach ($rows as $row) {
        $text = trim((string) ($row['message'] ?? ''));
        if (($row['sender_type'] ?? '') === 'system'
            && function_exists('lc_message_hidden_from_visitor')
            && lc_message_hidden_from_visitor($text)) {
            continue;
        }

        $sender = $row['sender_type'] ?? 'system';
        if ($sender === 'visitor') {
            $who = trim((string) ($conv['visitor_name'] ?? '')) ?: 'Visitor';
        } elseif ($sender === 'agent') {
            $who = trim((string) ($row['agent_name'] ?? '')) ?: 'Agent';
        } else {
            $who = 'System';
        }

        $useFullTs = ($transcriptMsgIndex === 0);
        $when = '';
        if (!empty($row['created_at'])) {
            $when = function_exists('lc_format_transcript_timestamp')
                ? lc_format_transcript_timestamp($row['created_at'], $timezone, $useFullTs)
                : (string) $row['created_at'];
        }

        $attachNote = '';
        $attachHtml = '';
        if (!empty($row['attachment_path']) && function_exists('lc_chat_attachment_url')) {
            $msgId = (int) ($row['id'] ?? 0);
            $url = $msgId > 0 ? lc_chat_attachment_url($msgId) : '';
            $name = trim((string) ($row['attachment_original_name'] ?? 'Attachment'));
            $attachNote = ' [Attachment: ' . $name . ($url !== '' ? ' - ' . $url : '') . ']';
            if ($url !== '') {
                $attachHtml = '<div style="margin-top:6px"><a href="' . lc_mail_esc($url) . '" style="color:#2563eb;text-decoration:underline">'
                    . lc_mail_esc($name !== '' ? $name : 'Attachment') . '</a></div>';
            }
        }
        if ($text === '' && $attachNote === '') {
            continue;
        }

        $lines[] = '[' . $when . '] ' . $who . ': ' . ($text !== '' ? $text : '') . $attachNote;
        $htmlParts[] = lc_mail_transcript_message_html(
            $who,
            $when,
            $text !== '' ? $text : '',
            $attachHtml,
            (string) $sender,
            $brandColor
        );
        $transcriptMsgIndex++;
    }

    if (!$lines) {
        return ['ok' => false, 'error' => 'No messages to export yet.'];
    }

    $siteName = trim((string) ($conv['brand_name'] ?? ''));
    if ($siteName === '' && defined('LC_APP_NAME')) {
        $siteName = (string) LC_APP_NAME;
    }
    if ($siteName === '') {
        $siteName = 'LiveChat';
    }

    $subject = $siteName . ' chat transcript' . ($reference !== '' ? ' (' . $reference . ')' : '');

    $textOut = $siteName . " - Chat transcript\n";
    if ($reference !== '') {
        $textOut .= 'Ticket: ' . $reference . "\n";
    }
    $startedLabel = function_exists('lc_format_transcript_timestamp')
        ? lc_format_transcript_timestamp($conv['started_at'] ?? '', $timezone, true)
        : (function_exists('lc_format_datetime_tz') ? lc_format_datetime_tz($conv['started_at'] ?? '', $timezone) : (string) ($conv['started_at'] ?? ''));
    $textOut .= 'Conversation started: ' . $startedLabel . "\n";
    $textOut .= str_repeat('-', 48) . "\n\n";
    $textOut .= implode("\n\n", $lines);
    $textOut .= "\n\n" . str_repeat('-', 48) . "\n";

    $refLabel = $reference !== '' ? 'Ticket: ' . $reference : '';
    $html = lc_mail_transcript_shell_html('Chat transcript', implode('', $htmlParts), $refLabel, '', [
        'brand_name' => $siteName,
        'brand_color' => $brandColor,
        'started' => $startedLabel,
        'subtitle' => 'Conversation record',
    ]);

    return [
        'ok' => true,
        'subject' => $subject,
        'text' => $textOut,
        'html' => $html,
        'message_count' => count($lines),
        'reference' => $reference,
        'visitor_email' => trim((string) ($conv['visitor_email'] ?? '')),
        'visitor_name' => trim((string) ($conv['visitor_name'] ?? '')),
        'brand_name' => $siteName,
    ];
}
