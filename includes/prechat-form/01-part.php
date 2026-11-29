<?php
/** Split from prechat-form.php part 1 */
function lc_prechat_clean_text(string $value, int $max): string
{
    $value = trim(strip_tags($value));
    $value = preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/u', '', $value) ?? '';
    $value = preg_replace('/\s+/u', ' ', $value) ?? $value;
    if (function_exists('mb_substr')) {
        return mb_substr($value, 0, $max);
    }

    return substr($value, 0, $max);
}

function lc_prechat_builtin_defs(): array
{
    return [
        'name' => [
            'id' => 'name',
            'type' => 'name',
            'enabled' => true,
            'required' => true,
            'label' => 'Full name',
            'placeholder' => 'John Smith',
            'options' => [],
        ],
        'email' => [
            'id' => 'email',
            'type' => 'email',
            'enabled' => true,
            'required' => true,
            'label' => 'Work email',
            'placeholder' => 'you@company.com',
            'options' => [],
        ],
        'phone' => [
            'id' => 'phone',
            'type' => 'phone',
            'enabled' => false,
            'required' => false,
            'label' => 'Phone',
            'placeholder' => '+1 555 0100',
            'options' => [],
        ],
        'message' => [
            'id' => 'message',
            'type' => 'message',
            'enabled' => true,
            'required' => true,
            'label' => 'How can we help?',
            'placeholder' => 'Describe your question or request...',
            'options' => [],
        ],
    ];
}

function lc_prechat_form_defaults(): array
{
    return [
        'title' => 'Start a conversation',
        'subtitle' => 'Tell us a little about yourself - our team will take it from here.',
        'button' => 'Start conversation',
        'fields' => array_values(lc_prechat_builtin_defs()),
    ];
}

function lc_ensure_brand_prechat_columns(): void
{
    static $done = false;
    if ($done || !function_exists('lc_brands_table_exists') || !lc_brands_table_exists()) {
        return;
    }
    $done = true;
    try {
        lc_db()->exec('ALTER TABLE brands ADD COLUMN prechat_form_enabled TINYINT(1) NOT NULL DEFAULT 0');
    } catch (Throwable $e) {
    }
    try {
        lc_db()->exec('ALTER TABLE brands ADD COLUMN prechat_form_config MEDIUMTEXT NULL');
    } catch (Throwable $e) {
    }
}

function lc_brand_prechat_saved(array $brand): bool
{
    return array_key_exists('prechat_form_config', $brand)
        && $brand['prechat_form_config'] !== null
        && trim((string) $brand['prechat_form_config']) !== '';
}

function lc_brand_prechat_enabled(array $brand): bool
{
    lc_ensure_brand_prechat_columns();
    if (lc_brand_prechat_saved($brand)) {
        return (int) ($brand['prechat_form_enabled'] ?? 0) === 1;
    }
    $accountId = (int) ($brand['account_id'] ?? 0);

    return lc_prechat_form_enabled($accountId > 0 ? $accountId : null);
}

function lc_brand_prechat_config(array $brand): array
{
    lc_ensure_brand_prechat_columns();
    if (lc_brand_prechat_saved($brand)) {
        return lc_normalize_prechat_form_config((string) $brand['prechat_form_config']);
    }
    $accountId = (int) ($brand['account_id'] ?? 0);

    return lc_prechat_form_config($accountId > 0 ? $accountId : null);
}

function lc_prechat_config_from_post(): string
{
    $posted = trim((string) ($_POST['prechat_form_config'] ?? ''));
    $config = lc_normalize_prechat_form_config($posted !== '' ? $posted : lc_prechat_form_defaults());
    $json = json_encode($config, JSON_UNESCAPED_UNICODE);

    return is_string($json) ? $json : '{}';
}

function lc_prechat_builder_markup(array $config, bool $enabled): string
{
    $config = lc_normalize_prechat_form_config($config);
    $json = json_encode($config, JSON_UNESCAPED_UNICODE | JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT);
    if (!is_string($json)) {
        $json = '{}';
    }
    $checked = $enabled ? ' checked' : '';
    $hidden = $enabled ? '' : ' hidden';

    return '<label class="lc-prechat-enable">'
        . '<span class="lc-prechat-enable-copy"><strong>Show pre-chat form</strong>'
        . '<small>Visitors fill this before a new chat. Only this brand uses it.</small></span>'
        . '<span class="lc-prechat-switch"><input type="checkbox" name="prechat_form_enabled" class="lc-prechat-enable-input"' . $checked . '><span></span></span>'
        . '</label>'
        . '<div class="lc-prechat-builder"' . $hidden . '>'
        . '<div class="lc-prechat-builder-grid"><div class="lc-prechat-editor">'
        . '<section class="lc-prechat-card">'
        . '<header class="lc-prechat-card-head"><h4>Form copy</h4><p>What visitors read above the fields.</p></header>'
        . '<div class="lc-prechat-copy">'
        . '<label>Heading <input type="text" class="lc-prechat-title" maxlength="80" autocomplete="off"></label>'
        . '<label class="is-wide">Subtitle <input type="text" class="lc-prechat-subtitle" maxlength="180" autocomplete="off"></label>'
        . '<label>Button <input type="text" class="lc-prechat-button" maxlength="40" autocomplete="off"></label>'
        . '</div></section>'
        . '<section class="lc-prechat-card">'
        . '<header class="lc-prechat-card-head"><div><h4>Fields</h4><p>Add what visitors should fill in. Remove anything you do not want.</p></div><span class="lc-prechat-field-count"></span></header>'
        . '<div class="lc-prechat-field-list"></div>'
        . '<div class="lc-prechat-add"><span>Add a field</span>'
        . '<p class="lc-prechat-add-label">Standard</p>'
        . '<div class="lc-prechat-add-grid">'
        . '<button type="button" data-add-field="name" data-add-hint="Visitor name"><i class="ti ti-user"></i><strong>Name</strong><small>Visitor name</small></button>'
        . '<button type="button" data-add-field="email" data-add-hint="Visitor email"><i class="ti ti-mail"></i><strong>Email</strong><small>Visitor email</small></button>'
        . '<button type="button" data-add-field="phone" data-add-hint="Phone number"><i class="ti ti-phone"></i><strong>Phone</strong><small>Phone number</small></button>'
        . '<button type="button" data-add-field="message" data-add-hint="First message"><i class="ti ti-message"></i><strong>Message</strong><small>First message</small></button>'
        . '</div>'
        . '<p class="lc-prechat-add-label">Your own question</p>'
        . '<div class="lc-prechat-add-grid">'
        . '<button type="button" data-add-field="text" data-add-hint="One line"><i class="ti ti-forms"></i><strong>Short text</strong><small>One line</small></button>'
        . '<button type="button" data-add-field="textarea" data-add-hint="A longer answer"><i class="ti ti-align-left"></i><strong>Long text</strong><small>A longer answer</small></button>'
        . '<button type="button" data-add-field="select" data-add-hint="Pick one option"><i class="ti ti-selector"></i><strong>Dropdown</strong><small>Pick one option</small></button>'
        . '<button type="button" data-add-field="checkbox" data-add-hint="Yes or no"><i class="ti ti-square-check"></i><strong>Checkbox</strong><small>Yes or no</small></button>'
        . '</div></div></section></div>'
        . '<aside class="lc-prechat-preview" aria-hidden="true"></aside>'
        . '</div>'
        . '<input type="hidden" name="prechat_form_config" class="lc-prechat-config-input" value="">'
        . '<script type="application/json" class="lc-prechat-config-data">' . $json . '</script>'
        . '</div>';
}

function lc_prechat_form_config(?int $accountId = null): array
{
    if ($accountId === null) {
        $accountId = function_exists('lc_current_account_id') ? lc_current_account_id() : 0;
    }
    $raw = '';
    if ($accountId > 0 && function_exists('lc_account_setting')) {
        $raw = (string) lc_account_setting($accountId, 'prechat_form_config', '');
    }
    if ($raw === '' && function_exists('lc_setting')) {
        $raw = (string) lc_setting('prechat_form_config', '');
    }

    return lc_normalize_prechat_form_config($raw);
}
