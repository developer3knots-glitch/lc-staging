        .ll-panel .ll-sub {
            margin: 0 0 1.75rem;
            text-align: center;
            color: var(--ll-muted);
            font-size: 1rem;
            font-weight: 500;
        }
        .ll-alert {
            margin: 0 0 1rem;
            padding: 0.75rem 0.9rem;
            border-radius: 10px;
            font-size: 0.88rem;
            line-height: 1.4;
        }
        .ll-alert-error { background: #fef2f2; color: #b91c1c; border: 1px solid #fecaca; }
        .ll-alert-success { background: #ecfdf5; color: #047857; border: 1px solid #a7f3d0; }
        .ll-field { margin: 0 0 1rem; }
        .ll-label-row {
            display: flex;
            align-items: baseline;
            justify-content: space-between;
            gap: 0.75rem;
            margin: 0 0 0.4rem;
        }
        .ll-label {
            display: block;
            margin: 0 0 0.4rem;
            font-size: 0.92rem;
            font-weight: 600;
            color: var(--ll-ink);
        }
        .ll-label-row .ll-label { margin: 0; }
        .ll-forgot {
            font-size: 0.88rem;
            font-weight: 600;
            color: var(--ll-link);
            text-decoration: none;
            white-space: nowrap;
        }
        .ll-forgot:hover { text-decoration: underline; }
        .ll-input,
        .ll-pass-input {
            width: 100%;
            min-height: 48px;
            padding: 0.7rem 0.9rem;
            border: 1px solid var(--ll-line);
            border-radius: 10px;
            background: #fff;
            color: var(--ll-ink);
            font: inherit;
            font-size: 0.98rem;
            transition: border-color 0.15s, box-shadow 0.15s;
        }
        .ll-input::placeholder,
        .ll-pass-input::placeholder { color: #9aa3af; }
        .ll-input:focus,
        .ll-pass-input:focus {
            outline: none;
            border-color: var(--ll-focus);
            box-shadow: 0 0 0 3px rgba(138, 180, 248, 0.35);
        }
        .ll-pass-wrap { position: relative; }
        .ll-pass-input { padding-right: 2.85rem; }
        .ll-pass-toggle {
            position: absolute;
            right: 0.4rem;
            top: 50%;
            transform: translateY(-50%);
            width: 36px;
            height: 36px;
            border: 0;
            background: transparent;
            color: #8b95a5;
            border-radius: 8px;
            cursor: pointer;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            font-size: 1.15rem;
        }
        .ll-pass-toggle:hover { color: #4b5563; background: var(--ll-soft); }
        .ll-remember {
            display: flex;
            align-items: center;
            gap: 0.55rem;
            margin: 0.25rem 0 1.15rem;
            user-select: none;
        }
        .ll-remember input {
            width: 16px;
            height: 16px;
            margin: 0;
            accent-color: #111;
        }
        .ll-remember label {
            font-size: 0.88rem;
            color: var(--ll-muted);
            font-weight: 500;
            cursor: pointer;
        }
        .ll-submit {
            width: 100%;
            min-height: 48px;
            border: 0;
            border-radius: 10px;
            background: #111;
            color: #fff;
            font: inherit;
            font-size: 1rem;
            font-weight: 700;
            cursor: pointer;
            transition: background 0.15s, transform 0.05s;
        }
        .ll-submit:hover { background: #000; }
        .ll-submit:active { transform: translateY(1px); }
        .ll-switch {
            margin: 1.25rem 0 0;
            text-align: center;
            font-size: 0.95rem;
            color: var(--ll-muted);
        }
        .ll-switch a {
            color: var(--ll-link);
            font-weight: 700;
            text-decoration: none;
        }
        .ll-switch a:hover { text-decoration: underline; }
        .ll-foot {
            padding: 1rem 1.25rem 1.35rem;
            text-align: center;
            color: #8b95a5;
            font-size: 0.78rem;
        }
        .ll-foot strong { color: #64748b; font-weight: 700; }
        @media (max-width: 520px) {
            .ll-panel h1 { font-size: 1.7rem; }
            .ll-top { padding: 1rem; }
        }
    </style>
</head>
<body class="lc-login-page">
    <header class="ll-top">
        <a class="ll-brand" href="<?= htmlspecialchars(lc_admin_url('login')) ?>">
            <span class="ll-brand-mark"><i class="ti ti-message-chatbot"></i></span>
            <span class="ll-brand-text">
                <strong>LiveChat</strong>
                <span>product by <?= htmlspecialchars(LC_APP_NAME) ?></span>
            </span>
        </a>
        <?php if ($tab === 'login'): ?>
            <a class="ll-top-cta" href="<?= htmlspecialchars(lc_admin_url('login', ['tab' => 'signup'])) ?>">Sign up free</a>
        <?php else: ?>
            <a class="ll-top-cta" href="<?= htmlspecialchars(lc_admin_url('login')) ?>">Log in</a>
        <?php endif; ?>
    </header>

    <main class="ll-main">
        <div class="ll-panel">
            <?php if ($tab === 'login'): ?>
                <h1>Welcome back</h1>
                <p class="ll-sub">Log in to your account</p>

                <?php if ($success): ?><div class="ll-alert ll-alert-success"><?= htmlspecialchars($success) ?></div><?php endif; ?>
                <?php if ($error): ?><div class="ll-alert ll-alert-error"><?= htmlspecialchars($error) ?></div><?php endif; ?>

                <form method="post" autocomplete="on">
                    <input type="hidden" name="mode" value="login">

                    <div class="ll-field">
                        <label class="ll-label" for="lc-login-email">Business email</label>
                        <input class="ll-input" type="email" id="lc-login-email" name="email" required autofocus
                               placeholder="name@work-email.com"
                               value="<?= htmlspecialchars($rememberEmail) ?>"
                               autocomplete="username">
                    </div>
