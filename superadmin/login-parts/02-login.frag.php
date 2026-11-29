            font-size: 1.7rem;
            font-weight: 700;
            letter-spacing: -.02em;
            color: var(--sa-ink);
        }
        .sa-card .sa-lead {
            margin: .45rem 0 1.35rem;
            color: var(--sa-muted);
            font-size: .94rem;
            line-height: 1.55;
        }
        .sa-alert {
            display: flex;
            align-items: flex-start;
            gap: .55rem;
            background: var(--sa-danger-bg);
            color: var(--sa-danger);
            border: 1px solid #ffc9c9;
            border-radius: 12px;
            padding: .75rem .9rem;
            font-size: .86rem;
            font-weight: 500;
            margin-bottom: 1.1rem;
        }
        .sa-alert i { font-size: 1.1rem; margin-top: .05rem; }
        .sa-field { margin-bottom: 1rem; }
        .sa-field label {
            display: block;
            margin-bottom: .4rem;
            font-size: .72rem;
            font-weight: 700;
            letter-spacing: .07em;
            text-transform: uppercase;
            color: #6b7c99;
        }
        .sa-input {
            position: relative;
        }
        .sa-input i {
            position: absolute;
            left: .9rem;
            top: 50%;
            transform: translateY(-50%);
            color: #8a9bb8;
            font-size: 1.1rem;
            pointer-events: none;
        }
        .sa-input input {
            width: 100%;
            height: 48px;
            padding: 0 1rem 0 2.65rem;
            border: 1px solid #d7e0ef;
            border-radius: 12px;
            background: #f7f9fc;
            font: 500 .95rem/1.2 var(--sa-font);
            color: var(--sa-ink);
            transition: border-color .15s, box-shadow .15s, background .15s;
        }
        .sa-input input::placeholder { color: #9aa8c0; font-weight: 400; }
        .sa-input input:hover { border-color: #c2cee3; }
        .sa-input input:focus {
            outline: none;
            background: #fff;
            border-color: var(--sa-accent-deep);
            box-shadow: 0 0 0 3px rgba(45,212,168,.22);
        }
        .sa-pass-toggle {
            position: absolute;
            right: .45rem;
            top: 50%;
            transform: translateY(-50%);
            width: 36px;
            height: 36px;
            border: 0;
            border-radius: 9px;
            background: transparent;
            color: #8a9bb8;
            cursor: pointer;
            display: grid;
            place-items: center;
            font-size: 1.15rem;
        }
        .sa-pass-toggle:hover { color: var(--sa-ink); background: rgba(12,18,34,.05); }
        .sa-input.has-toggle input { padding-right: 2.75rem; }
        .sa-submit {
            width: 100%;
            height: 50px;
            margin-top: .55rem;
            border: 0;
            border-radius: 12px;
            cursor: pointer;
            font: 700 .95rem/1 var(--sa-font);
            letter-spacing: .02em;
            color: #042f24;
            background: linear-gradient(135deg, #3ee0b5 0%, #12b886 100%);
            box-shadow: 0 10px 24px rgba(18,184,134,.28);
            transition: transform .15s ease, box-shadow .15s ease, filter .15s ease;
        }
        .sa-submit:hover {
            filter: brightness(1.03);
            box-shadow: 0 14px 28px rgba(18,184,134,.34);
            transform: translateY(-1px);
        }
        .sa-submit:active { transform: translateY(0); }
        .sa-foot {
            margin-top: 1.15rem;
            text-align: center;
            font-size: .78rem;
            color: #7c8ba8;
        }
        @media (max-width: 480px) {
            .sa-card { padding: 1.5rem 1.25rem 1.35rem; border-radius: 18px; }
            .sa-brand strong { font-size: 1.35rem; }
        }
    </style>
</head>
<body class="sa-login">
    <div class="sa-bg" aria-hidden="true">
        <span class="sa-orb sa-orb-a"></span>
        <span class="sa-orb sa-orb-b"></span>
    </div>

    <div class="sa-shell">
        <div class="sa-brand">
            <div class="sa-brand-mark"><i class="ti ti-shield-lock"></i></div>
            <strong>3Knots LiveChat</strong>
            <span>Platform console</span>
        </div>

        <div class="sa-card">
            <h1>Super Admin</h1>
            <p class="sa-lead">Sign in to review every workspace user across the platform.</p>

            <?php if ($error !== ''): ?>
            <div class="sa-alert" role="alert">
                <i class="ti ti-alert-circle"></i>
                <span><?= htmlspecialchars($error, ENT_QUOTES, 'UTF-8') ?></span>
            </div>
            <?php endif; ?>

            <form method="post" action="" autocomplete="on" novalidate>
                <div class="sa-field">
                    <label for="sa-email">Email</label>
                    <div class="sa-input">
                        <i class="ti ti-mail"></i>
                        <input
                            id="sa-email"
                            type="email"
                            name="email"
                            required
                            autofocus
                            value="<?= $emailAttr ?>"
                            placeholder="superadmin@3knotsdigital.com"
                            autocomplete="username"
                        >
                    </div>
                </div>
                <div class="sa-field">
                    <label for="sa-password">Password</label>
                    <div class="sa-input has-toggle">
                        <i class="ti ti-lock"></i>
                        <input
                            id="sa-password"
                            type="password"
                            name="password"
                            required
                            placeholder="Enter your password"
                            autocomplete="current-password"
                        >
                        <button type="button" class="sa-pass-toggle" id="sa-pass-toggle" aria-label="Show password">
                            <i class="ti ti-eye" id="sa-pass-icon"></i>
                        </button>
                    </div>
                </div>
                <button type="submit" class="sa-submit">Sign in</button>
            </form>
            <div class="sa-foot">Authorized operators only</div>
        </div>
    </div>
