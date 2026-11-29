/**
 * assets/js/lc-chat-attachments/01-lc-chat-attachments.js — split from lc-chat-attachments.js
 */

    var MAX_FILES_PER_BATCH = 5;

    var FILE_ACCEPT = 'image/*,.jpg,.jpeg,.png,.gif,.webp,.pdf,.doc,.docx,.xls,.xlsx,.txt,.zip,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/plain,application/zip';

    var DOC_LABELS = {
        pdf: 'PDF',
        doc: 'DOC',
        docx: 'DOCX',
        xls: 'XLS',
        xlsx: 'XLSX',
        txt: 'TXT',
        zip: 'ZIP'
    };

    var defaults = {
        max_image_bytes: 3145728,
        max_document_bytes: 5242880,
        max_image_width: 1920,
        image_extensions: ['jpg', 'jpeg', 'png', 'webp', 'gif'],
        document_extensions: ['pdf', 'doc', 'docx', 'xls', 'xlsx', 'txt', 'zip'],
        file_accept: FILE_ACCEPT,
        max_files_per_batch: MAX_FILES_PER_BATCH
    };

    function setLimits(limits) {
        if (!limits) return;
        Object.keys(defaults).forEach(function (key) {
            if (limits[key] !== undefined) {
                defaults[key] = limits[key];
            }
        });
    }

    function getFileAccept() {
        return defaults.file_accept || FILE_ACCEPT;
    }

    function applyFileInput(input) {
        if (!input) return;
        input.setAttribute('accept', getFileAccept());
        input.setAttribute('multiple', 'multiple');
    }

    function trimLinkTail(url) {
        var trail = '';
        while (url.length) {
            var ch = url.charAt(url.length - 1);
            if (ch === ')') {
                var open = (url.match(/\(/g) || []).length;
                var close = (url.match(/\)/g) || []).length;
                if (close <= open) break;
            } else if ('.,!?;:'.indexOf(ch) === -1) {
                break;
            }
            trail = ch + trail;
            url = url.slice(0, -1);
        }
        return { url: url, trail: trail };
    }

    function linkHref(url) {
        var href = /^https?:\/\//i.test(url) ? url : ('https://' + url);
        if (!/^https?:\/\//i.test(href)) return '';
        if (/^https?:\/\/(?:www\.)?$/i.test(href)) return '';
        return href;
    }

    function linkifyText(text) {
        var raw = String(text || '');
        if (!raw) return '';
        var re = /(?:https?:\/\/|www\.)[^\s<>"']+/gi;
        var html = '';
        var last = 0;
        var match;
        while ((match = re.exec(raw)) !== null) {
            html += esc(raw.slice(last, match.index));
            var trimmed = trimLinkTail(match[0]);
            var href = linkHref(trimmed.url);
            if (!href) {
                html += esc(match[0]);
            } else {
                html += '<a class="lc-msg-link" href="' + esc(href) + '" target="_blank" rel="noopener noreferrer">' + esc(trimmed.url) + '</a>' + esc(trimmed.trail);
            }
            last = match.index + match[0].length;
        }
        html += esc(raw.slice(last));
        return html;
    }

    function esc(text) {
        var d = document.createElement('div');
        d.textContent = text || '';
        return d.innerHTML;
    }

    function formatSize(bytes) {
        bytes = parseInt(bytes, 10) || 0;
        if (bytes < 1024) return bytes + ' B';
        if (bytes < 1048576) return (bytes / 1024).toFixed(1) + ' KB';
        return (bytes / 1048576).toFixed(1) + ' MB';
    }

    function ext(name) {
        var parts = (name || '').split('.');
        return parts.length > 1 ? parts.pop().toLowerCase() : '';
    }

    function isImageFile(file) {
        if (!file) return false;
        if ((file.type || '').indexOf('image/') === 0) return true;
        return defaults.image_extensions.indexOf(ext(file.name)) !== -1;
    }

    function isDocumentFile(file) {
        if (!file) return false;
        return defaults.document_extensions.indexOf(ext(file.name)) !== -1
            || (file.type && (
                file.type === 'application/pdf'
                || file.type.indexOf('officedocument') !== -1
                || file.type === 'application/msword'
                || file.type === 'application/vnd.ms-excel'
                || file.type === 'text/plain'
                || file.type === 'application/zip'
                || file.type === 'application/x-zip-compressed'
            ));
    }

    function getFileLabel(fileOrName) {
        var name = typeof fileOrName === 'string' ? fileOrName : (fileOrName && fileOrName.name) || '';
        var e = ext(name);
        if (DOC_LABELS[e]) return DOC_LABELS[e];
        if (isImageFile(typeof fileOrName === 'string' ? { name: name } : fileOrName)) return 'IMG';
        return (e || 'FILE').toUpperCase();
    }

    function attachmentDocLabel(attachment) {
        if (!attachment) return 'FILE';
        if (attachment.kind === 'image') return 'IMG';
        var name = attachment.name || '';
        var e = ext(name);
        if (DOC_LABELS[e]) return DOC_LABELS[e];
        if ((attachment.mime || '').indexOf('pdf') !== -1) return 'PDF';
        return (e || 'FILE').toUpperCase();
    }

    function validateFile(file) {
        if (!file) {
            return { ok: false, error: 'No file selected' };
        }

        var image = isImageFile(file);
        var document = isDocumentFile(file);
        if (!image && !document) {
            return { ok: false, error: 'File type not allowed. Use images, PDF, Word, Excel, TXT, or ZIP.' };
        }

        var maxBytes = image ? defaults.max_image_bytes : defaults.max_document_bytes;
        if (file.size > maxBytes) {
            return { ok: false, error: 'File too large. Max ' + formatSize(maxBytes) + '.' };
        }

        return { ok: true, isImage: image };
    }
