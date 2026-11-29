<?php
/** Split from mail.php part 7 */
function lc_build_chat_transcript_scope(int $conversationId, string $scope = 'current', ?array $agent = null): array
{
    $scope = strtolower(trim($scope));
    if ($scope !== 'overall') {
        $convForTz = function_exists('lc_get_conversation') ? lc_get_conversation($conversationId) : null;
        $timezone = $convForTz && function_exists('lc_timezone_for_conversation')
            ? lc_timezone_for_conversation($convForTz, $agent)
            : (function_exists('lc_account_timezone') ? lc_account_timezone() : 'UTC');
        $built = lc_build_chat_transcript($conversationId, false, $timezone);
        if (!empty($built['ok'])) {
            $built['scope'] = 'current';
            $built['chat_count'] = 1;
        }
        return $built;
    }

    $conv = function_exists('lc_get_conversation') ? lc_get_conversation($conversationId) : null;
    if (!$conv) {
        return ['ok' => false, 'error' => 'Conversation not found'];
    }

    $ip = trim((string) ($conv['visitor_ip'] ?? ''));
    $visitorId = (int) ($conv['visitor_id'] ?? 0);
    $ids = [];
    $seen = [];

    if (function_exists('lc_conversations_related_by_ip')) {
        // exclude id 0 => all related (same visitor/IP), including current
        $related = lc_conversations_related_by_ip($ip, 0, $agent, 25, $visitorId, (int) ($conv['brand_id'] ?? 0));
        usort($related, static function ($a, $b) {
            $ta = strtotime((string) ($a['started_at'] ?? $a['last_message_at'] ?? '')) ?: 0;
            $tb = strtotime((string) ($b['started_at'] ?? $b['last_message_at'] ?? '')) ?: 0;
            if ($ta === $tb) {
                return ((int) ($a['id'] ?? 0)) <=> ((int) ($b['id'] ?? 0));
            }
            return $ta <=> $tb;
        });
        foreach ($related as $row) {
            $id = (int) ($row['id'] ?? 0);
            if ($id < 1 || isset($seen[$id])) {
                continue;
            }
            $seen[$id] = true;
            $ids[] = $id;
        }
    }

    if (!isset($seen[$conversationId])) {
        $ids[] = $conversationId;
    }

    if (!$ids) {
        $ids = [$conversationId];
    }

    $sections = [];
    $totalMessages = 0;
    $visitorEmail = trim((string) ($conv['visitor_email'] ?? ''));
    $siteName = trim((string) ($conv['brand_name'] ?? ''));
    if ($siteName === '' && defined('LC_APP_NAME')) {
        $siteName = (string) LC_APP_NAME;
    }
    if ($siteName === '') {
        $siteName = 'LiveChat';
    }
    $mainRef = function_exists('lc_conversation_reference')
        ? lc_conversation_reference($conversationId, $conv['started_at'] ?? null)
        : '';

    $timezone = function_exists('lc_timezone_for_conversation')
        ? lc_timezone_for_conversation($conv, $agent)
        : (function_exists('lc_account_timezone') ? lc_account_timezone() : 'UTC');

    foreach ($ids as $id) {
        $part = lc_build_chat_transcript((int) $id, false, $timezone);
        if (empty($part['ok'])) {
            continue;
        }
        if ($visitorEmail === '' && !empty($part['visitor_email'])) {
            $visitorEmail = (string) $part['visitor_email'];
        }
        $sections[] = $part;
        $totalMessages += (int) ($part['message_count'] ?? 0);
    }

    if (!$sections) {
        return ['ok' => false, 'error' => 'No messages to export yet.'];
    }

    // Single chat overall == current
    if (count($sections) === 1) {
        $only = $sections[0];
        $only['scope'] = 'overall';
        $only['chat_count'] = 1;
        return $only;
    }

    $subject = $siteName . ' full chat history'
        . ($mainRef !== '' ? ' (' . $mainRef . ')' : '');

    $text = $siteName . " - Full chat history\n";
    $text .= 'Includes ' . count($sections) . " related conversations\n";
    if ($mainRef !== '') {
        $text .= 'Latest ticket: ' . $mainRef . "\n";
    }
    $text .= str_repeat('=', 48) . "\n\n";

    $htmlSections = '';
    foreach ($sections as $i => $part) {
        $n = $i + 1;
        $ref = trim((string) ($part['reference'] ?? ''));
        $label = 'Chat ' . $n . ($ref !== '' ? ' · ' . $ref : '');
        $text .= '--- ' . $label . " ---\n\n";
        $text .= (string) ($part['text'] ?? '') . "\n\n";
        $htmlSections .= '<div style="margin:16px 22px 8px;padding:8px 14px;background:#f1f5f9;border:1px solid #e2e8f0;'
            . 'border-radius:999px;font-size:12px;font-weight:700;color:#475569;font-family:Segoe UI,Helvetica Neue,Arial,sans-serif;display:inline-block">'
            . lc_mail_esc($label) . '</div>';
        $partHtml = (string) ($part['html'] ?? '');
        if (preg_match('/<!-- lc-transcript-msgs -->(.*?)<!-- \/lc-transcript-msgs -->/is', $partHtml, $m)) {
            $htmlSections .= $m[1];
        } elseif (preg_match('/<div class="lc-transcript-msgs">(.*?)<\/div>/is', $partHtml, $m)) {
            $htmlSections .= $m[1];
        } else {
            $htmlSections .= '<div style="padding:12px 22px;white-space:pre-wrap;font-size:13px;color:#333333">'
                . lc_mail_esc((string) ($part['text'] ?? '')) . '</div>';
        }
    }

    $refLabel = $mainRef !== '' ? 'Latest ticket: ' . $mainRef : '';
    if ($refLabel !== '') {
        $refLabel = 'Includes ' . count($sections) . ' related conversations · ' . $refLabel;
    } else {
        $refLabel = 'Includes ' . count($sections) . ' related conversations';
    }
    $overallColor = '#f59e0b';
    try {
        $brandId = (int) ($conv['brand_id'] ?? 0);
        if ($brandId > 0 && function_exists('lc_get_brand')) {
            $brandRow = lc_get_brand($brandId);
            if ($brandRow && !empty($brandRow['widget_color'])) {
                $overallColor = lc_mail_safe_hex_color((string) $brandRow['widget_color']);
            }
        }
    } catch (Throwable $e) {
    }
    $html = lc_mail_transcript_shell_html('Full chat history', $htmlSections, $refLabel, '', [
        'brand_name' => $siteName,
        'brand_color' => $overallColor,
        'subtitle' => count($sections) . ' related conversations',
    ]);

    return [
        'ok' => true,
        'subject' => $subject,
        'text' => $text,
        'html' => $html,
        'message_count' => $totalMessages,
        'reference' => $mainRef,
        'visitor_email' => $visitorEmail,
        'scope' => 'overall',
        'chat_count' => count($sections),
    ];
}
