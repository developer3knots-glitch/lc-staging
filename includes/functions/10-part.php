<?php
/** Split from functions.php part 10 */
function lc_ensure_visitor_geo_schema(): void
{
    static $done = false;
    if ($done) {
        return;
    }
    $done = true;
    $pdo = lc_db();
    foreach ([
        'geo_city VARCHAR(100) NULL',
        'geo_region VARCHAR(100) NULL',
        'geo_lat DECIMAL(10,7) NULL',
        'geo_lon DECIMAL(10,7) NULL',
        'geo_source VARCHAR(16) NULL',
        'geo_checked_at DATETIME NULL',
        'geo_rev TINYINT NULL',
    ] as $def) {
        try {
            $pdo->exec('ALTER TABLE visitors ADD COLUMN ' . $def);
        } catch (Throwable $e) {
        }
    }
}

function lc_visitor_place_label(array $row): string
{
    $geo = lc_visitor_geo_payload($row);
    $label = trim((string) ($geo['label'] ?? ''));
    if ($label === '' || strcasecmp($label, 'Unknown') === 0) {
        $label = trim((string) ($row['visitor_country'] ?? $row['country'] ?? ''));
    }

    return $label;
}

function lc_geo_text_is_english(string $text): bool
{
    return $text === '' || !preg_match('/[^\x20-\x7E]/', $text);
}

function lc_reverse_geocode(float $lat, float $lon): array
{
    $empty = ['city' => '', 'region' => '', 'country' => '', 'label' => ''];
    if (!function_exists('lc_http_get_json')) {
        return $empty;
    }

    $bdcUrl = 'https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=' . rawurlencode((string) $lat)
        . '&longitude=' . rawurlencode((string) $lon)
        . '&localityLanguage=en';
    $data = lc_http_get_json($bdcUrl, 4.0);
    if ($data && !empty($data['countryName'])) {
        $city = trim((string) ($data['city'] ?? $data['locality'] ?? ''));
        $region = trim((string) ($data['principalSubdivision'] ?? ''));
        $country = trim((string) ($data['countryName'] ?? ''));
        $parts = array_values(array_unique(array_filter([$city, $region, $country])));

        return [
            'city' => $city,
            'region' => $region,
            'country' => $country,
            'label' => $parts ? implode(', ', $parts) : $country,
        ];
    }

    $nomUrl = 'https://nominatim.openstreetmap.org/reverse?lat=' . rawurlencode((string) $lat)
        . '&lon=' . rawurlencode((string) $lon)
        . '&format=json&addressdetails=1&zoom=16&accept-language=en';
    $data = lc_http_get_json($nomUrl, 4.0, ['Accept-Language' => 'en']);
    if (!$data || empty($data['address']) || !is_array($data['address'])) {
        return $empty;
    }

    $a = $data['address'];
    $area = trim((string) ($a['suburb'] ?? $a['neighbourhood'] ?? $a['city_district'] ?? $a['quarter'] ?? ''));
    $city = trim((string) ($a['city'] ?? $a['town'] ?? $a['village'] ?? $a['municipality'] ?? ''));
    $region = trim((string) ($a['state'] ?? $a['region'] ?? ''));
    $country = trim((string) ($a['country'] ?? ''));
    $parts = array_values(array_unique(array_filter([$area, $city, $region, $country])));
    $label = $parts ? implode(', ', $parts) : trim((string) ($data['display_name'] ?? ''));

    return [
        'city' => $city !== '' ? $city : $area,
        'region' => $region,
        'country' => $country,
        'label' => $label,
    ];
}

function lc_save_visitor_browser_geo(int $visitorId, float $lat, float $lon): array
{
    lc_ensure_visitor_geo_schema();
    $rev = lc_reverse_geocode($lat, $lon);
    $city = $rev['city'];
    $region = $rev['region'];
    $country = $rev['country'];
    $label = $rev['label'] !== '' ? $rev['label'] : (round($lat, 5) . ', ' . round($lon, 5));

    $countryStore = $country;
    if ($countryStore !== '') {
        // Keep ISO code suffix consistent with IP geo rows when reverse-geocode has country only.
        $countryStore = preg_replace('/\s*\([A-Z]{2}\)\s*$/', '', $countryStore) ?: $countryStore;
    }

    $upd = lc_db()->prepare('
        UPDATE visitors
        SET geo_lat = ?, geo_lon = ?, geo_city = ?, geo_region = ?, geo_source = ?,
            country = CASE WHEN ? <> "" THEN ? ELSE country END
        WHERE id = ?
    ');
    $upd->execute([
        $lat,
        $lon,
        $city !== '' ? $city : null,
        $region !== '' ? $region : null,
        'browser',
        $countryStore,
        $countryStore,
        $visitorId,
    ]);

    return [
        'label' => $label,
        'city' => $city,
        'region' => $region,
        'country' => $country,
        'lat' => $lat,
        'lon' => $lon,
        'source' => 'browser',
    ];
}

function lc_visitor_geo_payload(array $row): array
{
    $city = trim((string) ($row['visitor_geo_city'] ?? $row['geo_city'] ?? ''));
    $region = trim((string) ($row['visitor_geo_region'] ?? $row['geo_region'] ?? ''));
    $country = trim((string) ($row['visitor_country'] ?? $row['country'] ?? ''));
    $country = preg_replace('/\s*\([A-Z]{2}\)\s*$/', '', $country) ?: $country;
    $lat = $row['visitor_geo_lat'] ?? $row['geo_lat'] ?? null;
    $lon = $row['visitor_geo_lon'] ?? $row['geo_lon'] ?? null;
    $lat = ($lat !== null && $lat !== '') ? (float) $lat : null;
    $lon = ($lon !== null && $lon !== '') ? (float) $lon : null;
    $source = trim((string) ($row['visitor_geo_source'] ?? $row['geo_source'] ?? 'ip'));
    $parts = array_values(array_filter([$city, $region, $country]));

    return [
        'label' => $parts ? implode(', ', $parts) : ($country !== '' ? $country : 'Unknown'),
        'city' => $city,
        'region' => $region,
        'country' => $country,
        'lat' => $lat,
        'lon' => $lon,
        'source' => $source !== '' ? $source : 'ip',
    ];
}
