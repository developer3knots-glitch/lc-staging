/**
 * assets/js/admin-settings/02-admin-settings.js — split from admin-settings.js
 */
        railSort.addEventListener('pointerup', endRailDrag);
        railSort.addEventListener('pointercancel', endRailDrag);
        paintRailPreview();
    }

    if (navLinks.length && sections.length) {
        var start = (window.location.hash || '').replace('#', '');
        showSettingsSection(start || 'lc-settings-system');
        navLinks.forEach(function (link) {
            link.addEventListener('click', function (e) {
                var href = link.getAttribute('href') || '';
                if (href.charAt(0) !== '#') return;
                e.preventDefault();
                var id = href.slice(1);
                showSettingsSection(id);
                if (window.history && window.history.replaceState) {
                    window.history.replaceState(null, '', href);
                }
            });
        });
    }
