/**
 * admin-chat/46-attachments.js — Agent attachments
 */
    if (emojiBtn && emojiPicker && replyInput) {
        emojiBtn.addEventListener('click', function (e) {
            e.preventDefault();
            e.stopPropagation();
            if (emojiPicker.hidden) openComposeEmoji();
            else closeComposeEmoji();
        });
        emojiPicker.addEventListener('click', function (e) {
            var item = e.target.closest('[data-emoji]');
            if (!item || replyInput.disabled) return;
            e.preventDefault();
            var emoji = item.getAttribute('data-emoji') || '';
            if (!emoji) return;
            var start = replyInput.selectionStart || 0;
            var end = replyInput.selectionEnd || 0;
            var value = replyInput.value || '';
            replyInput.value = value.slice(0, start) + emoji + value.slice(end);
            saveReplyDraft(selectedId);
            autoResizeReplyInput();
            var pos = start + emoji.length;
            replyInput.focus();
            try { replyInput.setSelectionRange(pos, pos); } catch (err) {}
        });
        emojiPicker.addEventListener('wheel', function (e) {
            var grid = emojiPicker.querySelector('.lc-emoji-grid');
            if (!grid) return;
            grid.scrollTop += e.deltaY;
            e.preventDefault();
        }, { passive: false });
        document.addEventListener('click', function (e) {
            if (emojiPicker.hidden) return;
            if (e.target.closest('#lc-compose-emoji-picker') || e.target.closest('#lc-compose-emoji')) return;
            closeComposeEmoji();
        });
        document.addEventListener('keydown', function (e) {
            if (e.key === 'Escape') closeComposeEmoji();
        });
        window.addEventListener('resize', function () {
            if (!emojiPicker.hidden) placeComposeEmoji();
        });
    }

    var attachBtn = document.getElementById('lc-attach-file');
    var fileInput = document.getElementById('lc-file-input');
    var attachPreviewEl = document.getElementById('lc-attach-preview');
    var uploadBusy = false;
    var pendingAttachments = [];
    var pendingAttachSeq = 0;

    if (window.LCChatFiles && window.LC_ATTACHMENT_LIMITS) {
        window.LCChatFiles.setLimits(window.LC_ATTACHMENT_LIMITS);
        window.LCChatFiles.applyFileInput(fileInput);
    }

    function showUploadError(msg) {
        if (!messagesEl) return;
        messagesEl.insertAdjacentHTML('beforeend', '<div class="lc-msg system is-upload-error">' + esc(msg) + '</div>');
        messagesEl.scrollTop = messagesEl.scrollHeight;
    }

    function getMaxPendingAttachments() {
        return window.LCChatFiles && window.LCChatFiles.getMaxFilesPerBatch
            ? window.LCChatFiles.getMaxFilesPerBatch()
            : 5;
    }

    function revokePendingPreview(item) {
        if (item && item.previewUrl) {
            try { URL.revokeObjectURL(item.previewUrl); } catch (e) {}
        }
    }

    function clearPendingAttachment() {
        pendingAttachments.forEach(revokePendingPreview);
        pendingAttachments = [];
        if (attachPreviewEl) {
            attachPreviewEl.hidden = true;
            attachPreviewEl.innerHTML = '';
        }
    }

    function removePendingAttachment(id) {
        pendingAttachments = pendingAttachments.filter(function (item) {
            if (item.id === id) {
                revokePendingPreview(item);
                return false;
            }
            return true;
        });
        renderPendingAttachment();
    }

    function renderPendingAttachment() {
        if (!attachPreviewEl) return;
        if (!pendingAttachments.length) {
            attachPreviewEl.hidden = true;
            attachPreviewEl.innerHTML = '';
            return;
        }
        var countHtml = '<div class="lc-attach-preview-count">' + pendingAttachments.length + ' file' + (pendingAttachments.length === 1 ? '' : 's') + ' ready</div>';
        var cards = pendingAttachments.map(function (item) {
            var file = item.file;
            var name = esc(file.name || 'Attachment');
            var size = window.LCChatFiles ? window.LCChatFiles.formatSize(file.size || 0) : '';
            var label = item.label || (window.LCChatFiles ? window.LCChatFiles.getFileLabel(file) : 'FILE');
            var thumb = item.isImage && item.previewUrl
                ? '<img class="lc-attach-preview-thumb" src="' + esc(item.previewUrl) + '" alt="">'
                : '<span class="lc-attach-preview-pdf">' + esc(label) + '</span>';
            return '<div class="lc-attach-preview-card">' +
                thumb +
                '<div class="lc-attach-preview-meta">' +
                    '<strong>' + name + '</strong>' +
                    '<span>' + esc(size) + ' | ' + esc(label) + '</span>' +
                '</div>' +
                '<button type="button" class="lc-attach-preview-clear" data-remove-attach="' + item.id + '" aria-label="Remove ' + name + '"><i class="ti ti-x"></i></button>' +
            '</div>';
        }).join('');
        attachPreviewEl.innerHTML = '<div class="lc-attach-preview-list">' + countHtml + cards + '<span class="lc-attach-preview-hint">Press send to upload all</span></div>';
        attachPreviewEl.hidden = false;
        attachPreviewEl.querySelectorAll('[data-remove-attach]').forEach(function (btn) {
            btn.addEventListener('click', function () {
                var rid = parseInt(btn.getAttribute('data-remove-attach'), 10);
                if (!isNaN(rid)) removePendingAttachment(rid);
            });
        });
    }

    function queueAgentFile(file) {
        if (!file) return;
        queueAgentFiles([file]);
    }

    function queueAgentFiles(files) {
        if (!files || !files.length || !selectedId || uploadBusy || !window.LCChatFiles) return;
        if (replyInput.disabled) {
            showUploadError('You cannot send files in this chat right now.');
            return;
        }
        var max = getMaxPendingAttachments();
        var slots = max - pendingAttachments.length;
        if (slots <= 0) {
            showUploadError('Maximum ' + max + ' files per send. Remove one or send current files first.');
            return;
        }
        var batch = Array.prototype.slice.call(files, 0, slots);
        if (files.length > slots) {
            showUploadError('Only ' + slots + ' more file(s) added (max ' + max + ' per send).');
        }
        if (attachBtn) attachBtn.classList.add('is-busy');
        var chain = Promise.resolve();
        batch.forEach(function (file) {
            chain = chain.then(function () {
                return window.LCChatFiles.prepareFile(file).then(function (prepared) {
                    if (!prepared.ok) {
                        showUploadError(prepared.error || 'Invalid file');
                        return;
                    }
                    var ready = prepared.file;
                    var isImage = !!(ready.type && ready.type.indexOf('image/') === 0);
                    pendingAttachments.push({
                        id: ++pendingAttachSeq,
                        file: ready,
                        isImage: isImage,
                        previewUrl: isImage ? URL.createObjectURL(ready) : '',
                        label: window.LCChatFiles.getFileLabel(ready)
                    });
                    renderPendingAttachment();
                });
            });
        });
        chain.then(function () {
            renderPendingAttachment();
            if (replyInput) replyInput.focus();
        }).catch(function () {
            showUploadError('Unable to prepare file. Please try again.');
        }).finally(function () {
            if (attachBtn) attachBtn.classList.remove('is-busy');
        });
    }

    function sendPendingAttachment() {
        if (!pendingAttachments.length || !selectedId || uploadBusy || !window.LCChatFiles) return;
        if (replyInput.disabled) {
            showUploadError('You cannot send files in this chat right now.');
            return;
        }
        stopOwnTyping();
        sendNextPendingAttachment(replyInput.value.trim(), true);
    }
