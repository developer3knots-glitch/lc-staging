<?php
/** Split from prechat-form.php part 4 */
function lc_prechat_answers_note(array $answers): string
{
    $parts = [];
    foreach ($answers as $row) {
        if (!is_array($row)) {
            continue;
        }
        $label = lc_prechat_clean_text((string) ($row['label'] ?? ''), 80);
        $value = trim(preg_replace('/\s+/u', ' ', strip_tags((string) ($row['value'] ?? ''))) ?? '');
        if (function_exists('mb_substr')) {
            $value = mb_substr($value, 0, 500);
        } else {
            $value = substr($value, 0, 500);
        }
        if ($label === '' || $value === '') {
            continue;
        }
        $parts[] = $label . ': ' . $value;
    }
    if ($parts === []) {
        return '';
    }
    $note = 'Pre-chat details — ' . implode(' · ', $parts);
    if (function_exists('mb_substr')) {
        return mb_substr($note, 0, 4000);
    }

    return substr($note, 0, 4000);
}
