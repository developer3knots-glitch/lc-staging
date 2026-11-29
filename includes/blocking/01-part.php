<?php
/** Split from blocking.php part 1 */
function lc_ensure_blocking_schema(): void
{
    static $done = false;
    if ($done) {
        return;
    }
    $done = true;

    try {
        lc_db()->query('SELECT 1 FROM blocked_ips LIMIT 1');
    } catch (Throwable $e) {
        lc_db()->exec(file_get_contents(__DIR__ . '/../install/upgrade_blocking.sql'));
    }
}

function lc_resolve_geo(string $ip): array
{
    if (lc_is_local_ip($ip)) {
        return ['country' => 'Local', 'country_code' => ''];
    }

    $url = 'http://ip-api.com/json/' . urlencode($ip) . '?fields=status,country,countryCode';
    $ctx = stream_context_create(['http' => ['timeout' => 2]]);
    $raw = @file_get_contents($url, false, $ctx);
    if ($raw) {
        $data = json_decode($raw, true);
        if (!empty($data['status']) && $data['status'] === 'success') {
            $code = strtoupper((string) ($data['countryCode'] ?? ''));
            $name = (string) ($data['country'] ?? 'Unknown');
            if ($code !== '') {
                $name .= ' (' . $code . ')';
            }

            return ['country' => $name, 'country_code' => $code];
        }
    }

    return ['country' => 'Unknown', 'country_code' => ''];
}

function lc_http_get_json(string $url, float $timeout = 3.0, array $headers = []): ?array
{
    $ua = '3Knots-LiveChat/1.0';
    $headerLines = ['User-Agent: ' . $ua];
    foreach ($headers as $key => $value) {
        $headerLines[] = $key . ': ' . $value;
    }
    $headerStr = implode("\r\n", $headerLines);

    if (function_exists('curl_init')) {
        $ch = curl_init($url);
        curl_setopt_array($ch, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT => (int) ceil($timeout),
            CURLOPT_CONNECTTIMEOUT => 2,
            CURLOPT_FOLLOWLOCATION => true,
            CURLOPT_SSL_VERIFYPEER => true,
            CURLOPT_HTTPHEADER => $headerLines,
        ]);
        $raw = curl_exec($ch);
        curl_close($ch);
        if (is_string($raw) && $raw !== '') {
            $data = json_decode($raw, true);
            if (is_array($data)) {
                return $data;
            }
        }
    }

    $ctx = stream_context_create([
        'http' => ['timeout' => $timeout, 'header' => $headerStr . "\r\n"],
        'ssl' => ['verify_peer' => true, 'verify_peer_name' => true],
    ]);
    $raw = @file_get_contents($url, false, $ctx);
    if ($raw) {
        $data = json_decode($raw, true);
        return is_array($data) ? $data : null;
    }

    return null;
}

function lc_http_get_json_many(array $urls, float $timeout = 2.5): array
{
    $out = array_fill(0, count($urls), null);
    if ($urls === []) {
        return $out;
    }
    if (!function_exists('curl_multi_init')) {
        foreach ($urls as $i => $url) {
            $out[$i] = lc_http_get_json($url, $timeout);
        }
        return $out;
    }

    $mh = curl_multi_init();
    $handles = [];
    foreach ($urls as $i => $url) {
        $ch = curl_init($url);
        curl_setopt_array($ch, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT => (int) ceil($timeout),
            CURLOPT_CONNECTTIMEOUT => 2,
            CURLOPT_FOLLOWLOCATION => true,
            CURLOPT_SSL_VERIFYPEER => true,
            CURLOPT_HTTPHEADER => ['User-Agent: 3Knots-LiveChat/1.0'],
        ]);
        curl_multi_add_handle($mh, $ch);
        $handles[$i] = $ch;
    }

    $running = null;
    do {
        $status = curl_multi_exec($mh, $running);
        if ($running) {
            curl_multi_select($mh, 0.2);
        }
    } while ($running && $status === CURLM_OK);

    foreach ($handles as $i => $ch) {
        $raw = curl_multi_getcontent($ch);
        if (is_string($raw) && $raw !== '') {
            $data = json_decode($raw, true);
            if (is_array($data)) {
                $out[$i] = $data;
            }
        }
        curl_multi_remove_handle($mh, $ch);
        curl_close($ch);
    }
    curl_multi_close($mh);

    return $out;
}

function lc_geo_payload_from_ip_api(array $data): ?array
{
    if (empty($data['status']) || $data['status'] !== 'success') {
        return null;
    }
    $countryName = (string) ($data['country'] ?? 'Unknown');
    $code = strtoupper((string) ($data['countryCode'] ?? ''));
    $city = trim((string) ($data['city'] ?? ''));
    $region = trim((string) ($data['regionName'] ?? ''));
    $lat = isset($data['lat']) ? (float) $data['lat'] : null;
    $lon = isset($data['lon']) ? (float) $data['lon'] : null;
    $parts = array_values(array_filter([$city, $region, $countryName]));
    $label = $parts ? implode(', ', $parts) : $countryName;

    return [
        'country' => $countryName,
        'country_code' => $code,
        'city' => $city,
        'region' => $region,
        'lat' => $lat,
        'lon' => $lon,
        'label' => $label,
    ];
}

function lc_geo_payload_from_ipwho(array $data): ?array
{
    if (empty($data['success'])) {
        return null;
    }
    $countryName = (string) ($data['country'] ?? 'Unknown');
    $code = strtoupper((string) ($data['country_code'] ?? ''));
    $city = trim((string) ($data['city'] ?? ''));
    $region = trim((string) ($data['region'] ?? ''));
    $lat = isset($data['latitude']) ? (float) $data['latitude'] : null;
    $lon = isset($data['longitude']) ? (float) $data['longitude'] : null;
    $parts = array_values(array_filter([$city, $region, $countryName]));
    $label = $parts ? implode(', ', $parts) : $countryName;

    return [
        'country' => $countryName,
        'country_code' => $code,
        'city' => $city,
        'region' => $region,
        'lat' => $lat,
        'lon' => $lon,
        'label' => $label,
    ];
}
