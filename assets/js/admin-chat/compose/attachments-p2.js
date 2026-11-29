/**
 * admin-chat/46-attachments-p2.js — Agent attachments (part 2)
 */
    function sendNextPendingAttachment(caption, isFirst) {
        if (!pendingAttachments.length || !selectedId) {
            uploadBusy = false;
            if (attachBtn) attachBtn.classList.remove('is-busy');
            renderPendingAttachment();
            return;
        }
        uploadBusy = true;
        if (attachBtn) attachBtn.classList.add('is-busy');
        var item = pendingAttachments[0];
        var useCaption = isFirst ? caption : '';

        window.LCChatFiles.upload({
            role: 'agent',
            baseUrl: base,
            conversationId: selectedId,
            file: item.file,
            caption: useCaption
        }).then(function (data) {
            if (data && data.success) {
                revokePendingPreview(item);
                pendingAttachments.shift();
                if (isFirst) replyInput.value = '';
                stickToBottom = true;
                pollMessages();
                if (pendingAttachments.length) {
                    sendNextPendingAttachment('', false);
                    return;
                }
                uploadBusy = false;
                if (attachBtn) attachBtn.classList.remove('is-busy');
                renderPendingAttachment();
                return;
            }
            uploadBusy = false;
            if (attachBtn) attachBtn.classList.remove('is-busy');
            showUploadError((data && data.error) || 'Upload failed');
        }).catch(function () {
            uploadBusy = false;
            if (attachBtn) attachBtn.classList.remove('is-busy');
            showUploadError('Upload failed. Please try again.');
        });
    }
