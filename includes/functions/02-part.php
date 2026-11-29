<?php
/** Split from functions.php part 2 */
function lc_admin_url(string $page = '', array $query = []): string
{
    $page = trim(str_replace('\\', '/', $page), '/');
    if (substr($page, -4) === '.php') {
        $page = substr($page, 0, -4);
    }
    if ($page === '' || $page === 'index') {
        return lc_url('admin/index', $query);
    }

    return lc_url('admin/' . $page, $query);
}

function lc_superadmin_url(string $page = '', array $query = []): string
{
    $page = trim(str_replace('\\', '/', $page), '/');
    if (substr($page, -4) === '.php') {
        $page = substr($page, 0, -4);
    }
    if ($page === '' || $page === 'index') {
        return lc_url('superadmin/index', $query);
    }

    return lc_url('superadmin/' . $page, $query);
}

function lc_setting(string $key, $default = ''): string
{
    static $cache = [];
    if (isset($cache[$key])) {
        return $cache[$key];
    }
    try {
        $stmt = lc_db()->prepare('SELECT setting_value FROM settings WHERE setting_key = ? LIMIT 1');
        $stmt->execute([$key]);
        $row = $stmt->fetch();
        $cache[$key] = $row ? (string) $row['setting_value'] : (string) $default;
        return $cache[$key];
    } catch (Throwable $e) {
        return (string) $default;
    }
}

function lc_set_setting(string $key, string $value): void
{
    try {
        $stmt = lc_db()->prepare('INSERT INTO settings (setting_key, setting_value) VALUES (?, ?) ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)');
        $stmt->execute([$key, $value]);
    } catch (Throwable $e) {
        try {
            $upd = lc_db()->prepare('UPDATE settings SET setting_value = ? WHERE setting_key = ?');
            $upd->execute([$value, $key]);
            if ($upd->rowCount() < 1) {
                $ins = lc_db()->prepare('INSERT INTO settings (setting_key, setting_value) VALUES (?, ?)');
                $ins->execute([$key, $value]);
            }
        } catch (Throwable $e2) {
            throw $e2;
        }
    }
}

function lc_uid(): string
{
    return bin2hex(random_bytes(16));
}

function lc_notify_sound_groups(): array
{
    return [
        'Classic' => [
            'default' => 'Default chime',
            'doorbell' => 'Doorbell',
            'bell' => 'Bell',
            'message' => 'Message',
            'success' => 'Success',
        ],
        'Bright' => [
            'glass' => 'Glass',
            'crystal' => 'Crystal',
            'ping' => 'Ping',
            'coin' => 'Coin',
            'sparkle' => 'Sparkle',
            'xylophone' => 'Xylophone',
        ],
        'Soft' => [
            'soft' => 'Soft',
            'calm' => 'Calm',
            'piano' => 'Piano',
            'marimba' => 'Marimba',
            'harp' => 'Harp',
            'gong' => 'Gong',
        ],
        'Short' => [
            'pop' => 'Pop',
            'bubble' => 'Bubble',
            'knock' => 'Knock',
            'tap' => 'Tap',
        ],
        'Patterns' => [
            'rise' => 'Rising',
            'drop' => 'Falling',
            'chirp' => 'Chirp',
            'whistle' => 'Whistle',
            'triple' => 'Triple beep',
            'digital' => 'Digital',
            'alert' => 'Alert',
            'urgent' => 'Urgent',
        ],
        'AI voices' => [
            'voice-aria' => 'Aria',
            'voice-nova' => 'Nova',
            'voice-maya' => 'Maya',
            'voice-leo' => 'Leo',
            'voice-kai' => 'Kai',
            'voice-sage' => 'Sage',
        ],
        'Off' => [
            'none' => 'Silent',
        ],
    ];
}

function lc_notify_sound_options(): array
{
    $flat = [];
    foreach (lc_notify_sound_groups() as $group) {
        foreach ($group as $key => $label) {
            $flat[$key] = $label;
        }
    }
    return $flat;
}

function lc_notify_sound_event_groups(): array
{
    return [
        'On the website' => [
            'visitor_new' => ['New visitor on site', 'Someone opens the website for the first time'],
            'visitor_return' => ['Returning visitor on site', 'Someone who has been here before comes back'],
            'visitor_left' => ['Visitor left the site', 'They leave the website'],
        ],
        'Chat start' => [
            'chat_new' => ['New visitor starts a chat', 'A first-time visitor starts a chat'],
            'chat_return' => ['Returning visitor starts a chat', 'Someone who chatted before starts again'],
            'queue_waiting' => ['Chat waiting in queue', 'An unassigned chat is waiting and the visitor type is unknown'],
        ],
        'During the chat' => [
            'message_here' => ['New message in open chat', 'A visitor sends a message in the chat you are viewing'],
            'message_other' => ['Message in another chat', 'A visitor sends a message in a chat you are not viewing'],
            'chat_continued' => ['Visitor continued a closed chat', 'They reopen a chat they had ended'],
            'chat_closed' => ['Visitor closed the chat', 'They end the conversation'],
        ],
        'Assignment' => [
            'chat_transfer' => ['Chat transferred to you', 'Another agent transfers a chat to you'],
        ],
    ];
}

function lc_notify_sound_events(): array
{
    $flat = [];
    foreach (lc_notify_sound_event_groups() as $group) {
        foreach ($group as $key => $meta) {
            $flat[$key] = $meta;
        }
    }
    return $flat;
}

function lc_notify_sound_map(int $accountId): array
{
    $allowed = array_keys(lc_notify_sound_options());
    $raw = function_exists('lc_account_setting')
        ? lc_account_setting($accountId, 'notify_sounds', '')
        : lc_setting('notify_sounds', '');
    $saved = json_decode($raw, true);
    if (!is_array($saved)) {
        $saved = [];
    }
    $out = [];
    foreach (lc_notify_sound_events() as $key => $meta) {
        $val = (isset($saved[$key]) && $saved[$key] !== '') ? (string) $saved[$key] : 'default';
        $out[$key] = in_array($val, $allowed, true) ? $val : 'default';
    }
    return $out;
}
