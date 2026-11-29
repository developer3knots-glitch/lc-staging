<?php
/** Split from pageviews.php part 4 */
function lc_apply_visitor_presence_input(int $visitorId, array $input, int $brandId = 0, bool $forcePublish = false, bool $bumpLastSeen = true): ?array
{
    if ($visitorId < 1) {
        return null;
    }
    lc_ensure_visitor_presence_schema();

    $parseFlag = static function ($raw): ?bool {
        if ($raw === null) {
            return null;
        }
        if (is_bool($raw)) {
            return $raw;
        }
        if (is_int($raw) || is_float($raw)) {
            return ((int) $raw) === 1;
        }
        $s = strtolower(trim((string) $raw));
        if ($s === '' || $s === 'null') {
            return null;
        }
        if (in_array($s, ['1', 'true', 'yes', 'on'], true)) {
            return true;
        }
        if (in_array($s, ['0', 'false', 'no', 'off'], true)) {
            return false;
        }
        return filter_var($raw, FILTER_VALIDATE_BOOLEAN, FILTER_NULL_ON_FAILURE);
    };

    $widgetOpen = null;
    if (array_key_exists('chat_open', $input)) {
        $widgetOpen = $parseFlag($input['chat_open']);
    } elseif (array_key_exists('widget_open', $input)) {
        $widgetOpen = $parseFlag($input['widget_open']);
    }
    $pageVisible = array_key_exists('page_visible', $input)
        ? $parseFlag($input['page_visible'])
        : null;
    $windowFocused = array_key_exists('window_focused', $input)
        ? $parseFlag($input['window_focused'])
        : null;

    $presenceTs = 0;
    if (isset($input['presence_ts'])) {
        $presenceTs = (int) $input['presence_ts'];
    } elseif (isset($input['client_ts'])) {
        $presenceTs = (int) $input['client_ts'];
    } elseif (isset($input['ts'])) {
        $presenceTs = (int) $input['ts'];
    }
    $presenceTs = lc_normalize_presence_ts($presenceTs);

    $prevRow = [];
    try {
        $stmt = lc_db()->prepare('SELECT left_site_at, last_seen, widget_open, page_visible, window_focused, presence_ts FROM visitors WHERE id = ? LIMIT 1');
        $stmt->execute([$visitorId]);
        $prevRow = $stmt->fetch(PDO::FETCH_ASSOC) ?: [];
    } catch (Throwable $e) {
        $prevRow = [];
    }
    $prevStatus = (string) (lc_visitor_engagement_status($prevRow)['status'] ?? '');
    $prevTs = lc_normalize_presence_ts((int) ($prevRow['presence_ts'] ?? 0));

    // Stale HTTP (e.g. slow minimize finishing after open) — ignore completely.
    // An older Left must not replace a live presence that is already back.
    if ($presenceTs > 0 && $prevTs > 0 && $presenceTs < $prevTs) {
        $stale = lc_visitor_engagement_status($prevRow);
        $stale['presence_ts'] = $prevTs;
        $stale['ignored_stale'] = true;
        return $stale;
    }

    $applied = false;
    if ($widgetOpen !== null || $pageVisible !== null || $windowFocused !== null) {
        $applied = lc_set_visitor_engagement_flags($visitorId, $widgetOpen, $pageVisible, $presenceTs, $windowFocused, $bumpLastSeen);
        if (!$applied && $presenceTs > 0) {
            // Lost race to a newer pulse
            try {
                $stmt = lc_db()->prepare('SELECT left_site_at, last_seen, widget_open, page_visible, window_focused, presence_ts FROM visitors WHERE id = ? LIMIT 1');
                $stmt->execute([$visitorId]);
                $prevRow = $stmt->fetch(PDO::FETCH_ASSOC) ?: $prevRow;
            } catch (Throwable $e) {
            }
            $presence = lc_visitor_engagement_status($prevRow);
            $presence['presence_ts'] = lc_normalize_presence_ts((int) ($prevRow['presence_ts'] ?? $prevTs));
            $presence['ignored_stale'] = true;
            return $presence;
        }
        if ($widgetOpen !== null) {
            $prevRow['widget_open'] = $widgetOpen ? 1 : 0;
        }
        if ($pageVisible !== null) {
            $prevRow['page_visible'] = $pageVisible ? 1 : 0;
        }
        if ($windowFocused !== null) {
            $prevRow['window_focused'] = $windowFocused ? 1 : 0;
        }
        if ($bumpLastSeen) {
            $prevRow['last_seen'] = gmdate('Y-m-d H:i:s');
        }
        if ($presenceTs > 0) {
            $prevRow['presence_ts'] = $presenceTs;
        }
    }

    $presence = lc_visitor_engagement_status($prevRow);
    $presence['presence_ts'] = $presenceTs > 0 ? $presenceTs : lc_normalize_presence_ts((int) ($prevRow['presence_ts'] ?? 0));
    $changed = $forcePublish || $prevStatus === '' || $prevStatus !== (string) ($presence['status'] ?? '');
    // Never re-broadcast stale/duplicate HTTP — live path is visitor WS client_event
    if ($changed && $applied) {
        lc_realtime_publish_visitor_presence($visitorId, $presence, $brandId > 0 ? $brandId : null);
    }
    return $presence;
}

function lc_realtime_publish_visitor_presence(int $visitorId, array $presence, ?int $brandId = null): void
{
    if ($visitorId < 1 || !function_exists('lc_realtime_publish_channels')) {
        return;
    }
    if (!function_exists('lc_realtime_mode') || lc_realtime_mode() !== 'ws') {
        return;
    }
    $convs = lc_open_conversations_for_visitor($visitorId, $brandId);
    if (!$convs) {
        try {
            $sql = "SELECT id, agent_id, brand_id FROM conversations WHERE visitor_id = ? AND status = 'closed'";
            $params = [$visitorId];
            if ($brandId !== null && $brandId > 0) {
                $sql .= ' AND brand_id = ?';
                $params[] = $brandId;
            }
            $sql .= ' ORDER BY id DESC LIMIT 1';
            $stmt = lc_db()->prepare($sql);
            $stmt->execute($params);
            $closed = $stmt->fetch(PDO::FETCH_ASSOC);
            if ($closed && (int) ($closed['id'] ?? 0) > 0) {
                $convs = [[
                    'id' => (int) $closed['id'],
                    'agent_id' => (int) ($closed['agent_id'] ?? 0),
                    'brand_id' => (int) ($closed['brand_id'] ?? 0),
                ]];
            }
        } catch (Throwable $e) {
            $convs = [];
        }
    }
    foreach ($convs as $conv) {
        $conversationId = (int) ($conv['id'] ?? 0);
        if ($conversationId < 1) {
            continue;
        }
        $agentId = (int) ($conv['agent_id'] ?? 0);
        $brandForStaff = (int) ($conv['brand_id'] ?? 0);
        if (function_exists('lc_realtime_staff_channels')) {
            $channels = lc_realtime_staff_channels($conversationId, [
                'agent_id' => $agentId,
                'brand_id' => $brandForStaff,
            ]);
        } else {
            $channels = [
                lc_realtime_channel_conversation($conversationId),
                lc_realtime_channel_staff_conversation($conversationId),
            ];
            if ($agentId > 0) {
                $channels[] = lc_realtime_channel_agent($agentId);
            }
        }
        $presenceFanout = [
            'conversation_id' => $conversationId,
            'visitor_presence' => $presence,
        ];
        // nowait: minimize/maximize must not wait on confirmed curl
        if (function_exists('lc_realtime_publish_channels_nowait')) {
            lc_realtime_publish_channels_nowait($channels, 'visitor.presence', $presenceFanout);
        } else {
            lc_realtime_publish_channels($channels, 'visitor.presence', $presenceFanout, 80);
        }
    }
}
