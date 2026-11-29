/**
 * chat/boot.js — bootWidget + access check
 */
    function bootWidget() {
        // Paint widget ASAP — do not block on access API or attachment script
        buildWidget();
        bindWidgetReactions();
        resumeChatOnLoad();
        try { ensureWidgetTabSync(); } catch (eSyncBoot) {}
        // Presence WS early — agent "Start chat" invite must not wait for settings
        initVisitorPresenceRealtime();
        ensureAttachmentLib(function () {
            if (conversationId) {
                try { pollMessages(true); } catch (eAtt) {}
            }
        });
        // Soft gate: remove widget if IP/brand blocked
        fetch(siteUrl + '/api/widget-access.php', {
            method: 'POST',
            headers: apiHeaders({ 'Content-Type': 'application/json' }),
            body: JSON.stringify({ brand_key: brandKey, visitor_uid: visitorUid })
        })
        .then(function (r) { return r.json(); })
        .then(function (data) {
            if (data && data.allowed === false) {
                if (typeof hideWidgetForBlockedIp === 'function') {
                    hideWidgetForBlockedIp();
                } else {
                    var root = document.getElementById('lc-widget-root');
                    if (root) root.remove();
                }
            }
        })
        .catch(function () { /* keep widget on network blip */ });
    }

    function checkWidgetAccess(callback) {
        fetch(siteUrl + '/api/widget-access.php', {
            method: 'POST',
            headers: apiHeaders({ 'Content-Type': 'application/json' }),
            body: JSON.stringify({ brand_key: brandKey, visitor_uid: visitorUid })
        })
        .then(function (r) { return r.json(); })
        .then(function (data) {
            if (data && data.allowed) {
                callback();
            } else if (!data || data.allowed !== false) {
                callback();
            }
        })
        .catch(function () {
            callback();
        });
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', bootWidget);
    } else {
        bootWidget();
    }
