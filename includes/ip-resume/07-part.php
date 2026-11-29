<?php
/** Split from ip-resume.php part 7 */
function lc_split_conversations_by_ip_day(): array
{
    $db = lc_db();
    $split = 0;
    $daysCreated = 0;
    $moved = 0;

    // Ticket schema may run ALTER (implicit commit) — do it once before any splits.
    if (function_exists('lc_ensure_ticket_schema')) {
        try {
            lc_ensure_ticket_schema();
        } catch (Throwable $e) {
        }
    }

    $candidates = $db->query("
        SELECT c.id
        FROM conversations c
        JOIN messages m ON m.conversation_id = c.id
        GROUP BY c.id
        HAVING COUNT(DISTINCT DATE(m.created_at)) > 1
        ORDER BY c.id ASC
    ")->fetchAll(PDO::FETCH_COLUMN);

    foreach ($candidates as $rawId) {
        $convId = (int) $rawId;
        if ($convId < 1) {
            continue;
        }

        $lock = $db->prepare('SELECT * FROM conversations WHERE id = ?');
        $lock->execute([$convId]);
        $conv = $lock->fetch();
        if (!$conv) {
            continue;
        }

        $dayStmt = $db->prepare("
            SELECT DATE(created_at) AS day,
                   MIN(created_at) AS first_at,
                   MAX(created_at) AS last_at,
                   COUNT(*) AS msg_count
            FROM messages
            WHERE conversation_id = ?
            GROUP BY DATE(created_at)
            ORDER BY day ASC
        ");
        $dayStmt->execute([$convId]);
        $days = $dayStmt->fetchAll();
        if (count($days) < 2) {
            continue;
        }

        $origStatus = (string) ($conv['status'] ?? 'closed');
        $keepDay = (string) ($days[0]['day'] ?? '');
        $latestDay = (string) ($days[count($days) - 1]['day'] ?? '');
        $didSplit = false;

        foreach ($days as $idx => $dayRow) {
            $day = (string) ($dayRow['day'] ?? '');
            if ($day === '' || $day === $keepDay) {
                continue;
            }

            $firstAt = (string) ($dayRow['first_at'] ?? $day . ' 00:00:00');
            $lastAt = (string) ($dayRow['last_at'] ?? $firstAt);
            $isLatest = ($day === $latestDay);
            $newStatus = $isLatest ? $origStatus : 'closed';
            $closedAt = ($newStatus === 'closed')
                ? ($isLatest ? ($conv['closed_at'] ?? $lastAt) : $lastAt)
                : null;
            $agentId = $isLatest ? ($conv['agent_id'] ?? null) : null;
            $acceptedAt = ($newStatus === 'active' && $isLatest)
                ? ($conv['accepted_at'] ?? $firstAt)
                : null;

            $ins = $db->prepare("
                INSERT INTO conversations (
                    visitor_id, brand_id, agent_id, status, subject, page_url,
                    started_at, accepted_at, closed_at, last_message_at,
                    is_returning, prior_chat_count
                ) VALUES (
                    ?, ?, ?, ?, ?, ?,
                    ?, ?, ?, ?,
                    ?, ?
                )
            ");
            $ins->execute([
                (int) $conv['visitor_id'],
                $conv['brand_id'] !== null ? (int) $conv['brand_id'] : null,
                $agentId !== null && $agentId !== '' ? (int) $agentId : null,
                $newStatus,
                $conv['subject'] ?? null,
                $conv['page_url'] ?? null,
                $firstAt,
                $acceptedAt,
                $closedAt,
                $lastAt,
                1,
                max(1, (int) ($conv['prior_chat_count'] ?? 0) + $idx),
            ]);
            $newId = (int) $db->lastInsertId();
            if ($newId < 1) {
                throw new RuntimeException('Failed to create day-split conversation');
            }

            if (function_exists('lc_assign_conversation_ticket')) {
                try {
                    lc_assign_conversation_ticket($newId, $firstAt);
                } catch (Throwable $ticketErr) {
                }
            }

            $upd = $db->prepare('UPDATE messages SET conversation_id = ? WHERE conversation_id = ? AND DATE(created_at) = ?');
            $upd->execute([$newId, $convId, $day]);
            $moved += (int) $upd->rowCount();
            $daysCreated++;
            $didSplit = true;

            // Stamp note on that calendar day so a re-run does not see a new "today" day
            try {
                $db->prepare('
                    INSERT INTO messages (conversation_id, sender_type, message, created_at)
                    VALUES (?, ?, ?, ?)
                ')->execute([
                    $newId,
                    'system',
                    'Split from earlier chat #' . $convId . ' for date ' . $day . ' (same visitor IP).',
                    $lastAt,
                ]);
            } catch (Throwable $noteErr) {
            }
        }

        if ($didSplit) {
            $keepMeta = $db->prepare("
                SELECT MIN(created_at) AS first_at, MAX(created_at) AS last_at
                FROM messages WHERE conversation_id = ?
            ");
            $keepMeta->execute([$convId]);
            $meta = $keepMeta->fetch() ?: [];
            $keepFirst = (string) ($meta['first_at'] ?? $conv['started_at']);
            $keepLast = (string) ($meta['last_at'] ?? $keepFirst);

            $db->prepare("
                UPDATE conversations
                SET status = 'closed',
                    agent_id = NULL,
                    accepted_at = NULL,
                    closed_at = COALESCE(closed_at, ?),
                    started_at = ?,
                    last_message_at = ?,
                    is_returning = GREATEST(COALESCE(is_returning, 0), 1)
                WHERE id = ?
            ")->execute([$keepLast, $keepFirst, $keepLast, $convId]);

            $split++;
        }
    }

    return [
        'conversations_split' => $split,
        'days_created' => $daysCreated,
        'messages_moved' => $moved,
    ];
}

function lc_ensure_returning_visitor_schema(): void
{
    static $done = false;
    if ($done) {
        return;
    }
    $done = true;
    $pdo = lc_db();
    try {
        $pdo->query('SELECT is_returning, prior_chat_count FROM conversations LIMIT 1');
    } catch (Throwable $e) {
        try {
            $pdo->exec('ALTER TABLE conversations ADD COLUMN is_returning TINYINT(1) NOT NULL DEFAULT 0');
        } catch (Throwable $e2) {
        }
        try {
            $pdo->exec('ALTER TABLE conversations ADD COLUMN prior_chat_count INT NOT NULL DEFAULT 0');
        } catch (Throwable $e2) {
        }
    }
}
