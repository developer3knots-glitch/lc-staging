/**
 * assets/js/lc-chat-attachments/02-lc-chat-attachments.js — split from lc-chat-attachments.js
 */
    function compressImage(file) {
        return new Promise(function (resolve, reject) {
            if (!file || !isImageFile(file)) {
                resolve(file);
                return;
            }
            if (file.type === 'image/gif' || ext(file.name) === 'gif') {
                resolve(file);
                return;
            }

            var reader = new FileReader();
            reader.onerror = reject;
            reader.onload = function (ev) {
                var img = new Image();
                img.onerror = function () { resolve(file); };
                img.onload = function () {
                    var maxW = defaults.max_image_width || 1920;
                    var w = img.width;
                    var h = img.height;
                    if (w > maxW) {
                        h = Math.round(h * (maxW / w));
                        w = maxW;
                    }
                    var canvas = document.createElement('canvas');
                    canvas.width = w;
                    canvas.height = h;
                    var ctx = canvas.getContext('2d');
                    ctx.drawImage(img, 0, 0, w, h);
                    canvas.toBlob(function (blob) {
                        if (!blob) {
                            resolve(file);
                            return;
                        }
                        if (blob.size >= file.size && file.size <= defaults.max_image_bytes) {
                            resolve(file);
                            return;
                        }
                        var outName = (file.name || 'screenshot').replace(/\.[^.]+$/, '') + '.jpg';
                        resolve(new File([blob], outName, { type: 'image/jpeg', lastModified: Date.now() }));
                    }, 'image/jpeg', 0.82);
                };
                img.src = ev.target.result;
            };
            reader.readAsDataURL(file);
        });
    }

    function prepareFile(file) {
        var check = validateFile(file);
        if (!check.ok) {
            return Promise.resolve(check);
        }
        if (check.isImage) {
            return compressImage(file).then(function (compressed) {
                var again = validateFile(compressed);
                return again.ok ? { ok: true, file: compressed } : again;
            });
        }
        return Promise.resolve({ ok: true, file: file });
    }

    function isDuplicateAttachCaption(messageText, attachment) {
        var text = String(messageText || '').trim();
        var name = String((attachment && attachment.name) || '').trim();
        if (!text || !name) return false;
        return text.toLowerCase() === name.toLowerCase();
    }

    function renderDocumentAttachHtml(classPrefix, url, attachment) {
        var label = attachmentDocLabel(attachment);
        var iconClass = classPrefix + '-attach-file-icon';
        var isAdmin = classPrefix === 'lc-chat';
        var iconInner = isAdmin
            ? '<i class="ti ti-file-description"></i>'
            : esc(label);
        return '<a class="' + classPrefix + '-attach-file" href="' + esc(url) + '" target="_blank" rel="noopener">'
            + '<span class="' + iconClass + '">' + iconInner + '</span>'
            + '<span class="' + classPrefix + '-attach-file-body">'
            + '<strong>' + esc(attachment.name || 'Document') + '</strong>'
            + '<span>' + esc(formatSize(attachment.size)) + ' | ' + esc(label) + '</span>'
            + '</span></a>';
    }

    function renderAttachmentHtml(attachment, messageText) {
        if (!attachment || !attachment.url) {
            return linkifyText(messageText || '');
        }
        var html = '';
        if (messageText && !isDuplicateAttachCaption(messageText, attachment)) {
            html += '<div class="lc-chat-text">' + linkifyText(messageText) + '</div>';
        }
        if (attachment.kind === 'image') {
            html += '<a class="lc-chat-attach-image" href="' + esc(attachment.url) + '" target="_blank" rel="noopener">';
            html += '<img src="' + esc(attachment.url) + '" alt="' + esc(attachment.name || 'Image') + '" loading="lazy">';
            html += '</a>';
        } else {
            html += renderDocumentAttachHtml('lc-chat', attachment.url, attachment);
        }
        return html;
    }

    function renderWidgetAttachmentHtml(attachment, messageText) {
        if (!attachment || !attachment.url) {
            return linkifyText(messageText || '');
        }
        var html = '';
        if (messageText && !isDuplicateAttachCaption(messageText, attachment)) {
            html += '<div class="lcw-chat-text">' + linkifyText(messageText) + '</div>';
        }
        var name = attachment.name || (attachment.kind === 'image' ? 'Image' : 'File');
        var label = attachmentDocLabel(attachment);
        var meta = formatSize(attachment.size) + ' · ' + label;
        html += '<a class="lcw-attach-link" href="' + esc(attachment.url) + '" target="_blank" rel="noopener noreferrer">'
            + '<span class="lcw-attach-link-icon" aria-hidden="true">'
            + '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48"/></svg>'
            + '</span>'
            + '<span class="lcw-attach-link-text">'
            + '<strong>' + esc(name) + '</strong>'
            + '<span>' + esc(meta) + '</span>'
            + '</span></a>';
        return html;
    }

    function upload(options) {
        options = options || {};
        var prepared = options.file;
        var form = new FormData();
        form.append('file', prepared);
        form.append('conversation_id', String(options.conversationId || ''));
        if (options.caption) {
            form.append('caption', options.caption);
        }
        if (options.visitorUid) {
            form.append('visitor_uid', options.visitorUid);
        }
        if (options.chatToken) {
            form.append('chat_token', options.chatToken);
        }
        if (options.websiteUrl !== undefined) {
            form.append('website_url', options.websiteUrl || '');
        }
        if (options.widgetLoadedAt) {
            form.append('widget_loaded_at', String(options.widgetLoadedAt));
        }

        var url = options.role === 'agent'
            ? options.baseUrl + '/api/agent-upload.php'
            : options.baseUrl + '/api/visitor-upload.php';

        var fetchHeaders = {};
        if ((options.baseUrl || '').indexOf('ngrok') !== -1) {
            fetchHeaders['ngrok-skip-browser-warning'] = '1';
        }

        return fetch(url, {
            method: 'POST',
            credentials: options.role === 'agent' ? 'same-origin' : 'omit',
            headers: fetchHeaders,
            body: form
        }).then(function (r) { return r.json(); });
    }

    function getMaxFilesPerBatch() {
        return parseInt(defaults.max_files_per_batch, 10) || MAX_FILES_PER_BATCH;
    }

    global.LCChatFiles = {
        MAX_FILES_PER_BATCH: MAX_FILES_PER_BATCH,
        setLimits: setLimits,
        getFileAccept: getFileAccept,
        applyFileInput: applyFileInput,
        validateFile: validateFile,
        compressImage: compressImage,
        prepareFile: prepareFile,
        formatSize: formatSize,
        getFileLabel: getFileLabel,
        getMaxFilesPerBatch: getMaxFilesPerBatch,
        linkifyText: linkifyText,
        renderAttachmentHtml: renderAttachmentHtml,
        renderWidgetAttachmentHtml: renderWidgetAttachmentHtml,
        upload: upload
    };
})(typeof window !== 'undefined' ? window : this);
