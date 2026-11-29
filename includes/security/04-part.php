<?php
/** Split from security.php part 4 */
function lc_record_visitor_ip(int $visitorId, string $ip): void
{
    if ($visitorId < 1) {
        return;
    }
    $ip = trim($ip);
    $v4 = function_exists('lc_valid_public_ipv4') ? lc_valid_public_ipv4($ip) : null;
    if ($v4 === null && function_exists('lc_ipv4_from_any')) {
        $v4 = lc_ipv4_from_any($ip);
    }
    if ($v4 !== null) {
        $ip = $v4;
    }
    if ($ip === '' || !filter_var($ip, FILTER_VALIDATE_IP)) {
        return;
    }
    if (function_exists('lc_ip_usable_for_identity') && !lc_ip_usable_for_identity($ip)) {
        return;
    }

    lc_ensure_visitor_ipv4_schema();
    lc_ensure_visitor_ip_history_schema();
    $db = lc_db();

    try {
        $stmt = $db->prepare('SELECT ip_address, ipv4_address FROM visitors WHERE id = ? LIMIT 1');
        $stmt->execute([$visitorId]);
        $row = $stmt->fetch() ?: [];
        $primary = trim((string) ($row['ipv4_address'] ?? ''));
        if ($primary === '' || !filter_var($primary, FILTER_VALIDATE_IP)) {
            $primary = trim((string) ($row['ip_address'] ?? ''));
        }

        $primaryIsLoopback = $primary === ''
            || filter_var($primary, FILTER_VALIDATE_IP) === false
            || (function_exists('lc_ip_usable_for_identity') && !lc_ip_usable_for_identity($primary))
            || (function_exists('lc_is_local_ip') && lc_is_local_ip($primary));
        $primaryIsV6 = filter_var($primary, FILTER_VALIDATE_IP, FILTER_FLAG_IPV6) !== false;
        // Cloudflare often hands us only the IPv6. The browser's public IPv4
        // must replace that, including on an open chat that already stored the v6.
        if ($v4 !== null && ($primaryIsLoopback || $primaryIsV6 || $primary === '' || $primary === $v4)) {
            $db->prepare('UPDATE visitors SET ip_address = ?, ipv4_address = ?, country = CASE WHEN country IN (\'Local\', \'Local network\') THEN \'\' ELSE country END WHERE id = ?')
                ->execute([$v4, $v4, $visitorId]);
            if ($primaryIsV6 || $primaryIsLoopback || $primary === '') {
                try {
                    $db->prepare("
                        UPDATE conversations
                        SET client_ip = ?
                        WHERE visitor_id = ?
                          AND (
                              client_ip IS NULL OR TRIM(client_ip) = ''
                              OR client_ip LIKE '%:%'
                              OR client_ip IN ('127.0.0.1', '::1', '0.0.0.0')
                          )
                    ")->execute([$v4, $visitorId]);
                } catch (Throwable $e) {
                }
            }
            $primary = $v4;
            $ip = $v4;
        } elseif ($primaryIsLoopback) {
            $db->prepare('UPDATE visitors SET ip_address = ? WHERE id = ?')->execute([$ip, $visitorId]);
            $primary = $ip;
        }

        // Always track this IP in history (primary + any later VPN/network IPs)
        $db->prepare('
            INSERT INTO visitor_ip_history (visitor_id, ip_address, first_seen, last_seen)
            VALUES (?, ?, UTC_TIMESTAMP(), UTC_TIMESTAMP())
            ON DUPLICATE KEY UPDATE last_seen = UTC_TIMESTAMP()
        ')->execute([$visitorId, $ip]);

        // If this is a new/different IP, do NOT touch visitors.ip_address / ipv4_address
        if ($ip !== $primary) {
            $db->prepare('
                INSERT INTO visitor_ip_history (visitor_id, ip_address, first_seen, last_seen)
                VALUES (?, ?, UTC_TIMESTAMP(), UTC_TIMESTAMP())
                ON DUPLICATE KEY UPDATE last_seen = UTC_TIMESTAMP()
            ')->execute([$visitorId, $primary]);
        }
    } catch (Throwable $e) {
    }
}

function lc_best_public_ip(string ...$ips): string
{
    $v6 = '';
    foreach ($ips as $ip) {
        $ip = trim($ip);
        if ($ip === '') {
            continue;
        }
        $v4 = lc_valid_public_ipv4($ip);
        if ($v4 !== null) {
            return $v4;
        }
        $mapped = lc_ipv4_from_any($ip);
        if ($mapped !== null) {
            return $mapped;
        }
        if ($v6 === '' && filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_IPV6 | FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE)) {
            $v6 = $ip;
        }
    }

    return $v6;
}
