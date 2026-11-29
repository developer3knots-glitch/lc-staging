<?php
require_once __DIR__ . '/../includes/auth.php';

if (!lc_installed()) {
    header('Location: ' . lc_url('install'));
    exit;
}

$rememberCookie = 'lc_remember_email';
$rememberEmail = isset($_COOKIE[$rememberCookie]) ? trim((string) $_COOKIE[$rememberCookie]) : '';
$rememberChecked = $rememberEmail !== '';

$tab = ($_GET['tab'] ?? 'login') === 'signup' ? 'signup' : 'login';
$error = '';
$signupError = '';
$success = '';
$signupValues = ['name' => '', 'email' => '', 'company_name' => ''];

if (!empty($_GET['registered'])) {
    $success = 'Account created successfully. Please sign in.';
}

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $mode = $_POST['mode'] ?? 'login';
    $secure = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off');
    $cookieOpts = ['expires' => 0, 'path' => '/', 'secure' => $secure, 'httponly' => true, 'samesite' => 'Lax'];

    if ($mode === 'signup') {
        $tab = 'signup';
        $signupValues = [
            'name' => trim($_POST['name'] ?? ''),
            'email' => trim($_POST['email'] ?? ''),
            'company_name' => trim($_POST['company_name'] ?? ''),
        ];
        $password = $_POST['password'] ?? '';
        $result = lc_register_agent(
            $signupValues['name'],
            $signupValues['email'],
            $password,
            $signupValues['company_name']
        );
        if (!empty($result['success'])) {
            // Sign in immediately so Nginx/extensionless quirks cannot strand a fresh account.
            if (lc_login_agent($signupValues['email'], $password)) {
                header('Location: ' . lc_admin_url());
                exit;
            }
            header('Location: ' . lc_admin_url('login', ['registered' => '1']));
            exit;
        }
        $signupError = $result['error'] ?? 'Could not create account.';
    } else {
        $tab = 'login';
        $email = trim($_POST['email'] ?? '');
        $password = $_POST['password'] ?? '';
        $remember = !empty($_POST['remember']);

        if (lc_login_agent($email, $password)) {
            if ($remember) {
                $cookieOpts['expires'] = time() + 60 * 60 * 24 * 30;
                setcookie($rememberCookie, $email, $cookieOpts);
            } else {
                $cookieOpts['expires'] = time() - 3600;
                setcookie($rememberCookie, '', $cookieOpts);
            }
            header('Location: ' . lc_admin_url());
            exit;
        }
        $rememberEmail = $email;
        $rememberChecked = $remember;
        $error = 'Invalid email or password.';
    }
}
?>
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title><?= $tab === 'signup' ? 'Sign up' : 'Log in' ?> - <?= htmlspecialchars(LC_APP_NAME) ?></title>
    <?php require __DIR__ . '/includes/head-assets.php'; ?>
    <link href="https://fonts.googleapis.com/css2?family=Figtree:wght@400;500;600;700;800&display=swap" rel="stylesheet">
    <style>
        :root {
            --ll-ink: #0b1220;
            --ll-muted: #5b6573;
            --ll-line: #d7dde5;
            --ll-bg: #ffffff;
            --ll-soft: #f4f6f8;
            --ll-link: #1a73e8;
            --ll-focus: #8ab4f8;
        }
        * { box-sizing: border-box; }
        html, body { height: 100%; }
        body.lc-login-page {
            margin: 0;
            min-height: 100vh;
            font-family: 'Figtree', 'Work Sans', system-ui, sans-serif;
            background: var(--ll-bg);
            color: var(--ll-ink);
            display: flex;
            flex-direction: column;
        }
        .ll-top {
            display: flex;
            align-items: center;
            justify-content: space-between;
            padding: 1.15rem 1.5rem;
            max-width: 1120px;
            width: 100%;
            margin: 0 auto;
        }
        .ll-brand {
            display: inline-flex;
            align-items: center;
            gap: 0.55rem;
            text-decoration: none;
            color: var(--ll-ink);
        }
        .ll-brand-mark {
            width: 28px;
            height: 28px;
            border-radius: 8px;
            background: #111;
            color: #fff;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            font-size: 0.95rem;
        }
        .ll-brand-text {
            display: flex;
            flex-direction: column;
            line-height: 1.05;
        }
        .ll-brand-text strong {
            font-size: 1.05rem;
            font-weight: 800;
            letter-spacing: -0.02em;
        }
        .ll-brand-text span {
            font-size: 0.68rem;
            color: var(--ll-muted);
            font-weight: 500;
        }
        .ll-top-cta {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            min-height: 38px;
            padding: 0.45rem 0.95rem;
            border: 1px solid var(--ll-line);
            border-radius: 999px;
            background: #fff;
            color: var(--ll-ink);
            text-decoration: none;
            font-size: 0.9rem;
            font-weight: 600;
            transition: background 0.15s, border-color 0.15s;
        }
        .ll-top-cta:hover { background: var(--ll-soft); border-color: #c8d0da; }
        .ll-main {
            flex: 1;
            display: flex;
            align-items: flex-start;
            justify-content: center;
            padding: 2.5rem 1.25rem 3rem;
        }
        .ll-panel {
            width: 100%;
            max-width: 380px;
        }
        .ll-panel h1 {
            margin: 0 0 0.35rem;
            font-size: 2rem;
            font-weight: 800;
            letter-spacing: -0.035em;
            text-align: center;
            color: var(--ll-ink);
        }
