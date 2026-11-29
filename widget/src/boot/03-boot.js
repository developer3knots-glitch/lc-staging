/* widget/src/boot/03-boot.js — part 3 of 01-boot-core.js */
    function isSameSiteUrl(href) {
        try {
            var url = new URL(href, window.location.href);
            if (url.protocol === 'javascript:' || url.protocol === 'mailto:' || url.protocol === 'tel:') {
                return false;
            }
            if (url.origin === window.location.origin) {
                return true;
            }
            var stripWww = function (host) {
                return (host || '').toLowerCase().replace(/^www\./, '');
            };
            return stripWww(url.hostname) === stripWww(window.location.hostname);
        } catch (err) {
            return false;
        }
    }

    function markSiteNavigation() {
        var token = String(Date.now());
        try {
            sessionStorage.setItem(SITE_NAV_FLAG_KEY, token);
        } catch (err) {
            return;
        }
        // Slow pages (rev.php + host scripts) can take well over 4s from click → unload.
        // Keep the flag long enough for that, but clear so a dead click cannot block a real close forever.
        setTimeout(function () {
            try {
                if (sessionStorage.getItem(SITE_NAV_FLAG_KEY) === token) {
                    sessionStorage.removeItem(SITE_NAV_FLAG_KEY);
                }
            } catch (err2) {}
        }, 30000);
    }

    function isSiteNavigation() {
        try {
            var raw = sessionStorage.getItem(SITE_NAV_FLAG_KEY);
            if (!raw) return false;
            var at = parseInt(raw, 10) || 0;
            if (!at || (Date.now() - at) > 35000) {
                sessionStorage.removeItem(SITE_NAV_FLAG_KEY);
                return false;
            }
            return true;
        } catch (err) {
            return false;
        }
    }

    function clearSiteNavigation() {
        try {
            sessionStorage.removeItem(SITE_NAV_FLAG_KEY);
        } catch (err) {}
    }

    /** Push widget open / tab visibility to the server for agent presence. */
    var reportEngagementPresence = function () {};
    /** Set true after Tab closed / Site left — blocks Minimized/Active until return. */
    var siteLeaveSent = false;

    function initPageTracker() {
