                    <div class="ll-field">
                        <div class="ll-label-row">
                            <label class="ll-label" for="lc-login-password">Password</label>
                            <a class="ll-forgot" href="#" title="Ask your workspace admin to reset your password" onclick="alert('Please ask your workspace admin to reset your password.'); return false;">Forgot password?</a>
                        </div>
                        <div class="ll-pass-wrap">
                            <input class="ll-pass-input" type="password" id="lc-login-password" name="password" required
                                   placeholder="12 characters or more" autocomplete="current-password">
                            <button type="button" class="ll-pass-toggle" id="lc-login-password-toggle" aria-label="Show password" title="Show password">
                                <i class="ti ti-eye" id="lc-login-password-icon"></i>
                            </button>
                        </div>
                    </div>

                    <div class="ll-remember">
                        <input type="checkbox" name="remember" value="1" id="lc-login-remember"<?= $rememberChecked ? ' checked' : '' ?>>
                        <label for="lc-login-remember">Remember me on this device</label>
                    </div>

                    <button type="submit" class="ll-submit">Log in with email</button>
                </form>

                <p class="ll-switch">Don't have an account? <a href="<?= htmlspecialchars(lc_admin_url('login', ['tab' => 'signup'])) ?>">Sign up</a></p>
            <?php else: ?>
                <h1>Create your account</h1>
                <p class="ll-sub">Start your live support workspace</p>

                <?php if ($signupError): ?><div class="ll-alert ll-alert-error"><?= htmlspecialchars($signupError) ?></div><?php endif; ?>

                <form method="post" autocomplete="on">
                    <input type="hidden" name="mode" value="signup">

                    <div class="ll-field">
                        <label class="ll-label" for="lc-signup-company">Company / workspace</label>
                        <input class="ll-input" type="text" id="lc-signup-company" name="company_name"
                               placeholder="Your company name"
                               value="<?= htmlspecialchars($signupValues['company_name']) ?>"
                               autocomplete="organization">
                    </div>

                    <div class="ll-field">
                        <label class="ll-label" for="lc-signup-name">Your name</label>
                        <input class="ll-input" type="text" id="lc-signup-name" name="name" required autofocus
                               placeholder="Full name"
                               value="<?= htmlspecialchars($signupValues['name']) ?>"
                               autocomplete="name">
                    </div>

                    <div class="ll-field">
                        <label class="ll-label" for="lc-signup-email">Business email</label>
                        <input class="ll-input" type="email" id="lc-signup-email" name="email" required
                               placeholder="name@work-email.com"
                               value="<?= htmlspecialchars($signupValues['email']) ?>"
                               autocomplete="email">
                    </div>

                    <div class="ll-field">
                        <label class="ll-label" for="lc-signup-password">Password</label>
                        <div class="ll-pass-wrap">
                            <input class="ll-pass-input" type="password" id="lc-signup-password" name="password" required minlength="6"
                                   placeholder="12 characters or more" autocomplete="new-password">
                            <button type="button" class="ll-pass-toggle" id="lc-signup-password-toggle" aria-label="Show password" title="Show password">
                                <i class="ti ti-eye" id="lc-signup-password-icon"></i>
                            </button>
                        </div>
                    </div>

                    <button type="submit" class="ll-submit">Sign up with email</button>
                </form>

                <p class="ll-switch">Already have an account? <a href="<?= htmlspecialchars(lc_admin_url('login')) ?>">Log in</a></p>
            <?php endif; ?>
        </div>
    </main>

    <footer class="ll-foot">powered by <strong><?= htmlspecialchars(LC_APP_NAME) ?></strong></footer>

<script>
(function () {
    function bindToggle(inputId, btnId, iconId) {
        var input = document.getElementById(inputId);
        var btn = document.getElementById(btnId);
        var icon = document.getElementById(iconId);
        if (!input || !btn || !icon) return;
        btn.addEventListener('click', function () {
            var show = input.type === 'password';
            input.type = show ? 'text' : 'password';
            icon.className = show ? 'ti ti-eye-off' : 'ti ti-eye';
            btn.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
            btn.setAttribute('title', show ? 'Hide password' : 'Show password');
            input.focus();
        });
    }
    bindToggle('lc-login-password', 'lc-login-password-toggle', 'lc-login-password-icon');
    bindToggle('lc-signup-password', 'lc-signup-password-toggle', 'lc-signup-password-icon');
})();
</script>
</body>
</html>
