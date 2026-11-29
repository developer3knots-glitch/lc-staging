/**
 * assets/js/admin-agents/02-admin-agents.js — split from admin-agents.js
 */
    function setEditPanel(targetId, open) {
        var panel = document.getElementById(targetId);
        if (!panel) return;
        panel.hidden = !open;
        var card = panel.closest('.lc-agent-card');
        if (card) card.classList.toggle('is-editing', open);
        document.querySelectorAll('.lc-agent-edit-toggle[data-target="' + targetId + '"]').forEach(function (btn) {
            btn.setAttribute('aria-expanded', open ? 'true' : 'false');
        });
        if (open) {
            try {
                panel.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
            } catch (e) { /* ignore */ }
        }
    }

    document.querySelectorAll('.lc-agent-edit-toggle').forEach(function (btn) {
        btn.addEventListener('click', function () {
            var targetId = btn.getAttribute('data-target');
            var panel = document.getElementById(targetId);
            if (!panel) return;
            var willOpen = panel.hidden;
            document.querySelectorAll('.lc-agent-edit-panel').forEach(function (p) {
                if (p.id !== targetId) setEditPanel(p.id, false);
            });
            setEditPanel(targetId, willOpen);
        });
    });

    document.querySelectorAll('.lc-agent-edit-close').forEach(function (btn) {
        btn.addEventListener('click', function () {
            var targetId = btn.getAttribute('data-target');
            if (targetId) setEditPanel(targetId, false);
        });
    });

    document.querySelectorAll('.lc-agent-edit-form').forEach(function (form) {
        form.addEventListener('submit', function (e) {
            var pass = form.querySelector('input[name="password"]');
            var conf = form.querySelector('input[name="password_confirm"]');
            if (!pass || !conf) return;
            var p = pass.value || '';
            var c = conf.value || '';
            if (p === '' && c === '') return;
            if (p.length < 6) {
                e.preventDefault();
                alert('Password must be at least 6 characters, or leave both fields blank.');
                pass.focus();
                return;
            }
            if (p !== c) {
                e.preventDefault();
                alert('Password confirmation does not match.');
                conf.focus();
            }
        });
    });
