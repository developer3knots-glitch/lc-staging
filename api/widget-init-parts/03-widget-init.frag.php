    $forceNew = ($input['force_new'] ?? false) === true
        || in_array((string) ($input['force_new'] ?? ''), ['1', 'true', 'yes'], true);
    if ($forceNew) {
        $resumeConvId = 0;
        // Close prior same-day waiting/active tickets so Unassigned is not
        // duplicated when the visitor starts a brand-new chat (hi → Connecting).
        try {
            $priorStmt = $db->prepare("
                SELECT id FROM conversations
                WHERE visitor_id = ? AND brand_id = ?
                  AND status IN ('waiting', 'active')
                  AND DATE(started_at) = CURDATE()
            ");
            $priorStmt->execute([$visitorId, $brandId]);
            $priorRows = $priorStmt->fetchAll() ?: [];
            if ($priorRows) {
                $db->prepare("
                    UPDATE conversations
                    SET status = 'closed', closed_at = NOW(), agent_id = NULL
                    WHERE visitor_id = ? AND brand_id = ?
                      AND status IN ('waiting', 'active')
                      AND DATE(started_at) = CURDATE()
                ")->execute([$visitorId, $brandId]);
                foreach ($priorRows as $priorRow) {
                    $priorId = (int) ($priorRow['id'] ?? 0);
                    if ($priorId < 1) {
                        continue;
                    }
                    if (function_exists('lc_realtime_publish_conversation_event')) {
                        lc_realtime_publish_conversation_event($priorId, 'conversation.updated', [
                            'conversation_id' => $priorId,
                            'status' => 'closed',
                            'closed_by' => 'visitor',
                            'force_new_replaced' => true,
                        ]);
                    }
                }
            }
        } catch (Throwable $eForceClose) {
        }
    }

    $conv = null;
    // Start a new chat must not reclaim today's closed thread (that inserted
    // "continued this conversation" on a brand-new session).
    if (!$forceNew) {
    // Same-tab / proactive resume: attach to this conversation even when Traffic
    // visitor_id differs from the browser uid (IP claim / multi-tab).
    // Reload / hard-refresh must resume today's chat. Prefer resume id + token even
    // when visitor_uid briefly rotated (IP dual-stack race) — never start blank idle.
    if ($resumeConvId > 0) {
        $chatTokenIn = trim((string) ($input['chat_token'] ?? ''));
        $stmt = $db->prepare("
            SELECT id, status, visitor_id FROM conversations
            WHERE id = ? AND brand_id = ?
              AND status IN ('waiting','active')
              AND DATE(started_at) = CURDATE()
            LIMIT 1
        ");
        $stmt->execute([$resumeConvId, $brandId]);
        $resumeRow = $stmt->fetch() ?: null;
        if ($resumeRow) {
            $ownerVid = (int) ($resumeRow['visitor_id'] ?? 0);
            $tokenOk = false;
            if ($visitorUidRotated && function_exists('lc_visitor_access_conversation')) {
                $accessProbe = lc_visitor_access_conversation($resumeConvId, $visitorUid, $chatTokenIn);
                // Also accept the pre-rotation uid from the browser token if present
                if (!$accessProbe && $chatTokenIn !== '') {
                    $accessProbe = lc_visitor_access_conversation($resumeConvId, (string) ($input['visitor_uid'] ?? ''), $chatTokenIn);
                }
                $tokenOk = !empty($accessProbe);
            }
            if (!$visitorUidRotated || $tokenOk || $ownerVid === $visitorId || $ownerVid < 1) {
                if ($ownerVid === $visitorId || $ownerVid < 1) {
                    $conv = ['id' => (int) $resumeRow['id'], 'status' => (string) $resumeRow['status']];
                } else {
                    // Rebind Traffic-started chat onto this browser visitor
                    try {
                        $db->prepare('UPDATE conversations SET visitor_id = ? WHERE id = ? AND DATE(started_at) = CURDATE()')
                            ->execute([$visitorId, $resumeConvId]);
                        if (function_exists('lc_record_visitor_ip') && lc_ip_usable_for_identity($ip)) {
                            lc_record_visitor_ip($visitorId, $ip);
                        }
                    } catch (Throwable $e) {
                    }
                    $conv = ['id' => (int) $resumeRow['id'], 'status' => (string) $resumeRow['status']];
                }
            }
        }
        if (!$conv) {
            $dayChk = $db->prepare("SELECT id, started_at, status FROM conversations WHERE id = ? AND brand_id = ? AND DATE(started_at) = CURDATE() LIMIT 1");
            $dayChk->execute([$resumeConvId, $brandId]);
            $dayRow = $dayChk->fetch();
            if ($dayRow && ($dayRow['status'] ?? '') === 'closed') {
                $reopened = function_exists('lc_reopen_recent_visitor_close')
                    ? lc_reopen_recent_visitor_close($resumeConvId, $visitorId)
                    : null;
                if ($reopened) {
                    $conv = $reopened;
                } else {
                    // Soft-closed same day: resume transcript; reopen only when visitor sends
                    $conv = ['id' => (int) $dayRow['id'], 'status' => 'closed'];
                }
            }
        }
        if (!$conv && function_exists('lc_visitor_access_conversation')) {
            $access = lc_visitor_access_conversation($resumeConvId, $visitorUid, $chatTokenIn);
            if (!$access && $chatTokenIn !== '') {
                $access = lc_visitor_access_conversation($resumeConvId, (string) ($input['visitor_uid'] ?? ''), $chatTokenIn);
            }
            if ($access && in_array($access['status'] ?? '', ['waiting', 'active', 'closed'], true)
                && (int) ($access['brand_id'] ?? 0) === $brandId
                && date('Y-m-d', strtotime((string) ($access['started_at'] ?? 'now'))) === date('Y-m-d')) {
                $conv = ['id' => (int) $access['id'], 'status' => $access['status']];
                $visitorId = (int) ($access['visitor_id'] ?? $visitorId);
            }
        }
    }

    // This visitor's open chat today only
    if (!$conv) {
        $stmt = $db->prepare("
            SELECT id, status FROM conversations
            WHERE visitor_id = ? AND brand_id = ? AND status IN ('waiting','active')
              AND DATE(started_at) = CURDATE()
            ORDER BY id DESC
            LIMIT 1
        ");
        $stmt->execute([$visitorId, $brandId]);
        $conv = $stmt->fetch() ?: null;
    }

    // Same IP already chatting: join that thread before this visitor's closed ticket.
    if (!$conv && function_exists('lc_claim_ip_conversation')) {
        $claimed = lc_claim_ip_conversation($ip, $brandId, $visitorId, $visitorUid);
        if ($claimed && in_array($claimed['status'] ?? '', ['waiting', 'active'], true)) {
            $conv = $claimed;
        } elseif ($claimed && ($claimed['status'] ?? '') === 'closed') {
            $conv = $claimed;
        }
    }

    // Soft-closed same-day ticket (agent/inactivity) — keep thread for transcript + continue
    if (!$conv) {
        $stmt = $db->prepare("
            SELECT id, status FROM conversations
            WHERE visitor_id = ? AND brand_id = ? AND status = 'closed'
              AND DATE(started_at) = CURDATE()
            ORDER BY COALESCE(closed_at, last_message_at, started_at) DESC, id DESC
            LIMIT 1
        ");
        $stmt->execute([$visitorId, $brandId]);
        $conv = $stmt->fetch() ?: null;
    }
    }

    // "Start a new chat" must not reopen a closed ticket. Joining another live IP
    // thread is only for normal resume — never during force_new.
    if (!$forceNew && !$conv && function_exists('lc_find_conversation_by_ip') && function_exists('lc_claim_ip_conversation')) {
        $liveByIp = lc_find_conversation_by_ip($ip, $brandId);
        if ($liveByIp && in_array($liveByIp['status'] ?? '', ['waiting', 'active'], true)) {
            $claimedLive = lc_claim_ip_conversation($ip, $brandId, $visitorId, $visitorUid);
            if ($claimedLive && in_array($claimedLive['status'] ?? '', ['waiting', 'active'], true)) {
                $conv = $claimedLive;
            }
        }
    }

    if ($conv) {
        $keepId = (int) $conv['id'];
        $db->prepare("
            UPDATE conversations
            SET status = 'closed', closed_at = NOW()
            WHERE visitor_id = ? AND brand_id = ? AND status = 'waiting' AND id != ?
              AND DATE(started_at) = CURDATE()
        ")->execute([$visitorId, $brandId, $keepId]);
    }

    $alertIncoming = false;
    $alertContinued = false;
    $alertMessageId = 0;
    $visitorMsgId = 0;

    if (!$conv) {
        // Ensure name/email from same-IP profile when form was skipped
        if ($name === '' && $visitorName !== '') {
            $name = $visitorName;
        }
        if ($email === '' && $visitorEmail !== '') {
            $email = $visitorEmail;
        }

        // Form required unless the required name/email/phone fields are already known.
        if ($prechatRequired && !$prechatChecked && !$identityComplete) {
            lc_json(['success' => false, 'error' => 'Pre-chat form required'], 400);
        } elseif ($email !== '' && !filter_var($email, FILTER_VALIDATE_EMAIL)) {
            $email = '';
        }

        lc_ensure_conversation_client_ip_schema();
        $ins = $db->prepare("INSERT INTO conversations (visitor_id, brand_id, status, page_url, client_ip, last_message_at) VALUES (?, ?, 'waiting', ?, ?, NOW())");
        $ins->execute([$visitorId, $brandId, $pageUrl, lc_ip_usable_for_identity($ip) ? $ip : null]);
        $convId = (int) $db->lastInsertId();
        if (function_exists('lc_set_conversation_client_ip') && lc_ip_usable_for_identity($ip)) {
            lc_set_conversation_client_ip($convId, $ip);
        }
        lc_assign_conversation_ticket($convId);
        $welcome = trim((string) ($brand['welcome_message'] ?? ''));
        $msg = $db->prepare('INSERT INTO messages (conversation_id, sender_type, message) VALUES (?, ?, ?)');
        if ($welcome !== '') {
            $msg->execute([$convId, 'system', $welcome]);
        }
        if (lc_ticket_display_enabled($brandAccountId > 0 ? $brandAccountId : null)) {
            $msg->execute([$convId, 'system', lc_conversation_reference_message($convId)]);
        }
