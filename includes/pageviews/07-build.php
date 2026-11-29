<?php
/** Build pending gclid visit sessions and classify chat / no-chat. */

function lc_gclid_build_pending_visits(array $byVisitor): array
{
    $gapSeconds = 1800;
    $pending = [];
    foreach ($byVisitor as $visitorId => $rows) {
        $latestTs = 0;
        foreach ($rows as $row) {
            $ts = strtotime(trim((string) ($row['visited_at'] ?? '')) . ' UTC');
            if ($ts !== false && $ts > $latestTs) {
                $latestTs = $ts;
            }
        }
        $current = null;
        $closed = [];
        $close = static function (?array $visit) use (&$closed): void {
            if ($visit && !empty($visit['pages'])) {
                $closed[] = $visit;
            }
        };
        foreach ($rows as $row) {
            $ts = strtotime(trim((string) ($row['visited_at'] ?? '')) . ' UTC');
            if ($ts === false) {
                continue;
            }
            $gclid = lc_extract_gclid((string) ($row['page_url'] ?? ''));
            if ($gclid === '') {
                $gclid = lc_extract_gclid((string) ($row['referrer'] ?? ''));
            }
            $startNew = false;
            if ($current === null) {
                $startNew = $gclid !== '';
            } else {
                $quiet = ($ts - (int) $current['last_ts']) > $gapSeconds;
                $newClick = $gclid !== '' && $gclid !== (string) $current['gclid'];
                if ($quiet || $newClick) {
                    $close($current);
                    $current = null;
                    $startNew = $gclid !== '';
                }
            }
            if ($startNew) {
                $current = [
                    'gclid' => $gclid,
                    'pages' => [],
                    'first_ts' => $ts,
                    'last_ts' => $ts,
                    'visitor' => $row,
                ];
            }
            if ($current === null) {
                continue;
            }
            $current['pages'][] = $row;
            $current['last_ts'] = $ts;
        }
        $close($current);

        $leftRaw = trim((string) ($rows[0]['left_site_at'] ?? ''));
        $leftTs = $leftRaw !== '' ? strtotime($leftRaw . ' UTC') : false;
        $seenRaw = trim((string) ($rows[0]['last_seen'] ?? ''));
        $seenTs = $seenRaw !== '' ? strtotime($seenRaw . ' UTC') : false;
        $stillHere = ($leftTs === false) && ($seenTs !== false) && ((time() - $seenTs) < 90);

        foreach ($closed as $visit) {
            $lastPageTs = (int) $visit['last_ts'];
            $isOpenVisit = $stillHere && $latestTs > 0 && $lastPageTs === $latestTs;
            $lastPage = $visit['pages'][count($visit['pages']) - 1];
            $pageDur = isset($lastPage['duration_seconds']) && $lastPage['duration_seconds'] !== null && $lastPage['duration_seconds'] !== ''
                ? (int) $lastPage['duration_seconds']
                : 0;
            $endTs = $lastPageTs + max($pageDur, $gapSeconds);
            if ($leftTs !== false && $leftTs >= $lastPageTs && $leftTs <= ($lastPageTs + 7200)) {
                $endTs = max($endTs, $leftTs);
            }
            $pending[] = [
                'visit' => $visit,
                'visitor_id' => (int) $visitorId,
                'ip' => trim((string) ($visit['visitor']['ip'] ?? '')),
                'first_ts' => (int) $visit['first_ts'],
                'end_ts' => $endTs,
                'open' => $isOpenVisit,
            ];
        }
    }

    $groups = [];
    foreach ($pending as $index => $item) {
        $groups['v:' . $item['visitor_id']][] = $index;
        if ($item['ip'] !== '') {
            $groups['i:' . $item['ip']][] = $index;
        }
    }
    foreach ($groups as $indexes) {
        usort($indexes, static function (int $a, int $b) use ($pending): int {
            return $pending[$a]['first_ts'] <=> $pending[$b]['first_ts'];
        });
        $groupCount = count($indexes);
        for ($k = 0; $k < $groupCount - 1; $k++) {
            $cur = $indexes[$k];
            $nextTs = $pending[$indexes[$k + 1]]['first_ts'];
            if ($nextTs > $pending[$cur]['first_ts'] && ($nextTs - 1) < $pending[$cur]['end_ts']) {
                $pending[$cur]['end_ts'] = $nextTs - 1;
            }
        }
    }

    return $pending;
}

function lc_gclid_classify_pending_visits(
    array $pending,
    array $chatAtVisitor,
    array $chatAtIp,
    callable $chatInWindow
): array {
    $noChat = [];
    $chatted = [];
    foreach ($pending as $item) {
        $start = $item['first_ts'] - 120;
        $end = max($item['end_ts'], $item['first_ts']);
        $hadChat = $chatInWindow($chatAtVisitor[$item['visitor_id']] ?? [], $start, $end);
        if (!$hadChat && $item['ip'] !== '') {
            $hadChat = $chatInWindow($chatAtIp[$item['ip']] ?? [], $start, $end);
        }
        $hasAnyChat = !empty($chatAtVisitor[$item['visitor_id']])
            || ($item['ip'] !== '' && !empty($chatAtIp[$item['ip']]));
        if ($hadChat) {
            $chatted[] = $item['visit'];
        } elseif (!$hasAnyChat && empty($item['open'])) {
            $noChat[] = $item['visit'];
        }
    }
    return ['noChat' => $noChat, 'chatted' => $chatted];
}
