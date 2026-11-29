<?php
/** Split from blocking.php part 2 */
function lc_geo_payload_from_freeipapi(array $data): ?array
{
    $countryName = trim((string) ($data['countryName'] ?? ''));
    $code = strtoupper(trim((string) ($data['countryCode'] ?? '')));
    if ($countryName === '' && $code === '') {
        return null;
    }
    if ($countryName === '') {
        $countryName = $code !== '' ? $code : 'Unknown';
    }
    // "Karachi (Block 2)" → city "Karachi" for majority voting
    $cityRaw = trim((string) ($data['cityName'] ?? ''));
    $city = $cityRaw;
    if (preg_match('/^([^(]+)/', $cityRaw, $m)) {
        $city = trim($m[1]);
    }
    $region = trim((string) ($data['regionName'] ?? ''));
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

function lc_geo_city_vote_key(string $city): string
{
    $city = strtolower(trim($city));
    $city = preg_replace('/\s*\(.*?\)\s*/', '', $city) ?? $city;
    $city = preg_replace('/\s+/', ' ', $city) ?? $city;

    return trim($city);
}

function lc_resolve_geo_full(string $ip): array
{
    static $cache = [];
    if (isset($cache[$ip])) {
        return $cache[$ip];
    }

    $fallback = [
        'country' => 'Unknown',
        'country_code' => '',
        'city' => '',
        'region' => '',
        'lat' => null,
        'lon' => null,
        'label' => 'Unknown',
    ];

    if ($ip === '' || lc_is_local_ip($ip)) {
        $fallback['country'] = 'Local';
        $fallback['label'] = 'Local network';
        $cache[$ip] = $fallback;
        return $fallback;
    }

    $encoded = urlencode($ip);
    // ip-api.com often pins Pakistan ISP blocks to Lahore. Ask every database
    // and keep the city the majority agrees on (ipwho.is + freeipapi).
    $sources = [
        ['https://ipwho.is/' . $encoded, 'lc_geo_payload_from_ipwho', 2],
        ['https://freeipapi.com/api/json/' . $encoded, 'lc_geo_payload_from_freeipapi', 2],
        ['http://ip-api.com/json/' . $encoded . '?fields=status,country,countryCode,city,regionName,lat,lon', 'lc_geo_payload_from_ip_api', 1],
    ];
    $raws = lc_http_get_json_many(array_column($sources, 0), 2.5);
    $candidates = [];
    foreach ($sources as $i => $source) {
        $raw = $raws[$i] ?? null;
        if (!is_array($raw)) {
            continue;
        }
        $payload = $source[1]($raw);
        if (!$payload) {
            continue;
        }
        $payload['trust'] = $source[2];
        $candidates[] = $payload;
    }

    $result = lc_pick_best_geo_payload_multi($candidates);
    if ($result !== null) {
        $cache[$ip] = $result;
        return $result;
    }

    $cache[$ip] = $fallback;
    return $fallback;
}

function lc_pick_best_geo_payload_multi(array $candidates): ?array
{
    $candidates = array_values(array_filter($candidates, static fn($row) => is_array($row)));
    if ($candidates === []) {
        return null;
    }
    if (count($candidates) === 1) {
        return lc_geo_finish_payload($candidates[0]);
    }

    $votes = [];
    foreach ($candidates as $idx => $row) {
        $key = lc_geo_city_vote_key((string) ($row['city'] ?? ''));
        if ($key === '') {
            continue;
        }
        if (!isset($votes[$key])) {
            $votes[$key] = ['count' => 0, 'indexes' => []];
        }
        $votes[$key]['count']++;
        $votes[$key]['indexes'][] = $idx;
    }

    $bestKey = '';
    $bestCount = 0;
    foreach ($votes as $key => $meta) {
        if ($meta['count'] > $bestCount) {
            $bestCount = $meta['count'];
            $bestKey = $key;
        }
    }

    // Clear majority (2+ agree) → use that city
    if ($bestKey !== '' && $bestCount >= 2) {
        $pick = $candidates[$votes[$bestKey]['indexes'][0]];
        foreach ($votes[$bestKey]['indexes'] as $idx) {
            $row = $candidates[$idx];
            if ($row['lat'] !== null && $row['lon'] !== null) {
                $pick = $row;
                break;
            }
        }
        return lc_geo_finish_payload($pick);
    }

    // No majority. Prefer the databases that match iplocation / ipinfo over ip-api.com.
    $best = $candidates[0];
    $bestTrust = (int) ($best['trust'] ?? 0);
    $bestScore = lc_geo_payload_score($best);
    foreach ($candidates as $row) {
        $trust = (int) ($row['trust'] ?? 0);
        $score = lc_geo_payload_score($row);
        if ($trust > $bestTrust || ($trust === $bestTrust && $score > $bestScore)) {
            $best = $row;
            $bestTrust = $trust;
            $bestScore = $score;
        }
    }
    $countryCode = strtoupper(trim((string) ($best['country_code'] ?? '')));
    if (trim((string) ($best['region'] ?? '')) === '') {
        foreach ($candidates as $row) {
            $rowCode = strtoupper(trim((string) ($row['country_code'] ?? '')));
            $rowRegion = trim((string) ($row['region'] ?? ''));
            $sameCity = lc_geo_city_vote_key((string) ($row['city'] ?? '')) === lc_geo_city_vote_key((string) ($best['city'] ?? ''));
            if ($rowRegion !== '' && $sameCity && ($countryCode === '' || $rowCode === '' || $rowCode === $countryCode)) {
                $best['region'] = $rowRegion;
                break;
            }
        }
    }
    if (trim((string) ($best['city'] ?? '')) === '') {
        foreach ($candidates as $row) {
            $rowCity = trim((string) ($row['city'] ?? ''));
            if ($rowCity !== '') {
                $best['city'] = $rowCity;
                if (($best['lat'] ?? null) === null && ($row['lat'] ?? null) !== null) {
                    $best['lat'] = $row['lat'];
                    $best['lon'] = $row['lon'];
                }
                break;
            }
        }
    }
    $parts = array_values(array_filter([
        trim((string) ($best['city'] ?? '')),
        trim((string) ($best['region'] ?? '')),
        trim((string) ($best['country'] ?? '')),
    ]));
    $best['label'] = $parts ? implode(', ', $parts) : 'Unknown';

    return lc_geo_finish_payload($best);
}
