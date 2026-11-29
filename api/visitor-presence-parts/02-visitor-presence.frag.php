    if ($leftSite) {
        $chatOpen = false;
        $pageVis = false;
        $markedLeft = lc_mark_visitor_left_site($visitorId, $presenceTs);
        if (!$markedLeft) {
            $fresh = [];
            try {
                $freshStmt = $db->prepare('SELECT left_site_at, last_seen, widget_open, page_visible, window_focused, presence_ts FROM visitors WHERE id = ? LIMIT 1');
                $freshStmt->execute([$visitorId]);
                $fresh = $freshStmt->fetch(PDO::FETCH_ASSOC) ?: [];
            } catch (Throwable $eFresh) {
                $fresh = [];
            }
            $presence = lc_visitor_engagement_status($fresh);
            $presence['ignored_stale'] = true;
            lc_json(['success' => true, 'event' => 'presence', 'visitor_presence' => $presence]);
        }
        $leftAt = gmdate('Y-m-d H:i:s');
    } elseif ($leftAt && $presenceTs > $prevTs) {
        // Back on site. Keep the visit clock unless they were gone more than 5 minutes.
        if (function_exists('lc_mark_visitor_on_site')) {
            lc_mark_visitor_on_site($visitorId);
        } else {
            $db->prepare('UPDATE visitors SET left_site_at = NULL WHERE id = ? AND left_site_at IS NOT NULL')
                ->execute([$visitorId]);
        }
        $leftAt = null;
    }

    if ($chatOpen !== null) {
        $widgetOpen = $chatOpen ? 1 : 0;
    }
    if ($pageVis !== null) {
        $pageVisible = $pageVis ? 1 : 0;
    }
    $windowOpenFlag = $windowFocused === null ? (int) ($row['window_focused'] ?? 1) : ($windowFocused ? 1 : 0);

    // Badge FIRST for minimize/maximize — publish before MySQL writes so the
    // agent 250ms presence poll / WS backup is not waiting on DB + curl after.
    $earlyClientStatus = strtolower(trim((string) ($input['status'] ?? '')));
    $earlyPanelClosed = !$leftSite && (int) $widgetOpen === 0;
    // Tab hide wins even when panel is minimized (launcher-only).
    if ($leftSite) {
        $earlyStatus = 'left';
    } elseif ((int) $pageVisible === 0 || $earlyClientStatus === 'away' || $earlyClientStatus === 'window') {
        $earlyStatus = 'away';
    } elseif ($earlyPanelClosed || $earlyClientStatus === 'minimized') {
        $earlyStatus = 'minimized';
    } elseif (in_array($earlyClientStatus, ['active', 'minimized', 'away', 'window'], true)) {
        $earlyStatus = $earlyClientStatus;
    } else {
        $earlyStatus = ((int) $windowOpenFlag === 0) ? 'window' : 'active';
    }
    $earlyPrev = (string) (lc_visitor_engagement_status([
        'left_site_at' => $row['left_site_at'] ?? null,
        'widget_open' => (int) ($row['widget_open'] ?? 0),
        'page_visible' => (int) ($row['page_visible'] ?? 1),
        'window_focused' => (int) ($row['window_focused'] ?? 1),
        'last_seen' => $row['last_seen'] ?? null,
        'presence_ts' => $prevTs,
    ])['status'] ?? '');
    if ($conversationId > 0 && $earlyStatus !== '' && $earlyStatus !== $earlyPrev
        && function_exists('lc_realtime_mode') && lc_realtime_mode() === 'ws') {
        $earlyPresence = [
            'status' => $earlyStatus,
            'label' => $earlyStatus === 'minimized' ? 'Chat minimized'
                : ($earlyStatus === 'left' ? 'Left website'
                    : ($earlyStatus === 'away' ? 'Tab'
                        : ($earlyStatus === 'window' ? 'Tab' : 'Active'))),
            'widget_open' => !$earlyPanelClosed && !$leftSite,
            'page_visible' => (int) $pageVisible === 1,
            'window_focused' => (int) $windowOpenFlag === 1,
            'left_site' => $leftSite,
            'presence_ts' => $presenceTs > 0 ? $presenceTs : $prevTs,
            'from_status' => $earlyPrev,
        ];
        $earlyChannels = function_exists('lc_realtime_staff_channels')
            ? lc_realtime_staff_channels($conversationId)
            : [
                lc_realtime_channel_conversation($conversationId),
                lc_realtime_channel_staff_conversation($conversationId),
            ];
        if ($agentId > 0) {
            $earlyChannels[] = lc_realtime_channel_agent($agentId);
        }
        $earlyPayload = [
            'conversation_id' => $conversationId,
            'visitor_id' => $visitorId,
            'visitor_presence' => $earlyPresence,
        ];
        if (function_exists('lc_realtime_publish_channels_nowait')) {
            lc_realtime_publish_channels_nowait($earlyChannels, 'visitor.presence', $earlyPayload);
        } elseif (function_exists('lc_realtime_publish_channels')) {
            lc_realtime_publish_channels($earlyChannels, 'visitor.presence', $earlyPayload, 80, false);
        }
    }

    $applied = lc_set_visitor_engagement_flags(
        $visitorId,
        $chatOpen,
        $pageVis,
        $presenceTs > 0 ? $presenceTs : 0,
        $windowFocused,
        !$leftSite
    );

    if ($leftSite) {
        $confirmRow = [];
        try {
            $confirmStmt = $db->prepare('SELECT left_site_at, last_seen, widget_open, page_visible, window_focused, presence_ts FROM visitors WHERE id = ? LIMIT 1');
            $confirmStmt->execute([$visitorId]);
            $confirmRow = $confirmStmt->fetch(PDO::FETCH_ASSOC) ?: [];
        } catch (Throwable $eConfirm) {
            $confirmRow = ['left_site_at' => $leftAt, 'presence_ts' => $presenceTs];
        }
        $confirmTs = function_exists('lc_normalize_presence_ts')
            ? lc_normalize_presence_ts((int) ($confirmRow['presence_ts'] ?? 0))
            : (int) ($confirmRow['presence_ts'] ?? 0);
        $stillLeft = !empty($confirmRow['left_site_at']) && ($presenceTs < 1 || $confirmTs <= $presenceTs);
        if (!$stillLeft) {
            $presence = lc_visitor_engagement_status($confirmRow);
            $presence['ignored_stale'] = true;
            lc_json(['success' => true, 'event' => 'presence', 'visitor_presence' => $presence]);
        }
    }

    $presence = lc_visitor_engagement_status([
        'left_site_at' => $leftAt,
        'widget_open' => $widgetOpen,
        'page_visible' => $pageVisible,
        'window_focused' => $windowOpenFlag,
        'last_seen' => $leftSite ? $lastSeen : gmdate('Y-m-d H:i:s'),
    ]);
    if ($leftSite) {
        $presence['status'] = 'left';
        $presence['label'] = 'Left website';
        $presence['left_site'] = true;
    }
    $clientStatus = strtolower(trim((string) ($input['status'] ?? '')));
    $allowedStatus = ['active', 'minimized', 'away', 'window', 'left', 'disconnected'];
    $panelClosed = !$leftSite && (int) $widgetOpen === 0;
    $tabHidden = (int) $pageVisible === 0 || $clientStatus === 'away' || $clientStatus === 'window';
    if ($panelClosed && $tabHidden) {
        $presence['status'] = 'away';
        $presence['label'] = 'Tab';
        $presence['widget_open'] = false;
    } elseif ($panelClosed) {
        $presence['status'] = 'minimized';
        $presence['label'] = 'Chat minimized';
        $presence['widget_open'] = false;
    } elseif (in_array($clientStatus, $allowedStatus, true)) {
        $presence['status'] = $clientStatus;
    }
    $presence['presence_ts'] = $presenceTs > 0 ? $presenceTs : $prevTs;
    $fromStatus = strtolower(trim((string) ($input['from_status'] ?? '')));
    if (!in_array($fromStatus, $allowedStatus, true)) {
        $fromStatus = $prevStatus;
    }
    $presence['from_status'] = $fromStatus;
    $statusChanged = $fromStatus !== (string) ($presence['status'] ?? '');
    // Minimize transcript only when landing on Minimized (not Tab-while-minimized).
    $justMinimized = $conversationId > 0
        && ((string) ($presence['status'] ?? '') === 'minimized')
        && $fromStatus !== ''
        && $fromStatus !== 'minimized'
        && $fromStatus !== 'left'
        && $fromStatus !== 'away'
        && $fromStatus !== 'window';
