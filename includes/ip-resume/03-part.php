<?php
/** Split from ip-resume.php part 3 */
function lc_find_conversation_by_ip(string $ip, int $brandId): ?array
{
    if ($brandId < 1 || !lc_ip_usable_for_identity($ip)) {
        return null;
    }

    lc_ensure_conversation_client_ip_schema();
    $ipExpr = lc_conversation_display_ip_sql('c', 'v');
    $stmt = lc_db()->prepare("
        SELECT c.id, c.status, c.agent_id, c.visitor_id
        FROM conversations c
        JOIN visitors v ON v.id = c.visitor_id
        WHERE c.brand_id = ?
          AND DATE(c.started_at) = CURDATE()
          AND ({$ipExpr}) = ?
        ORDER BY
            CASE c.status WHEN 'waiting' THEN 0 WHEN 'active' THEN 1 ELSE 2 END,
            COALESCE(c.last_message_at, c.started_at) DESC, c.id DESC
        LIMIT 1
    ");
    $stmt->execute([$brandId, $ip]);

    return lc_conversation_identity_row($stmt->fetch() ?: null);
}

function lc_find_visitor_profile_by_ip(string $ip, int $brandId = 0): ?array
{
    if (!lc_ip_usable_for_identity($ip)) {
        return null;
    }
    try {
        $sql = "
            SELECT v.id, v.name, v.email
            FROM visitors v
        ";
        $params = [];
        if ($brandId > 0) {
            $sql .= " INNER JOIN conversations c ON c.visitor_id = v.id AND c.brand_id = ? ";
            $params[] = $brandId;
        }
        $sql .= "
            WHERE v.ip_address = ?
              AND v.name IS NOT NULL AND TRIM(v.name) <> ''
              AND v.email IS NOT NULL AND TRIM(v.email) <> ''
            ORDER BY v.last_seen DESC, v.id DESC
            LIMIT 1
        ";
        $params[] = $ip;
        $stmt = lc_db()->prepare($sql);
        $stmt->execute($params);
        $row = $stmt->fetch();
        if (!$row) {
            return null;
        }
        $email = lc_normalize_visitor_email((string) ($row['email'] ?? ''));
        $name = trim((string) ($row['name'] ?? ''));
        if ($name === '' || $email === '') {
            return null;
        }
        return [
            'visitor_id' => (int) $row['id'],
            'name' => $name,
            'email' => $email,
        ];
    } catch (Throwable $e) {
        return null;
    }
}

function lc_claim_ip_conversation(string $ip, int $brandId, int $currentVisitorId, string $visitorUid): ?array
{
    if ($brandId < 1 || $currentVisitorId < 1 || !lc_ip_usable_for_identity($ip)) {
        return null;
    }
    $found = lc_find_conversation_by_ip($ip, $brandId);
    if (!$found) {
        return null;
    }

    $convId = (int) $found['id'];
    $ownerVisitorId = (int) $found['visitor_id'];
    $status = (string) $found['status'];
    $db = lc_db();

    try {
        // Bind today's IP thread to this browser visitor.
        // Only copy name/email when the other side is empty AND we are not mixing two people
        // (never paste owner.name onto a visitor who already has a different email).
        $db->prepare('
            UPDATE visitors cur
            JOIN visitors own ON own.id = ?
            SET
                cur.email = CASE
                    WHEN NULLIF(TRIM(cur.email), "") IS NULL AND NULLIF(TRIM(own.email), "") IS NOT NULL
                    THEN own.email ELSE cur.email END,
                cur.name = CASE
                    WHEN NULLIF(TRIM(cur.name), "") IS NULL
                     AND NULLIF(TRIM(own.name), "") IS NOT NULL
                     AND (
                        NULLIF(TRIM(cur.email), "") IS NULL
                        OR LOWER(TRIM(cur.email)) = LOWER(TRIM(own.email))
                     )
                    THEN own.name ELSE cur.name END
            WHERE cur.id = ? AND ? <> ?
        ')->execute([$ownerVisitorId, $currentVisitorId, $ownerVisitorId, $currentVisitorId]);
        $db->prepare('UPDATE conversations SET visitor_id = ? WHERE id = ? AND DATE(started_at) = CURDATE()')
            ->execute([$currentVisitorId, $convId]);
        $ownerVisitorId = $currentVisitorId;
        if (function_exists('lc_record_visitor_ip')) {
            lc_record_visitor_ip($currentVisitorId, $ip);
        }
    } catch (Throwable $e) {
    }

    if ($status === 'waiting' || $status === 'active') {
        try {
            $db->prepare("
                UPDATE conversations
                SET status = 'closed', closed_at = COALESCE(closed_at, NOW())
                WHERE brand_id = ?
                  AND DATE(started_at) = CURDATE()
                  AND status IN ('waiting','active') AND id <> ?
                  AND id IN (
                      SELECT x.id FROM (
                          SELECT c2.id
                          FROM conversations c2
                          JOIN visitors v2 ON v2.id = c2.visitor_id
                          WHERE c2.brand_id = ?
                            AND DATE(c2.started_at) = CURDATE()
                            AND COALESCE(NULLIF(TRIM(c2.client_ip), ''), v2.ip_address) = ?
                      ) x
                  )
            ")->execute([$brandId, $convId, $brandId, $ip]);
        } catch (Throwable $e) {
            try {
                $db->prepare("
                    UPDATE conversations
                    SET status = 'closed', closed_at = COALESCE(closed_at, NOW())
                    WHERE visitor_id = ? AND brand_id = ?
                      AND DATE(started_at) = CURDATE()
                      AND status IN ('waiting','active') AND id <> ?
                ")->execute([$ownerVisitorId, $brandId, $convId]);
            } catch (Throwable $e2) {
            }
        }
        return ['id' => $convId, 'status' => $status];
    }

    if ($status === 'closed') {
        // Only the same visitor row may soft-resume a closed ticket.
        // Never rebind another browser/NAT stranger onto a closed chat (shows
        // "Thanks for chatting" to brand-new visitors on a shared IP).
        if ((int) $ownerVisitorId !== (int) $currentVisitorId) {
            return null;
        }
        return ['id' => $convId, 'status' => 'closed'];
    }

    return null;
}
