<?php
/** Split from ip-resume.php part 6 */
function lc_merge_same_ip_conversations_manual(): array
{
    $db = lc_db();
    $mergedGroups = 0;
    $movedMessages = 0;
    $removedConversations = 0;

    $ipGroups = $db->query("
        SELECT v.ip_address AS ip, c.brand_id AS brand_id, DATE(c.started_at) AS day
        FROM conversations c
        JOIN visitors v ON v.id = c.visitor_id
        WHERE c.status = 'closed'
          AND v.ip_address IS NOT NULL
          AND v.ip_address NOT IN ('', '0.0.0.0', '127.0.0.1', '::1')
        GROUP BY v.ip_address, c.brand_id, DATE(c.started_at)
        HAVING COUNT(*) > 1
    ")->fetchAll();

    foreach ($ipGroups as $g) {
        $brandSql = 'c.brand_id IS NULL';
        $brandParams = [];
        if ($g['brand_id'] !== null && $g['brand_id'] !== '') {
            $brandSql = 'c.brand_id = ?';
            $brandParams[] = (int) $g['brand_id'];
        }
        $stmt = $db->prepare("
            SELECT c.id
            FROM conversations c
            JOIN visitors v ON v.id = c.visitor_id
            WHERE v.ip_address = ? AND c.status = 'closed'
              AND {$brandSql}
              AND DATE(c.started_at) = ?
            ORDER BY COALESCE(c.last_message_at, c.started_at) DESC, c.id DESC
        ");
        $stmt->execute(array_merge([(string) $g['ip']], $brandParams, [(string) $g['day']]));
        $ids = array_map(static function ($row) {
            return (int) $row['id'];
        }, $stmt->fetchAll());
        $res = lc_merge_conversation_ids_into_one($ids);
        if ($res['ok']) {
            $mergedGroups++;
            $movedMessages += $res['moved'];
            $removedConversations += $res['removed'];
        }
    }

    return [
        'groups' => $mergedGroups,
        'messages_moved' => $movedMessages,
        'conversations_removed' => $removedConversations,
    ];
}
