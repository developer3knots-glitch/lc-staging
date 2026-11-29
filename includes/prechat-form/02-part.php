<?php
/** Split from prechat-form.php part 2 */
function lc_normalize_prechat_form_config($raw): array
{
    $defaults = lc_prechat_form_defaults();
    if (is_string($raw)) {
        $raw = trim($raw);
        if ($raw === '') {
            return $defaults;
        }
        $decoded = json_decode($raw, true);
        $raw = is_array($decoded) ? $decoded : null;
    }
    if (!is_array($raw)) {
        return $defaults;
    }

    $title = lc_prechat_clean_text((string) ($raw['title'] ?? ''), 80);
    $subtitle = lc_prechat_clean_text((string) ($raw['subtitle'] ?? ''), 180);
    $button = lc_prechat_clean_text((string) ($raw['button'] ?? ''), 40);
    $fieldsIn = $raw['fields'] ?? null;
    if (!is_array($fieldsIn)) {
        return $defaults;
    }

    $builtins = lc_prechat_builtin_defs();
    $customTypes = ['text' => true, 'textarea' => true, 'select' => true, 'checkbox' => true];
    $seen = [];
    $fields = [];
    $customCount = 0;

    foreach ($fieldsIn as $field) {
        if (!is_array($field) || count($fields) >= 12) {
            continue;
        }
        $id = strtolower(trim((string) ($field['id'] ?? '')));
        $type = strtolower(trim((string) ($field['type'] ?? '')));
        $isBuiltin = isset($builtins[$id]);
        if ($isBuiltin) {
            $type = $builtins[$id]['type'];
        } elseif (!isset($customTypes[$type]) || !preg_match('/^c[a-z0-9]{4,16}$/', $id)) {
            continue;
        }
        if (isset($seen[$id])) {
            continue;
        }
        if (!$isBuiltin) {
            $customCount++;
            if ($customCount > 8) {
                continue;
            }
        }

        $fallback = $isBuiltin ? $builtins[$id] : [
            'label' => 'Question',
            'placeholder' => '',
        ];
        $label = lc_prechat_clean_text((string) ($field['label'] ?? ''), 80);
        if ($label === '') {
            $label = (string) $fallback['label'];
        }
        $placeholder = $type === 'checkbox'
            ? ''
            : lc_prechat_clean_text((string) ($field['placeholder'] ?? ''), 120);
        if ($placeholder === '' && $type !== 'checkbox' && $type !== 'select') {
            $placeholder = (string) ($fallback['placeholder'] ?? '');
        }

        $options = [];
        if ($type === 'select') {
            $optRaw = $field['options'] ?? [];
            if (is_string($optRaw)) {
                $optRaw = preg_split('/\r\n|\r|\n/', $optRaw) ?: [];
            }
            if (is_array($optRaw)) {
                foreach ($optRaw as $opt) {
                    $opt = lc_prechat_clean_text((string) $opt, 60);
                    if ($opt === '' || in_array($opt, $options, true)) {
                        continue;
                    }
                    $options[] = $opt;
                    if (count($options) >= 20) {
                        break;
                    }
                }
            }
        }

        $enabled = !empty($field['enabled']) && ($type !== 'select' || $options !== []);
        $required = $enabled && !empty($field['required']);
        $seen[$id] = true;
        $fields[] = [
            'id' => $id,
            'type' => $type,
            'enabled' => $enabled,
            'required' => $required,
            'label' => $label,
            'placeholder' => $placeholder,
            'options' => $options,
        ];
    }

    if ($fields === [] && $fieldsIn !== []) {
        return $defaults;
    }

    return [
        'title' => $title !== '' ? $title : $defaults['title'],
        'subtitle' => $subtitle,
        'button' => $button !== '' ? $button : $defaults['button'],
        'fields' => $fields,
    ];
}

function lc_prechat_field_value(array $input, array $field): string
{
    $id = (string) ($field['id'] ?? '');
    $bag = $input['prechat_fields'] ?? null;
    if (is_array($bag) && array_key_exists($id, $bag)) {
        return trim((string) $bag[$id]);
    }
    if ($id === 'name') {
        return trim((string) ($input['name'] ?? ''));
    }
    if ($id === 'email') {
        return trim((string) ($input['email'] ?? ''));
    }
    if ($id === 'phone') {
        return trim((string) ($input['phone'] ?? ''));
    }
    if ($id === 'message') {
        return trim((string) ($input['initial_message'] ?? $input['message'] ?? ''));
    }

    return '';
}
