<?php

/**
 * Outbound mail for chat transcripts.
 *
 * Prefer SMTP (cPanel email) ΓÇö PHP mail() often returns success without Gmail delivery.
 *
 * Config constants (optional) OR Admin ΓåÆ Settings ΓåÆ Email:
 *   LC_MAIL_FROM, LC_MAIL_FROM_NAME
 *   LC_SMTP_HOST, LC_SMTP_PORT, LC_SMTP_USER, LC_SMTP_PASS, LC_SMTP_ENCRYPTION (tls|ssl|none)
 */
