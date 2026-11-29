    if (!$visitor) {
        $storedIp = function_exists('lc_visitor_ip_for_storage') ? lc_visitor_ip_for_storage($ip) : $ip;
        $country = $storedIp ? lc_resolve_country($storedIp) : '';
        $createdVisitor = function_exists('lc_insert_visitor_by_uid')
            ? lc_insert_visitor_by_uid(
                $visitorUid,
                'INSERT INTO visitors (visitor_uid, name, email, ip_address, user_agent, page_url, country, last_seen) VALUES (?, ?, ?, ?, ?, ?, ?, NOW())',
                [
                    $visitorUid,
                    $name ?: null,
                    $email ?: null,
                    $storedIp,
                    $userAgent ?: null,
                    $pageUrl ?: null,
                    $country,
                ]
            )
            : ['id' => 0, 'created' => false];
        $visitorId = (int) ($createdVisitor['id'] ?? 0);
        if ($visitorId < 1) {
            lc_json(['success' => false, 'error' => 'Server error'], 500);
        }
        if (!empty($createdVisitor['created']) && function_exists('lc_mark_visitor_visit_started')) {
            lc_mark_visitor_visit_started($visitorId);
        }
        $visitorName = $name;
        $visitorEmail = $email;
        if (function_exists('lc_record_visitor_ip') && $ip !== '') {
            lc_record_visitor_ip($visitorId, $ip);
        }
    } else {
        $visitorId = (int) $visitor['id'];
        // Never block chat start/send on external geo APIs (ip-api etc).
        try {
            $db->prepare('UPDATE visitors SET last_seen = UTC_TIMESTAMP(), user_agent = COALESCE(?, user_agent), page_url = COALESCE(?, page_url) WHERE id = ?')
                ->execute([
                    $userAgent !== '' ? $userAgent : null,
                    $pageUrl !== '' ? $pageUrl : null,
                    $visitorId,
                ]);
        } catch (Throwable $e) {
        }
        if (function_exists('lc_realtime_defer') && function_exists('lc_update_visitor_geo')) {
            $geoIp = $ip;
            $geoUa = $userAgent;
            $geoPage = $pageUrl;
            lc_realtime_defer(static function () use ($visitorId, $geoIp, $geoUa, $geoPage): void {
                try {
                    lc_update_visitor_geo($visitorId, $geoIp, $geoUa, $geoPage);
                } catch (Throwable $e) {
                }
            });
        }
        if ($name || $email) {
            $upd = $db->prepare('UPDATE visitors SET name = COALESCE(NULLIF(?, ""), name), email = COALESCE(NULLIF(?, ""), email) WHERE id = ?');
            $upd->execute([$name, $email, $visitorId]);
        }
        $visitorName = $name !== '' ? $name : trim((string) ($visitor['name'] ?? ''));
        $visitorEmail = $email !== '' ? $email : trim((string) ($visitor['email'] ?? ''));
    }

    $visitorPhone = $submittedPhone !== ''
        ? $submittedPhone
        : trim((string) (is_array($visitor) ? ($visitor['phone'] ?? '') : ''));
    if ($submittedPhone !== '' && $visitorId > 0) {
        try {
            $db->prepare('UPDATE visitors SET phone = ? WHERE id = ?')->execute([$submittedPhone, $visitorId]);
        } catch (Throwable $e) {
        }
    }

    // Same IP already has form data → only reuse as a pair when THIS visitor
    // is still anonymous. Never copy another person's name onto a different email
    // (shared office/NAT IPs were overwriting names like "Aliza" onto other users).
    if (($visitorName === '' || $visitorEmail === '') && function_exists('lc_find_visitor_profile_by_ip')) {
        $ipProfile = lc_find_visitor_profile_by_ip($ip, $brandId);
        if ($ipProfile) {
            $profileName = trim((string) ($ipProfile['name'] ?? ''));
            $profileEmail = lc_normalize_visitor_email((string) ($ipProfile['email'] ?? ''));
            $curEmailNorm = lc_normalize_visitor_email($visitorEmail);
            if ($visitorName === '' && $visitorEmail === '' && $profileName !== '' && $profileEmail !== '') {
                // Brand-new identity on this browser — safe to prefill both from same IP profile
                $visitorName = $profileName;
                $visitorEmail = $profileEmail;
            } elseif ($visitorName === '' && $curEmailNorm !== '' && $curEmailNorm === $profileEmail && $profileName !== '') {
                // Same email on this IP — fill missing name only
                $visitorName = $profileName;
            } elseif ($visitorEmail === '' && $visitorName !== '' && $profileName !== ''
                && strcasecmp($visitorName, $profileName) === 0 && $profileEmail !== '') {
                // Same display name on this IP — fill missing email only
                $visitorEmail = $profileEmail;
            }
            // Otherwise: do not mix identities across people on shared IPs
            try {
                $db->prepare('UPDATE visitors SET name = COALESCE(NULLIF(TRIM(name), ""), ?), email = COALESCE(NULLIF(TRIM(email), ""), ?) WHERE id = ?')
                    ->execute([
                        $visitorName !== '' ? $visitorName : null,
                        $visitorEmail !== '' ? $visitorEmail : null,
                        $visitorId,
                    ]);
            } catch (Throwable $e) {
            }
        }
    }

    $identityComplete = function_exists('lc_prechat_identity_ready')
        ? lc_prechat_identity_ready($prechatConfig, $visitorName, $visitorEmail, $visitorPhone)
        : ($visitorName !== '' && $visitorEmail !== '' && (bool) filter_var($visitorEmail, FILTER_VALIDATE_EMAIL));

    if ($reportedIpv4 !== null && $visitorId > 0 && function_exists('lc_record_visitor_ip')) {
        lc_record_visitor_ip($visitorId, $reportedIpv4);
    }

    if (!$settingsOnly && function_exists('lc_mark_visitor_on_site')) {
        lc_mark_visitor_on_site($visitorId);
    }

    if ($settingsOnly) {
        // Rule 3: same/old IP with form data → skip pre-form.
        // Rule 2: same IP + today → resume that chat.
        $liveConv = null;
        try {
            $liveStmt = $db->prepare("
                SELECT id, status FROM conversations
                WHERE visitor_id = ? AND brand_id = ? AND status IN ('waiting','active')
                  AND DATE(started_at) = CURDATE()
                ORDER BY COALESCE(last_message_at, started_at) DESC, id DESC
                LIMIT 1
            ");
            $liveStmt->execute([$visitorId, $brandId]);
            $liveConv = $liveStmt->fetch() ?: null;
        } catch (Throwable $e) {
            $liveConv = null;
        }
        if (!$liveConv && function_exists('lc_find_conversation_by_ip')) {
            $byIp = lc_find_conversation_by_ip($ip, $brandId);
            // Same IP, chat already open: every widget joins that one thread.
            if ($byIp && in_array($byIp['status'] ?? '', ['waiting', 'active'], true)) {
                $liveConv = $byIp;
            }
        }
        // Same visitor's soft-closed ticket today — only when this IP has no live chat.
        if (!$liveConv) {
            try {
                $closedStmt = $db->prepare("
                    SELECT id, status FROM conversations
                    WHERE visitor_id = ? AND brand_id = ? AND status = 'closed'
                      AND DATE(started_at) = CURDATE()
                    ORDER BY COALESCE(closed_at, last_message_at, started_at) DESC, id DESC
                    LIMIT 1
                ");
                $closedStmt->execute([$visitorId, $brandId]);
                $liveConv = $closedStmt->fetch() ?: null;
            } catch (Throwable $e) {
                $liveConv = null;
            }
        }
        $hasLive = $liveConv && in_array($liveConv['status'] ?? '', ['waiting', 'active', 'closed'], true);
        lc_json([
            'success' => true,
            'settings' => $brandSettings,
            'has_active_chat' => $hasLive && in_array($liveConv['status'] ?? '', ['waiting', 'active'], true),
            'conversation_id' => $hasLive ? (int) $liveConv['id'] : null,
            'conversation_status' => $liveConv ? (string) ($liveConv['status'] ?? '') : '',
            'visitor_uid' => $visitorUid,
            'visitor_uid_rotated' => $visitorUidRotated,
            'visitor_identity_complete' => $identityComplete,
            'visitor_name' => $identityComplete ? $visitorName : '',
            'visitor_email' => $identityComplete ? $visitorEmail : '',
            'visitor_phone' => $identityComplete ? $visitorPhone : '',
            'agents_online' => $onlineCount,
            'realtime' => lc_realtime_client_config($brandId),
        ]);
    }
