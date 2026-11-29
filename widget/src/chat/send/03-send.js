/* widget/src/chat/send/03-send.js — part 3 of send.js */
        // Prefer stored token if in-memory was cleared by a settings race
        if (!chatToken) {
            chatToken = getStoredChatToken() || '';
        }
        postVisitorMessage(msg, tempId, wasClosed, sendBtn, false);
    }
