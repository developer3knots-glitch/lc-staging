/**
 * chat/new-chat/04-from-idle.js — Let's chat → blank new session (no history)
 */
    /** Idle / Let's chat when there is no live active|waiting ticket to resume. */
    function beginFreshChatFromIdle() {
        forceNewChat = true;
        pendingResumeConvId = null;
        serverLiveConversationId = 0;
        serverLiveConversationStatus = '';
        persistConversationId(null);
        persistChatToken('');
        hideIdleIntro();
        showFreshComposer();
    }

    /**
     * widget-init returned a closed ticket during Start-a-new-chat — stay on
     * blank composer; never flash Thanks with prior history.
     */
    function rejectClosedBootForFreshNewChat() {
        forceNewChat = true;
        conversationId = null;
        chatToken = '';
        chatClosed = false;
        lastClosedBy = '';
        persistConversationId(null);
        persistChatToken('');
        hideChatLoading();
        try { showFreshComposer(); } catch (eFreshClosed) {
            paintFreshNewChatTranscript();
            showChatView();
        }
    }
