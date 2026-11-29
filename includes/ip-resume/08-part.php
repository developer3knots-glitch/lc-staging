<?php
/** Split from ip-resume.php part 8 */
function lc_visitor_ip_match_list(string $ip): array
{
    $ip = trim($ip);
    if ($ip === '' || !lc_ip_usable_for_identity($ip)) {
        return [];
    }
    $list = [$ip];
    if (function_exists('lc_valid_public_ipv4')) {
        $v4 = lc_valid_public_ipv4($ip);
        if ($v4 !== null) {
            $list[] = $v4;
        }
    }
    if (function_exists('lc_ipv4_from_any')) {
        $mapped = lc_ipv4_from_any($ip);
        if ($mapped !== null) {
            $list[] = $mapped;
        }
    }
    $identity = lc_identity_ip($ip);
    if ($identity !== null) {
        $list[] = $identity;
    }

    return array_values(array_unique($list));
}

function lc_visitor_identity_seen_before(int $visitorId, string $ip, int $brandId): bool
{
    if ($visitorId < 1 || $brandId < 1) {
        return false;
    }
    $ips = lc_visitor_ip_match_list($ip);
    if ($ips === []) {
        return false;
    }
    if (function_exists('lc_ensure_visitor_ipv4_schema')) {
        lc_ensure_visitor_ipv4_schema();
    }
    if (function_exists('lc_ensure_conversation_client_ip_schema')) {
        lc_ensure_conversation_client_ip_schema();
    }
    $ph = implode(',', array_fill(0, count($ips), '?'));
    try {
        $stmt = lc_db()->prepare("
            SELECT v.id
            FROM visitors v
            WHERE v.id <> ?
              AND (v.ip_address IN ($ph) OR v.ipv4_address IN ($ph))
              AND (
                EXISTS (SELECT 1 FROM visitor_page_views pv WHERE pv.visitor_id = v.id AND pv.brand_id = ?)
                OR EXISTS (SELECT 1 FROM conversations c WHERE c.visitor_id = v.id AND c.brand_id = ?)
              )
            LIMIT 1
        ");
        $stmt->execute(array_merge([$visitorId], $ips, $ips, [$brandId, $brandId]));
        if ($stmt->fetchColumn()) {
            return true;
        }
        $stmt = lc_db()->prepare("
            SELECT c.id
            FROM conversations c
            WHERE c.brand_id = ? AND c.visitor_id <> ? AND c.client_ip IN ($ph)
            LIMIT 1
        ");
        $stmt->execute(array_merge([$brandId, $visitorId], $ips));
        return (bool) $stmt->fetchColumn();
    } catch (Throwable $e) {
        return false;
    }
}

function lc_detect_returning_visitor(string $ip, string $email, int $brandId, int $excludeConversationId = 0): array
{
    lc_ensure_returning_visitor_schema();
    $ipOk = lc_ip_usable_for_identity($ip);
    $email = lc_normalize_visitor_email($email);
    if ($brandId < 1 || (!$ipOk && $email === '')) {
        return ['is_returning' => false, 'prior_count' => 0, 'match_by' => ''];
    }

    $db = lc_db();
    $prior = 0;
    $matchBy = '';

    if ($ipOk) {
        $ips = lc_visitor_ip_match_list($ip);
        if ($ips !== []) {
            if (function_exists('lc_ensure_visitor_ipv4_schema')) {
                lc_ensure_visitor_ipv4_schema();
            }
            if (function_exists('lc_ensure_conversation_client_ip_schema')) {
                lc_ensure_conversation_client_ip_schema();
            }
            $ph = implode(',', array_fill(0, count($ips), '?'));
            try {
                $stmt = $db->prepare("
                    SELECT COUNT(*)
                    FROM conversations c
                    JOIN visitors v ON v.id = c.visitor_id
                    WHERE c.brand_id = ? AND c.id <> ?
                      AND (
                        v.ip_address IN ($ph)
                        OR v.ipv4_address IN ($ph)
                        OR c.client_ip IN ($ph)
                      )
                ");
                $stmt->execute(array_merge(
                    [$brandId, max(0, $excludeConversationId)],
                    $ips,
                    $ips,
                    $ips
                ));
                $prior = (int) $stmt->fetchColumn();
            } catch (Throwable $e) {
                $stmt = $db->prepare('
                    SELECT COUNT(*)
                    FROM conversations c
                    JOIN visitors v ON v.id = c.visitor_id
                    WHERE c.brand_id = ? AND c.id <> ? AND v.ip_address = ?
                ');
                $stmt->execute([$brandId, max(0, $excludeConversationId), $ip]);
                $prior = (int) $stmt->fetchColumn();
            }
        }
        if ($prior > 0) {
            $matchBy = 'ip';
        }
    }

    if ($prior < 1 && $email !== '') {
        $stmt = $db->prepare('
            SELECT COUNT(*)
            FROM conversations c
            JOIN visitors v ON v.id = c.visitor_id
            WHERE c.brand_id = ? AND c.id <> ? AND LOWER(TRIM(v.email)) = ?
        ');
        $stmt->execute([$brandId, max(0, $excludeConversationId), $email]);
        $prior = (int) $stmt->fetchColumn();
        if ($prior > 0) {
            $matchBy = 'email';
        }
    }

    return [
        'is_returning' => $prior > 0,
        'prior_count' => $prior,
        'match_by' => $matchBy,
    ];
}

function lc_mark_conversation_returning(int $conversationId, int $priorCount, string $matchBy = ''): void
{
    if ($conversationId < 1) {
        return;
    }
    lc_ensure_returning_visitor_schema();
    try {
        lc_db()->prepare('UPDATE conversations SET is_returning = 1, prior_chat_count = ? WHERE id = ?')
            ->execute([max(1, $priorCount), $conversationId]);
    } catch (Throwable $e) {
    }
}
