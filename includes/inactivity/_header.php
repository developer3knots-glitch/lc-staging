<?php

/**
 * Auto-warn / auto-close chats after visitor+agent inactivity.
 * Idle time uses visitor/agent messages + last_message_at (resume bumps it). Inactivity warnings do not reset the timer.
 */
