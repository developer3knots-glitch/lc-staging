<?php
/** Split from tickets.php part 2 */
function lc_parse_conversation_reference(string $input): ?int
{
    $input = strtoupper(trim($input));
    if ($input === '') {
        return null;
    }

    lc_ensure_ticket_schema();

    $prefix = preg_quote(lc_ticket_prefix(), '/');
    if (preg_match('/\b' . $prefix . '-\d{8}-(\d+)\b/', $input, $matches)) {
        return (int) $matches[1];
    }

    if (preg_match('/^\d+$/', $input)) {
        return (int) $input;
    }

    if (lc_ticket_schema_ready()) {
        $stmt = lc_db()->prepare('SELECT id FROM conversations WHERE ticket_reference = ? LIMIT 1');
        $stmt->execute([$input]);
        $id = $stmt->fetchColumn();
        if ($id) {
            return (int) $id;
        }
    }

    return null;
}

function lc_ticket_display_enabled(?int $accountId = null): bool
{
    if ($accountId === null) {
        $accountId = function_exists('lc_current_account_id') ? lc_current_account_id() : 0;
    }
    if ($accountId > 0) {
        return lc_account_setting($accountId, 'ticket_display_enabled', '0') === '1';
    }
    return lc_setting('ticket_display_enabled', '0') === '1';
}

function lc_ticket_resume_enabled(?int $accountId = null): bool
{
    if ($accountId === null) {
        $accountId = function_exists('lc_current_account_id') ? lc_current_account_id() : 0;
    }
    if ($accountId > 0) {
        return lc_account_setting($accountId, 'ticket_resume_enabled', '0') === '1';
    }
    return lc_setting('ticket_resume_enabled', '0') === '1';
}

function lc_prechat_form_enabled(?int $accountId = null): bool
{
    if ($accountId === null) {
        $accountId = function_exists('lc_current_account_id') ? lc_current_account_id() : 0;
    }
    if ($accountId > 0) {
        return lc_account_setting($accountId, 'prechat_form_enabled', '0') === '1';
    }
    return lc_setting('prechat_form_enabled', '0') === '1';
}

function lc_conversation_reference_message(int $conversationId, ?string $startedAt = null): string
{
    $ref = lc_conversation_reference($conversationId, $startedAt);

    return 'Your support ticket reference is ' . $ref . '. Please save this number, and when you return, share it so we can continue this same conversation without starting over.';
}

function lc_resume_conversation_by_ticket(string $ticketInput, string $email, int $brandId, int $currentVisitorId): array
{
    lc_ensure_ticket_schema();
    lc_ensure_brands_schema();

    $email = strtolower(trim($email));
    if ($email === '' || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
        return ['ok' => false, 'error' => 'Valid email is required'];
    }

    $ticketInput = trim($ticketInput);
    if ($ticketInput === '') {
        return ['ok' => false, 'error' => 'Ticket reference is required'];
    }

    $convId = lc_parse_conversation_reference($ticketInput);
    if ($convId === null) {
        return ['ok' => false, 'error' => 'We could not find that ticket. Check the number and try again.'];
    }

    $conv = lc_get_conversation($convId);
    if (!$conv || (int) ($conv['brand_id'] ?? 0) !== $brandId) {
        return ['ok' => false, 'error' => 'We could not find that ticket. Check the number and try again.'];
    }

    $storedEmail = strtolower(trim((string) ($conv['visitor_email'] ?? '')));
    if ($storedEmail !== '' && $storedEmail !== $email) {
        return ['ok' => false, 'error' => 'Ticket and email do not match. Please check your details.'];
    }

    $db = lc_db();
    $reference = lc_conversation_reference($convId, $conv['started_at'] ?? null);

    if ((int) $conv['visitor_id'] !== $currentVisitorId) {
        $db->prepare('UPDATE conversations SET visitor_id = ? WHERE id = ?')->execute([$currentVisitorId, $convId]);
        $db->prepare('
            UPDATE visitors
            SET email = ?, name = COALESCE(NULLIF(name, ""), ?)
            WHERE id = ?
        ')->execute([
            $email,
            trim((string) ($conv['visitor_name'] ?? '')),
            $currentVisitorId,
        ]);
    }

    $status = (string) $conv['status'];
    $hadAgent = (int) ($conv['agent_id'] ?? 0) > 0;
    $requeue = $status === 'closed' || $status === 'active' || $hadAgent;
    if ($requeue) {
        $status = 'waiting';
        $db->prepare('UPDATE conversations SET status = ?, agent_id = NULL, accepted_at = NULL, closed_at = NULL WHERE id = ?')
            ->execute([$status, $convId]);
        if (function_exists('lc_clear_conversation_transfer_flag')) {
            lc_clear_conversation_transfer_flag($convId);
        }
        if (function_exists('lc_clear_transcript_request')) {
            lc_clear_transcript_request($convId);
        }
        lc_add_system_message(
            $convId,
            'Visitor resumed this conversation using ticket ' . $reference . '.'
        );
    } elseif ($status === 'waiting') {
        $db->prepare('UPDATE conversations SET agent_id = NULL, accepted_at = NULL WHERE id = ?')
            ->execute([$convId]);
    }

    lc_touch_conversation($convId);

    return [
        'ok' => true,
        'conversation_id' => $convId,
        'status' => $status,
        'reference' => $reference,
    ];
}
