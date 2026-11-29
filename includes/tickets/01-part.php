<?php
/** Split from tickets.php part 1 */
function lc_ticket_schema_ready(): bool
{
    static $ready = null;
    if ($ready !== null) {
        return $ready;
    }
    try {
        lc_db()->query('SELECT ticket_reference FROM conversations LIMIT 1');
        $ready = true;
    } catch (Throwable $e) {
        $ready = false;
    }
    return $ready;
}

function lc_ensure_ticket_schema(): void
{
    static $done = false;
    static $running = false;
    if ($done || $running) {
        return;
    }
    $running = true;

    $pdo = lc_db();
    try {
        $pdo->exec('ALTER TABLE conversations ADD COLUMN ticket_reference VARCHAR(24) NULL AFTER subject');
    } catch (Throwable $e) {
        try {
            $pdo->exec('ALTER TABLE conversations ADD COLUMN ticket_reference VARCHAR(24) NULL');
        } catch (Throwable $e2) {
            // column may already exist
        }
    }
    try {
        $pdo->exec('ALTER TABLE conversations ADD UNIQUE INDEX idx_ticket_reference (ticket_reference)');
    } catch (Throwable $e) {
        // index may already exist
    }

    if (lc_ticket_schema_ready()) {
        $stmt = $pdo->query("SELECT id, started_at FROM conversations WHERE ticket_reference IS NULL OR ticket_reference = '' ORDER BY id ASC");
        while ($row = $stmt->fetch()) {
            lc_persist_conversation_ticket((int) $row['id'], $row['started_at'] ?? null);
        }
    }

    $running = false;
    $done = true;
    lc_ensure_ticket_visitor_features_enabled();
}

function lc_ensure_ticket_visitor_features_enabled(): void
{
    static $ran = false;
    if ($ran) {
        return;
    }
    $ran = true;
    if (!function_exists('lc_get_setting') || !function_exists('lc_set_setting')) {
        return;
    }
    if (lc_get_setting('ticket_features_enabled_v1', '0') === '1') {
        return;
    }
    lc_set_setting('ticket_display_enabled', '1');
    lc_set_setting('ticket_resume_enabled', '1');
    lc_set_setting('ticket_features_enabled_v1', '1');
    if (function_exists('lc_ensure_accounts_schema')) {
        try {
            lc_ensure_accounts_schema();
            $ids = lc_db()->query('SELECT id FROM accounts')->fetchAll(PDO::FETCH_COLUMN);
            foreach ($ids as $aid) {
                if (function_exists('lc_set_account_setting')) {
                    lc_set_account_setting((int) $aid, 'ticket_display_enabled', '1');
                    lc_set_account_setting((int) $aid, 'ticket_resume_enabled', '1');
                }
            }
        } catch (Throwable $e) {
        }
    }
}

function lc_ticket_prefix(): string
{
    static $prefix = null;
    if ($prefix !== null) {
        return $prefix;
    }

    if (!function_exists('lc_setting')) {
        return 'LC';
    }

    $raw = strtoupper(preg_replace('/[^A-Z0-9]/', '', lc_setting('ticket_prefix', 'LC')));
    $prefix = $raw !== '' ? substr($raw, 0, 6) : 'LC';

    return $prefix;
}

function lc_build_ticket_reference(int $id, ?string $startedAt = null): string
{
    if ($id < 1) {
        return '';
    }

    if ($startedAt === null || $startedAt === '') {
        $stmt = lc_db()->prepare('SELECT started_at FROM conversations WHERE id = ? LIMIT 1');
        $stmt->execute([$id]);
        $startedAt = $stmt->fetchColumn() ?: 'now';
    }

    try {
        $dt = new DateTimeImmutable((string) $startedAt, new DateTimeZone('UTC'));
    } catch (Throwable $e) {
        $dt = new DateTimeImmutable('now', new DateTimeZone('UTC'));
    }

    return lc_ticket_prefix() . '-' . $dt->format('Ymd') . '-' . str_pad((string) $id, 6, '0', STR_PAD_LEFT);
}

function lc_persist_conversation_ticket(int $conversationId, ?string $startedAt = null): string
{
    if ($conversationId < 1) {
        return '';
    }

    $stmt = lc_db()->prepare('SELECT ticket_reference, started_at FROM conversations WHERE id = ? LIMIT 1');
    $stmt->execute([$conversationId]);
    $row = $stmt->fetch();
    if (!$row) {
        return '';
    }

    if (!empty($row['ticket_reference'])) {
        return (string) $row['ticket_reference'];
    }

    $reference = lc_build_ticket_reference($conversationId, $startedAt ?: ($row['started_at'] ?? null));
    $upd = lc_db()->prepare('UPDATE conversations SET ticket_reference = ? WHERE id = ? AND (ticket_reference IS NULL OR ticket_reference = \'\')');
    $upd->execute([$reference, $conversationId]);

    return $reference;
}

function lc_assign_conversation_ticket(int $conversationId, ?string $startedAt = null): string
{
    if ($conversationId < 1) {
        return '';
    }

    lc_ensure_ticket_schema();

    return lc_persist_conversation_ticket($conversationId, $startedAt);
}

function lc_conversation_reference(int $id, ?string $startedAt = null): string
{
    if ($id < 1) {
        return '';
    }

    lc_ensure_ticket_schema();

    $stmt = lc_db()->prepare('SELECT ticket_reference FROM conversations WHERE id = ? LIMIT 1');
    $stmt->execute([$id]);
    $stored = $stmt->fetchColumn();
    if (is_string($stored) && $stored !== '') {
        return $stored;
    }

    return lc_persist_conversation_ticket($id, $startedAt);
}
