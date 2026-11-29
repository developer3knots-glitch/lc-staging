    tabs.addEventListener('click', function (e) {
        var tab = e.target.closest('.sa-tab');
        if (!tab) return;
        e.preventDefault();
        activate(tab.getAttribute('data-tab'), true);
    });

    document.querySelectorAll('[data-goto]').forEach(function (btn) {
        btn.addEventListener('click', function () {
            activate(btn.getAttribute('data-goto'), true);
            tabs.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        });
    });
})();
</script>

<?php endif; ?>

<?php require __DIR__ . '/includes/footer.php'; ?>
