<?php

/**
 * Auto-warn / auto-close chats after visitor+agent inactivity.
 * Only applies to active (agent-joined) chats — never while status=waiting ("Connecting…").
 * Idle time uses visitor/agent messages + last_message_at (resume bumps it). Warnings do not reset the timer.
 */
