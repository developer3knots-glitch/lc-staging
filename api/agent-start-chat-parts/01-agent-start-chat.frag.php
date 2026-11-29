<?php
/**
 * Agent starts a chat with a browsing visitor (Traffic → Start chat).
 */
ob_start();
ini_set('display_errors', '0');
require_once __DIR__ . '/../includes/auth.php';
require_once __DIR__ . '/../includes/realtime.php';
require_once __DIR__ . '/../includes/pageviews.php';

$agent = lc_auth_agent();
if (!$agent) {
    lc_json(['success' => false, 'error' => 'Unauthorized'], 401);
}
if (function_exists('lc_release_session')) {
    lc_release_session();
}

$input = json_decode(file_get_contents('php://input'), true) ?: $_POST;
$visitorId = (int) ($input['visitor_id'] ?? 0);
$brandId = (int) ($input['brand_id'] ?? 0);

if ($visitorId < 1) {
    lc_json(['success' => false, 'error' => 'Invalid visitor'], 400);
}

try {
    lc_ensure_brands_schema();
    lc_ensure_ticket_schema();
    lc_ensure_accounts_schema();
    if (function_exists('lc_ensure_conversation_client_ip_schema')) {
        lc_ensure_conversation_client_ip_schema();
    }

    $agent = lc_ensure_agent_workspace($agent);
    $agentId = (int) $agent['id'];
    $agentBrandId = lc_agent_brand_id($agent);
    $accountId = lc_agent_account_id($agent);
    $db = lc_db();

    $vStmt = $db->prepare('SELECT id, visitor_uid, name, email, ip_address, page_url, left_site_at, last_seen FROM visitors WHERE id = ? LIMIT 1');
    $vStmt->execute([$visitorId]);
    $visitor = $vStmt->fetch();
    if (!$visitor) {
        lc_json(['success' => false, 'error' => 'Visitor not found'], 404);
    }

    // Resolve brand: request → agent brand → latest page view in scope
    if ($brandId < 1 && $agentBrandId !== null && $agentBrandId > 0) {
        $brandId = (int) $agentBrandId;
    }
    if ($brandId < 1) {
        if ($accountId > 0) {
            $pb = $db->prepare('
                SELECT pv.brand_id
                FROM visitor_page_views pv
                INNER JOIN brands b ON b.id = pv.brand_id AND b.account_id = ?
                WHERE pv.visitor_id = ?
                ORDER BY pv.id DESC
                LIMIT 1
            ');
            $pb->execute([$accountId, $visitorId]);
        } else {
            $pb = $db->prepare('
                SELECT brand_id FROM visitor_page_views
                WHERE visitor_id = ?
                ORDER BY id DESC
                LIMIT 1
            ');
            $pb->execute([$visitorId]);
        }
        $brandId = (int) ($pb->fetchColumn() ?: 0);
    }
    if ($brandId < 1) {
        lc_json(['success' => false, 'error' => 'Could not determine brand for this visitor'], 400);
    }

    if (!lc_agent_can_serve_brand($agentBrandId, $brandId)) {
        lc_json(['success' => false, 'error' => 'Forbidden for this brand'], 403);
    }
    if ($accountId > 0) {
        $own = $db->prepare('SELECT id FROM brands WHERE id = ? AND account_id = ? LIMIT 1');
        $own->execute([$brandId, $accountId]);
        if (!$own->fetch()) {
            lc_json(['success' => false, 'error' => 'Forbidden for this brand'], 403);
        }
    }

    $brand = lc_get_brand($brandId);
    if (!$brand) {
        lc_json(['success' => false, 'error' => 'Brand not found'], 404);
    }

    $ip = trim((string) ($visitor['ip_address'] ?? ''));
    $pageUrl = trim((string) ($visitor['page_url'] ?? ''));
    $visitorUid = trim((string) ($visitor['visitor_uid'] ?? ''));

    if ($ip !== '' && function_exists('lc_is_ip_blocked')
        && lc_is_ip_blocked($ip, $accountId > 0 ? $accountId : null)) {
        lc_json([
            'success' => false,
            'error' => 'This visitor IP is blocked. Unblock them before starting a chat.',
            'ip_blocked' => true,
        ], 403);
    }

    // Prefer today's open chat; else reopen today's closed; else create new.
    $conv = null;
    $live = $db->prepare("
        SELECT * FROM conversations
        WHERE visitor_id = ? AND brand_id = ?
          AND status IN ('waiting', 'active')
          AND DATE(started_at) = CURDATE()
        ORDER BY COALESCE(last_message_at, started_at) DESC, id DESC
        LIMIT 1
    ");
    $live->execute([$visitorId, $brandId]);
    $conv = $live->fetch() ?: null;

    if (!$conv) {
        $closed = $db->prepare("
            SELECT * FROM conversations
            WHERE visitor_id = ? AND brand_id = ?
              AND status = 'closed'
              AND DATE(started_at) = CURDATE()
            ORDER BY COALESCE(last_message_at, started_at) DESC, id DESC
            LIMIT 1
        ");
        $closed->execute([$visitorId, $brandId]);
        $closedRow = $closed->fetch() ?: null;
        if ($closedRow) {
            $reopenId = (int) $closedRow['id'];
            $db->prepare("
                UPDATE conversations
                SET status = 'active',
                    agent_id = ?,
                    accepted_at = COALESCE(accepted_at, UTC_TIMESTAMP()),
                    closed_at = NULL,
                    last_message_at = UTC_TIMESTAMP()
                WHERE id = ?
            ")->execute([$agentId, $reopenId]);
            if (function_exists('lc_clear_conversation_transfer_flag')) {
                lc_clear_conversation_transfer_flag($reopenId);
            }
            $conv = lc_get_conversation($reopenId);
        }
    }

    $created = false;
    if (!$conv) {
        $ins = $db->prepare("
            INSERT INTO conversations (
                visitor_id, brand_id, agent_id, status, page_url, client_ip,
                started_at, accepted_at, last_message_at
            ) VALUES (
                ?, ?, ?, 'active', ?, ?,
                UTC_TIMESTAMP(), UTC_TIMESTAMP(), UTC_TIMESTAMP()
            )
        ");
        $clientIp = (function_exists('lc_ip_usable_for_identity') && lc_ip_usable_for_identity($ip)) ? $ip : null;
        $ins->execute([$visitorId, $brandId, $agentId, $pageUrl !== '' ? $pageUrl : null, $clientIp]);
        $convId = (int) $db->lastInsertId();
        if ($convId < 1) {
            lc_json(['success' => false, 'error' => 'Could not create chat'], 500);
        }
        if (function_exists('lc_set_conversation_client_ip') && $clientIp) {
            lc_set_conversation_client_ip($convId, $clientIp);
        }
        lc_assign_conversation_ticket($convId);

        $welcome = trim((string) ($brand['welcome_message'] ?? ''));
        $msg = $db->prepare('INSERT INTO messages (conversation_id, sender_type, message) VALUES (?, ?, ?)');
        if ($welcome !== '') {
            $msg->execute([$convId, 'system', $welcome]);
        }
        $brandAccountId = (int) ($brand['account_id'] ?? 0);
        if (lc_ticket_display_enabled($brandAccountId > 0 ? $brandAccountId : null)) {
            $msg->execute([$convId, 'system', lc_conversation_reference_message($convId)]);
        }
