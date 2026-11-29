<?php
/** Split from security.php part 5 */
function lc_heal_visitor_loopback_ips(array &$rows): void
{
    if (!$rows) {
        return;
    }
    lc_ensure_visitor_ip_history_schema();
    $need = [];
    foreach ($rows as $row) {
        $best = lc_best_public_ip(
            (string) ($row['visitor_ipv4'] ?? ''),
            (string) ($row['visitor_ip'] ?? ''),
            (string) ($row['conversation_client_ip'] ?? '')
        );
        $hasV4 = lc_valid_public_ipv4($best) !== null || lc_ipv4_from_any($best) !== null;
        if ($best === '' || !$hasV4) {
            $id = (int) ($row['visitor_id'] ?? 0);
            if ($id > 0) {
                $need[$id] = true;
            }
        }
    }
    $fromHistory = [];
    if ($need) {
        $ids = array_keys($need);
        $marks = implode(',', array_fill(0, count($ids), '?'));
        try {
            $stmt = lc_db()->prepare("
                SELECT visitor_id, ip_address
                FROM visitor_ip_history
                WHERE visitor_id IN ({$marks})
                ORDER BY last_seen DESC
            ");
            $stmt->execute($ids);
            foreach ($stmt->fetchAll() as $hit) {
                $id = (int) ($hit['visitor_id'] ?? 0);
                if ($id < 1) {
                    continue;
                }
                $public = lc_best_public_ip((string) ($hit['ip_address'] ?? ''));
                if ($public === '') {
                    continue;
                }
                $publicV4 = lc_valid_public_ipv4($public) ?: lc_ipv4_from_any($public);
                $known = $fromHistory[$id] ?? null;
                $knownV4 = $known !== null ? (lc_valid_public_ipv4($known) ?: lc_ipv4_from_any($known)) : null;
                // A newer IPv6 heartbeat must not hide an older public IPv4.
                if ($known === null || ($publicV4 !== null && $knownV4 === null)) {
                    $fromHistory[$id] = $publicV4 ?: $public;
                }
            }
        } catch (Throwable $e) {
            $fromHistory = [];
        }
    }

    $db = lc_db();
    foreach ($rows as $index => $row) {
        $visitorId = (int) ($row['visitor_id'] ?? 0);
        $stored = trim((string) ($row['visitor_ip'] ?? ''));
        $best = lc_best_public_ip(
            (string) ($row['visitor_ipv4'] ?? ''),
            $stored,
            (string) ($row['conversation_client_ip'] ?? '')
        );
        if (isset($fromHistory[$visitorId])) {
            $historyIp = $fromHistory[$visitorId];
            $historyV4 = lc_valid_public_ipv4($historyIp) ?: lc_ipv4_from_any($historyIp);
            $bestV4 = lc_valid_public_ipv4($best) ?: ($best !== '' ? lc_ipv4_from_any($best) : null);
            if ($best === '' || ($historyV4 !== null && $bestV4 === null)) {
                $best = $historyV4 ?: $historyIp;
            }
        }
        $storedV4 = lc_valid_public_ipv4($stored) ?: ($stored !== '' ? lc_ipv4_from_any($stored) : null);
        $bestV4Now = $best !== '' ? (lc_valid_public_ipv4($best) ?: lc_ipv4_from_any($best)) : null;
        $storedIsLocal = $stored === '' || lc_is_local_ip($stored) || lc_best_public_ip($stored) === '';
        $upgradeV6 = $storedV4 === null && $bestV4Now !== null && filter_var($stored, FILTER_VALIDATE_IP, FILTER_FLAG_IPV6);
        if ($best !== '' && ($storedIsLocal || $upgradeV6) && $visitorId > 0) {
            try {
                $ipv4Store = lc_valid_public_ipv4($best) ?: lc_ipv4_from_any($best);
                $db->prepare('UPDATE visitors SET ip_address = ?, ipv4_address = ? WHERE id = ?')
                    ->execute([$ipv4Store ?: $best, $ipv4Store, $visitorId]);
                $convId = (int) ($row['conversation_id'] ?? 0);
                if ($convId > 0 && $ipv4Store !== null) {
                    $db->prepare("
                        UPDATE conversations
                        SET client_ip = ?
                        WHERE id = ?
                          AND (
                              client_ip IS NULL OR TRIM(client_ip) = ''
                              OR client_ip IN ('127.0.0.1', '::1', '0.0.0.0')
                              OR client_ip LIKE '%:%'
                          )
                    ")->execute([$ipv4Store, $convId]);
                }
            } catch (Throwable $e) {
            }
        }
        $rows[$index]['visitor_ip'] = $best;
    }
}

function lc_visitor_stored_ipv4(int $visitorId): ?string
{
    lc_ensure_visitor_ipv4_schema();
    $stmt = lc_db()->prepare('SELECT ipv4_address, ip_address FROM visitors WHERE id = ? LIMIT 1');
    $stmt->execute([$visitorId]);
    $row = $stmt->fetch() ?: [];
    foreach (['ipv4_address', 'ip_address'] as $key) {
        $v4 = lc_valid_public_ipv4((string) ($row[$key] ?? ''));
        if ($v4 !== null) {
            return $v4;
        }
        $mapped = lc_ipv4_from_any((string) ($row[$key] ?? ''));
        if ($mapped !== null) {
            return $mapped;
        }
    }

    return null;
}

function lc_save_visitor_ipv4(int $visitorId, string $ipv4): void
{
    // Never overwrite — first IP stays; extras go to history.
    lc_record_visitor_ip($visitorId, $ipv4);
}

function lc_update_visitor_geo(int $visitorId, string $ip, ?string $userAgent, ?string $pageUrl): void
{
    $v4 = lc_valid_public_ipv4($ip) ?: lc_ipv4_from_any($ip);
    $incoming = $v4 ?: trim($ip);
    if ($incoming !== '') {
        lc_record_visitor_ip($visitorId, $incoming);
    }

    // Geo / display stay on the frozen primary IP (first seen), not the latest VPN hop.
    $stored = lc_visitor_stored_ipv4($visitorId);
    $geoIp = $stored ?: ($v4 ?: $ip);
    if ($geoIp === '') {
        $geoIp = $ip;
    }

    $stmt = lc_db()->prepare('UPDATE visitors SET user_agent = ?, page_url = COALESCE(?, page_url), last_seen = UTC_TIMESTAMP() WHERE id = ?');
    $stmt->execute([$userAgent, $pageUrl, $visitorId]);
    if (function_exists('lc_refresh_visitor_geo')) {
        lc_refresh_visitor_geo($visitorId, $geoIp);
    }
}
