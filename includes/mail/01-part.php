<?php
/** Split from mail.php part 1 */
function lc_mail_esc(string $text): string
{
    return htmlspecialchars($text, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

function lc_mail_safe_hex_color(?string $color, string $fallback = '#f59e0b'): string
{
    $color = trim((string) $color);
    if (preg_match('/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/', $color)) {
        if (strlen($color) === 4) {
            $color = '#' . $color[1] . $color[1] . $color[2] . $color[2] . $color[3] . $color[3];
        }
        return strtolower($color);
    }
    return $fallback;
}

function lc_mail_transcript_message_html(
    string $who,
    string $when,
    string $text,
    string $attachHtml = '',
    string $role = 'system',
    string $brandColor = '#f59e0b'
): string
{
    $role = strtolower(trim($role));
    if (!in_array($role, ['visitor', 'agent', 'system'], true)) {
        $role = 'system';
    }
    $brandColor = lc_mail_safe_hex_color($brandColor);
    $body = ($text !== '' ? lc_mail_esc($text) : '') . $attachHtml;

    if ($role === 'system') {
        return '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse">'
            . '<tr><td align="center" style="padding:10px 24px">'
            . '<div style="display:inline-block;max-width:92%;background:#f1f5f9;border:1px solid #e2e8f0;border-radius:999px;padding:7px 14px;'
            . 'font-family:Segoe UI,Helvetica Neue,Arial,sans-serif;font-size:12px;line-height:1.45;color:#64748b;text-align:center">'
            . ($text !== '' ? lc_mail_esc($text) : '')
            . ($when !== '' ? ' <span style="color:#94a3b8">&middot; ' . lc_mail_esc($when) . '</span>' : '')
            . '</div>'
            . ($attachHtml !== '' ? '<div style="margin-top:8px">' . $attachHtml . '</div>' : '')
            . '</td></tr></table>';
    }

    $isVisitor = ($role === 'visitor');
    $align = $isVisitor ? 'right' : 'left';
    $bubbleBg = $isVisitor ? $brandColor : '#f8fafc';
    $bubbleColor = $isVisitor ? '#ffffff' : '#0f172a';
    $bubbleBorder = $isVisitor ? 'none' : '1px solid #e2e8f0';
    $radius = $isVisitor ? '18px 18px 4px 18px' : '18px 18px 18px 4px';
    $whoColor = $isVisitor ? $brandColor : '#64748b';

    if ($attachHtml !== '' && $isVisitor) {
        $attachHtml = str_replace('color:#2563eb', 'color:#ffffff', $attachHtml);
        $attachHtml = str_replace('color:#1d4ed8', 'color:#ffffff', $attachHtml);
        $body = ($text !== '' ? lc_mail_esc($text) : '') . $attachHtml;
    } elseif ($attachHtml !== '') {
        $attachHtml = str_replace('color:#2563eb', 'color:' . $brandColor, $attachHtml);
        $body = ($text !== '' ? lc_mail_esc($text) : '') . $attachHtml;
    }

    return '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse">'
        . '<tr><td align="' . $align . '" style="padding:8px 22px">'
        . '<div style="display:inline-block;max-width:78%;text-align:left;font-family:Segoe UI,Helvetica Neue,Arial,sans-serif">'
        . '<div style="font-size:11px;font-weight:600;letter-spacing:0.02em;color:' . $whoColor . ';margin:0 4px 5px;opacity:0.95">'
        . lc_mail_esc($who)
        . ($when !== '' ? '<span style="font-weight:500;color:#94a3b8;margin-left:8px">' . lc_mail_esc($when) . '</span>' : '')
        . '</div>'
        . '<div style="background:' . $bubbleBg . ';color:' . $bubbleColor . ';border:' . $bubbleBorder . ';'
        . 'border-radius:' . $radius . ';padding:11px 14px;font-size:14px;line-height:1.5;white-space:pre-wrap;'
        . 'box-shadow:0 1px 2px rgba(15,23,42,0.06)">'
        . $body
        . '</div>'
        . '</div>'
        . '</td></tr></table>';
}

function lc_mail_transcript_shell_html(
    string $title,
    string $messagesHtml,
    string $reference = '',
    string $footer = '',
    array $meta = []
): string {
    $brandName = trim((string) ($meta['brand_name'] ?? ''));
    $brandColor = lc_mail_safe_hex_color($meta['brand_color'] ?? null);
    $started = trim((string) ($meta['started'] ?? ''));
    $subtitle = trim((string) ($meta['subtitle'] ?? 'Conversation record'));
    $footerText = $footer !== '' ? $footer : 'Sent by your support team.';

    // Darken brand slightly for header gradient end (email-safe approximate)
    $brandDark = $brandColor;
    if (preg_match('/^#([0-9a-f]{6})$/', $brandColor, $m)) {
        $r = max(0, hexdec(substr($m[1], 0, 2)) - 28);
        $g = max(0, hexdec(substr($m[1], 2, 2)) - 28);
        $b = max(0, hexdec(substr($m[1], 4, 2)) - 28);
        $brandDark = sprintf('#%02x%02x%02x', $r, $g, $b);
    }

    $ticketHtml = '';
    if ($reference !== '') {
        $ticketHtml = '<div style="margin-top:14px">'
            . '<span style="display:inline-block;background:rgba(255,255,255,0.18);border:1px solid rgba(255,255,255,0.28);'
            . 'color:#ffffff;font-size:12px;font-weight:600;letter-spacing:0.02em;padding:6px 12px;border-radius:999px;'
            . 'font-family:Segoe UI,Helvetica Neue,Arial,sans-serif">'
            . lc_mail_esc($reference)
            . '</span></div>';
    }

    $startedHtml = $started !== ''
        ? '<div style="padding:14px 24px 4px;font-size:12px;color:#94a3b8;font-family:Segoe UI,Helvetica Neue,Arial,sans-serif">'
            . 'Started ' . lc_mail_esc($started)
            . '</div>'
        : '';

    $brandLine = $brandName !== ''
        ? '<div style="font-size:12px;font-weight:600;letter-spacing:0.08em;text-transform:uppercase;opacity:0.85;margin-bottom:6px">'
            . lc_mail_esc($brandName) . '</div>'
        : '';

    return '<!DOCTYPE html><html><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
        . '<title>' . lc_mail_esc($title) . '</title></head>'
        . '<body style="margin:0;padding:0;background:#e8edf3;font-family:Segoe UI,Helvetica Neue,Arial,sans-serif">'
        . '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;background:#e8edf3">'
        . '<tr><td align="center" style="padding:36px 14px">'
        . '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;max-width:600px;'
        . 'background:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 12px 40px rgba(15,23,42,0.10)">'
        // Header
        . '<tr><td style="background:linear-gradient(135deg,' . $brandColor . ' 0%,' . $brandDark . ' 100%);'
        . 'padding:28px 28px 26px;color:#ffffff">'
        . $brandLine
        . '<div style="font-size:26px;font-weight:700;letter-spacing:-0.03em;line-height:1.2">' . lc_mail_esc($title) . '</div>'
        . '<div style="margin-top:6px;font-size:13px;opacity:0.88">' . lc_mail_esc($subtitle) . '</div>'
        . $ticketHtml
        . '</td></tr>'
        // Body
        . '<tr><td style="padding:8px 0 18px;background:#ffffff">'
        . $startedHtml
        . '<!-- lc-transcript-msgs -->'
        . '<div style="padding:6px 0 10px">' . $messagesHtml . '</div>'
        . '<!-- /lc-transcript-msgs -->'
        . '</td></tr>'
        // Footer strip
        . '<tr><td style="padding:16px 24px 20px;background:#f8fafc;border-top:1px solid #eef2f7;'
        . 'font-size:12px;color:#94a3b8;text-align:center">'
        . lc_mail_esc($footerText)
        . ($brandName !== '' ? ' &middot; ' . lc_mail_esc($brandName) : '')
        . '</td></tr>'
        . '</table>'
        . '</td></tr></table>'
        . '</body></html>';
}
