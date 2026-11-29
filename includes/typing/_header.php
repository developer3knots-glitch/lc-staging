<?php
/**
 * Real-time typing indicators (WhatsApp / LiveChat style).
 * Stored as heartbeat timestamps on conversations â€” peer considered typing
 * only if timestamp is within a short TTL.
 * Visitor draft text is stored for agents only (not shown to other visitors).
 */
