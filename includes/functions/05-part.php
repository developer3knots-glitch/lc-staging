<?php
/** Split from functions.php part 5 */
function lc_agent_can_view_conversation(array $agent, array $conv): bool
{
    if (!lc_agent_can_access_conversation($agent, $conv)) {
        return false;
    }

    $agentId = (int) $agent['id'];
    $assignedId = (int) ($conv['agent_id'] ?? 0);
    $status = (string) ($conv['status'] ?? '');

    if ($assignedId === $agentId) {
        return true;
    }

    if ($status === 'waiting') {
        return true;
    }

    if ($status === 'active') {
        return true;
    }

    // Closed chats in this workspace are read-only history (assigned or unassigned).
    if ($status === 'closed') {
        return true;
    }

    return false;
}

function lc_agent_can_handle_conversation(array $agent, array $conv): bool
{
    if (($conv['status'] ?? '') === 'closed') {
        return false;
    }

    $agentId = (int) $agent['id'];
    $assignedId = (int) ($conv['agent_id'] ?? 0);
    $status = (string) ($conv['status'] ?? '');

    if ($assignedId === $agentId) {
        return true;
    }

    // Unassigned inbox (waiting OR active with no agent) — any workspace agent may claim/close
    if ($assignedId === 0 && ($status === 'waiting' || $status === 'active')) {
        return lc_agent_can_access_conversation($agent, $conv);
    }

    return false;
}

function lc_agent_can_close_conversation(array $agent, array $conv): bool
{
    if (($conv['status'] ?? '') === 'closed') {
        return false;
    }

    return lc_agent_can_handle_conversation($agent, $conv);
}

function lc_agent_inbox_sql(array $agent, string $tab, string $alias = 'c'): array
{
    $agentId = (int) $agent['id'];
    $isAdmin = (string) ($agent['role'] ?? '') === 'admin';
    $brandId = lc_agent_brand_id($agent);
    $accountId = lc_agent_account_id($agent);
    $a = $alias;
    if (function_exists('lc_ensure_supervisors_schema')) {
        lc_ensure_supervisors_schema();
    }
    if (function_exists('lc_ensure_conversation_notes_schema')) {
        lc_ensure_conversation_notes_schema();
    }

    if ($brandId === null) {
        $accountFilter = '';
        $accountParams = [];
        if ($accountId > 0) {
            $accountFilter = " AND {$a}.brand_id IN (SELECT id FROM brands WHERE account_id = ?)";
            $accountParams = [$accountId];
        } else {
            // No workspace - show nothing (never leak other tenants)
            return ['1=0', []];
        }

        if ($tab === 'search') {
            return ['1=1' . $accountFilter, $accountParams];
        }

        if ($tab === 'waiting') {
            // Unassigned / incoming only. Supervised chats live on the All tab.
            return [
                "({$a}.status = 'waiting' OR ({$a}.status = 'active' AND ({$a}.agent_id IS NULL OR {$a}.agent_id = 0)))" . $accountFilter,
                $accountParams,
            ];
        }
        if ($tab === 'active') {
            return [
                "{$a}.status = 'active' AND {$a}.agent_id = ?" . $accountFilter,
                array_merge([$agentId], $accountParams),
            ];
        }

        // Closed stays on All while visitor is still on-site (browsing / tab / minimized).
        // left_site_at alone is not enough — last_seen after leave clears engagement Left.
        $closedBrowsing = "({$a}.status = 'closed' AND v.last_seen >= DATE_SUB(UTC_TIMESTAMP(), INTERVAL 30 MINUTE)"
            . " AND (v.left_site_at IS NULL OR v.last_seen > v.left_site_at))";

        if ($isAdmin) {
            return [
                "({$a}.status IN ('waiting','active') OR {$closedBrowsing})" . $accountFilter,
                $accountParams,
            ];
        }

        return [
            "(({$a}.status = 'active' AND {$a}.agent_id = ?) OR {$a}.status = 'waiting' OR ({$a}.status = 'active' AND ({$a}.agent_id IS NULL OR {$a}.agent_id = 0)) OR ({$a}.status = 'active' AND {$a}.agent_id != ? AND {$a}.id IN (SELECT conversation_id FROM conversation_supervisors WHERE agent_id = ? AND dismissed_at IS NULL)) OR {$closedBrowsing})" . $accountFilter,
            array_merge([$agentId, $agentId, $agentId], $accountParams),
        ];
    }

    // Scoped agent: also enforce account if present
    $extra = " AND {$a}.brand_id = ?";
    $extraParams = [$brandId];
    if ($accountId > 0) {
        $extra .= " AND {$a}.brand_id IN (SELECT id FROM brands WHERE account_id = ?)";
        $extraParams[] = $accountId;
    }

    if ($tab === 'search') {
        return ['1=1' . $extra, $extraParams];
    }

    if ($tab === 'waiting') {
        // Unassigned / incoming only. Supervised chats live on the All tab.
        return [
            "({$a}.status = 'waiting' OR ({$a}.status = 'active' AND ({$a}.agent_id IS NULL OR {$a}.agent_id = 0)))" . $extra,
            $extraParams,
        ];
    }
    if ($tab === 'active') {
        return [
            "{$a}.status = 'active' AND {$a}.agent_id = ?" . $extra,
            array_merge([$agentId], $extraParams),
        ];
    }

    $closedBrowsing = "({$a}.status = 'closed' AND v.last_seen >= DATE_SUB(UTC_TIMESTAMP(), INTERVAL 30 MINUTE)"
        . " AND (v.left_site_at IS NULL OR v.last_seen > v.left_site_at))";

    if ($isAdmin) {
        return [
            "({$a}.status IN ('waiting','active') OR {$closedBrowsing})" . $extra,
            $extraParams,
        ];
    }

    return [
        "(({$a}.status = 'active' AND {$a}.agent_id = ?) OR {$a}.status = 'waiting' OR ({$a}.status = 'active' AND ({$a}.agent_id IS NULL OR {$a}.agent_id = 0)) OR ({$a}.status = 'active' AND {$a}.agent_id != ? AND {$a}.id IN (SELECT conversation_id FROM conversation_supervisors WHERE agent_id = ? AND dismissed_at IS NULL)) OR {$closedBrowsing})" . $extra,
        array_merge([$agentId, $agentId, $agentId], $extraParams),
    ];
}

function lc_agent_can_transfer_conversation(array $agent, array $conv): bool
{
    if (($conv['status'] ?? '') !== 'active') {
        return false;
    }
    if (!lc_agent_can_access_conversation($agent, $conv)) {
        return false;
    }

    return (int) ($conv['agent_id'] ?? 0) === (int) $agent['id'];
}

function lc_agent_can_serve_brand(?int $agentBrandId, int $conversationBrandId): bool
{
    if ($conversationBrandId < 1) {
        return true;
    }
    if ($agentBrandId === null) {
        return true;
    }

    return $agentBrandId === $conversationBrandId;
}
