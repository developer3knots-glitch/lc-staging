<?php
/** Split from mail.php part 5 */
function lc_mail_send_php(
    string $to,
    string $subject,
    string $textBody,
    string $htmlBody,
    string $fromEmail,
    string $fromName
): array {
    $boundary = 'lc_' . bin2hex(random_bytes(12));
    $headers = [];
    $headers[] = 'From: "' . addcslashes($fromName, '"\\') . '" <' . $fromEmail . '>';
    $headers[] = 'Reply-To: ' . $fromEmail;
    $headers[] = 'Return-Path: ' . $fromEmail;
    $headers[] = 'MIME-Version: 1.0';
    $headers[] = 'X-Mailer: 3Knots-LiveChat';

    if ($htmlBody !== '') {
        $headers[] = 'Content-Type: multipart/alternative; boundary="' . $boundary . '"';
        $body = "--{$boundary}\r\n";
        $body .= "Content-Type: text/plain; charset=UTF-8\r\n";
        $body .= "Content-Transfer-Encoding: 8bit\r\n\r\n";
        $body .= str_replace(["\r\n", "\r"], "\n", $textBody) . "\r\n";
        $body .= "--{$boundary}\r\n";
        $body .= "Content-Type: text/html; charset=UTF-8\r\n";
        $body .= "Content-Transfer-Encoding: 8bit\r\n\r\n";
        $body .= $htmlBody . "\r\n";
        $body .= "--{$boundary}--\r\n";
    } else {
        $headers[] = 'Content-Type: text/plain; charset=UTF-8';
        $body = str_replace(["\r\n", "\r"], "\n", $textBody);
    }

    $encodedSubject = '=?UTF-8?B?' . base64_encode($subject) . '?=';
    $params = '-f' . $fromEmail;
    $ok = @mail($to, $encodedSubject, $body, implode("\r\n", $headers), $params);
    if (!$ok) {
        return [
            'ok' => false,
            'error' => 'Email could not be sent. Configure SMTP in Settings (cPanel email) ΓÇö PHP mail() is unreliable for Gmail.',
        ];
    }
    return ['ok' => true, 'via' => 'mail'];
}
