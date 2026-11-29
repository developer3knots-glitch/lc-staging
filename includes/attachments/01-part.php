<?php
/** Split from attachments.php part 1 */
function lc_attachment_limits(): array
{
    return [
        'max_image_bytes' => 3 * 1024 * 1024,
        'max_document_bytes' => 5 * 1024 * 1024,
        'max_image_width' => 1920,
        'image_extensions' => ['jpg', 'jpeg', 'png', 'webp', 'gif'],
        'document_extensions' => ['pdf', 'doc', 'docx', 'xls', 'xlsx', 'txt', 'zip'],
        'image_mimes' => [
            'image/jpeg' => 'jpg',
            'image/pjpeg' => 'jpg',
            'image/png' => 'png',
            'image/x-png' => 'png',
            'image/webp' => 'webp',
            'image/gif' => 'gif',
        ],
        'document_mimes' => [
            'application/pdf' => 'pdf',
            'application/msword' => 'doc',
            'application/vnd.openxmlformats-officedocument.wordprocessingml.document' => 'docx',
            'application/vnd.ms-excel' => 'xls',
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' => 'xlsx',
            'text/plain' => 'txt',
            'application/zip' => 'zip',
            'application/x-zip-compressed' => 'zip',
        ],
    ];
}

function lc_attachment_schema_ready(): bool
{
    static $ready = null;
    if ($ready !== null) {
        return $ready;
    }
    try {
        lc_db()->query('SELECT attachment_path FROM messages LIMIT 1');
        $ready = true;
    } catch (Throwable $e) {
        $ready = false;
    }
    return $ready;
}

function lc_ensure_attachments_schema(): void
{
    static $done = false;
    if ($done) {
        return;
    }

    $pdo = lc_db();
    $columns = [
        'attachment_path VARCHAR(255) NULL AFTER message',
        'attachment_original_name VARCHAR(255) NULL AFTER attachment_path',
        'attachment_mime VARCHAR(100) NULL AFTER attachment_original_name',
        'attachment_size INT UNSIGNED NULL AFTER attachment_mime',
        "attachment_kind ENUM('image','document') NULL AFTER attachment_size",
    ];
    foreach ($columns as $sql) {
        try {
            $pdo->exec('ALTER TABLE messages ADD COLUMN ' . $sql);
        } catch (Throwable $e) {
            // column may already exist
        }
    }

    $dir = lc_attachment_storage_root();
    if (!is_dir($dir)) {
        mkdir($dir, 0755, true);
    }
    $htaccess = $dir . '/.htaccess';
    if (!is_file($htaccess)) {
        file_put_contents($htaccess, "<FilesMatch \"\\.(php|phtml|php3|php4|php5|phar|pl|py|cgi)$\">\n    Require all denied\n</FilesMatch>\nOptions -Indexes\n");
    }

    $done = true;
}

function lc_attachment_storage_root(): string
{
    return __DIR__ . '/../uploads/chat';
}

function lc_attachment_file_accept(): string
{
    // image/* ensures Windows file picker shows photos; extensions cover all browsers.
    return 'image/*,.jpg,.jpeg,.png,.gif,.webp,.pdf,.doc,.docx,.xls,.xlsx,.txt,.zip,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/plain,application/zip';
}

function lc_attachment_public_config(): array
{
    $limits = lc_attachment_limits();

    return [
        'max_image_bytes' => $limits['max_image_bytes'],
        'max_document_bytes' => $limits['max_document_bytes'],
        'max_image_width' => $limits['max_image_width'],
        'image_extensions' => $limits['image_extensions'],
        'document_extensions' => $limits['document_extensions'],
        'file_accept' => lc_attachment_file_accept(),
        'max_files_per_batch' => 5,
    ];
}

function lc_attachment_upload_dir(int $conversationId): string
{
    $dir = lc_attachment_storage_root() . '/' . $conversationId;
    if (!is_dir($dir)) {
        mkdir($dir, 0755, true);
    }
    $index = $dir . '/index.html';
    if (!is_file($index)) {
        file_put_contents($index, '');
    }
    return $dir;
}

function lc_attachment_validate_upload(array $file): array
{
    $limits = lc_attachment_limits();
    $error = (int) ($file['error'] ?? UPLOAD_ERR_NO_FILE);
    if ($error === UPLOAD_ERR_NO_FILE) {
        return ['ok' => false, 'error' => 'No file selected'];
    }
    if ($error !== UPLOAD_ERR_OK) {
        return ['ok' => false, 'error' => 'Upload failed. Please try again.'];
    }

    $size = (int) ($file['size'] ?? 0);
    if ($size < 1) {
        return ['ok' => false, 'error' => 'Empty file'];
    }

    $originalName = basename((string) ($file['name'] ?? 'file'));
    $originalName = preg_replace('/[^\w.\-()+\s]/', '_', $originalName) ?: 'file';
    $originalName = mb_substr($originalName, 0, 180);

    $finfo = new finfo(FILEINFO_MIME_TYPE);
    $mime = (string) $finfo->file($file['tmp_name']);
    $kind = null;
    $ext = null;
    $maxBytes = 0;

    if (isset($limits['image_mimes'][$mime])) {
        $kind = 'image';
        $ext = $limits['image_mimes'][$mime];
        $maxBytes = $limits['max_image_bytes'];
        if (!@getimagesize($file['tmp_name'])) {
            return ['ok' => false, 'error' => 'Invalid image file'];
        }
    } elseif (isset($limits['document_mimes'][$mime])) {
        $kind = 'document';
        $ext = $limits['document_mimes'][$mime];
        $maxBytes = $limits['max_document_bytes'];
    } else {
        return ['ok' => false, 'error' => 'File type not allowed. Use images, PDF, Word, Excel, TXT, or ZIP.'];
    }

    if ($size > $maxBytes) {
        $mb = round($maxBytes / 1048576, 1);
        return ['ok' => false, 'error' => 'File too large. Maximum ' . $mb . ' MB for this type.'];
    }

    $extFromName = strtolower(pathinfo($originalName, PATHINFO_EXTENSION));
    $allowedExt = $kind === 'image' ? $limits['image_extensions'] : $limits['document_extensions'];
    if ($extFromName !== '' && !in_array($extFromName, $allowedExt, true)) {
        return ['ok' => false, 'error' => 'File extension not allowed'];
    }

    return [
        'ok' => true,
        'kind' => $kind,
        'mime' => $mime,
        'ext' => $ext,
        'tmp' => $file['tmp_name'],
        'size' => $size,
        'name' => $originalName,
    ];
}
