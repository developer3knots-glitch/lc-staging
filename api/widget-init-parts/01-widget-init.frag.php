<?php
require_once __DIR__ . '/../includes/cors.php';
require_once __DIR__ . '/../includes/functions.php';
require_once __DIR__ . '/../includes/realtime.php';
lc_cors_headers();

$input = json_decode(file_get_contents('php://input'), true) ?: $_POST;
$visitorUid = trim($input['visitor_uid'] ?? '');
$brandKey = trim($input['brand_key'] ?? 'default');
$name = trim($input['name'] ?? '');
$email = trim($input['email'] ?? '');
$pageUrl = trim($input['page_url'] ?? '');
$resumeConvId = (int) ($input['resume_conversation_id'] ?? 0);
$settingsOnly = !empty($input['settings_only']);
$initialMessage = trim($input['initial_message'] ?? '');

if ($visitorUid === '') {
    lc_json(['success' => false, 'error' => 'visitor_uid required'], 400);
}

    $ip = function_exists('lc_resolve_visitor_ip') ? lc_resolve_visitor_ip($input) : lc_client_ip();
    $reportedIpv4 = function_exists('lc_valid_public_ipv4') ? lc_valid_public_ipv4($input['public_ipv4'] ?? '') : null;
$userAgent = $_SERVER['HTTP_USER_AGENT'] ?? '';

$security = lc_widget_security_check($input, $ip, $userAgent, false);
if ($security !== true) {
    $isIpBlock = (stripos((string) $security, 'Access restricted') !== false);
    lc_json([
        'success' => false,
        'error' => $security,
        'blocked' => $isIpBlock,
        'ip_blocked' => $isIpBlock,
    ], 403);
}

try {
    lc_ensure_brands_schema();
    lc_ensure_security_schema();
    lc_ensure_ticket_schema();
    lc_ensure_attachments_schema();

    $brand = lc_get_brand_by_key($brandKey);
    if (!$brand) {
        lc_json(['success' => false, 'error' => 'Invalid brand key'], 400);
    }
    $brandId = (int) $brand['id'];
    $brandSettings = lc_brand_settings($brand);
    $onlineCount = lc_get_online_agents_count($brandId);

    $db = lc_db();
    if (function_exists('lc_ensure_visitor_phone_schema')) {
        try { lc_ensure_visitor_phone_schema(); } catch (Throwable $e) {}
    }
    $stmt = $db->prepare('SELECT * FROM visitors WHERE visitor_uid = ? ORDER BY id ASC LIMIT 1');
    $stmt->execute([$visitorUid]);
    $visitor = $stmt->fetch();

    // Different public IP = different visitor. Never keep old identity/chats on a new IP.
    $ipBind = function_exists('lc_visitor_for_current_ip')
        ? lc_visitor_for_current_ip($visitor ?: null, $visitorUid, $ip, $reportedIpv4 !== null)
        : ['visitor' => $visitor ?: null, 'visitor_uid' => $visitorUid, 'rotated' => false];
    $visitor = $ipBind['visitor'];
    $visitorUid = $ipBind['visitor_uid'];
    $visitorUidRotated = !empty($ipBind['rotated']);
    if (!$visitor && function_exists('lc_reuse_recent_same_browser')) {
        $reused = lc_reuse_recent_same_browser($ip, $userAgent, $visitorUid);
        if ($reused) {
            $visitor = $reused;
            $visitorUid = trim((string) ($reused['visitor_uid'] ?? $visitorUid));
            $visitorUidRotated = true;
        }
    }

    $brandAccountId = (int) ($brand['account_id'] ?? 0);
    $prechatRequired = function_exists('lc_brand_prechat_enabled')
        ? lc_brand_prechat_enabled($brand)
        : lc_prechat_form_enabled($brandAccountId > 0 ? $brandAccountId : null);
    $prechatConfig = function_exists('lc_brand_prechat_config')
        ? lc_brand_prechat_config($brand)
        : [];
    $prechatChecked = null;
    $submittedPhone = '';
    if ($prechatRequired && !empty($input['prechat_submit']) && !$settingsOnly && function_exists('lc_prechat_validate_submission')) {
        $prechatChecked = lc_prechat_validate_submission($prechatConfig, $input);
        if (empty($prechatChecked['ok'])) {
            lc_json(['success' => false, 'error' => (string) ($prechatChecked['error'] ?? 'Please check the form.')], 400);
        }
        $name = (string) $prechatChecked['name'];
        $email = (string) $prechatChecked['email'];
        $initialMessage = (string) $prechatChecked['message'];
        $submittedPhone = (string) $prechatChecked['phone'];
    }

    if (!$visitor && $settingsOnly) {
        // New browser uid: still skip form if THIS public IP already filled name+email.
        $known = function_exists('lc_find_visitor_profile_by_ip')
            ? lc_find_visitor_profile_by_ip($ip, $brandId)
            : null;
        $liveByIp = function_exists('lc_find_conversation_by_ip')
            ? lc_find_conversation_by_ip($ip, $brandId)
            : null;
        // Unknown browser uid: only surface LIVE chats by IP — never another person's closed screen
        $hasLive = $liveByIp && in_array($liveByIp['status'] ?? '', ['waiting', 'active'], true);
        $knownName = trim((string) ($known['name'] ?? ''));
        $knownEmail = trim((string) ($known['email'] ?? ''));
        $knownReady = function_exists('lc_prechat_identity_ready')
            ? lc_prechat_identity_ready($prechatConfig, $knownName, $knownEmail, '')
            : ($known !== null);
        lc_json([
            'success' => true,
            'settings' => $brandSettings,
            'has_active_chat' => $hasLive,
            'conversation_id' => $hasLive ? (int) $liveByIp['id'] : null,
            'conversation_status' => $hasLive ? (string) ($liveByIp['status'] ?? '') : '',
            'visitor_uid' => $visitorUid,
            'visitor_uid_rotated' => $visitorUidRotated,
            'visitor_identity_complete' => $knownReady,
            'visitor_name' => $knownReady ? $knownName : '',
            'visitor_email' => $knownReady ? $knownEmail : '',
            'visitor_phone' => '',
            'agents_online' => $onlineCount,
            'realtime' => lc_realtime_client_config($brandId),
        ]);
    }
