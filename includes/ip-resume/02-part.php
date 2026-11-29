<?php
/** Split from ip-resume.php part 2 */
function lc_reuse_recent_same_browser(string $ip, string $userAgent, string $exceptUid = ''): ?array
{
    $ip = trim($ip);
    $userAgent = trim($userAgent);
    $exceptUid = trim($exceptUid);
    // Exact same browser only — do not merge different visitors just because IP matches.
    if ($ip === '' || $userAgent === '' || !lc_ip_usable_for_identity($ip)) {
        return null;
    }
    try {
        $stmt = lc_db()->prepare('
            SELECT *
            FROM visitors
            WHERE user_agent = ?
              AND visitor_uid <> ?
              AND last_seen >= DATE_SUB(UTC_TIMESTAMP(), INTERVAL 120 SECOND)
              AND (ip_address = ? OR ipv4_address = ?)
            ORDER BY last_seen DESC, id DESC
            LIMIT 1
        ');
        $stmt->execute([$userAgent, $exceptUid, $ip, $ip]);
        $row = $stmt->fetch();
        return $row ?: null;
    } catch (Throwable $e) {
        try {
            $stmt = lc_db()->prepare('
                SELECT *
                FROM visitors
                WHERE user_agent = ?
                  AND visitor_uid <> ?
                  AND last_seen >= DATE_SUB(UTC_TIMESTAMP(), INTERVAL 120 SECOND)
                  AND ip_address = ?
                ORDER BY last_seen DESC, id DESC
                LIMIT 1
            ');
            $stmt->execute([$userAgent, $exceptUid, $ip]);
            $row = $stmt->fetch();
            return $row ?: null;
        } catch (Throwable $e2) {
            return null;
        }
    }
}

function lc_traffic_collapse_browser_twins(array $rows, array $pageBrandByVisitor): array
{
    unset($pageBrandByVisitor);
    $out = [];
    $seenConv = [];
    $seenVisitor = [];
    foreach ($rows as $row) {
        if (!is_array($row)) {
            continue;
        }
        $cid = (int) ($row['conversation_id'] ?? 0);
        if ($cid > 0) {
            if (isset($seenConv[$cid])) {
                continue;
            }
            $seenConv[$cid] = true;
        }
        $vid = (int) ($row['visitor_id'] ?? 0);
        if ($vid > 0) {
            if (isset($seenVisitor[$vid])) {
                continue;
            }
            $seenVisitor[$vid] = true;
        }
        $out[] = $row;
    }

    return $out;
}

function lc_traffic_rows_one_per_uid(array $rows): array
{
    $best = [];
    $order = [];
    foreach ($rows as $row) {
        if (!is_array($row)) {
            continue;
        }
        $uid = trim((string) ($row['visitor_uid'] ?? ''));
        $key = $uid !== '' ? $uid : ('id:' . (int) ($row['visitor_id'] ?? 0));
        if (!isset($best[$key])) {
            $best[$key] = $row;
            $order[] = $key;
            continue;
        }
        $prevChat = (int) ($best[$key]['conversation_id'] ?? 0) > 0;
        $thisChat = (int) ($row['conversation_id'] ?? 0) > 0;
        if ($thisChat && !$prevChat) {
            $best[$key] = $row;
        }
    }
    $out = [];
    foreach ($order as $key) {
        $out[] = $best[$key];
    }

    return $out;
}

function lc_insert_visitor_by_uid(string $visitorUid, string $sql, array $params): array
{
    lc_ensure_visitor_uid_schema();
    $visitorUid = trim($visitorUid);
    $db = lc_db();
    try {
        $db->prepare($sql)->execute($params);
        $id = (int) $db->lastInsertId();
        if ($id > 0) {
            return ['id' => $id, 'created' => true];
        }
    } catch (Throwable $e) {
        $message = $e->getMessage();
        $duplicate = str_contains($message, '1062') || stripos($message, 'Duplicate') !== false;
        if (!$duplicate) {
            throw $e;
        }
    }
    $stmt = $db->prepare('SELECT id FROM visitors WHERE visitor_uid = ? ORDER BY id ASC LIMIT 1');
    $stmt->execute([$visitorUid]);

    return ['id' => (int) ($stmt->fetchColumn() ?: 0), 'created' => false];
}

function lc_conversation_day_key(?string $startedAt): string
{
    $startedAt = trim((string) $startedAt);
    if ($startedAt !== '' && preg_match('/^(\d{4}-\d{2}-\d{2})/', $startedAt, $m)) {
        return $m[1];
    }

    return date('Y-m-d');
}

function lc_ensure_conversation_client_ip_schema(): void
{
    static $done = false;
    if ($done) {
        return;
    }
    $done = true;
    try {
        $pdo = lc_db();
        $has = $pdo->query("SHOW COLUMNS FROM conversations LIKE 'client_ip'")->fetch();
        if (!$has) {
            $pdo->exec("ALTER TABLE conversations ADD COLUMN client_ip VARCHAR(45) NULL DEFAULT NULL AFTER page_url");
        }
        // Do NOT backfill the whole table here — that locked/hung Chats inbox on every poll.
        // New chats set client_ip at create; older rows fall back to visitors.ip_address in SELECT.
    } catch (Throwable $e) {
    }
}

function lc_conversation_display_ip_sql(string $conversationAlias = 'c', string $visitorAlias = 'v'): string
{
    $c = $conversationAlias;
    $v = $visitorAlias;

    return "COALESCE(NULLIF(TRIM({$c}.client_ip), ''), {$v}.ip_address)";
}

function lc_set_conversation_client_ip(int $conversationId, string $ip): void
{
    if ($conversationId < 1 || !lc_ip_usable_for_identity($ip)) {
        return;
    }
    try {
        lc_ensure_conversation_client_ip_schema();
        lc_db()->prepare("
            UPDATE conversations
            SET client_ip = ?
            WHERE id = ?
              AND (
                  client_ip IS NULL
                  OR TRIM(client_ip) = ''
                  OR client_ip IN ('127.0.0.1', '::1', '0.0.0.0')
              )
        ")->execute([$ip, $conversationId]);
    } catch (Throwable $e) {
    }
}
