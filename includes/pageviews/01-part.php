<?php
/** Split from pageviews.php part 1 */
function lc_page_views_table_exists(): bool
{
    try {
        lc_db()->query('SELECT 1 FROM visitor_page_views LIMIT 1');
        return true;
    } catch (Throwable $e) {
        return false;
    }
}

function lc_ensure_page_views_schema(): void
{
    if (lc_page_views_table_exists()) {
        lc_ensure_visitor_presence_schema();
        return;
    }
    lc_db()->exec(file_get_contents(__DIR__ . '/../install/upgrade_page_views.sql'));
    lc_ensure_visitor_presence_schema();
}

function lc_ensure_visitor_presence_schema(): void
{
    static $done = false;
    if ($done) {
        return;
    }
    $done = true;
    try {
        $cols = lc_db()->query('SHOW COLUMNS FROM visitors')->fetchAll(PDO::FETCH_COLUMN);
        if (!in_array('left_site_at', $cols, true)) {
            lc_db()->exec('ALTER TABLE visitors ADD COLUMN left_site_at DATETIME NULL DEFAULT NULL AFTER last_seen');
        }
        if (!in_array('widget_open', $cols, true)) {
            lc_db()->exec('ALTER TABLE visitors ADD COLUMN widget_open TINYINT(1) NOT NULL DEFAULT 0 AFTER left_site_at');
        }
        if (!in_array('page_visible', $cols, true)) {
            lc_db()->exec('ALTER TABLE visitors ADD COLUMN page_visible TINYINT(1) NOT NULL DEFAULT 1 AFTER widget_open');
        }
        if (!in_array('presence_ts', $cols, true)) {
            lc_db()->exec('ALTER TABLE visitors ADD COLUMN presence_ts BIGINT NOT NULL DEFAULT 0 AFTER page_visible');
        }
        if (!in_array('window_focused', $cols, true)) {
            lc_db()->exec('ALTER TABLE visitors ADD COLUMN window_focused TINYINT(1) NOT NULL DEFAULT 1 AFTER presence_ts');
        }
        if (!in_array('visit_started_at', $cols, true)) {
            lc_db()->exec('ALTER TABLE visitors ADD COLUMN visit_started_at DATETIME NULL DEFAULT NULL AFTER created_at');
        }
        if (!in_array('return_known', $cols, true)) {
            lc_db()->exec('ALTER TABLE visitors ADD COLUMN return_known TINYINT(1) NOT NULL DEFAULT 0');
        }
        $seenIdx = lc_db()->query("SHOW INDEX FROM visitors WHERE Key_name = 'idx_visitors_last_seen'")->fetch();
        if (!$seenIdx) {
            lc_db()->exec('ALTER TABLE visitors ADD INDEX idx_visitors_last_seen (last_seen)');
        }
    } catch (Throwable $e) {
    }
}

function lc_mark_visitor_return_known(int $visitorId): void
{
    if ($visitorId < 1) {
        return;
    }
    lc_ensure_visitor_presence_schema();
    try {
        lc_db()->prepare('UPDATE visitors SET return_known = 1 WHERE id = ? AND return_known = 0')
            ->execute([$visitorId]);
    } catch (Throwable $e) {
    }
}

function lc_traffic_visitor_is_returning(array $row): bool
{
    if (!empty($row['return_known'])) {
        return true;
    }
    $createdRaw = trim((string) ($row['visitor_created_at'] ?? ''));
    $startedRaw = trim((string) ($row['visit_started_at'] ?? ''));
    $createdTs = $createdRaw !== '' ? strtotime($createdRaw . ' UTC') : false;
    $startedTs = $startedRaw !== '' ? strtotime($startedRaw . ' UTC') : false;
    if ($createdTs !== false && $startedTs !== false && ($startedTs - $createdTs) >= 30) {
        return true;
    }

    return $createdTs !== false && (time() - $createdTs) > 180;
}

function lc_visitor_return_known(int $visitorId): bool
{
    if ($visitorId < 1) {
        return false;
    }
    lc_ensure_visitor_presence_schema();
    try {
        $stmt = lc_db()->prepare('SELECT return_known FROM visitors WHERE id = ? LIMIT 1');
        $stmt->execute([$visitorId]);
        return (int) $stmt->fetchColumn() === 1;
    } catch (Throwable $e) {
        return false;
    }
}

function lc_mark_visitor_visit_started(int $visitorId): void
{
    if ($visitorId < 1) {
        return;
    }
    lc_ensure_visitor_presence_schema();
    try {
        lc_db()->prepare('UPDATE visitors SET visit_started_at = UTC_TIMESTAMP() WHERE id = ?')
            ->execute([$visitorId]);
    } catch (Throwable $e) {
    }
}

function lc_traffic_current_visit_bursts(array $visitorIds): array
{
    $visitorIds = array_values(array_unique(array_filter(array_map('intval', $visitorIds))));
    if (!$visitorIds) {
        return [];
    }
    lc_ensure_page_views_schema();
    $marks = implode(',', array_fill(0, count($visitorIds), '?'));
    try {
        $stmt = lc_db()->prepare("
            SELECT visitor_id,
                   MIN(CASE WHEN visited_at >= DATE_SUB(UTC_TIMESTAMP(), INTERVAL 20 MINUTE) THEN visited_at END) AS burst,
                   MAX(CASE WHEN visited_at < DATE_SUB(UTC_TIMESTAMP(), INTERVAL 20 MINUTE) THEN visited_at END) AS older
            FROM visitor_page_views
            WHERE visitor_id IN ({$marks})
            GROUP BY visitor_id
        ");
        $stmt->execute($visitorIds);
    } catch (Throwable $e) {
        return [];
    }
    $out = [];
    foreach ($stmt->fetchAll() as $hit) {
        $id = (int) ($hit['visitor_id'] ?? 0);
        $burstRaw = trim((string) ($hit['burst'] ?? ''));
        if ($id < 1 || $burstRaw === '') {
            continue;
        }
        $burstTs = strtotime($burstRaw . ' UTC');
        if ($burstTs === false) {
            continue;
        }
        $olderRaw = trim((string) ($hit['older'] ?? ''));
        $olderTs = $olderRaw !== '' ? strtotime($olderRaw . ' UTC') : false;
        if ($olderTs !== false && ($burstTs - $olderTs) < 300) {
            continue;
        }
        $out[$id] = $burstTs;
    }

    return $out;
}

function lc_mark_visitor_on_site(int $visitorId): void
{
    if ($visitorId < 1) {
        return;
    }
    lc_ensure_visitor_presence_schema();
    try {
        // A reload sets Left and comes back within a few seconds. Keep the same
        // visit clock. Coming back after 5 minutes is a new visit.
        lc_db()->prepare('
            UPDATE visitors
            SET visit_started_at = IF(
                    left_site_at IS NOT NULL
                    AND left_site_at < DATE_SUB(UTC_TIMESTAMP(), INTERVAL 300 SECOND),
                    UTC_TIMESTAMP(),
                    visit_started_at
                ),
                left_site_at = NULL,
                last_seen = UTC_TIMESTAMP()
            WHERE id = ?
        ')->execute([$visitorId]);
    } catch (Throwable $e) {
    }
}
