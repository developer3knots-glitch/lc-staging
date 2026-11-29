<?php
/** Split from avatars.php part 2 */
function lc_avatar_html(?string $avatar, string $name, string $class = 'lc-avatar'): string
{
    $url = lc_avatar_url($avatar, $name);
    $class = lc_sanitize($class);
    $alt = lc_sanitize($name ?: 'Agent');
    if ($url !== '') {
        return '<img src="' . lc_sanitize($url) . '" alt="' . $alt . '" class="' . $class . '">';
    }
    $initials = lc_sanitize(lc_avatar_initials($name));
    $color = lc_sanitize(lc_avatar_color_from_name($name));
    return '<span class="' . $class . ' lc-avatar-initials" style="background:' . $color . '">' . $initials . '</span>';
}

function lc_avatar_upload_dir(): string
{
    $dir = __DIR__ . '/../uploads/agents';
    if (!is_dir($dir)) {
        mkdir($dir, 0755, true);
    }
    $index = $dir . '/index.html';
    if (!is_file($index)) {
        file_put_contents($index, '');
    }
    return $dir;
}

function lc_avatar_save_upload(array $file): ?string
{
    if (($file['error'] ?? UPLOAD_ERR_NO_FILE) === UPLOAD_ERR_NO_FILE) {
        return null;
    }
    if (($file['error'] ?? UPLOAD_ERR_OK) !== UPLOAD_ERR_OK) {
        return null;
    }
    if (($file['size'] ?? 0) > 2 * 1024 * 1024) {
        return null;
    }

    $info = @getimagesize($file['tmp_name']);
    if (!$info) {
        return null;
    }

    $allowed = [
        IMAGETYPE_JPEG => 'jpg',
        IMAGETYPE_PNG => 'png',
        IMAGETYPE_WEBP => 'webp',
    ];
    if (!isset($allowed[$info[2]])) {
        return null;
    }

    $ext = $allowed[$info[2]];
    $filename = 'agent_' . bin2hex(random_bytes(8)) . '.' . $ext;
    $dest = lc_avatar_upload_dir() . '/' . $filename;
    if (!move_uploaded_file($file['tmp_name'], $dest)) {
        return null;
    }

    return 'uploads/agents/' . $filename;
}

function lc_avatar_resolve_from_request(array $post, array $files): string
{
    $uploaded = lc_avatar_save_upload($files['avatar_upload'] ?? []);
    if ($uploaded) {
        return $uploaded;
    }

    $preset = trim((string) ($post['avatar_preset'] ?? '31'));
    $presets = lc_avatar_presets();
    if (!isset($presets[$preset])) {
        $preset = '31';
    }
    return 'preset:' . $preset;
}

function lc_avatar_meta(?string $avatar, string $name = 'Agent'): array
{
    return [
        'url' => lc_avatar_url($avatar, $name),
        'initials' => lc_avatar_initials($name),
        'color' => lc_avatar_color_from_name($name),
    ];
}

function lc_agent_avatar_raw(int $agentId = 0, string $name = ''): ?string
{
    static $byId = [];
    static $byName = [];
    if ($agentId > 0) {
        if (array_key_exists($agentId, $byId)) {
            return $byId[$agentId];
        }
        try {
            $stmt = lc_db()->prepare('SELECT avatar FROM agents WHERE id = ? LIMIT 1');
            $stmt->execute([$agentId]);
            $value = $stmt->fetchColumn();
            $byId[$agentId] = is_string($value) && $value !== '' ? $value : null;
        } catch (Throwable $e) {
            $byId[$agentId] = null;
        }
        return $byId[$agentId];
    }
    $name = trim($name);
    if ($name === '' || strcasecmp($name, 'Agent') === 0) {
        return null;
    }
    $key = function_exists('mb_strtolower') ? mb_strtolower($name) : strtolower($name);
    if (array_key_exists($key, $byName)) {
        return $byName[$key];
    }
    try {
        $stmt = lc_db()->prepare('SELECT avatar FROM agents WHERE name = ? ORDER BY is_active DESC, id ASC LIMIT 1');
        $stmt->execute([$name]);
        $value = $stmt->fetchColumn();
        $byName[$key] = is_string($value) && $value !== '' ? $value : null;
    } catch (Throwable $e) {
        $byName[$key] = null;
    }
    return $byName[$key];
}

function lc_resolve_message_agent_avatar(array $row, string $name): array
{
    $raw = $row['agent_avatar'] ?? null;
    if (!is_string($raw) || trim($raw) === '') {
        $raw = lc_agent_avatar_raw((int) ($row['sender_id'] ?? 0), $name);
    }
    return lc_avatar_meta(is_string($raw) ? $raw : null, $name !== '' ? $name : 'Agent');
}

function lc_ensure_agent_tagline_schema(): void
{
    static $done = false;
    if ($done) {
        return;
    }
    $done = true;
    try {
        $pdo = lc_db();
        $col = $pdo->query("SHOW COLUMNS FROM agents LIKE 'tagline'")->fetch();
        if (!$col) {
            $pdo->exec("ALTER TABLE agents ADD COLUMN tagline VARCHAR(120) NULL DEFAULT NULL AFTER name");
        }
    } catch (Throwable $e) {
        // ignore — older installs may race schema
    }
}

function lc_agent_public(?string $name, ?string $avatar, ?string $tagline = null): ?array
{
    $name = trim((string) $name);
    if ($name === '') {
        return null;
    }
    if (function_exists('lc_ensure_agent_tagline_schema')) {
        lc_ensure_agent_tagline_schema();
    }
    $tag = trim((string) $tagline);
    if (function_exists('mb_substr')) {
        $tag = mb_substr($tag, 0, 120);
    } else {
        $tag = substr($tag, 0, 120);
    }
    $out = [
        'name' => $name,
        'avatar' => lc_avatar_meta($avatar, $name),
    ];
    if ($tag !== '') {
        $out['tagline'] = $tag;
    }
    return $out;
}

function lc_message_is_agent_join(string $message): bool
{
    return (bool) preg_match('/re-?joined the chat\.?$/i', trim($message))
        || (bool) preg_match('/joined the chat\.?$/i', trim($message));
}
