<?php
/** Split from pageviews.php — gclid visits without chat (orchestrator). */
require_once __DIR__ . '/07-load.php';
require_once __DIR__ . '/07-build.php';
require_once __DIR__ . '/07-pack.php';

function lc_gclid_visits_without_chat(
    string $brandSql,
    array $brandParams,
    string $dateSql,
    array $dateParams,
    string $search = '',
    int $limit = 200
): array {
    $empty = ['count' => 0, 'rows' => []];
    $limit = max(1, min(500, $limit));
    $ctx = lc_gclid_load_visit_context($brandSql, $brandParams, $dateSql, $dateParams);
    if (!$ctx['pages'] || !$ctx['chatInWindow']) {
        return $empty;
    }

    $pending = lc_gclid_build_pending_visits($ctx['byVisitor']);
    $classified = lc_gclid_classify_pending_visits(
        $pending,
        $ctx['chatAtVisitor'],
        $ctx['chatAtIp'],
        $ctx['chatInWindow']
    );

    $noChat = lc_gclid_pack_visits($classified['noChat'], $search, $limit);
    $chatted = lc_gclid_pack_visits($classified['chatted'], $search, $limit);

    return [
        'count' => count($noChat),
        'rows' => lc_gclid_visits_to_rows($noChat),
        'chatted_count' => count($chatted),
        'chatted_rows' => lc_gclid_visits_to_rows($chatted),
    ];
}
