<?php
/** Split from pageviews.php part 2 */
function lc_presence_ts_ms_sql(string $column = 'presence_ts'): string
{
    return '(CASE'
        . ' WHEN COALESCE(' . $column . ', 0) >= 100000000000000 THEN COALESCE(' . $column . ', 0) DIV 1000'
        . ' WHEN COALESCE(' . $column . ', 0) >= 100000000000 THEN COALESCE(' . $column . ', 0)'
        . ' WHEN COALESCE(' . $column . ', 0) >= 1000000000 THEN COALESCE(' . $column . ', 0) * 1000'
        . ' ELSE COALESCE(' . $column . ', 0) END)';
}

function lc_normalize_presence_ts(int $ts): int
{
    if ($ts < 1) {
        return 0;
    }
    if ($ts >= 100000000000000) {
        return intdiv($ts, 1000);
    }
    if ($ts >= 100000000000) {
        return $ts;
    }
    if ($ts >= 1000000000) {
        return $ts * 1000;
    }
    return $ts;
}

function lc_mark_visitor_left_site(int $visitorId, int $signalTs = 0): bool
{
    if ($visitorId < 1) {
        return false;
    }
    lc_ensure_visitor_presence_schema();
    $signalTs = lc_normalize_presence_ts($signalTs);
    $norm = lc_presence_ts_ms_sql('presence_ts');
    try {
        if ($signalTs > 0) {
            $stmt = lc_db()->prepare('
                UPDATE visitors
                SET left_site_at = IF(
                        left_site_at IS NULL OR (last_seen IS NOT NULL AND last_seen > left_site_at),
                        UTC_TIMESTAMP(),
                        left_site_at
                    ),
                    widget_open = 0,
                    page_visible = 0,
                    presence_ts = ?
                WHERE id = ?
                  AND ' . $norm . ' <= ?
            ');
            $stmt->execute([$signalTs, $visitorId, $signalTs]);
            if ($stmt->rowCount() > 0) {
                return true;
            }
            $check = lc_db()->prepare('SELECT left_site_at, presence_ts FROM visitors WHERE id = ? LIMIT 1');
            $check->execute([$visitorId]);
            $row = $check->fetch(PDO::FETCH_ASSOC) ?: [];
            if (empty($row['left_site_at'])) {
                return false;
            }
            $stored = lc_normalize_presence_ts((int) ($row['presence_ts'] ?? 0));
            return $stored <= $signalTs;
        }
        lc_db()->prepare('
            UPDATE visitors
            SET left_site_at = IF(
                    left_site_at IS NULL OR (last_seen IS NOT NULL AND last_seen > left_site_at),
                    UTC_TIMESTAMP(),
                    left_site_at
                ),
                widget_open = 0,
                page_visible = 0
            WHERE id = ?
        ')->execute([$visitorId]);
        return true;
    } catch (Throwable $e) {
        return false;
    }
}

function lc_client_presence_ms(array $input): int
{
    $ts = (int) ($input['client_ts'] ?? $input['presence_ts'] ?? $input['ts'] ?? 0);
    return lc_normalize_presence_ts($ts);
}

function lc_presence_now_ms(): int
{
    return (int) floor(microtime(true) * 1000);
}

function lc_note_visitor_presence_ts(int $visitorId, int $clientTs): void
{
    $clientTs = lc_normalize_presence_ts($clientTs);
    if ($visitorId < 1 || $clientTs < 1) {
        return;
    }
    $norm = lc_presence_ts_ms_sql('presence_ts');
    try {
        lc_db()->prepare('UPDATE visitors SET presence_ts = ? WHERE id = ? AND ' . $norm . ' < ?')
            ->execute([$clientTs, $visitorId, $clientTs]);
    } catch (Throwable $e) {
    }
}

function lc_visitor_pulse_is_stale_after_leave(int $visitorId, int $clientTs): bool
{
    if ($visitorId < 1) {
        return false;
    }
    $clientTs = lc_normalize_presence_ts($clientTs);
    try {
        $stmt = lc_db()->prepare('SELECT left_site_at, last_seen, presence_ts FROM visitors WHERE id = ? LIMIT 1');
        $stmt->execute([$visitorId]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC) ?: [];
    } catch (Throwable $e) {
        return false;
    }
    if (empty($row['left_site_at'])) {
        return false;
    }
    $leftTs = lc_presence_timestamp((string) $row['left_site_at']);
    $seenTs = lc_presence_timestamp(isset($row['last_seen']) ? (string) $row['last_seen'] : null);
    if ($seenTs !== null && $leftTs !== null && $seenTs > $leftTs) {
        return false;
    }
    $stored = lc_normalize_presence_ts((int) ($row['presence_ts'] ?? 0));
    if ($clientTs > 0 && $stored > 0 && $clientTs <= $stored) {
        return true;
    }
    if ($clientTs < 1 && $leftTs !== null && (time() - $leftTs) >= 0 && (time() - $leftTs) < 12) {
        return true;
    }
    return false;
}

function lc_visitor_signal_is_older_than_presence(int $visitorId, int $signalTs): bool
{
    if ($visitorId < 1) {
        return false;
    }
    $signalTs = lc_normalize_presence_ts($signalTs);
    if ($signalTs < 1) {
        return false;
    }
    try {
        $stmt = lc_db()->prepare('SELECT presence_ts FROM visitors WHERE id = ? LIMIT 1');
        $stmt->execute([$visitorId]);
        $stored = lc_normalize_presence_ts((int) ($stmt->fetchColumn() ?: 0));
    } catch (Throwable $e) {
        return false;
    }
    return $stored > 0 && $signalTs <= $stored;
}
