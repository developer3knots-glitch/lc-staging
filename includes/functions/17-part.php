<?php
/** Split from functions.php part 17 */
function lc_record_agent_supervising(int $conversationId, int $agentId): void
{
    if ($conversationId < 1 || $agentId < 1) {
        return;
    }
    lc_ensure_supervisors_schema();
    try {
        $stmt = lc_db()->prepare('
            INSERT INTO conversation_supervisors (conversation_id, agent_id, created_at, updated_at, dismissed_at)
            VALUES (?, ?, UTC_TIMESTAMP(), UTC_TIMESTAMP(), NULL)
            ON DUPLICATE KEY UPDATE updated_at = UTC_TIMESTAMP(), dismissed_at = NULL
        ');
        $stmt->execute([$conversationId, $agentId]);
    } catch (Throwable $e) {
    }
}

function lc_stop_agent_supervising(int $conversationId, int $agentId): void
{
    if ($conversationId < 1 || $agentId < 1) {
        return;
    }
    lc_ensure_supervisors_schema();
    try {
        $stmt = lc_db()->prepare('
            INSERT INTO conversation_supervisors (conversation_id, agent_id, created_at, updated_at, dismissed_at)
            VALUES (?, ?, UTC_TIMESTAMP(), UTC_TIMESTAMP(), UTC_TIMESTAMP())
            ON DUPLICATE KEY UPDATE dismissed_at = UTC_TIMESTAMP(), updated_at = UTC_TIMESTAMP()
        ');
        $stmt->execute([$conversationId, $agentId]);
    } catch (Throwable $e) {
    }
}

function lc_conversation_active_supervisor_ids(int $conversationId): array
{
    if ($conversationId < 1) {
        return [];
    }
    if (function_exists('lc_ensure_supervisors_schema')) {
        lc_ensure_supervisors_schema();
    }
    try {
        $stmt = lc_db()->prepare('
            SELECT agent_id
            FROM conversation_supervisors
            WHERE conversation_id = ?
              AND dismissed_at IS NULL
        ');
        $stmt->execute([$conversationId]);
        $ids = [];
        while ($row = $stmt->fetch(PDO::FETCH_ASSOC)) {
            $id = (int) ($row['agent_id'] ?? 0);
            if ($id > 0) {
                $ids[] = $id;
            }
        }
        return array_values(array_unique($ids));
    } catch (Throwable $e) {
        return [];
    }
}

function lc_ensure_canned_shortcut_schema(): void
{
    static $done = false;
    if ($done) {
        return;
    }
    $done = true;
    $db = lc_db();
    try {
        $db->exec("ALTER TABLE canned_replies ADD COLUMN visibility VARCHAR(12) NOT NULL DEFAULT 'shared' AFTER message");
    } catch (Throwable $e) {
    }
    try {
        $db->exec('ALTER TABLE canned_replies ADD COLUMN shortcuts TEXT NULL AFTER visibility');
    } catch (Throwable $e) {
    }
}

function lc_canned_shortcut_list(array $row): array
{
    $list = [];
    $raw = $row['shortcuts'] ?? '';
    if (is_string($raw) && $raw !== '') {
        $decoded = json_decode($raw, true);
        if (is_array($decoded)) {
            foreach ($decoded as $item) {
                $shortcut = trim(ltrim((string) $item, "#'\" \t"));
                if ($shortcut !== '') {
                    $list[] = $shortcut;
                }
            }
        }
    }
    if (!$list) {
        $title = trim(ltrim((string) ($row['title'] ?? ''), '#'));
        if ($title !== '') {
            $list[] = $title;
        }
    }
    $seen = [];
    $out = [];
    foreach ($list as $shortcut) {
        $key = function_exists('mb_strtolower') ? mb_strtolower($shortcut) : strtolower($shortcut);
        if (isset($seen[$key])) {
            continue;
        }
        $seen[$key] = true;
        $out[] = $shortcut;
    }

    return $out;
}
