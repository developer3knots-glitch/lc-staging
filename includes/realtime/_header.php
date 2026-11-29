<?php
/**
 * Realtime bus (Option A): PHP writes to MySQL, publishes events to WebSocket server.
 * Default mode is poll; set LC_REALTIME_MODE=ws or includes/config.realtime.local.php for local.
 */

/** @return array<string, string>|null */
