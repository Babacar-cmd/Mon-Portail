<?php
if (session_status() === PHP_SESSION_NONE) {
    session_start();
}
require_once 'config.php';
require_once 'csrf.php';
require_once 'security.php';
csrf_require();

$error = '';
$success = '';
$recoveryCode = ''; // code de récupération à afficher une seule fois
$activeTab = 'login'; // Onglet actif par défaut
$recuperation = recuperation_active($pdo);

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    if (isset($_POST['action'])) {
        $username = trim($_POST['username'] ?? '');
        $password = trim($_POST['password'] ?? '');
        $passwordConfirm = trim($_POST['password_confirm'] ?? '');

        if ($_POST['action'] === 'register') {
            $activeTab = 'register';
            if (empty($username) || empty($password)) {
                $error = "Veuillez remplir tous les champs.";
            } elseif (mb_strlen($username) < 3 || mb_strlen($username) > 30) {
                $error = "Le nom d'utilisateur doit contenir entre 3 et 30 caractères.";
            } elseif ($password !== $passwordConfirm) {
                $error = "Les deux mots de passe ne correspondent pas.";
            } elseif ($erreurMdp = mot_de_passe_erreur($password)) {
                $error = $erreurMdp;
            } else {
                $hashedPassword = password_hash($password, PASSWORD_BCRYPT);
                try {
                    $stmt = $pdo->prepare("INSERT INTO users (username, password) VALUES (?, ?)");
                    $stmt->execute([$username, $hashedPassword]);
                    $success = "Compte créé avec succès ! Vous pouvez maintenant vous connecter.";
                    if ($recuperation) {
                        $recoveryCode = creer_code_recuperation($pdo, $pdo->lastInsertId());
                    }
                    $activeTab = 'login';
                } catch (PDOException $e) {
                    $error = "Ce nom d'utilisateur est déjà utilisé.";
                }
            }
        } elseif ($_POST['action'] === 'login') {
            $activeTab = 'login';
            if (!empty($username) && !empty($password)) {
                $stmt = $pdo->prepare("SELECT * FROM users WHERE username = ?");
                $stmt->execute([$username]);
                $user = $stmt->fetch();

                if ($user && password_verify($password, $user['password'])) {
                    session_regenerate_id(true); // nouvelle session à la connexion
                    unset($_SESSION['csrf_token']);
                    $_SESSION['user_id'] = $user['id'];
                    $_SESSION['username'] = $user['username'];
                    header('Location: dashboard.php');
                    exit();
                } else {
                    $error = "Identifiants ou mot de passe incorrects.";
                }
            } else {
                $error = "Veuillez remplir tous les champs.";
            }
        } elseif ($_POST['action'] === 'reset') {
            // Mot de passe oublié : nom d'utilisateur + code de récupération
            $activeTab = 'forgot';
            $code = $_POST['code'] ?? '';
            if (!$recuperation) {
                $error = "La récupération du mot de passe n'est pas activée sur cette plateforme.";
            } elseif (empty($username) || empty($code) || empty($password)) {
                $error = "Veuillez remplir tous les champs.";
            } elseif ($password !== $passwordConfirm) {
                $error = "Les deux mots de passe ne correspondent pas.";
            } elseif ($erreurMdp = mot_de_passe_erreur($password)) {
                $error = $erreurMdp;
            } else {
                $stmt = $pdo->prepare("SELECT * FROM users WHERE username = ?");
                $stmt->execute([$username]);
                $user = $stmt->fetch();
                $valide = $user && !empty($user['recovery_hash'])
                    && password_verify(normaliser_code($code), $user['recovery_hash']);
                if (!$valide) {
                    usleep(700000); // ralentit les essais répétés
                    $error = "Nom d'utilisateur ou code de récupération incorrect.";
                } else {
                    $stmt = $pdo->prepare("UPDATE users SET password = ? WHERE id = ?");
                    $stmt->execute([password_hash($password, PASSWORD_BCRYPT), $user['id']]);
                    // Le code est à usage unique : on en génère un nouveau
                    $recoveryCode = creer_code_recuperation($pdo, $user['id']);
                    $success = "Mot de passe modifié. Vous pouvez maintenant vous connecter.";
                    $activeTab = 'login';
                }
            }
        }
    }
}
?>
<!DOCTYPE html>
<html lang="fr">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta name="theme-color" content="#0a2f2b">
    <title>Connexion - GLAR Portal</title>
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,500..800&family=Instrument+Sans:wght@400..700&display=swap" rel="stylesheet">
    <link rel="stylesheet" href="style.css">
</head>
<body>

<div class="auth">

    <!-- Panneau gauche : photos, dédicace, établissements -->
    <aside class="auth-side">
        <a class="brand auth-side-brand" href="index.php" aria-label="GLAR Portal">
            <span class="brand-mark">L3</span>
            <span>
                <span class="brand-name">GLAR Portal</span>
                <span class="brand-sub">Génie Logiciel et Administration Réseaux</span>
            </span>
        </a>

        <div class="auth-pitch">
            <h2>Vos révisions de Licence 3, matière par matière.</h2>
            <p>Rangez vos semestres, vos UE et vos matières. Gardez vos supports de cours et vos notes au même endroit.</p>
        </div>

        <!-- Carrousel -->
        <section class="carousel" aria-roledescription="carrousel" aria-label="Dédicace d'excellence">
            <div class="slide active">
                <img src="LSED.png" alt="Dédicace, photo LSED" onerror="this.onerror=null; this.src='Babacar Mbow.JPG';">
            </div>
            <div class="slide">
                <img src="EMS.png" alt="Dédicace, photo EMS" onerror="this.onerror=null; this.src='DS.JPG';">
            </div>
            <div class="slide">
                <img src="PMS.png" alt="Dédicace, photo PMS" onerror="this.onerror=null; this.src='Babacar Mbow.JPG';">
            </div>
            <div class="slide">
                <img src="EPT.png" alt="Dédicace, photo EPT" onerror="this.onerror=null; this.src='DS.JPG';">
            </div>

            <button type="button" class="carousel-nav carousel-prev" onclick="prevHeroSlide()" aria-label="Photo précédente">
                <svg fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M15 19l-7-7 7-7"/></svg>
            </button>
            <button type="button" class="carousel-nav carousel-next" onclick="nextHeroSlide()" aria-label="Photo suivante">
                <svg fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M9 5l7 7-7 7"/></svg>
            </button>

            <div class="carousel-bar">
                <span class="carousel-title">Dédicace d'excellence</span>
                <div class="dots">
                    <button type="button" class="hero-dot dot" onclick="setHeroSlide(0)" aria-label="Photo 1"></button>
                    <button type="button" class="hero-dot dot" onclick="setHeroSlide(1)" aria-label="Photo 2"></button>
                    <button type="button" class="hero-dot dot" onclick="setHeroSlide(2)" aria-label="Photo 3"></button>
                    <button type="button" class="hero-dot dot" onclick="setHeroSlide(3)" aria-label="Photo 4"></button>
                </div>
            </div>
        </section>

        <!-- Dédicace verrouillée -->
        <section id="dedicationZone" class="dedication" aria-label="Dédicace">

            <!-- Étape 1 : invitation -->
            <button type="button" id="step-hint" class="dedication-lock" onclick="showPasswordForm()">
                <svg fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"/></svg>
                <span>
                    <strong>Code source du cœur</strong>
                    <span>Touchez ici pour déverrouiller la source d'inspiration</span>
                </span>
            </button>

            <!-- Étape 2 : mot de passe -->
            <form id="step-password" class="dedication-form" onsubmit="handleSecretPassword(event)" hidden>
                <label for="secretPassInput">Mot de passe secret</label>
                <div class="dedication-row">
                    <input type="password" id="secretPassInput" class="input" placeholder="Saisissez le mot de passe" autocomplete="off">
                    <button type="submit" class="btn btn-primary">Ouvrir</button>
                </div>
                <div class="dedication-foot">
                    <p id="passErrorMsg" class="dedication-error" role="alert" hidden>Mot de passe incorrect.</p>
                    <button type="button" class="btn btn-ghost btn-sm" onclick="hidePasswordForm()" style="margin-left:auto">Annuler</button>
                </div>
            </form>

            <!-- Étape 3 : contenu déverrouillé -->
            <div id="step-content" class="dedication-reveal" hidden>
                <div class="avatar">
                    <img id="dedication-photo" src="" alt="">
                </div>
                <div class="dedication-text">
                    <p id="dedication-intro"></p>
                    <h3 class="dedication-name" id="dedication-nom"></h3>
                </div>
                <button type="button" class="icon-btn" onclick="lockDedication()" title="Verrouiller la dédicace" aria-label="Verrouiller la dédicace" style="color:#c3dcd5">
                    <svg fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"/></svg>
                </button>
            </div>
        </section>

        <!-- Établissements -->
        <div class="schools">
            <div class="school">
                <div class="school-img"><img src="ESTM.png" alt="" onerror="this.onerror=null; this.src='Babacar Mbow.JPG';"></div>
                <span>ESTM</span>
            </div>
            <div class="school">
                <div class="school-img"><img src="AB.png" alt="" onerror="this.onerror=null; this.src='PMS.JPG';"></div>
                <span>PMS</span>
            </div>
            <div class="school">
                <div class="school-img"><img src="EPT1.png" alt="" onerror="this.onerror=null; this.src='EPT.JPG';"></div>
                <span>EPT</span>
            </div>
            <div class="school">
                <div class="school-img"><img src="EMS1.png" alt="" onerror="this.onerror=null; this.src='EMS.JPG';"></div>
                <span>EMS</span>
            </div>
            <div class="school">
                <div class="school-img"><img src="LSED1.png" alt="" onerror="this.onerror=null; this.src='DS.JPG';"></div>
                <span>LSED</span>
            </div>
        </div>
    </aside>

    <!-- Panneau droit : connexion et inscription -->
    <main class="auth-main">
        <div class="auth-card">

            <a class="brand auth-brand" href="index.php" aria-label="GLAR Portal">
                <span class="brand-mark">L3</span>
                <span>
                    <span class="brand-name">GLAR Portal</span>
                    <span class="brand-sub">Génie Logiciel et Administration Réseaux</span>
                </span>
            </a>

            <h1 class="auth-title">Espace de révision</h1>
            <p class="auth-lead">Connectez-vous pour retrouver vos matières, vos cours et vos notes.</p>

            <div class="tabs" id="auth-tabs" role="tablist" aria-label="Accès au compte">
                <button type="button" id="tab-login-btn" class="tab" role="tab" aria-controls="form-login" onclick="switchTab('login')">Se connecter</button>
                <button type="button" id="tab-register-btn" class="tab" role="tab" aria-controls="form-register" onclick="switchTab('register')">Créer un compte</button>
            </div>

            <?php if ($error): ?>
                <div class="alert alert-error" role="alert">
                    <svg fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>
                    <span><?= htmlspecialchars($error) ?></span>
                </div>
            <?php endif; ?>

            <?php if ($success): ?>
                <div class="alert alert-success" role="status">
                    <svg fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"></path></svg>
                    <span><?= htmlspecialchars($success) ?></span>
                </div>
            <?php endif; ?>

            <?php if ($recoveryCode): ?>
                <div class="recovery" role="status">
                    <p class="recovery-title">Votre code de récupération</p>
                    <p class="recovery-code"><?= htmlspecialchars($recoveryCode) ?></p>
                    <p class="recovery-note">Notez-le dans un endroit sûr. Il vous permettra de réinitialiser votre mot de passe en cas d'oubli, et il ne sera plus affiché.</p>
                </div>
            <?php endif; ?>

            <!-- Connexion -->
            <div id="form-login" role="tabpanel" aria-labelledby="tab-login-btn">
                <form method="POST" class="auth-form">
                    <?= csrf_field() ?>
                    <input type="hidden" name="action" value="login">
                    <div class="field">
                        <label for="login-username">Nom d'utilisateur</label>
                        <input class="input" type="text" id="login-username" name="username" required
                               autocapitalize="none" autocorrect="off" autocomplete="username" placeholder="ex : babacar">
                    </div>
                    <div class="field">
                        <label for="login-password">Mot de passe</label>
                        <input class="input" type="password" id="login-password" name="password" required
                               autocomplete="current-password" placeholder="Votre mot de passe">
                    </div>
                    <button type="submit" class="btn btn-primary btn-block">Se connecter</button>
                </form>
                <?php if ($recuperation): ?>
                    <p class="auth-switch"><button type="button" class="text-link" onclick="switchTab('forgot')">Mot de passe oublié ?</button></p>
                <?php endif; ?>
            </div>

            <!-- Inscription -->
            <div id="form-register" role="tabpanel" aria-labelledby="tab-register-btn" hidden>
                <form method="POST" class="auth-form">
                    <?= csrf_field() ?>
                    <input type="hidden" name="action" value="register">
                    <div class="field">
                        <label for="register-username">Nom d'utilisateur souhaité</label>
                        <input class="input" type="text" id="register-username" name="username" required minlength="3" maxlength="30"
                               autocapitalize="none" autocorrect="off" autocomplete="username" placeholder="ex : babacar">
                    </div>
                    <div class="field">
                        <label for="register-password">Mot de passe</label>
                        <input class="input" type="password" id="register-password" name="password" required minlength="8" maxlength="72"
                               autocomplete="new-password" placeholder="Choisissez un mot de passe" aria-describedby="register-hint">
                        <p class="field-hint" id="register-hint">8 caractères minimum, avec au moins une lettre et un chiffre.</p>
                    </div>
                    <div class="field">
                        <label for="register-confirm">Confirmer le mot de passe</label>
                        <input class="input" type="password" id="register-confirm" name="password_confirm" required minlength="8" maxlength="72"
                               autocomplete="new-password" placeholder="Saisissez-le une seconde fois">
                    </div>
                    <button type="submit" class="btn btn-primary btn-block">Créer mon compte</button>
                </form>
            </div>

            <!-- Mot de passe oublié -->
            <div id="form-forgot" hidden>
                <h2 class="auth-subtitle">Réinitialiser le mot de passe</h2>
                <p class="auth-lead">Saisissez votre nom d'utilisateur et le code de récupération reçu à la création de votre compte.</p>
                <form method="POST" class="auth-form">
                    <?= csrf_field() ?>
                    <input type="hidden" name="action" value="reset">
                    <div class="field">
                        <label for="forgot-username">Nom d'utilisateur</label>
                        <input class="input" type="text" id="forgot-username" name="username" required
                               autocapitalize="none" autocorrect="off" autocomplete="username">
                    </div>
                    <div class="field">
                        <label for="forgot-code">Code de récupération</label>
                        <input class="input" type="text" id="forgot-code" name="code" required
                               autocapitalize="characters" autocorrect="off" autocomplete="off" placeholder="XXXX-XXXX-XXXX-XXXX">
                    </div>
                    <div class="field">
                        <label for="forgot-password">Nouveau mot de passe</label>
                        <input class="input" type="password" id="forgot-password" name="password" required minlength="8" maxlength="72" autocomplete="new-password">
                        <p class="field-hint">8 caractères minimum, avec au moins une lettre et un chiffre.</p>
                    </div>
                    <div class="field">
                        <label for="forgot-confirm">Confirmer le nouveau mot de passe</label>
                        <input class="input" type="password" id="forgot-confirm" name="password_confirm" required minlength="8" maxlength="72" autocomplete="new-password">
                    </div>
                    <button type="submit" class="btn btn-primary btn-block">Réinitialiser le mot de passe</button>
                </form>
                <p class="auth-switch"><button type="button" class="text-link" onclick="switchTab('login')">Retour à la connexion</button></p>
            </div>
        </div>

        <p class="auth-foot">&copy; <?= date('Y') ?> Licence 3 GLAR. Plateforme interne.</p>
    </main>
</div>

<script>
    /* --- Onglets connexion / inscription --- */
    function switchTab(tab) {
        const isLogin = tab === 'login';
        const isRegister = tab === 'register';
        document.getElementById('form-login').hidden = !isLogin;
        document.getElementById('form-register').hidden = !isRegister;
        const forgot = document.getElementById('form-forgot');
        if (forgot) forgot.hidden = tab !== 'forgot';
        document.getElementById('auth-tabs').hidden = tab === 'forgot';
        document.getElementById('tab-login-btn').setAttribute('aria-selected', String(isLogin));
        document.getElementById('tab-register-btn').setAttribute('aria-selected', String(isRegister));
    }
    switchTab('<?= $activeTab ?>');

    /* --- Carrousel --- */
    let currentHeroIndex = 0;
    const heroSlides = document.querySelectorAll('.slide');
    const heroDots = document.querySelectorAll('.hero-dot');
    const totalHeroSlides = heroSlides.length;

    function updateHeroSlides() {
        heroSlides.forEach((slide, idx) => slide.classList.toggle('active', idx === currentHeroIndex));
        heroDots.forEach((dot, idx) => dot.setAttribute('aria-current', String(idx === currentHeroIndex)));
    }
    function nextHeroSlide() { currentHeroIndex = (currentHeroIndex + 1) % totalHeroSlides; updateHeroSlides(); }
    function prevHeroSlide() { currentHeroIndex = (currentHeroIndex - 1 + totalHeroSlides) % totalHeroSlides; updateHeroSlides(); }
    function setHeroSlide(index) { currentHeroIndex = index; updateHeroSlides(); }

    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        setInterval(nextHeroSlide, 4000);
    }
    updateHeroSlides();

    /* --- Dédicace verrouillée : le mot de passe est vérifié par dedication.php --- */
    const dedicationZone = document.getElementById('dedicationZone');
    const stepHint = document.getElementById('step-hint');
    const stepPassword = document.getElementById('step-password');
    const stepContent = document.getElementById('step-content');
    const secretPassInput = document.getElementById('secretPassInput');
    const passErrorMsg = document.getElementById('passErrorMsg');

    const CSRF_TOKEN = <?= json_encode(csrf_token()) ?>;

    function callDedication(action, secret) {
        const body = new URLSearchParams({ action: action, csrf_token: CSRF_TOKEN });
        if (secret !== undefined) body.set('secret', secret);
        return fetch('dedication.php', { method: 'POST', body: body, credentials: 'same-origin' })
            .then(function (r) { return r.json(); })
            .catch(function () { return { ok: false }; });
    }

    // Si la dédicace a déjà été déverrouillée pendant cette session, on l'affiche
    callDedication('status').then(function (data) { if (data.ok) unlockDedicationUI(data); });

    function showPasswordForm() {
        stepHint.hidden = true;
        stepPassword.hidden = false;
        secretPassInput.value = '';
        passErrorMsg.hidden = true;
        setTimeout(() => secretPassInput.focus(), 50);
    }

    function hidePasswordForm() {
        stepPassword.hidden = true;
        stepHint.hidden = false;
        secretPassInput.value = '';
        passErrorMsg.hidden = true;
        stepHint.focus();
    }

    function handleSecretPassword(e) {
        e.preventDefault();
        callDedication('unlock', secretPassInput.value.trim()).then(function (data) {
            if (data.ok) {
                unlockDedicationUI(data);
            } else {
                passErrorMsg.hidden = false;
                dedicationZone.classList.add('shake');
                secretPassInput.value = '';
                secretPassInput.focus();
                setTimeout(() => dedicationZone.classList.remove('shake'), 400);
            }
        });
    }

    function unlockDedicationUI(data) {
        document.getElementById('dedication-intro').textContent = data.intro;
        document.getElementById('dedication-nom').textContent = data.nom;
        const photo = document.getElementById('dedication-photo');
        photo.alt = data.nom;
        photo.onerror = function () { this.onerror = null; this.src = 'DS.JPG'; };
        photo.src = data.photo;
        stepHint.hidden = true;
        stepPassword.hidden = true;
        stepContent.hidden = false;
    }

    function lockDedication() {
        callDedication('lock');
        stepContent.hidden = true;
        stepHint.hidden = false;
        stepHint.focus();
    }
</script>
</body>
</html>
