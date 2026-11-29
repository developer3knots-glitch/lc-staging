/**
 * assets/js/admin-core/07-admin-core.js — split from admin-core.js
 */
        function showFor(el) {
            if (isMobile()) return;
            var label = el.getAttribute('data-tip');
            if (!label) return;
            tip.textContent = label;
            tip.classList.add('is-on');
            var rect = el.getBoundingClientRect();
            var top = rect.top + rect.height / 2;
            var left = rect.right + 12;
            tip.style.top = top + 'px';
            tip.style.left = left + 'px';
        }

        sidebar.querySelectorAll('.lc-tip[data-tip]').forEach(function (el) {
            el.addEventListener('mouseenter', function () { showFor(el); });
            el.addEventListener('mouseleave', hide);
            el.addEventListener('focus', function () { showFor(el); });
            el.addEventListener('blur', hide);
        });

        window.addEventListener('scroll', hide, true);
        window.addEventListener('resize', hide);
    });
