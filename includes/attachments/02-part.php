<?php
/** Split from attachments.php part 2 */
function lc_attachment_image_ext(string $mime): string
{
    return match ($mime) {
        'image/jpeg', 'image/pjpeg' => 'jpg',
        'image/png', 'image/x-png' => 'png',
        'image/webp' => 'webp',
        'image/gif' => 'gif',
        default => 'jpg',
    };
}

function lc_attachment_store_image_raw(string $tmpPath, string $mime, int $conversationId): array
{
    $ext = lc_attachment_image_ext($mime);
    $filename = 'f_' . bin2hex(random_bytes(12)) . '.' . $ext;
    $dest = lc_attachment_upload_dir($conversationId) . '/' . $filename;
    $moved = is_uploaded_file($tmpPath)
        ? @move_uploaded_file($tmpPath, $dest)
        : @copy($tmpPath, $dest);
    if (!$moved || !is_file($dest)) {
        return ['ok' => false, 'error' => 'Unable to save image'];
    }

    return [
        'ok' => true,
        'path' => 'uploads/chat/' . $conversationId . '/' . $filename,
        'mime' => $mime,
        'size' => (int) filesize($dest),
    ];
}

function lc_attachment_store_image(string $tmpPath, string $mime, int $conversationId): array
{
    $canProcess = function_exists('imagecreatetruecolor')
        && function_exists('imagejpeg')
        && function_exists('imagecreatefromjpeg');
    if (!$canProcess) {
        return lc_attachment_store_image_raw($tmpPath, $mime, $conversationId);
    }

    try {
        $limits = lc_attachment_limits();
        $info = @getimagesize($tmpPath);
        if (!$info) {
            return lc_attachment_store_image_raw($tmpPath, $mime, $conversationId);
        }

        $width = (int) $info[0];
        $height = (int) $info[1];
        if ($width < 1 || $height < 1) {
            return lc_attachment_store_image_raw($tmpPath, $mime, $conversationId);
        }
        $maxW = (int) $limits['max_image_width'];
        $targetW = $width;
        $targetH = $height;
        if ($width > $maxW) {
            $targetW = $maxW;
            $targetH = (int) round($height * ($maxW / $width));
        }

        $src = match ($mime) {
            'image/jpeg', 'image/pjpeg' => @imagecreatefromjpeg($tmpPath),
            'image/png', 'image/x-png' => @imagecreatefrompng($tmpPath),
            'image/webp' => function_exists('imagecreatefromwebp') ? @imagecreatefromwebp($tmpPath) : false,
            'image/gif' => @imagecreatefromgif($tmpPath),
            default => false,
        };
        if (!$src) {
            return lc_attachment_store_image_raw($tmpPath, $mime, $conversationId);
        }

        $dst = imagecreatetruecolor($targetW, $targetH);
        if ($mime === 'image/png' || $mime === 'image/x-png' || $mime === 'image/gif') {
            imagealphablending($dst, false);
            imagesavealpha($dst, true);
            $transparent = imagecolorallocatealpha($dst, 0, 0, 0, 127);
            imagefilledrectangle($dst, 0, 0, $targetW, $targetH, $transparent);
        }

        imagecopyresampled($dst, $src, 0, 0, 0, 0, $targetW, $targetH, $width, $height);
        imagedestroy($src);

        $filename = 'f_' . bin2hex(random_bytes(12)) . '.jpg';
        $dest = lc_attachment_upload_dir($conversationId) . '/' . $filename;
        if (!imagejpeg($dst, $dest, 82)) {
            imagedestroy($dst);
            return lc_attachment_store_image_raw($tmpPath, $mime, $conversationId);
        }
        imagedestroy($dst);

        return [
            'ok' => true,
            'path' => 'uploads/chat/' . $conversationId . '/' . $filename,
            'mime' => 'image/jpeg',
            'size' => (int) filesize($dest),
        ];
    } catch (Throwable $e) {
        error_log('lc_attachment_store_image: ' . $e->getMessage());
        return lc_attachment_store_image_raw($tmpPath, $mime, $conversationId);
    }
}

function lc_attachment_store_document(string $tmpPath, string $mime, string $ext, int $conversationId): array
{
    $filename = 'f_' . bin2hex(random_bytes(12)) . '.' . $ext;
    $dest = lc_attachment_upload_dir($conversationId) . '/' . $filename;
    if (!move_uploaded_file($tmpPath, $dest)) {
        return ['ok' => false, 'error' => 'Unable to save file'];
    }

    return [
        'ok' => true,
        'path' => 'uploads/chat/' . $conversationId . '/' . $filename,
        'mime' => $mime,
        'size' => (int) filesize($dest),
    ];
}

function lc_attachment_save_message(
    int $conversationId,
    string $senderType,
    ?int $senderId,
    array $file,
    string $caption = ''
): array {
    lc_ensure_attachments_schema();

    $validated = lc_attachment_validate_upload($file);
    if (!$validated['ok']) {
        return ['ok' => false, 'error' => $validated['error'] ?? 'Invalid file'];
    }

    if ($validated['kind'] === 'image') {
        $stored = lc_attachment_store_image($validated['tmp'], $validated['mime'], $conversationId);
    } else {
        $stored = lc_attachment_store_document($validated['tmp'], $validated['mime'], $validated['ext'], $conversationId);
    }

    if (!$stored['ok']) {
        return ['ok' => false, 'error' => $stored['error'] ?? 'Unable to store file'];
    }

    $caption = trim($caption);
    // Do not store filename as caption — it duplicates the attachment card name.

    $stmt = lc_db()->prepare('
        INSERT INTO messages (
            conversation_id, sender_type, sender_id, message,
            attachment_path, attachment_original_name, attachment_mime, attachment_size, attachment_kind
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    ');
    $stmt->execute([
        $conversationId,
        $senderType,
        $senderId,
        $caption,
        $stored['path'],
        $validated['name'],
        $stored['mime'],
        $stored['size'],
        $validated['kind'],
    ]);

    return ['ok' => true, 'message_id' => (int) lc_db()->lastInsertId()];
}

function lc_chat_attachment_url(int $messageId, ?string $chatToken = null): string
{
    $url = rtrim(LC_BASE_URL, '/') . '/api/chat-file.php?id=' . $messageId;
    if ($chatToken !== null && $chatToken !== '') {
        $url .= '&token=' . rawurlencode($chatToken);
    }
    return $url;
}

function lc_message_has_attachment(array $row): bool
{
    return !empty($row['attachment_path']);
}
