<?php
/** Split from prechat-form.php part 3 */
function lc_prechat_validate_submission(array $config, array $input): array
{
    $fail = static function (string $error): array {
        return [
            'ok' => false,
            'error' => $error,
            'name' => '',
            'email' => '',
            'phone' => '',
            'message' => '',
            'answers' => [],
        ];
    };

    $name = '';
    $email = '';
    $phone = '';
    $message = '';
    $answers = [];
    $fields = is_array($config['fields'] ?? null) ? $config['fields'] : [];

    foreach ($fields as $field) {
        if (!is_array($field) || empty($field['enabled'])) {
            continue;
        }
        $type = (string) ($field['type'] ?? '');
        $label = (string) ($field['label'] ?? 'This field');
        $required = !empty($field['required']);
        $value = lc_prechat_field_value($input, $field);

        if ($type === 'name') {
            $value = lc_prechat_clean_text($value, 80);
            if ($required && $value === '') {
                return $fail($label . ' is required.');
            }
            if ($value !== '') {
                $name = $value;
            }
            continue;
        }
        if ($type === 'email') {
            $value = strtolower(lc_prechat_clean_text($value, 120));
            if ($value === '') {
                if ($required) {
                    return $fail($label . ' is required.');
                }
                continue;
            }
            if (!filter_var($value, FILTER_VALIDATE_EMAIL)) {
                return $fail('Enter a valid email.');
            }
            $email = $value;
            continue;
        }
        if ($type === 'phone') {
            if ($value === '') {
                if ($required) {
                    return $fail($label . ' is required.');
                }
                continue;
            }
            $normalized = function_exists('lc_normalize_visitor_phone')
                ? lc_normalize_visitor_phone($value)
                : '';
            if ($normalized === '') {
                return $fail('Enter a valid phone number.');
            }
            $phone = $normalized;
            continue;
        }
        if ($type === 'message') {
            $value = trim(strip_tags($value));
            if (function_exists('mb_substr')) {
                $value = mb_substr($value, 0, 2000);
            } else {
                $value = substr($value, 0, 2000);
            }
            if ($required && $value === '') {
                return $fail($label . ' is required.');
            }
            if ($value !== '') {
                $message = $value;
            }
            continue;
        }
        if ($type === 'checkbox') {
            $on = in_array(strtolower($value), ['1', 'true', 'yes', 'on'], true);
            if ($required && !$on) {
                return $fail($label . ' is required.');
            }
            if ($on) {
                $answers[] = ['label' => $label, 'value' => 'Yes'];
            }
            continue;
        }
        if ($type === 'select') {
            $options = is_array($field['options'] ?? null) ? $field['options'] : [];
            if ($value === '') {
                if ($required) {
                    return $fail($label . ' is required.');
                }
                continue;
            }
            if (!in_array($value, $options, true)) {
                return $fail('Choose a valid option for ' . $label . '.');
            }
            $answers[] = ['label' => $label, 'value' => $value];
            continue;
        }
        if ($type === 'text' || $type === 'textarea') {
            $limit = $type === 'textarea' ? 2000 : 500;
            $value = trim(strip_tags($value));
            if (function_exists('mb_substr')) {
                $value = mb_substr($value, 0, $limit);
            } else {
                $value = substr($value, 0, $limit);
            }
            if ($required && $value === '') {
                return $fail($label . ' is required.');
            }
            if ($value !== '') {
                $answers[] = ['label' => $label, 'value' => $value];
            }
        }
    }

    return [
        'ok' => true,
        'error' => '',
        'name' => $name,
        'email' => $email,
        'phone' => $phone,
        'message' => $message,
        'answers' => $answers,
    ];
}

function lc_prechat_identity_ready(array $config, string $name, string $email, string $phone = ''): bool
{
    $name = trim($name);
    $email = trim($email);
    $phone = trim($phone);
    $needs = false;
    foreach (($config['fields'] ?? []) as $field) {
        if (!is_array($field) || empty($field['enabled']) || empty($field['required'])) {
            continue;
        }
        $type = (string) ($field['type'] ?? '');
        if ($type === 'name') {
            $needs = true;
            if ($name === '') {
                return false;
            }
        } elseif ($type === 'email') {
            $needs = true;
            if ($email === '' || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
                return false;
            }
        } elseif ($type === 'phone') {
            $needs = true;
            $digits = preg_replace('/\D+/', '', $phone) ?? '';
            if (strlen($digits) < 7) {
                return false;
            }
        }
    }

    return $needs;
}
