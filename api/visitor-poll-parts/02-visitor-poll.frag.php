    $agentId = (int) ($conv['agent_id'] ?? 0);
    $convStatus = (string) ($conv['status'] ?? '');
    $agentName = trim((string) ($conv['agent_name'] ?? ''));
    $agentPublic = null;
    if ($convStatus === 'active' && $agentId > 0 && $agentName !== '') {
        $agentPublic = lc_agent_public($agentName, $conv['agent_avatar'] ?? null, $conv['agent_tagline'] ?? null);
    } else {
        $agentId = 0;
        $agentName = '';
    }

    $cursorStmt = $db->prepare('SELECT COALESCE(MAX(id), 0) FROM messages WHERE conversation_id = ?');
    $cursorStmt->execute([$conversationId]);
    $messageCursor = (int) $cursorStmt->fetchColumn();

    lc_json([
        'success' => true,
        'messages' => $messages,
        'reactions' => function_exists('lc_conversation_reactions') ? lc_conversation_reactions($conversationId) : [],
        'message_cursor' => $messageCursor,
        'receipts' => $receipts,
        'status' => $conv['status'],
        'agent_id' => $agentId,
        'is_assigned' => $agentId > 0 && $convStatus === 'active',
        'reference' => $reference,
        'agent_name' => $agentName !== '' ? $agentName : null,
        'agent' => $agentPublic,
        'agents_online' => lc_get_online_agents_count(),
        'last_visitor_read' => $lastVisitorRead,
        'last_visitor_delivery_status' => $lastStatus,
        'ticket_display_enabled' => lc_ticket_display_enabled(),
        'ticket_resume_enabled' => lc_ticket_resume_enabled(),
        'peer_typing' => !empty($typing['peer_typing']),
        'peer_typing_name' => $typing['peer_name'] ?? '',
        'transcript_requested' => trim((string) ($conv['transcript_email'] ?? '')) !== '',
        'transcript_sent' => !empty($conv['transcript_sent_at']),
        'transcript_email' => trim((string) ($conv['transcript_email'] ?? '')),
    ]);
} catch (Throwable $e) {
    error_log('visitor-poll: ' . $e->getMessage() . ' in ' . $e->getFile() . ':' . $e->getLine());
    lc_json(['success' => false, 'error' => 'Server error'], 500);
}
