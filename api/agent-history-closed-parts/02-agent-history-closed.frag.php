    $blockedIpCache = [];
    $rows = [];
    foreach ($raw as $r) {
        $id = (int) $r['id'];
        $started = (string) ($r['started_at'] ?? '');
        $closed = (string) ($r['closed_at'] ?? '');
        $dayLabel = $started !== '' && function_exists('lc_format_datetime_tz')
            ? lc_format_datetime_tz($started, null, 'd M Y')
            : ($started !== '' ? date('d M Y', strtotime($started)) : '—');
        $ticketRef = $r['ticket_reference'] ?: lc_conversation_reference($id, $r['started_at'] ?? null);
        $ip = trim((string) ($r['visitor_ip'] ?? ''));
        $ipBlocked = false;
        if ($ip !== '') {
            if (!array_key_exists($ip, $blockedIpCache)) {
                $blockedIpCache[$ip] = function_exists('lc_is_ip_blocked')
                    ? lc_is_ip_blocked($ip, $accountId > 0 ? $accountId : null)
                    : false;
            }
            $ipBlocked = !empty($blockedIpCache[$ip]);
        }
        $rows[] = [
            'id' => $id,
            'name' => trim((string) ($r['visitor_name'] ?? '')) ?: 'Visitor',
            'email' => trim((string) ($r['visitor_email'] ?? '')),
            'phone' => trim((string) ($r['visitor_phone'] ?? '')),
            'date_label' => $dayLabel,
            'ip' => $ip,
            'ip_blocked' => $ipBlocked,
            'agent_name' => trim((string) ($r['agent_name'] ?? '')),
            'duration_label' => $formatDuration($started !== '' ? $started : null, $closed !== '' ? $closed : null),
            'ticket' => $ticketRef,
            'chat_url' => lc_admin_url('chats', ['id' => $id]),
            'brand_name' => (string) ($r['brand_name'] ?? ''),
        ];
    }

    lc_json([
        'success' => true,
        'period' => $period,
        'q' => $q,
        'total' => $total,
        'page' => $page,
        'page_size' => $pageSize,
        'total_pages' => $totalPages,
        'rows' => $rows,
    ]);
} catch (Throwable $e) {
    error_log('agent-history-closed: ' . $e->getMessage());
    lc_json(['success' => false, 'error' => 'Server error'], 500);
}
