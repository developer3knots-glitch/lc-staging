<?php
/** Split from pageviews.php part 3 */
function lc_set_visitor_engagement_flags(int $visitorId, ?bool $widgetOpen = null, ?bool $pageVisible = null, int $presenceTs = 0, ?bool $windowFocused = null, bool $bumpLastSeen = true): bool
{
    if ($visitorId < 1 || ($widgetOpen === null && $pageVisible === null && $windowFocused === null)) {
        return false;
    }
    lc_ensure_visitor_presence_schema();
    $presenceTs = lc_normalize_presence_ts($presenceTs);
    $sets = [];
    $params = [];
    if ($widgetOpen !== null) {
        $sets[] = 'widget_open = ?';
        $params[] = $widgetOpen ? 1 : 0;
    }
    if ($pageVisible !== null) {
        $sets[] = 'page_visible = ?';
        $params[] = $pageVisible ? 1 : 0;
    }
    if ($windowFocused !== null) {
        $sets[] = 'window_focused = ?';
        $params[] = $windowFocused ? 1 : 0;
    }
    if ($bumpLastSeen) {
        $sets[] = 'last_seen = UTC_TIMESTAMP()';
    }
    if ($presenceTs > 0) {
        $sets[] = 'presence_ts = ?';
        $params[] = $presenceTs;
    }
    if (!$sets) {
        return false;
    }
    $params[] = $visitorId;
    $sql = 'UPDATE visitors SET ' . implode(', ', $sets) . ' WHERE id = ?';
    if ($presenceTs > 0) {
        $sql .= ' AND ' . lc_presence_ts_ms_sql('presence_ts') . ' <= ?';
        $params[] = $presenceTs;
    }
    try {
        $stmt = lc_db()->prepare($sql);
        $stmt->execute($params);
        return $stmt->rowCount() > 0;
    } catch (Throwable $e) {
        return false;
    }
}

function lc_open_conversation_ids_for_visitor(int $visitorId, ?int $brandId = null): array
{
    $rows = lc_open_conversations_for_visitor($visitorId, $brandId);
    return array_values(array_map(static function (array $row): int {
        return (int) ($row['id'] ?? 0);
    }, $rows));
}

function lc_open_conversations_for_visitor(int $visitorId, ?int $brandId = null): array
{
    if ($visitorId < 1) {
        return [];
    }
    try {
        $sql = "SELECT id, agent_id, brand_id FROM conversations WHERE visitor_id = ? AND status IN ('waiting','active')";
        $params = [$visitorId];
        if ($brandId !== null && $brandId > 0) {
            $sql .= ' AND brand_id = ?';
            $params[] = $brandId;
        }
        $sql .= ' ORDER BY id DESC LIMIT 8';
        $stmt = lc_db()->prepare($sql);
        $stmt->execute($params);
        $out = [];
        foreach ($stmt->fetchAll(PDO::FETCH_ASSOC) ?: [] as $row) {
            $id = (int) ($row['id'] ?? 0);
            if ($id < 1) {
                continue;
            }
            $out[] = [
                'id' => $id,
                'agent_id' => (int) ($row['agent_id'] ?? 0),
                'brand_id' => (int) ($row['brand_id'] ?? 0),
            ];
        }
        return $out;
    } catch (Throwable $e) {
        return [];
    }
}

function lc_presence_timestamp(?string $value): ?int
{
    if ($value === null || trim($value) === '') {
        return null;
    }
    if (function_exists('lc_to_iso8601')) {
        $iso = lc_to_iso8601($value);
        if ($iso !== null) {
            try {
                return (new DateTimeImmutable($iso))->getTimestamp();
            } catch (Throwable $e) {
            }
        }
    }
    $ts = strtotime($value . (preg_match('/[zZ]|[+-]\d{2}:?\d{2}$/', $value) ? '' : ' UTC'));
    return $ts !== false ? $ts : null;
}

function lc_visitor_engagement_status(?array $row, int $staleSec = 90): array
{
    $row = $row ?: [];
    $staleSec = max(30, min(300, $staleSec));
    $leftRaw = $row['visitor_left_site_at'] ?? $row['left_site_at'] ?? null;
    $lastRaw = $row['visitor_last_seen'] ?? $row['last_seen'] ?? null;
    $widgetOpen = (int) ($row['visitor_widget_open'] ?? $row['widget_open'] ?? 0) === 1;
    $pageVisible = array_key_exists('visitor_page_visible', $row) || array_key_exists('page_visible', $row)
        ? ((int) ($row['visitor_page_visible'] ?? $row['page_visible'] ?? 1) === 1)
        : true;
    $windowFocused = array_key_exists('visitor_window_focused', $row) || array_key_exists('window_focused', $row)
        ? ((int) ($row['visitor_window_focused'] ?? $row['window_focused'] ?? 1) === 1)
        : true;
    $leftSite = $leftRaw !== null && trim((string) $leftRaw) !== '';
    $seenTs = lc_presence_timestamp($lastRaw !== null ? (string) $lastRaw : null);
    if ($leftSite) {
        $leftTs = lc_presence_timestamp(trim((string) $leftRaw));
        if ($seenTs !== null && $leftTs !== null && $seenTs > $leftTs) {
            $leftSite = false;
        }
    }
    $presenceTs = lc_normalize_presence_ts((int) ($row['visitor_presence_ts'] ?? $row['presence_ts'] ?? 0));

    $base = [
        'widget_open' => $widgetOpen,
        'page_visible' => $pageVisible,
        'window_focused' => $windowFocused,
        'left_site' => $leftSite,
        'presence_ts' => $presenceTs,
        'last_seen' => $lastRaw !== null && trim((string) $lastRaw) !== ''
            ? (function_exists('lc_to_iso8601') ? (lc_to_iso8601((string) $lastRaw) ?: (string) $lastRaw) : (string) $lastRaw)
            : null,
    ];

    if ($leftSite) {
        return array_merge($base, ['status' => 'left', 'label' => 'Left website']);
    }

    // Only 4 statuses: active | minimized | away(tab) | left.
    // No "window" / "disconnected" — WS live frames own freshness.
    // Tab hide wins over Minimized: launcher-only + background tab → Tab.
    if (!$pageVisible) {
        return array_merge($base, ['status' => 'away', 'label' => 'Tab']);
    }
    if (!$widgetOpen) {
        return array_merge($base, ['status' => 'minimized', 'label' => 'Chat minimized']);
    }
    return array_merge($base, ['status' => 'active', 'label' => 'Active']);
}

function lc_presence_chat_line(string $status, string $prevStatus): string
{
    $status = strtolower(trim($status));
    $prevStatus = strtolower(trim($prevStatus));
    if ($status === '' || $status === $prevStatus) {
        return '';
    }
    if ($prevStatus === '' && $status === 'active') {
        return '';
    }
    if ($status !== 'minimized') {
        return '';
    }
    return 'Visitor minimized the chat (still on website)';
}

function lc_presence_log_is_repeat(int $conversationId, string $line): bool
{
    if ($conversationId < 1 || $line === '') {
        return true;
    }
    try {
        $dup = lc_db()->prepare('
            SELECT id FROM messages
            WHERE conversation_id = ?
              AND sender_type = \'system\'
              AND message = ?
              AND created_at >= DATE_SUB(NOW(), INTERVAL 2 SECOND)
            ORDER BY id DESC
            LIMIT 1
        ');
        $dup->execute([$conversationId, $line]);
        return (bool) $dup->fetchColumn();
    } catch (Throwable $e) {
        return false;
    }
}
