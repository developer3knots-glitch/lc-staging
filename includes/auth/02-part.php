<?php
/** Split from auth.php part 2 */
function lc_admin_auto_clear_all_chats_once(): void
{
    static $done = false;
    if ($done) {
        return;
    }
    $done = true;
    // One-shot purge after deploy - removes leftover active/merged test chats
    $flag = 'purge_all_chats_20260821b';
    try {
        if (lc_setting($flag, '') === '1') {
            return;
        }
        $db = lc_db();
        $db->beginTransaction();
        try {
            $db->exec('DELETE FROM messages');
            try {
                $db->exec('DELETE FROM visitor_page_views');
            } catch (Throwable $e) {
            }
            $db->exec('DELETE FROM conversations');
            $db->exec('DELETE FROM visitors');
            $db->commit();
        } catch (Throwable $inner) {
            if ($db->inTransaction()) {
                $db->rollBack();
            }
            throw $inner;
        }
        lc_set_setting($flag, '1');
    } catch (Throwable $e) {
    }
}
