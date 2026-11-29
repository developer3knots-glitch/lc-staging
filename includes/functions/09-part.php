<?php
/** Split from functions.php part 9 */
function lc_conversations_related_by_ip(
    string $ip,
    int $excludeConversationId,
    ?array $agent = null,
    int $limit = 12,
    int $visitorId = 0,
    int $brandId = 0
): array {
    $ip = trim($ip);
    if ($excludeConversationId < 1 && $visitorId < 1 && $ip === '') {
        return [];
    }

    $limit = max(1, min(30, $limit));
    $params = [];
    $orParts = [];

    // Same device/browser visitor record (most reliable on shared NAT / XAMPP)
    if ($visitorId > 0) {
        $orParts[] = 'c.visitor_id = ?';
        $params[] = $visitorId;
    }
    // Public IP match (skip empty / loopback noise only)
    $ipUsable = $ip !== ''
        && $ip !== '0.0.0.0'
        && $ip !== '127.0.0.1'
        && $ip !== '::1';
    if ($ipUsable) {
        $orParts[] = 'v.ip_address = ?';
        $params[] = $ip;
    }

    if (!$orParts) {
        return [];
    }

    $params[] = $excludeConversationId;
    $sql = '
        SELECT c.id, c.status, c.started_at, c.last_message_at, c.ticket_reference,
               v.name AS visitor_name,
               (SELECT m.message FROM messages m
                WHERE m.conversation_id = c.id AND m.sender_type IN ("visitor","agent")
                ORDER BY m.id DESC LIMIT 1) AS last_message
        FROM conversations c
        JOIN visitors v ON v.id = c.visitor_id
        WHERE (' . implode(' OR ', $orParts) . ')
          AND c.id <> ?
    ';

    if ($brandId > 0) {
        $sql .= ' AND c.brand_id = ?';
        $params[] = $brandId;
    } elseif ($agent && function_exists('lc_agent_account_id')) {
        $accountId = lc_agent_account_id($agent);
        if ($accountId > 0) {
            $sql .= ' AND (c.brand_id IS NULL OR c.brand_id IN (SELECT id FROM brands WHERE account_id = ?))';
            $params[] = $accountId;
        } elseif (!empty($agent['brand_id'])) {
            $sql .= ' AND (c.brand_id IS NULL OR c.brand_id = ?)';
            $params[] = (int) $agent['brand_id'];
        }
    }

    $sql .= ' ORDER BY COALESCE(c.last_message_at, c.started_at) DESC LIMIT ' . (int) $limit;

    try {
        $stmt = lc_db()->prepare($sql);
        $stmt->execute($params);
        $out = [];
        $seen = [];
        foreach ($stmt->fetchAll() as $row) {
            $id = (int) $row['id'];
            if (isset($seen[$id])) {
                continue;
            }
            $seen[$id] = true;
            $preview = lc_preview($row['last_message'] ?? '', 80);
            $ref = '';
            if (function_exists('lc_conversation_reference')) {
                $ref = lc_conversation_reference($id, $row['started_at'] ?? null);
            } else {
                $ref = (string) ($row['ticket_reference'] ?? ('#' . $id));
            }
            if ($ref === '') {
                $ref = '#' . $id;
            }
            $out[] = [
                'id' => $id,
                'status' => (string) ($row['status'] ?? ''),
                'reference' => $ref,
                'visitor_name' => (string) ($row['visitor_name'] ?? 'Visitor'),
                'started_at' => $row['started_at'] ?? null,
                'last_message_at' => $row['last_message_at'] ?? null,
                'preview' => $preview,
            ];
        }
        return $out;
    } catch (Throwable $e) {
        return [];
    }
}

function lc_agent_prior_threads_with_messages(
    string $ip,
    int $excludeConversationId,
    ?array $agent = null,
    int $visitorId = 0,
    int $threadLimit = 8,
    int $brandId = 0
): array {
    $metas = lc_conversations_related_by_ip($ip, $excludeConversationId, $agent, $threadLimit, $visitorId, $brandId);
    if (!$metas) {
        return [];
    }
    // Related is newest-first; reverse for chronological timeline (top = older)
    $metas = array_reverse($metas);
    $ids = [];
    $byId = [];
    foreach ($metas as $meta) {
        $id = (int) ($meta['id'] ?? 0);
        if ($id < 1) {
            continue;
        }
        $ids[] = $id;
        $byId[$id] = $meta;
    }
    if (!$ids) {
        return [];
    }

    $placeholders = implode(',', array_fill(0, count($ids), '?'));
    try {
        $stmt = lc_db()->prepare('
            SELECT ' . lc_attachment_message_select_sql() . ',
                   m.conversation_id,
                   CASE WHEN m.sender_type IN ("agent", "system") THEN a.name ELSE NULL END AS agent_name,
                   CASE WHEN m.sender_type IN ("agent", "system") THEN a.avatar ELSE NULL END AS agent_avatar
            FROM messages m
            LEFT JOIN agents a ON a.id = m.sender_id
            WHERE m.conversation_id IN (' . $placeholders . ')
            ORDER BY m.id ASC
        ');
        $stmt->execute($ids);
        $grouped = [];
        foreach ($ids as $id) {
            $grouped[$id] = [];
        }
        // Cap total prior messages so poll stays light (last N per thread if over cap)
        $maxTotal = 250;
        $rows = $stmt->fetchAll();
        if (count($rows) > $maxTotal) {
            $rows = array_slice($rows, -$maxTotal);
        }
        foreach ($rows as $row) {
            $cid = (int) ($row['conversation_id'] ?? 0);
            if (!isset($grouped[$cid])) {
                continue;
            }
            $grouped[$cid][] = lc_format_message_row($row);
        }
        if (function_exists('lc_hydrate_message_reactions')) {
            foreach ($grouped as $cid => $list) {
                $grouped[$cid] = lc_hydrate_message_reactions($list);
            }
        }

        $threads = [];
        foreach ($ids as $id) {
            $meta = $byId[$id];
            $threads[] = [
                'id' => $id,
                'status' => (string) ($meta['status'] ?? 'closed'),
                'reference' => (string) ($meta['reference'] ?? ('#' . $id)),
                'started_at' => $meta['started_at'] ?? null,
                'ended_at' => $meta['last_message_at'] ?? $meta['started_at'] ?? null,
                'messages' => $grouped[$id] ?? [],
            ];
        }
        return $threads;
    } catch (Throwable $e) {
        return [];
    }
}

function lc_touch_conversation(int $conversationId): void
{
    // Match messages.created_at (CURRENT_TIMESTAMP) + inactivity (NOW()).
    // UTC_TIMESTAMP here made just-reopened chats look hours-idle and auto-close again.
    $stmt = lc_db()->prepare('UPDATE conversations SET last_message_at = NOW() WHERE id = ?');
    $stmt->execute([$conversationId]);
}
