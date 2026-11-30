<?php
/** Split from functions.php part 11 */
function lc_refresh_visitor_geo(int $visitorId, string $ip, ?array $row = null): array
{
    lc_ensure_visitor_geo_schema();
    if ($visitorId < 1) {
        return lc_visitor_geo_payload($row ?? []);
    }

    if ($row === null) {
        $stmt = lc_db()->prepare('SELECT country, geo_city, geo_region, geo_lat, geo_lon, geo_source, geo_checked_at, geo_rev, ip_address, ipv4_address FROM visitors WHERE id = ? LIMIT 1');
        $stmt->execute([$visitorId]);
        $row = $stmt->fetch() ?: [];
    }

    $geoSource = trim((string) ($row['geo_source'] ?? ''));
    $payload = lc_visitor_geo_payload([
        'visitor_country' => $row['country'] ?? '',
        'visitor_geo_city' => $row['geo_city'] ?? $row['visitor_geo_city'] ?? '',
        'visitor_geo_region' => $row['geo_region'] ?? $row['visitor_geo_region'] ?? '',
        'visitor_geo_lat' => $row['geo_lat'] ?? $row['visitor_geo_lat'] ?? null,
        'visitor_geo_lon' => $row['geo_lon'] ?? $row['visitor_geo_lon'] ?? null,
        'geo_source' => $geoSource,
    ]);

    if ($geoSource === 'browser' && $payload['lat'] !== null && $payload['lon'] !== null) {
        return $payload;
    }
    $countryOk = $payload['country'] !== '' && strcasecmp($payload['country'], 'Unknown') !== 0;
    $complete = $payload['city'] !== '' && $payload['region'] !== '' && $countryOk;
    // geo_rev 2 = looked up with the majority vote. Older rows (Lahore from ip-api) refresh once.
    $rev = (int) ($row['geo_rev'] ?? 0);
    $checkedRaw = trim((string) ($row['geo_checked_at'] ?? ''));
    $checkedTs = $checkedRaw !== '' ? strtotime($checkedRaw . ' UTC') : false;
    $checkedRecently = $checkedTs !== false && (time() - $checkedTs) < 180;
    if ($rev >= 2 && $complete) {
        return $payload;
    }
    if ($rev >= 1 && $checkedRecently) {
        return $payload;
    }

    $ip = trim($ip);
    if (($ip === '' || (function_exists('lc_valid_public_ipv4') && !lc_valid_public_ipv4($ip))) && !empty($row['ipv4_address'])) {
        $ip = trim((string) $row['ipv4_address']);
    }
    if ($ip === '' && !empty($row['ip_address'])) {
        $ip = trim((string) $row['ip_address']);
    }
    if ($ip === '' && !empty($row['visitor_ip'])) {
        $ip = trim((string) $row['visitor_ip']);
    }
    if ($ip === '' || !function_exists('lc_resolve_geo_full')) {
        return $payload;
    }

    $geo = lc_resolve_geo_full($ip);
    // Empty Unknown only — still persist country-only results so stale Lahore/Karachi pins clear.
    if (($geo['label'] ?? '') === 'Unknown' && ($geo['city'] ?? '') === '' && ($geo['country'] ?? '') === 'Unknown') {
        try {
            lc_db()->prepare('UPDATE visitors SET geo_checked_at = UTC_TIMESTAMP(), geo_rev = 1 WHERE id = ? AND (geo_source IS NULL OR geo_source <> \'browser\')')
                ->execute([$visitorId]);
        } catch (Throwable $e) {
        }
        return $payload;
    }

    $countryStore = $geo['country'];
    if (!empty($geo['country_code'])) {
        $countryStore .= ' (' . $geo['country_code'] . ')';
    }

    // Fill city, state, and country. Never wipe a saved place with a blank lookup.
    $hasLat = $geo['lat'] !== null ? 1 : 0;
    $hasLon = $geo['lon'] !== null ? 1 : 0;
    $upd = lc_db()->prepare('
        UPDATE visitors
        SET geo_city = COALESCE(NULLIF(?, ""), geo_city),
            geo_region = COALESCE(NULLIF(?, ""), geo_region),
            geo_lat = IF(? = 1, ?, geo_lat),
            geo_lon = IF(? = 1, ?, geo_lon),
            geo_source = ?,
            geo_rev = 2,
            geo_checked_at = UTC_TIMESTAMP(),
            country = CASE
                WHEN ? <> "" AND ? NOT IN ("Unknown", "Local") THEN ?
                ELSE country
            END
        WHERE id = ? AND (geo_source IS NULL OR geo_source <> \'browser\')
    ');
    $upd->execute([
        $geo['city'],
        $geo['region'],
        $hasLat,
        $hasLat ? $geo['lat'] : 0,
        $hasLon,
        $hasLon ? $geo['lon'] : 0,
        'ip',
        $countryStore,
        $countryStore,
        $countryStore,
        $visitorId,
    ]);

    return [
        'label' => $geo['label'],
        'city' => $geo['city'],
        'region' => $geo['region'],
        'country' => $geo['country'],
        'lat' => $geo['lat'],
        'lon' => $geo['lon'],
        'source' => 'ip',
    ];
}

function lc_get_conversation(int $id): ?array
{
    lc_ensure_visitor_geo_schema();
    if (function_exists('lc_ensure_visitor_ipv4_schema')) {
        lc_ensure_visitor_ipv4_schema();
    }
    if (function_exists('lc_ensure_visitor_presence_schema')) {
        lc_ensure_visitor_presence_schema();
    }
    $stmt = lc_db()->prepare("
        SELECT c.*, v.name AS visitor_name, v.email AS visitor_email, v.visitor_uid,
               COALESCE(NULLIF(TRIM(c.client_ip), ''), v.ip_address) AS visitor_ip, v.ipv4_address AS visitor_ipv4, v.country AS visitor_country, v.page_url AS visitor_page,
               v.user_agent AS visitor_user_agent, v.last_seen AS visitor_last_seen,
               v.visit_started_at AS visitor_visit_started_at,
               v.left_site_at AS visitor_left_site_at,
               v.widget_open AS visitor_widget_open,
               v.page_visible AS visitor_page_visible,
               v.window_focused AS visitor_window_focused,
               v.presence_ts AS visitor_presence_ts,
               v.phone AS visitor_phone,
               v.geo_city AS visitor_geo_city, v.geo_region AS visitor_geo_region,
               v.geo_lat AS visitor_geo_lat, v.geo_lon AS visitor_geo_lon, v.geo_source AS visitor_geo_source,
               v.geo_rev AS visitor_geo_rev,
               a.name AS agent_name, b.name AS brand_name, b.brand_key
        FROM conversations c
        JOIN visitors v ON v.id = c.visitor_id
        LEFT JOIN agents a ON a.id = c.agent_id
        LEFT JOIN brands b ON b.id = c.brand_id
        WHERE c.id = ?
    ");
    $stmt->execute([$id]);
    $row = $stmt->fetch();
    if ($row) {
        $frozen = trim((string) ($row['client_ip'] ?? ''));
        $frozenPublic = function_exists('lc_best_public_ip') ? lc_best_public_ip($frozen) : '';
        if ($frozenPublic !== '') {
            $row['visitor_ip'] = $frozenPublic;
            $row['visitor_ipv4'] = $frozenPublic;
        } elseif (function_exists('lc_best_public_ip')) {
            $livePublic = lc_best_public_ip(
                (string) ($row['visitor_ipv4'] ?? ''),
                (string) ($row['visitor_ip'] ?? '')
            );
            if ($livePublic !== '') {
                $row['visitor_ip'] = $livePublic;
                $row['visitor_ipv4'] = $livePublic;
            } elseif (function_exists('lc_is_local_ip') && lc_is_local_ip((string) ($row['visitor_ip'] ?? ''))) {
                $row['visitor_ip'] = '';
                $row['visitor_ipv4'] = '';
            }
        }
        // Active/Tab/Minimized come from WS; DB engagement only seeds Left.
        if (function_exists('lc_visitor_engagement_status')) {
            $vp = lc_visitor_engagement_status($row);
            $st = strtolower((string) ($vp['status'] ?? ''));
            if ($st === 'left' || !empty($vp['left_site'])) {
                $row['visitor_presence'] = $vp;
            }
        }
    }
    return $row ?: null;
}
