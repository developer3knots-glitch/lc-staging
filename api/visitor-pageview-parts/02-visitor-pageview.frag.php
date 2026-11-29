    // Tab/window closed — mark Left website and push Traffic over WebSocket.
    if ($event === 'unload' || $event === 'site_leave') {
        $leaveTs = function_exists('lc_client_presence_ms') ? lc_client_presence_ms($input) : 0;
        if ($leaveTs > 0 && function_exists('lc_visitor_signal_is_older_than_presence')
            && lc_visitor_signal_is_older_than_presence($visitorId, $leaveTs)) {
            lc_json([
                'success' => true,
                'event' => 'unload',
                'visitor_uid' => $visitorUid,
                'visitor_uid_rotated' => $visitorUidRotated,
                'ignored_stale' => true,
            ]);
        }
        lc_update_last_page_view_duration($visitorId, $brandId, $pageUrl, $durationSeconds);
        $storeIp = $ip;
        if (function_exists('lc_valid_public_ipv4') && !lc_valid_public_ipv4($storeIp) && function_exists('lc_visitor_stored_ipv4')) {
            $keep = lc_visitor_stored_ipv4($visitorId);
            if ($keep) {
                $storeIp = $keep;
            }
        }
        if (function_exists('lc_record_visitor_ip')) {
            lc_record_visitor_ip($visitorId, $storeIp);
            $db->prepare('
                UPDATE visitors
                SET user_agent = ?,
                    page_url = COALESCE(?, page_url)
                WHERE id = ?
            ')->execute([$userAgent ?: null, mb_substr($pageUrl, 0, 500), $visitorId]);
        } else {
            $db->prepare('
                UPDATE visitors
                SET ip_address = COALESCE(NULLIF(TRIM(ip_address), ""), ?),
                    user_agent = ?,
                    page_url = COALESCE(?, page_url)
                WHERE id = ?
            ')->execute([$storeIp, $userAgent ?: null, mb_substr($pageUrl, 0, 500), $visitorId]);
        }
        $markedLeft = lc_mark_visitor_left_site($visitorId, $leaveTs);
        if (!$markedLeft) {
            lc_json([
                'success' => true,
                'event' => 'unload',
                'visitor_uid' => $visitorUid,
                'visitor_uid_rotated' => $visitorUidRotated,
                'ignored_stale' => true,
            ]);
        }
        if (function_exists('lc_note_visitor_presence_ts')) {
            lc_note_visitor_presence_ts($visitorId, $leaveTs);
        }
        $leftName = 'Visitor';
        try {
            $nameStmt = $db->prepare('SELECT name FROM visitors WHERE id = ? LIMIT 1');
            $nameStmt->execute([$visitorId]);
            $leftName = trim((string) ($nameStmt->fetchColumn() ?: ''));
            if ($leftName === '') {
                $leftName = 'Visitor';
            }
        } catch (Throwable $e) {
            $leftName = 'Visitor';
        }
        $presence = null;
        if (function_exists('lc_apply_visitor_presence_input')) {
            $presence = lc_apply_visitor_presence_input($visitorId, [
                'chat_open' => 0,
                'page_visible' => 0,
                'presence_ts' => $leaveTs,
            ], $brandId, true, false);
        } elseif (function_exists('lc_realtime_publish_visitor_presence') && function_exists('lc_visitor_engagement_status')) {
            $presence = lc_visitor_engagement_status([
                'left_site_at' => date('Y-m-d H:i:s'),
                'widget_open' => 0,
                'page_visible' => 0,
                'last_seen' => date('Y-m-d H:i:s'),
            ]);
            lc_realtime_publish_visitor_presence($visitorId, $presence, $brandId);
        }
        if (is_array($presence) && !empty($presence['ignored_stale'])) {
            $staleLeft = !empty($presence['left_site']) || (($presence['status'] ?? '') === 'left');
            if (!$staleLeft) {
                lc_json([
                    'success' => true,
                    'event' => 'unload',
                    'visitor_uid' => $visitorUid,
                    'visitor_uid_rotated' => $visitorUidRotated,
                    'ignored_stale' => true,
                    'visitor_presence' => $presence,
                ]);
            }
        }
        if (function_exists('lc_realtime_publish_traffic')) {
            lc_realtime_publish_traffic($brandId, 'left', [
                'visitor_id' => $visitorId,
                'visitor_uid' => $visitorUid,
                'notify' => true,
                'name' => $leftName,
            ]);
        }
        lc_json([
            'success' => true,
            'event' => 'unload',
            'visitor_uid' => $visitorUid,
            'visitor_uid_rotated' => $visitorUidRotated,
            'visitor_presence' => $presence,
        ]);
    }

    // view / ping — presence heartbeat
    $wasLeft = false;
    $prevLastSeen = null;
    $visitorName = '';
    $visitorEmail = '';
    try {
        $leftStmt = $db->prepare('SELECT left_site_at, last_seen, name, email, ip_address FROM visitors WHERE id = ? LIMIT 1');
        $leftStmt->execute([$visitorId]);
        $leftRow = $leftStmt->fetch() ?: [];
        $wasLeft = !empty($leftRow['left_site_at']);
        $prevLastSeen = $leftRow['last_seen'] ?? null;
        $visitorName = trim((string) ($leftRow['name'] ?? ''));
        $visitorEmail = trim((string) ($leftRow['email'] ?? ''));
    } catch (Throwable $e) {
    }
    $clientTs = function_exists('lc_client_presence_ms') ? lc_client_presence_ms($input) : 0;
    if (function_exists('lc_visitor_pulse_is_stale_after_leave')
        && lc_visitor_pulse_is_stale_after_leave($visitorId, $clientTs)) {
        lc_json([
            'success' => true,
            'event' => $event === 'ping' ? 'ping' : 'view',
            'visitor_uid' => $visitorUid,
            'visitor_uid_rotated' => $visitorUidRotated,
            'ignored_stale' => true,
        ]);
    }
    $needPageView = $event !== 'ping' || $isNewVisitor || !empty($visitorUidRotated) || $wasLeft;
    if (!$needPageView && $event === 'ping') {
        try {
            $hasPage = $db->prepare('SELECT id FROM visitor_page_views WHERE visitor_id = ? AND brand_id = ? LIMIT 1');
            $hasPage->execute([$visitorId, $brandId]);
            $needPageView = !$hasPage->fetch();
        } catch (Throwable $e) {
            $needPageView = true;
        }
    }
    if ($needPageView) {
        lc_record_visitor_page_view($visitorId, $brandId, $pageUrl, $pageTitle, $referrer);
    } elseif ($event === 'ping' && $durationSeconds > 0 && $pageUrl !== '') {
        lc_update_last_page_view_duration($visitorId, $brandId, $pageUrl, $durationSeconds);
    }
    lc_update_visitor_geo($visitorId, $ip, $userAgent, $pageUrl);
    if (!$isNewVisitor && $prevLastSeen) {
        $prevTs = strtotime((string) $prevLastSeen . ' UTC');
        // Quiet for 5 minutes, then a new hit: this is a new visit, not the old clock.
        if ($prevTs !== false && (time() - $prevTs) >= 300 && function_exists('lc_mark_visitor_visit_started')) {
            lc_mark_visitor_visit_started($visitorId);
        }
    }
    lc_mark_visitor_on_site($visitorId);
    if ($clientTs > 0 && function_exists('lc_note_visitor_presence_ts')) {
        lc_note_visitor_presence_ts($visitorId, $clientTs);
    }
    $presence = null;
    if (function_exists('lc_apply_visitor_presence_input')) {
        // Force publish when returning from Left so agents see Active/Minimized again.
        $presence = lc_apply_visitor_presence_input($visitorId, $input, $brandId, $wasLeft || $isNewVisitor);
    }
