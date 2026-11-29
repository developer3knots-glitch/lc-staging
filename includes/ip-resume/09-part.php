<?php
/** Split from ip-resume.php part 9 */
function lc_enrich_returning_visitor_flags(array $row): array
{
    lc_ensure_returning_visitor_schema();

    $is = !empty($row['is_returning']);
    $prior = (int) ($row['prior_chat_count'] ?? 0);
    $cid = (int) ($row['id'] ?? 0);

    if (!$is && $cid > 0) {
        $brandId = (int) ($row['brand_id'] ?? 0);
        $ip = trim((string) ($row['visitor_ip'] ?? ''));
        $email = trim((string) ($row['visitor_email'] ?? ''));
        $visitorId = (int) ($row['visitor_id'] ?? 0);

        if ($brandId > 0) {
            $det = lc_detect_returning_visitor($ip, $email, $brandId, $cid);
            if (!empty($det['is_returning'])) {
                $is = true;
                $prior = max($prior, (int) ($det['prior_count'] ?? 0), 1);
            }
        }

        if (!$is && $visitorId > 0) {
            try {
                $stmt = lc_db()->prepare('SELECT COUNT(*) FROM conversations WHERE visitor_id = ? AND id <> ?');
                $stmt->execute([$visitorId, $cid]);
                $other = (int) $stmt->fetchColumn();
                if ($other > 0) {
                    $is = true;
                    $prior = max($prior, $other);
                }
            } catch (Throwable $e) {
            }
        }

        // Same-IP merge deletes prior rows — still treat as returning if merge note exists
        if (!$is) {
            try {
                $stmt = lc_db()->prepare("
                    SELECT message FROM messages
                    WHERE conversation_id = ? AND sender_type = 'system'
                      AND message LIKE 'Merged %earlier chat%'
                    ORDER BY id DESC LIMIT 1
                ");
                $stmt->execute([$cid]);
                $msg = (string) ($stmt->fetchColumn() ?: '');
                if ($msg !== '') {
                    $is = true;
                    if (preg_match('/Merged\s+(\d+)\s+earlier/i', $msg, $m)) {
                        $prior = max($prior, (int) $m[1], 1);
                    } else {
                        $prior = max($prior, 1);
                    }
                }
            } catch (Throwable $e) {
            }
        }

        if (!$is && $visitorId > 0 && function_exists('lc_visitor_return_known') && lc_visitor_return_known($visitorId)) {
            $is = true;
            $prior = max($prior, 1);
        }

        if ($is) {
            lc_mark_conversation_returning($cid, max(1, $prior));
            if ($visitorId > 0 && function_exists('lc_mark_visitor_return_known')) {
                lc_mark_visitor_return_known($visitorId);
            }
        }
    }

    if ($is && $prior < 1) {
        $prior = 1;
    }
    $row['is_returning'] = $is;
    $row['prior_chat_count'] = $prior;
    $row['visitor_kind'] = $is ? 'returning' : 'new';
    return $row;
}
