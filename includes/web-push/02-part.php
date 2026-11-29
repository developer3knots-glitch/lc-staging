<?php
/** Split from web-push.php part 2 */
function lc_web_push_encrypt(string $payload, string $userPublic, string $authSecret): string
{
    $salt = random_bytes(16);
    $ephemeral = openssl_pkey_new(lc_web_push_openssl_config());
    if ($ephemeral === false) {
        return '';
    }
    $localPublic = lc_web_push_uncompressed_public($ephemeral);
    $userKey = openssl_pkey_get_public(lc_web_push_public_pem($userPublic));
    if ($userKey === false) {
        return '';
    }
    $shared = openssl_pkey_derive($userKey, $ephemeral, 32);
    if (!is_string($shared) || strlen($shared) < 1) {
        return '';
    }
    $ikm = lc_web_push_hkdf($authSecret, $shared, "WebPush: info\x00" . $userPublic . $localPublic, 32);
    $cek = lc_web_push_hkdf($salt, $ikm, "Content-Encoding: aes128gcm\x00", 16);
    $nonce = lc_web_push_hkdf($salt, $ikm, "Content-Encoding: nonce\x00", 12);
    $tag = '';
    $cipher = openssl_encrypt($payload . "\x02", 'aes-128-gcm', $cek, OPENSSL_RAW_DATA, $nonce, $tag, '', 16);
    if (!is_string($cipher) || strlen($tag) !== 16) {
        return '';
    }
    return $salt . pack('N', 4096) . chr(strlen($localPublic)) . $localPublic . $cipher . $tag;
}

function lc_web_push_vapid_jwt(string $endpoint): string
{
    $keys = lc_web_push_keys();
    if (!$keys) {
        return '';
    }
    $parts = parse_url($endpoint);
    $origin = ($parts['scheme'] ?? 'https') . '://' . ($parts['host'] ?? '');
    if (!empty($parts['port'])) {
        $origin .= ':' . $parts['port'];
    }
    $header = lc_web_push_b64url_encode(json_encode(['typ' => 'JWT', 'alg' => 'ES256']));
    $sub = 'mailto:' . (defined('LC_SUPERADMIN_EMAIL') ? LC_SUPERADMIN_EMAIL : 'livechat@localhost');
    $body = lc_web_push_b64url_encode(json_encode([
        'aud' => $origin,
        'exp' => time() + 12 * 3600,
        'sub' => $sub,
    ]));
    $signing = $header . '.' . $body;
    $der = '';
    if (!openssl_sign($signing, $der, $keys['private_pem'], OPENSSL_ALGO_SHA256)) {
        return '';
    }
    $raw = lc_web_push_der_to_raw($der);
    if (strlen($raw) !== 64) {
        return '';
    }
    return $signing . '.' . lc_web_push_b64url_encode($raw);
}

function lc_web_push_ensure_schema(): void
{
    static $done = false;
    if ($done) {
        return;
    }
    $done = true;
    if (!function_exists('lc_db')) {
        require_once __DIR__ . '/../db.php';
    }
    try {
        lc_db()->exec('
            CREATE TABLE IF NOT EXISTS agent_push_subscriptions (
                id INT AUTO_INCREMENT PRIMARY KEY,
                agent_id INT NOT NULL,
                endpoint_hash CHAR(64) NOT NULL,
                endpoint TEXT NOT NULL,
                p256dh VARCHAR(255) NOT NULL,
                auth VARCHAR(255) NOT NULL,
                created_at DATETIME NOT NULL,
                updated_at DATETIME NOT NULL,
                UNIQUE KEY uq_agent_push_endpoint (agent_id, endpoint_hash),
                KEY idx_agent_push_agent (agent_id)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
        ');
        $cols = lc_db()->query('SHOW COLUMNS FROM agent_push_subscriptions')->fetchAll(PDO::FETCH_COLUMN);
        if (!in_array('origin', $cols, true)) {
            lc_db()->exec('ALTER TABLE agent_push_subscriptions ADD COLUMN origin VARCHAR(255) NULL DEFAULT NULL AFTER auth');
        }
        // Old rows were saved from livechat.3knotsdigital.com. Chrome labels the
        // banner with that site. Drop them so only 360cloud can notify.
        lc_db()->exec("DELETE FROM agent_push_subscriptions WHERE origin IS NULL OR origin <> 'https://livechat.360cloud.site'");
    } catch (Throwable $e) {
    }
}

function lc_web_push_save_subscription(int $agentId, string $endpoint, string $p256dh, string $auth, string $origin = ''): bool
{
    if ($agentId < 1 || $endpoint === '' || $p256dh === '' || $auth === '') {
        return false;
    }
    $origin = rtrim(trim($origin), '/');
    if ($origin !== 'https://livechat.360cloud.site') {
        lc_web_push_delete_endpoint($endpoint);
        return false;
    }
    lc_web_push_ensure_schema();
    $now = gmdate('Y-m-d H:i:s');
    $hash = hash('sha256', $endpoint);
    try {
        $stmt = lc_db()->prepare('
            INSERT INTO agent_push_subscriptions (agent_id, endpoint_hash, endpoint, p256dh, auth, origin, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            ON DUPLICATE KEY UPDATE endpoint = VALUES(endpoint), p256dh = VALUES(p256dh), auth = VALUES(auth), origin = VALUES(origin), updated_at = VALUES(updated_at)
        ');
        $stmt->execute([$agentId, $hash, $endpoint, $p256dh, $auth, $origin, $now, $now]);
        lc_db()->prepare('DELETE FROM agent_push_subscriptions WHERE endpoint_hash = ? AND agent_id <> ?')
            ->execute([$hash, $agentId]);
        return true;
    } catch (Throwable $e) {
        return false;
    }
}

function lc_web_push_clear_old_subscriptions(?int $agentId = null): void
{
    lc_web_push_ensure_schema();
    try {
        if ($agentId !== null && $agentId > 0) {
            lc_db()->prepare("DELETE FROM agent_push_subscriptions WHERE agent_id = ? AND (origin IS NULL OR origin <> 'https://livechat.360cloud.site')")->execute([$agentId]);
            return;
        }
        lc_db()->exec("DELETE FROM agent_push_subscriptions WHERE origin IS NULL OR origin <> 'https://livechat.360cloud.site'");
    } catch (Throwable $e) {
    }
}

function lc_web_push_delete_endpoint(string $endpoint): void
{
    if ($endpoint === '') {
        return;
    }
    try {
        lc_db()->prepare('DELETE FROM agent_push_subscriptions WHERE endpoint_hash = ?')
            ->execute([hash('sha256', $endpoint)]);
    } catch (Throwable $e) {
    }
}

function lc_web_push_send_row(array $row, string $payload): void
{
    $endpoint = (string) ($row['endpoint'] ?? '');
    $userPublic = lc_web_push_b64url_decode((string) ($row['p256dh'] ?? ''));
    $auth = lc_web_push_b64url_decode((string) ($row['auth'] ?? ''));
    if ($endpoint === '' || strlen($userPublic) !== 65 || strlen($auth) < 16) {
        return;
    }
    $body = lc_web_push_encrypt($payload, $userPublic, substr($auth, 0, 16));
    $jwt = lc_web_push_vapid_jwt($endpoint);
    $public = lc_web_push_public_key();
    if ($body === '' || $jwt === '' || $public === '' || !function_exists('curl_init')) {
        return;
    }
    $ch = curl_init($endpoint);
    if ($ch === false) {
        return;
    }
    curl_setopt_array($ch, [
        CURLOPT_POST => true,
        CURLOPT_POSTFIELDS => $body,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_HEADER => true,
        CURLOPT_TIMEOUT => 5,
        CURLOPT_CONNECTTIMEOUT => 3,
        CURLOPT_HTTPHEADER => [
            'TTL: 120',
            'Urgency: high',
            'Content-Type: application/octet-stream',
            'Content-Encoding: aes128gcm',
            'Content-Length: ' . strlen($body),
            'Authorization: vapid t=' . $jwt . ',k=' . $public,
        ],
    ]);
    $raw = curl_exec($ch);
    $status = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);
    if ($status === 404 || $status === 410) {
        lc_web_push_delete_endpoint($endpoint);
    }
    unset($raw);
}
