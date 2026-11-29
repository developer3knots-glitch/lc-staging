<?php
/** Split from security.php part 2 */
function lc_parse_user_agent(?string $ua): array
{
    $raw = trim((string) $ua);
    $empty = [
        'device' => 'Unknown',
        'os' => 'Unknown',
        'browser' => 'Unknown',
        'label' => 'Unknown',
        'raw' => $raw,
    ];
    if ($raw === '') {
        return $empty;
    }

    $lower = strtolower($raw);
    $device = 'Desktop';
    if (preg_match('/ipad|tablet|kindle|silk|playbook|nexus (?:7|9|10)|sm-t/i', $raw)) {
        $device = 'Tablet';
    } elseif (preg_match('/mobi|iphone|ipod|android.*mobile|windows phone|opera mini|iemobile/i', $raw)) {
        $device = 'Mobile';
    } elseif (str_contains($lower, 'android') && !str_contains($lower, 'mobile')) {
        $device = 'Tablet';
    }

    $os = 'Unknown';
    if (preg_match('/windows nt 10/i', $raw)) {
        $os = 'Windows 10/11';
    } elseif (preg_match('/windows nt 6\.3/i', $raw)) {
        $os = 'Windows 8.1';
    } elseif (preg_match('/windows nt 6\.1/i', $raw)) {
        $os = 'Windows 7';
    } elseif (preg_match('/windows/i', $raw)) {
        $os = 'Windows';
    } elseif (preg_match('/iphone|ipod/i', $raw)) {
        $os = 'iOS';
        if (preg_match('/os ([\d_]+)/i', $raw, $m)) {
            $os = 'iOS ' . str_replace('_', '.', $m[1]);
        }
    } elseif (preg_match('/ipad/i', $raw)) {
        $os = 'iPadOS';
        if (preg_match('/os ([\d_]+)/i', $raw, $m)) {
            $os = 'iPadOS ' . str_replace('_', '.', $m[1]);
        }
    } elseif (preg_match('/android ([\d.]+)/i', $raw, $m)) {
        $os = 'Android ' . $m[1];
    } elseif (str_contains($lower, 'android')) {
        $os = 'Android';
    } elseif (preg_match('/mac os x ([\d_]+)/i', $raw, $m)) {
        $os = 'macOS ' . str_replace('_', '.', $m[1]);
    } elseif (str_contains($lower, 'mac os x') || str_contains($lower, 'macintosh')) {
        $os = 'macOS';
    } elseif (str_contains($lower, 'cros')) {
        $os = 'Chrome OS';
    } elseif (str_contains($lower, 'linux')) {
        $os = 'Linux';
    }

    $browser = 'Unknown';
    if (preg_match('/edg(?:e|a|ios)?\/([\d.]+)/i', $raw, $m)) {
        $browser = 'Edge ' . $m[1];
    } elseif (preg_match('/opr\/([\d.]+)|opera\/([\d.]+)/i', $raw, $m)) {
        $browser = 'Opera ' . ($m[1] !== '' ? $m[1] : $m[2]);
    } elseif (preg_match('/samsungbrowser\/([\d.]+)/i', $raw, $m)) {
        $browser = 'Samsung Internet ' . $m[1];
    } elseif (preg_match('/firefox\/([\d.]+)/i', $raw, $m)) {
        $browser = 'Firefox ' . $m[1];
    } elseif (preg_match('/crios\/([\d.]+)/i', $raw, $m)) {
        $browser = 'Chrome ' . $m[1];
    } elseif (preg_match('/chrome\/([\d.]+)/i', $raw, $m) && !preg_match('/edg/i', $raw)) {
        $browser = 'Chrome ' . $m[1];
    } elseif (preg_match('/version\/([\d.]+).*safari|safari\/([\d.]+)/i', $raw, $m) && !preg_match('/chrome|crios|android/i', $raw)) {
        $browser = 'Safari ' . ($m[1] !== '' ? $m[1] : ($m[2] ?? ''));
        $browser = rtrim($browser);
    } elseif (str_contains($lower, 'safari')) {
        $browser = 'Safari';
    }

    // Short versions look cleaner in the rail (Chrome 120.0.0.0 → Chrome 120)
    $browserShort = $browser;
    if (preg_match('/^(.+?)\s+(\d+)(?:\.\d+)*.*$/', $browser, $bm)) {
        $browserShort = $bm[1] . ' ' . $bm[2];
    }
    $osShort = $os;
    if (preg_match('/^(.+?)\s+(\d+)(?:\.\d+)+$/', $os, $om)) {
        $osShort = $om[1] . ' ' . $om[2];
    } elseif (preg_match('/^(.+?)\s+(\d+)$/', $os, $om)) {
        $osShort = $om[1] . ' ' . $om[2];
    }

    $label = trim($browserShort . ' on ' . $osShort . ' · ' . $device);
    if (str_starts_with($label, 'Unknown on')) {
        $label = $device !== 'Unknown' ? $device : 'Unknown';
    }

    return [
        'device' => $device,
        'os' => $osShort,
        'browser' => $browserShort,
        'label' => $label,
        'raw' => $raw,
    ];
}

function lc_rate_limit(string $key, int $maxHits, int $windowSeconds): bool
{
    lc_ensure_security_schema();
    $db = lc_db();
    $now = time();
    $stmt = $db->prepare('SELECT id, hits, window_start FROM api_rate_limits WHERE rate_key = ?');
    $stmt->execute([$key]);
    $row = $stmt->fetch();

    if (!$row) {
        $db->prepare('INSERT INTO api_rate_limits (rate_key, hits, window_start) VALUES (?, 1, NOW())')->execute([$key]);
        return true;
    }

    $windowStart = strtotime($row['window_start']);
    if (($now - $windowStart) >= $windowSeconds) {
        $db->prepare('UPDATE api_rate_limits SET hits = 1, window_start = NOW() WHERE id = ?')->execute([$row['id']]);
        return true;
    }

    if ((int) $row['hits'] >= $maxHits) {
        return false;
    }

    $db->prepare('UPDATE api_rate_limits SET hits = hits + 1 WHERE id = ?')->execute([$row['id']]);
    return true;
}

function lc_issue_chat_token(int $conversationId): string
{
    lc_ensure_security_schema();
    $token = bin2hex(random_bytes(24));
    $db = lc_db();
    $db->prepare('UPDATE conversations SET access_token = ?, opened_at = NOW() WHERE id = ?')->execute([$token, $conversationId]);
    return $token;
}

function lc_validate_chat_token(int $conversationId, string $token): bool
{
    if ($token === '') {
        return false;
    }
    $stmt = lc_db()->prepare('SELECT access_token FROM conversations WHERE id = ? LIMIT 1');
    $stmt->execute([$conversationId]);
    $stored = $stmt->fetchColumn();
    return is_string($stored) && $stored !== '' && hash_equals($stored, $token);
}

function lc_ensure_chat_token(int $conversationId, string $preferToken = '', bool $forceNew = false): string
{
    lc_ensure_security_schema();
    if ($conversationId < 1) {
        return '';
    }

    $preferToken = trim($preferToken);
    if (!$forceNew && $preferToken !== '' && lc_validate_chat_token($conversationId, $preferToken)) {
        return $preferToken;
    }

    if (!$forceNew) {
        $stmt = lc_db()->prepare('SELECT access_token FROM conversations WHERE id = ? LIMIT 1');
        $stmt->execute([$conversationId]);
        $stored = $stmt->fetchColumn();
        if (is_string($stored) && $stored !== '') {
            return $stored;
        }
    }

    return lc_issue_chat_token($conversationId);
}
