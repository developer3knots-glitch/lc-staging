    <script>
    (function () {
        var btn = document.getElementById('sa-pass-toggle');
        var input = document.getElementById('sa-password');
        var icon = document.getElementById('sa-pass-icon');
        if (!btn || !input || !icon) return;
        btn.addEventListener('click', function () {
            var show = input.type === 'password';
            input.type = show ? 'text' : 'password';
            icon.className = show ? 'ti ti-eye-off' : 'ti ti-eye';
            btn.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
        });
    })();
    </script>
</body>
</html>
