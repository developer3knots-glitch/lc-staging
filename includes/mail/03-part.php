<?php
/** Split from mail.php part 3 */
function lc_mail_send_smtp(
    string $to,
    string $subject,
    string $textBody,
    string $htmlBody,
    string $fromEmail,
    string $fromName,
    array $settings
): array {
    $host = trim($settings['smtp_host']);
    $port = (int) ($settings['smtp_port'] ?: 587);
    $user = trim($settings['smtp_user']);
    $pass = (string) ($settings['smtp_pass'] ?? '');
    $enc = strtolower(trim($settings['smtp_encryption'] ?: 'tls'));
    if (!in_array($enc, ['tls', 'ssl', 'none'], true)) {
        $enc = 'tls';
    }
    if ($port < 1) {
        $port = $enc === 'ssl' ? 465 : 587;
    }

    $remote = ($enc === 'ssl' ? 'ssl://' : '') . $host;
    $errno = 0;
    $errstr = '';
    $fp = @stream_socket_client($remote . ':' . $port, $errno, $errstr, 20, STREAM_CLIENT_CONNECT);
    if (!$fp) {
        return ['ok' => false, 'error' => 'SMTP connect failed: ' . ($errstr ?: 'timeout')];
    }
    stream_set_timeout($fp, 20);

    $read = static function () use ($fp): string {
        $data = '';
        while (!feof($fp)) {
            $line = fgets($fp, 515);
            if ($line === false) {
                break;
            }
            $data .= $line;
            if (isset($line[3]) && $line[3] === ' ') {
                break;
            }
        }
        return $data;
    };
    $write = static function (string $cmd) use ($fp): void {
        fwrite($fp, $cmd . "\r\n");
    };
    $expect = static function (string $resp, array $codes) {
        $code = (int) substr($resp, 0, 3);
        return in_array($code, $codes, true);
    };

    try {
        $greet = $read();
        if (!$expect($greet, [220])) {
            fclose($fp);
            return ['ok' => false, 'error' => 'SMTP greeting failed'];
        }

        $ehloHost = preg_replace('/:\d+$/', '', (string) ($_SERVER['HTTP_HOST'] ?? 'localhost')) ?: 'localhost';
        $write('EHLO ' . $ehloHost);
        $ehlo = $read();
        if (!$expect($ehlo, [250])) {
            $write('HELO ' . $ehloHost);
            $ehlo = $read();
            if (!$expect($ehlo, [250])) {
                fclose($fp);
                return ['ok' => false, 'error' => 'SMTP EHLO/HELO failed'];
            }
        }

        if ($enc === 'tls') {
            $write('STARTTLS');
            $tls = $read();
            if (!$expect($tls, [220])) {
                fclose($fp);
                return ['ok' => false, 'error' => 'SMTP STARTTLS failed'];
            }
            if (!@stream_socket_enable_crypto($fp, true, STREAM_CRYPTO_METHOD_TLS_CLIENT)) {
                fclose($fp);
                return ['ok' => false, 'error' => 'SMTP TLS handshake failed'];
            }
            $write('EHLO ' . $ehloHost);
            $ehlo = $read();
            if (!$expect($ehlo, [250])) {
                fclose($fp);
                return ['ok' => false, 'error' => 'SMTP EHLO after TLS failed'];
            }
        }

        if ($user !== '') {
            $write('AUTH LOGIN');
            $auth = $read();
            if (!$expect($auth, [334])) {
                fclose($fp);
                return ['ok' => false, 'error' => 'SMTP AUTH not accepted'];
            }
            $write(base64_encode($user));
            $auth = $read();
            if (!$expect($auth, [334])) {
                fclose($fp);
                return ['ok' => false, 'error' => 'SMTP username rejected'];
            }
            $write(base64_encode($pass));
            $auth = $read();
            if (!$expect($auth, [235])) {
                fclose($fp);
                return ['ok' => false, 'error' => 'SMTP login failed ΓÇö check email password'];
            }
        }

        $write('MAIL FROM:<' . $fromEmail . '>');
        if (!$expect($read(), [250])) {
            fclose($fp);
            return ['ok' => false, 'error' => 'SMTP MAIL FROM rejected'];
        }
        $write('RCPT TO:<' . $to . '>');
        if (!$expect($read(), [250, 251])) {
            fclose($fp);
            return ['ok' => false, 'error' => 'SMTP recipient rejected'];
        }
        $write('DATA');
        if (!$expect($read(), [354])) {
            fclose($fp);
            return ['ok' => false, 'error' => 'SMTP DATA not accepted'];
        }

        $encodedSubject = '=?UTF-8?B?' . base64_encode($subject) . '?=';
        $boundary = 'lc_' . bin2hex(random_bytes(8));
        $headers = [];
        $headers[] = 'Date: ' . date('r');
        $headers[] = 'From: "' . addcslashes($fromName, '"\\') . '" <' . $fromEmail . '>';
        $headers[] = 'To: <' . $to . '>';
        $headers[] = 'Reply-To: ' . $fromEmail;
        $headers[] = 'Message-ID: <' . bin2hex(random_bytes(12)) . '@' . ($ehloHost) . '>';
        $headers[] = 'MIME-Version: 1.0';
        $headers[] = 'Subject: ' . $encodedSubject;
        $headers[] = 'X-Mailer: 3Knots-LiveChat';

        if ($htmlBody !== '') {
            $headers[] = 'Content-Type: multipart/alternative; boundary="' . $boundary . '"';
            $body = implode("\r\n", $headers) . "\r\n\r\n";
            $body .= '--' . $boundary . "\r\n";
            $body .= "Content-Type: text/plain; charset=UTF-8\r\n";
            $body .= "Content-Transfer-Encoding: 8bit\r\n\r\n";
            $body .= str_replace(["\r\n", "\r"], "\n", $textBody) . "\r\n";
            $body .= '--' . $boundary . "\r\n";
            $body .= "Content-Type: text/html; charset=UTF-8\r\n";
            $body .= "Content-Transfer-Encoding: 8bit\r\n\r\n";
            $body .= $htmlBody . "\r\n";
            $body .= '--' . $boundary . "--\r\n";
        } else {
            $headers[] = 'Content-Type: text/plain; charset=UTF-8';
            $body = implode("\r\n", $headers) . "\r\n\r\n" . str_replace(["\r\n", "\r"], "\n", $textBody) . "\r\n";
        }

        // Dot-stuffing
        $body = preg_replace('/^\./m', '..', $body);
        fwrite($fp, $body . "\r\n.\r\n");
        if (!$expect($read(), [250])) {
            fclose($fp);
            return ['ok' => false, 'error' => 'SMTP message rejected'];
        }
        $write('QUIT');
        fclose($fp);
        return ['ok' => true, 'via' => 'smtp'];
    } catch (Throwable $e) {
        if (is_resource($fp)) {
            fclose($fp);
        }
        return ['ok' => false, 'error' => 'SMTP error: ' . substr($e->getMessage(), 0, 120)];
    }
}
