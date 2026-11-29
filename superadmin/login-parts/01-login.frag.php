<?php
require_once __DIR__ . '/../includes/auth.php';

if (!lc_installed()) {
    header('Location: ' . lc_url('install'));
    exit;
}

lc_ensure_superadmin_schema();
lc_seed_default_superadmin(true);

if (lc_auth_superadmin()) {
    header('Location: ' . lc_superadmin_url());
    exit;
}

$defaults = lc_superadmin_defaults();
$emailValue = '';
$error = '';
$dbOk = true;
try {
    lc_db()->query('SELECT 1 FROM super_admins LIMIT 1');
} catch (Throwable $e) {
    $dbOk = false;
    $error = 'Super Admin database table could not be prepared. Check DB permissions.';
}

if ($dbOk && $_SERVER['REQUEST_METHOD'] === 'POST') {
    $emailValue = strtolower(trim((string) ($_POST['email'] ?? '')));
    $password = (string) ($_POST['password'] ?? '');
    if ($emailValue === '' || $password === '') {
        $error = 'Email and password are required.';
    } elseif (lc_login_superadmin($emailValue, $password)) {
        header('Location: ' . lc_superadmin_url());
        exit;
    } else {
        $error = 'Invalid email or password.';
    }
} elseif ($emailValue === '') {
    $emailValue = $defaults['email'];
}

$appName = htmlspecialchars(LC_APP_NAME, ENT_QUOTES, 'UTF-8');
$emailAttr = htmlspecialchars($emailValue, ENT_QUOTES, 'UTF-8');
?>
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Super Admin Login - <?= $appName ?></title>
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap" rel="stylesheet">
    <link rel="stylesheet" href="<?= htmlspecialchars(lc_base_url(), ENT_QUOTES, 'UTF-8') ?>/assets/vendor/tabler-icons/tabler-icons.min.css">
    <style>
        :root {
            --sa-ink: #0c1222;
            --sa-ink-soft: #1a2744;
            --sa-mist: #e8eef8;
            --sa-accent: #2dd4a8;
            --sa-accent-deep: #12b886;
            --sa-line: rgba(255,255,255,.12);
            --sa-card: rgba(255,255,255,.94);
            --sa-muted: #5b6b86;
            --sa-danger: #c62828;
            --sa-danger-bg: #fff1f1;
            --sa-font: Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", "Helvetica Neue", Arial, sans-serif;
        }
        * { box-sizing: border-box; }
        html, body { margin: 0; min-height: 100%; }
        body.sa-login {
            font-family: var(--sa-font);
            color: var(--sa-ink);
            background: var(--sa-ink);
            min-height: 100vh;
            display: grid;
            place-items: center;
            padding: 1.5rem;
            overflow-x: hidden;
            position: relative;
        }
        .sa-bg {
            position: fixed;
            inset: 0;
            z-index: 0;
            background:
                radial-gradient(900px 500px at 12% 18%, rgba(45,212,168,.22), transparent 55%),
                radial-gradient(700px 420px at 88% 12%, rgba(96,165,250,.18), transparent 50%),
                radial-gradient(800px 520px at 70% 90%, rgba(45,212,168,.12), transparent 55%),
                linear-gradient(155deg, #070b16 0%, #121c33 48%, #0a1020 100%);
        }
        .sa-bg::before {
            content: "";
            position: absolute;
            inset: 0;
            background-image:
                linear-gradient(rgba(255,255,255,.03) 1px, transparent 1px),
                linear-gradient(90deg, rgba(255,255,255,.03) 1px, transparent 1px);
            background-size: 48px 48px;
            mask-image: radial-gradient(ellipse at center, #000 35%, transparent 75%);
            animation: sa-grid-drift 28s linear infinite;
        }
        .sa-orb {
            position: absolute;
            border-radius: 50%;
            filter: blur(40px);
            opacity: .55;
            animation: sa-float 10s ease-in-out infinite;
        }
        .sa-orb-a { width: 220px; height: 220px; background: #2dd4a8; top: 12%; left: 8%; }
        .sa-orb-b { width: 180px; height: 180px; background: #60a5fa; bottom: 14%; right: 10%; animation-delay: -3.5s; }
        @keyframes sa-float {
            0%, 100% { transform: translateY(0) scale(1); }
            50% { transform: translateY(-18px) scale(1.05); }
        }
        @keyframes sa-grid-drift {
            from { transform: translateY(0); }
            to { transform: translateY(48px); }
        }
        @keyframes sa-rise {
            from { opacity: 0; transform: translateY(18px); }
            to { opacity: 1; transform: translateY(0); }
        }
        .sa-shell {
            position: relative;
            z-index: 1;
            width: 100%;
            max-width: 440px;
            animation: sa-rise .7s cubic-bezier(.22,1,.36,1) both;
        }
        .sa-brand {
            text-align: center;
            margin-bottom: 1.35rem;
            color: #fff;
            animation: sa-rise .8s .08s cubic-bezier(.22,1,.36,1) both;
        }
        .sa-brand-mark {
            width: 56px;
            height: 56px;
            margin: 0 auto .85rem;
            border-radius: 16px;
            display: grid;
            place-items: center;
            background: linear-gradient(145deg, rgba(45,212,168,.95), rgba(18,184,134,.85));
            color: #042f24;
            font-size: 1.55rem;
            box-shadow: 0 12px 30px rgba(45,212,168,.28);
        }
        .sa-brand strong {
            display: block;
            font-family: var(--sa-font);
            font-size: 1.55rem;
            font-weight: 700;
            letter-spacing: -.02em;
            line-height: 1.15;
        }
        .sa-brand span {
            display: block;
            margin-top: .35rem;
            font-size: .82rem;
            letter-spacing: .08em;
            text-transform: uppercase;
            color: rgba(232,238,248,.62);
            font-weight: 500;
        }
        .sa-card {
            background: var(--sa-card);
            backdrop-filter: blur(18px);
            border: 1px solid rgba(255,255,255,.55);
            border-radius: 22px;
            padding: 1.85rem 1.7rem 1.7rem;
            box-shadow:
                0 1px 0 rgba(255,255,255,.65) inset,
                0 30px 60px rgba(0,0,0,.35);
            animation: sa-rise .75s .12s cubic-bezier(.22,1,.36,1) both;
        }
        .sa-card h1 {
            margin: 0;
            font-family: var(--sa-font);
