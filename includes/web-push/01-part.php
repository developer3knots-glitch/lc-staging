<?php
/** Split from web-push.php part 1 */
function lc_web_push_b64url_encode(string $raw): string
{
    return rtrim(strtr(base64_encode($raw), '+/', '-_'), '=');
}

function lc_web_push_b64url_decode(string $encoded): string
{
    $encoded = strtr($encoded, '-_', '+/');
    $pad = strlen($encoded) % 4;
    if ($pad > 0) {
        $encoded .= str_repeat('=', 4 - $pad);
    }
    $raw = base64_decode($encoded, true);
    return $raw === false ? '' : $raw;
}

function lc_web_push_der_len(int $len): string
{
    if ($len < 128) {
        return chr($len);
    }
    $bin = ltrim(pack('N', $len), "\x00");
    if ($bin === '') {
        $bin = "\x00";
    }
    return chr(0x80 | strlen($bin)) . $bin;
}

function lc_web_push_public_pem(string $uncompressed): string
{
    $algo = hex2bin('301306072a8648ce3d020106082a8648ce3d030107');
    $bit = "\x03" . lc_web_push_der_len(strlen($uncompressed) + 1) . "\x00" . $uncompressed;
    $spki = "\x30" . lc_web_push_der_len(strlen($algo) + strlen($bit)) . $algo . $bit;
    return "-----BEGIN PUBLIC KEY-----\n" . chunk_split(base64_encode($spki), 64, "\n") . "-----END PUBLIC KEY-----\n";
}

function lc_web_push_openssl_config(): array
{
    $config = [
        'curve_name' => 'prime256v1',
        'private_key_type' => OPENSSL_KEYTYPE_EC,
    ];
    $candidates = [];
    $env = getenv('OPENSSL_CONF');
    if (is_string($env) && $env !== '') {
        $candidates[] = $env;
    }
    $candidates[] = 'C:/xampp/apache/conf/openssl.cnf';
    $candidates[] = 'C:/xampp/php/extras/ssl/openssl.cnf';
    $candidates[] = '/etc/ssl/openssl.cnf';
    $candidates[] = '/etc/pki/tls/openssl.cnf';
    $candidates[] = '/usr/lib/ssl/openssl.cnf';
    foreach ($candidates as $path) {
        if (is_file($path)) {
            $config['config'] = $path;
            break;
        }
    }
    return $config;
}

function lc_web_push_uncompressed_public($key): string
{
    $details = openssl_pkey_get_details($key);
    $x = str_pad((string) ($details['ec']['x'] ?? ''), 32, "\x00", STR_PAD_LEFT);
    $y = str_pad((string) ($details['ec']['y'] ?? ''), 32, "\x00", STR_PAD_LEFT);
    return "\x04" . substr($x, -32) . substr($y, -32);
}

function lc_web_push_keys_path(): string
{
    return __DIR__ . '/../vapid-keys.local.php';
}

function lc_web_push_keys(): ?array
{
    static $keys = null;
    if (is_array($keys)) {
        return $keys;
    }
    $path = lc_web_push_keys_path();
    if (is_file($path)) {
        $loaded = include $path;
        if (is_array($loaded) && !empty($loaded['public']) && !empty($loaded['private_pem'])) {
            $keys = $loaded;
            return $keys;
        }
    }
    if (function_exists('lc_setting')) {
        $savedPublic = lc_setting('vapid_public_key', '');
        $savedPem = lc_setting('vapid_private_pem', '');
        if ($savedPublic !== '' && $savedPem !== '') {
            $keys = ['public' => $savedPublic, 'private_pem' => $savedPem];
            return $keys;
        }
    }
    $openssl = lc_web_push_openssl_config();
    $fresh = openssl_pkey_new($openssl);
    if ($fresh === false) {
        return null;
    }
    $pem = '';
    if (!openssl_pkey_export($fresh, $pem, null, $openssl)) {
        return null;
    }
    $public = lc_web_push_b64url_encode(lc_web_push_uncompressed_public($fresh));
    $pair = ['public' => $public, 'private_pem' => $pem];
    $php = "<?php\nreturn " . var_export($pair, true) . ";\n";
    $stored = @file_put_contents($path, $php, LOCK_EX) !== false;
    if (!$stored && function_exists('lc_set_setting')) {
        try {
            lc_set_setting('vapid_public_key', $public);
            lc_set_setting('vapid_private_pem', $pem);
            $stored = true;
        } catch (Throwable $e) {
            $stored = false;
        }
    }
    if (!$stored) {
        return null;
    }
    $keys = $pair;
    return $keys;
}

function lc_web_push_public_key(): string
{
    $keys = lc_web_push_keys();
    return $keys ? (string) $keys['public'] : '';
}

function lc_web_push_hkdf(string $salt, string $ikm, string $info, int $length): string
{
    $prk = hash_hmac('sha256', $ikm, $salt, true);
    return substr(hash_hmac('sha256', $info . "\x01", $prk, true), 0, $length);
}

function lc_web_push_der_to_raw(string $der): string
{
    $pos = 0;
    if (strlen($der) < 8 || ord($der[$pos]) !== 0x30) {
        return '';
    }
    $pos++;
    $lenByte = ord($der[$pos]);
    $pos++;
    if ($lenByte & 0x80) {
        $pos += ($lenByte & 0x7f);
    }
    if (ord($der[$pos]) !== 0x02) {
        return '';
    }
    $pos++;
    $rLen = ord($der[$pos]);
    $pos++;
    $r = substr($der, $pos, $rLen);
    $pos += $rLen;
    if (ord($der[$pos]) !== 0x02) {
        return '';
    }
    $pos++;
    $sLen = ord($der[$pos]);
    $pos++;
    $s = substr($der, $pos, $sLen);
    $r = str_pad(ltrim($r, "\x00"), 32, "\x00", STR_PAD_LEFT);
    $s = str_pad(ltrim($s, "\x00"), 32, "\x00", STR_PAD_LEFT);
    return substr($r, -32) . substr($s, -32);
}
