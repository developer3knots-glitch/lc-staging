/* widget/src/chat/attachments/02-attachments.js — part 2 of attachments.js */
        window.LCChatFiles.upload({
            role: 'visitor',
            baseUrl: siteUrl,
            conversationId: conversationId,
            file: item.file,
            caption: useCaption,
            visitorUid: visitorUid,
            chatToken: chatToken,
            websiteUrl: readHoneypotField('lc-honeypot'),
            widgetLoadedAt: widgetLoadedAt
        }).then(function (data) {
            if (data && data.success) {
                resumeDraftSend = false;
                if (wasClosed || data.reopened) {
                    markChatContinuedFromClosed(data, { fromVisitorAction: true });
                }
                revokePendingPreview(item);
                pendingAttachments.shift();
                if (isFirst && input) {
                    input.value = '';
                    autoResizeTextarea(input);
                }
                if (data.message && data.message.id) {
                    appendMessage(data.message, { forceScroll: true });
                    advanceLastMsgId(data.message.id);
                } else {
                    pollMessages(false);
                }
                if (pendingAttachments.length) {
                    sendNextPendingAttachment('', false);
                    return;
                }
                visitorUploadBusy = false;
                if (attachBtn) attachBtn.classList.remove('is-busy');
                if (sendBtn) sendBtn.classList.remove('is-sending');
                renderPendingAttachment();
                return;
            }
            visitorUploadBusy = false;
            if (attachBtn) attachBtn.classList.remove('is-busy');
            if (sendBtn) sendBtn.classList.remove('is-sending');
            if (resumeDraftSend) {
                resumeDraftSend = false;
                showResumeComposer();
            }
            appendMessage({ sender_type: 'system', message: (data && data.error) || 'Upload failed' });
        }).catch(function () {
            visitorUploadBusy = false;
            if (attachBtn) attachBtn.classList.remove('is-busy');
            if (sendBtn) sendBtn.classList.remove('is-sending');
            if (resumeDraftSend) {
                resumeDraftSend = false;
                showResumeComposer();
            }
            appendMessage({ sender_type: 'system', message: 'Upload failed. Please try again.' });
        });
    }
