<?php
/** Pack / filter / row-format helpers for gclid visits-without-chat. */

function lc_gclid_pack_visits(array $visits, string $search, int $limit): array
{
    $search = trim($search);
    if ($search !== '') {
        $needle = function_exists('mb_strtolower') ? mb_strtolower($search) : strtolower($search);
        $visits = array_values(array_filter($visits, static function (array $visit) use ($needle): bool {
            $parts = [
                (string) ($visit['visitor']['ip'] ?? ''),
                (string) ($visit['visitor']['visitor_name'] ?? ''),
                (string) ($visit['visitor']['visitor_email'] ?? ''),
                (string) ($visit['gclid'] ?? ''),
            ];
            foreach ($visit['pages'] as $page) {
                $parts[] = (string) ($page['page_url'] ?? '');
                $parts[] = (string) ($page['page_title'] ?? '');
            }
            $hay = function_exists('mb_strtolower') ? mb_strtolower(implode(' ', $parts)) : strtolower(implode(' ', $parts));
            return $needle !== '' && strpos($hay, $needle) !== false;
        }));
    }
    usort($visits, static function (array $a, array $b): int {
        return ((int) $b['first_ts']) <=> ((int) $a['first_ts']);
    });
    if (count($visits) > $limit) {
        $visits = array_slice($visits, 0, $limit);
    }
    return $visits;
}

function lc_gclid_visits_to_rows(array $visits): array
{
    $pagePath = static function (string $pageUrl): string {
        if ($pageUrl === '') {
            return '';
        }
        $parsed = parse_url($pageUrl);
        if (!is_array($parsed) || empty($parsed['path'])) {
            return $pageUrl;
        }
        $path = (string) $parsed['path'];
        if (!empty($parsed['query'])) {
            $path .= '?' . $parsed['query'];
        }
        return $path;
    };

    $out = [];
    foreach ($visits as $visit) {
        $first = $visit['pages'][0];
        $last = $visit['pages'][count($visit['pages']) - 1];
        $visitor = $visit['visitor'];
        $name = trim((string) ($visitor['visitor_name'] ?? ''));
        if ($name === '') {
            $name = 'Visitor';
        }
        $firstTs = (int) $visit['first_ts'];
        $lastTs = (int) $visit['last_ts'];
        $endTs = $lastTs;
        $pageDur = isset($last['duration_seconds']) && $last['duration_seconds'] !== null && $last['duration_seconds'] !== ''
            ? (int) $last['duration_seconds']
            : 0;
        if ($pageDur > 0) {
            $endTs += $pageDur;
        }
        $leftRaw = trim((string) ($visitor['left_site_at'] ?? ''));
        $leftTs = $leftRaw !== '' ? strtotime($leftRaw . ' UTC') : false;
        if ($leftTs !== false && $leftTs >= $firstTs && $leftTs >= $lastTs && $leftTs <= ($lastTs + 7200)) {
            $endTs = $leftTs;
        }
        $seconds = max(0, $endTs - $firstTs);
        $url = (string) ($first['page_url'] ?? '');
        $visitedRaw = trim((string) ($first['visited_at'] ?? ''));
        $out[] = [
            'id' => (int) ($first['id'] ?? 0),
            'visitor_id' => (int) ($first['visitor_id'] ?? 0),
            'ip' => (string) ($visitor['ip'] ?? ''),
            'name' => $name,
            'initials' => function_exists('lc_avatar_initials') ? lc_avatar_initials($name) : 'V',
            'country' => (string) ($visitor['country'] ?? ''),
            'clicks' => count($visit['pages']),
            'page_url' => $url,
            'page_path' => $pagePath($url),
            'page_title' => (string) ($first['page_title'] ?? ''),
            'gclid' => (string) $visit['gclid'],
            'visited_at' => ($visitedRaw !== '' && function_exists('lc_to_iso8601')) ? lc_to_iso8601($visitedRaw) : null,
            'arrived_at' => ($visitedRaw !== '' && function_exists('lc_to_iso8601')) ? lc_to_iso8601($visitedRaw) : lc_utc_ts_to_iso($firstTs),
            'left_at' => lc_utc_ts_to_iso($endTs),
            'duration_seconds' => $seconds,
            'duration_label' => lc_format_duration_label($seconds) ?: '0s',
            'duration_live' => false,
        ];
    }
    return $out;
}
