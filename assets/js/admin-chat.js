/**
 * Admin chat entry — loads split modules via classic <script> (CSP-safe).
 * Backup: assets/js/backup/admin-chat.js.bak
 * Edit files under assets/js/admin-chat/ then hard-refresh chats page.
 */
(function () {
    'use strict';
    if (window.__LC_ADMIN_CHAT_LOADING) return;
    window.__LC_ADMIN_CHAT_LOADING = true;

    var current = document.currentScript;
    var src = (current && current.src) ? String(current.src) : '';
    var base = src.replace(/\/admin-chat\.js(?:\?.*)?$/i, '/');
    if (base === src) base = src.replace(/[^\/]+$/, '');
    var versionMatch = src.match(/[?&]v=([^&]+)/);
    var version = versionMatch ? decodeURIComponent(versionMatch[1]) : String(Date.now());

    var s = document.createElement('script');
    s.src = base + 'admin-chat-bundle.php?v=' + encodeURIComponent(version);
    s.charset = 'utf-8';
    s.async = false;
    var parent = (current && current.parentNode) || document.head || document.documentElement;
    if (current && current.nextSibling) parent.insertBefore(s, current.nextSibling);
    else parent.appendChild(s);
})();
