<?php
/** Split from ip-resume.php part 5 */
function lc_inbox_identity_key(array $row): string
{
    $ip = trim((string) ($row['visitor_ip'] ?? ''));
    $email = function_exists('lc_normalize_visitor_email')
        ? lc_normalize_visitor_email((string) ($row['visitor_email'] ?? ''))
        : strtolower(trim((string) ($row['visitor_email'] ?? '')));
    $visitorId = (int) ($row['visitor_id'] ?? 0);
    $brandId = (int) ($row['brand_id'] ?? 0);
    if ($brandId < 1) {
        $brandName = strtolower(trim((string) ($row['brand_name'] ?? $row['brand_key'] ?? '')));
        $brandPart = $brandName !== '' ? $brandName : '0';
    } else {
        $brandPart = (string) $brandId;
    }
    $day = function_exists('lc_conversation_day_key')
        ? lc_conversation_day_key((string) ($row['started_at'] ?? $row['last_message_at'] ?? ''))
        : date('Y-m-d');

    if (function_exists('lc_ip_usable_for_identity') ? lc_ip_usable_for_identity($ip) : ($ip !== '' && $ip !== '127.0.0.1' && $ip !== '::1')) {
        return 'ip:' . $ip . ':b' . $brandPart . ':' . $day;
    }
    if ($email !== '') {
        return 'em:' . $email . ':b' . $brandPart . ':' . $day;
    }
    if ($visitorId > 0) {
        return 'vid:' . $visitorId . ':b' . $brandPart . ':' . $day;
    }
    return 'id:' . (int) ($row['id'] ?? 0);
}

function lc_inbox_row_rank(array $row): array
{
    $status = (string) ($row['status'] ?? '');
    // Prefer live queue over archived/closed so returning visitors don't blink two rows.
    $statusRank = $status === 'waiting' ? 0 : ($status === 'active' ? 1 : 2);
    // Newest human activity first (ignore closed_at — it made agent-replied chats sink).
    $ts = strtotime((string) ($row['last_message_at'] ?? $row['started_at'] ?? '')) ?: 0;
    $msgs = (int) ($row['msg_count'] ?? 0);
    $id = (int) ($row['id'] ?? 0);
    return [$statusRank, -$ts, -$msgs, -$id];
}

function lc_dedupe_inbox_conversations_by_ip(array $conversations): array
{
    if ($conversations === []) {
        return [];
    }

    $best = [];
    foreach ($conversations as $row) {
        if (!is_array($row)) {
            continue;
        }
        $key = lc_inbox_identity_key($row);
        if (!isset($best[$key])) {
            $best[$key] = $row;
            continue;
        }
        $cur = lc_inbox_row_rank($row);
        $prev = lc_inbox_row_rank($best[$key]);
        $better = false;
        $len = min(count($cur), count($prev));
        for ($i = 0; $i < $len; $i++) {
            if ($cur[$i] < $prev[$i]) {
                $better = true;
                break;
            }
            if ($cur[$i] > $prev[$i]) {
                break;
            }
        }
        if ($better) {
            $best[$key] = $row;
        }
    }

    $out = array_values($best);
    usort($out, static function ($a, $b) {
        $ra = lc_inbox_row_rank($a);
        $rb = lc_inbox_row_rank($b);
        $len = min(count($ra), count($rb));
        for ($i = 0; $i < $len; $i++) {
            if ($ra[$i] !== $rb[$i]) {
                return $ra[$i] <=> $rb[$i];
            }
        }

        return 0;
    });

    return $out;
}

function lc_merge_conversation_ids_into_one(array $ids): array
{
    $ids = array_values(array_unique(array_filter(array_map('intval', $ids))));
    if (count($ids) < 2) {
        return ['ok' => false, 'moved' => 0, 'removed' => 0];
    }

    $keepId = $ids[0];
    $dupes = array_values(array_slice($ids, 1));
    $placeholders = implode(',', array_fill(0, count($dupes), '?'));
    $db = lc_db();

    $db->beginTransaction();
    try {
        // Keep returning-visitor flags when collapsing same-IP threads.
        try {
            if (function_exists('lc_ensure_returning_visitor_schema')) {
                lc_ensure_returning_visitor_schema();
            }
            $allPh = implode(',', array_fill(0, count($ids), '?'));
            $flagStmt = $db->prepare("SELECT MAX(is_returning) AS ir, MAX(prior_chat_count) AS pc FROM conversations WHERE id IN ({$allPh})");
            $flagStmt->execute($ids);
            $flags = $flagStmt->fetch() ?: [];
            $ir = (int) ($flags['ir'] ?? 0);
            $pc = (int) ($flags['pc'] ?? 0);
            if ($pc < 1 && count($dupes) > 0) {
                $pc = count($dupes);
                $ir = 1;
            }
            if ($ir > 0 || $pc > 0) {
                $db->prepare('UPDATE conversations SET is_returning = 1, prior_chat_count = GREATEST(COALESCE(prior_chat_count, 0), ?) WHERE id = ?')
                    ->execute([max(1, $pc), $keepId]);
            }
        } catch (Throwable $flagErr) {
        }

        $upd = $db->prepare("UPDATE messages SET conversation_id = ? WHERE conversation_id IN ({$placeholders})");
        $upd->execute(array_merge([$keepId], $dupes));
        $moved = $upd->rowCount();

        $del = $db->prepare("DELETE FROM conversations WHERE id IN ({$placeholders})");
        $del->execute($dupes);
        $removed = $del->rowCount();

        $count = count($dupes);
        lc_add_system_message(
            $keepId,
            'Merged ' . $count . ' earlier chat' . ($count === 1 ? '' : 's') . ' from the same visitor into this thread.'
        );
        lc_touch_conversation($keepId);
        $db->commit();

        return ['ok' => true, 'moved' => $moved, 'removed' => $removed];
    } catch (Throwable $e) {
        if ($db->inTransaction()) {
            $db->rollBack();
        }
        throw $e;
    }
}

function lc_merge_same_ip_conversations(): array
{
    return [
        'groups' => 0,
        'messages_moved' => 0,
        'conversations_removed' => 0,
    ];
}
