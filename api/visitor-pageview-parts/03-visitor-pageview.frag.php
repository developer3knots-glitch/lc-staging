    $wasAway = true;
    if (!$isNewVisitor && $prevLastSeen) {
        $prevTs = strtotime((string) $prevLastSeen . ' UTC');
        if ($prevTs !== false && (time() - $prevTs) < 90 && !$wasLeft) {
            $wasAway = false;
        }
    }
    // Notify on first land / return / IP rotate — never on quiet SPA hops or heartbeats.
    // Important: new visitors must notify. Insert sets last_seen=NOW which used to
    // look like "still here" and skipped the agent alert.
    $shouldNotify = false;
    if ($event === 'view' || ($event === 'ping' && ($wasLeft || $isNewVisitor))) {
        $shouldNotify = $isNewVisitor || $wasLeft || $wasAway || !empty($visitorUidRotated);
    }

    if (function_exists('lc_realtime_publish_traffic') && ($event !== 'ping' || $shouldNotify || $needPageView)) {
        $pagePath = $pageUrl;
        $parsed = $pageUrl !== '' ? parse_url($pageUrl) : false;
        if (is_array($parsed) && !empty($parsed['path'])) {
            $pagePath = $parsed['path'];
            if (!empty($parsed['query'])) {
                $pagePath .= '?' . $parsed['query'];
            }
        }
        $publishIp = $ip;
        if (function_exists('lc_valid_public_ipv4') && !lc_valid_public_ipv4($publishIp) && function_exists('lc_visitor_stored_ipv4')) {
            $keptIp = lc_visitor_stored_ipv4($visitorId);
            if ($keptIp) {
                $publishIp = $keptIp;
            }
        }
        lc_realtime_publish_traffic($brandId, 'browsing', [
            'visitor_id' => $visitorId,
            'visitor_uid' => $visitorUid,
            'name' => $visitorName !== '' ? $visitorName : 'Visitor',
            'email' => $visitorEmail,
            'ip' => $publishIp,
            'page_url' => $pageUrl,
            'page_path' => $pagePath,
            'notify' => $shouldNotify,
            'is_new' => $isNewVisitor && !$returnKnown,
            'returning' => !$isNewVisitor || $returnKnown,
        ]);
    }

    lc_json([
        'success' => true,
        'event' => $event === 'ping' ? 'ping' : 'view',
        'visitor_uid' => $visitorUid,
        'visitor_uid_rotated' => $visitorUidRotated,
        'visitor_presence' => $presence,
    ]);
} catch (Throwable $e) {
    error_log('visitor-pageview: ' . $e->getMessage() . ' in ' . $e->getFile() . ':' . $e->getLine());
    lc_json(['success' => false, 'error' => 'Server error'], 500);
}
