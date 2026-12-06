<?php
require_once 'config.php';
require_once 'csrf.php';
require_once 'layout.php';
require_once 'security.php';

if (!isset($_SESSION['user_id'])) {
    header('Location: index.php');
    exit();
}

$user_id = $_SESSION['user_id'];
csrf_require();

$recuperation = recuperation_active($pdo);
$errors = ['mdp' => '', 'code' => ''];
$success = '';
$recoveryCode = '';

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $stmt = $pdo->prepare("SELECT * FROM users WHERE id = ?");
    $stmt->execute([$user_id]);
    $user = $stmt->fetch();

    if (isset($_POST['change_password'])) {
        $actuel = trim($_POST['current_password'] ?? '');
        $nouveau = trim($_POST['new_password'] ?? '');
        $confirmation = trim($_POST['new_password_confirm'] ?? '');

        if ($actuel === '' || $nouveau === '' || $confirmation === '') {
            $errors['mdp'] = "Veuillez remplir tous les champs.";
        } elseif (!$user || !password_verify($actuel, $user['password'])) {
            usleep(700000); // ralentit les essais répétés
            $errors['mdp'] = "Le mot de passe actuel est incorrect.";
        } elseif ($nouveau !== $confirmation) {
            $errors['mdp'] = "Les deux nouveaux mots de passe ne correspondent pas.";
        } elseif ($nouveau === $actuel) {
            $errors['mdp'] = "Le nouveau mot de passe doit être différent de l'ancien.";
        } elseif ($erreurMdp = mot_de_passe_erreur($nouveau)) {
            $errors['mdp'] = $erreurMdp;
        } else {
            $stmt = $pdo->prepare("UPDATE users SET password = ? WHERE id = ?");
            $stmt->execute([password_hash($nouveau, PASSWORD_BCRYPT), $user_id]);
            session_regenerate_id(true);
            $success = "Votre mot de passe a été modifié.";
        }
    } elseif (isset($_POST['new_recovery_code']) && $recuperation) {
        $actuel = trim($_POST['current_password_code'] ?? '');
        if ($actuel === '') {
            $errors['code'] = "Saisissez votre mot de passe actuel pour générer un code.";
        } elseif (!$user || !password_verify($actuel, $user['password'])) {
            usleep(700000);
            $errors['code'] = "Le mot de passe actuel est incorrect.";
        } else {
            $recoveryCode = creer_code_recuperation($pdo, $user_id);
        }
    }
}

// Le code de récupération existe-t-il déjà ?
$a_un_code = false;
if ($recuperation) {
    $stmt = $pdo->prepare("SELECT recovery_hash FROM users WHERE id = ?");
    $stmt->execute([$user_id]);
    $a_un_code = !empty($stmt->fetchColumn());
}
?>
<!DOCTYPE html>
<html lang="fr">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta name="theme-color" content="#ffffff">
    <title>Mon compte - GLAR Portal</title>
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,500..800&family=Instrument+Sans:wght@400..700&display=swap" rel="stylesheet">
    <link rel="stylesheet" href="style.css">
</head>
<body>

    <?php afficher_topbar('compte'); ?>

    <main class="page page-narrow">

        <nav class="crumbs" aria-label="Fil d'Ariane">
            <a href="dashboard.php">Mon programme</a>
            <svg fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M9 5l7 7-7 7"/></svg>
            <span>Mon compte</span>
        </nav>

        <div class="mat-head">
            <h1 class="mat-title"><?= htmlspecialchars($_SESSION['username']) ?></h1>
        </div>

        <!-- Changer le mot de passe -->
        <section class="panel" aria-labelledby="pwd-title">
            <div class="panel-head">
                <h2 class="panel-title" id="pwd-title">Changer le mot de passe</h2>
            </div>
            <div class="panel-body">
                <?php if ($errors['mdp']): ?>
                    <div class="alert alert-error" role="alert"><span><?= htmlspecialchars($errors['mdp']) ?></span></div>
                <?php endif; ?>
                <?php if ($success): ?>
                    <div class="alert alert-success" role="status">
                        <svg fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"></path></svg>
                        <span><?= htmlspecialchars($success) ?></span>
                    </div>
                <?php endif; ?>
                <form method="POST" class="account-form">
                    <?= csrf_field() ?>
                    <div class="field">
                        <label for="current_password">Mot de passe actuel</label>
                        <input type="password" id="current_password" name="current_password" class="input" required autocomplete="current-password">
                    </div>
                    <div class="field">
                        <label for="new_password">Nouveau mot de passe</label>
                        <input type="password" id="new_password" name="new_password" class="input" required minlength="8" maxlength="72" autocomplete="new-password" aria-describedby="new-hint">
                        <p class="field-hint" id="new-hint">8 caractères minimum, avec au moins une lettre et un chiffre.</p>
                    </div>
                    <div class="field">
                        <label for="new_password_confirm">Confirmer le nouveau mot de passe</label>
                        <input type="password" id="new_password_confirm" name="new_password_confirm" class="input" required minlength="8" maxlength="72" autocomplete="new-password">
                    </div>
                    <div><button type="submit" name="change_password" value="1" class="btn btn-primary">Modifier le mot de passe</button></div>
                </form>
            </div>
        </section>

        <!-- Code de récupération -->
        <section class="panel" aria-labelledby="code-title">
            <div class="panel-head">
                <h2 class="panel-title" id="code-title">Code de récupération</h2>
            </div>
            <div class="panel-body">
                <?php if (!$recuperation): ?>
                    <p class="account-note">La récupération du mot de passe n'est pas encore activée sur cette plateforme. Pour l'activer, exécutez une fois le fichier <strong>migration.sql</strong> sur la base de données.</p>
                <?php else: ?>
                    <p class="account-note">
                        <?= $a_un_code
                            ? "Ce code vous permet de réinitialiser votre mot de passe en cas d'oubli (lien « Mot de passe oublié » sur la page de connexion). Générer un nouveau code remplace l'ancien."
                            : "Vous n'avez pas encore de code de récupération. Générez-en un maintenant : sans lui, un mot de passe oublié ne peut pas être réinitialisé." ?>
                    </p>
                    <?php if ($recoveryCode): ?>
                        <div class="recovery" role="status">
                            <p class="recovery-title">Votre nouveau code de récupération</p>
                            <p class="recovery-code"><?= htmlspecialchars($recoveryCode) ?></p>
                            <p class="recovery-note">Notez-le dans un endroit sûr. Il ne sera plus affiché.</p>
                        </div>
                    <?php endif; ?>
                    <?php if ($errors['code']): ?>
                        <div class="alert alert-error" role="alert"><span><?= htmlspecialchars($errors['code']) ?></span></div>
                    <?php endif; ?>
                    <form method="POST" class="account-form">
                        <?= csrf_field() ?>
                        <div class="field">
                            <label for="current_password_code">Mot de passe actuel</label>
                            <input type="password" id="current_password_code" name="current_password_code" class="input" required autocomplete="current-password">
                        </div>
                        <div><button type="submit" name="new_recovery_code" value="1" class="btn btn-outline"><?= $a_un_code ? 'Générer un nouveau code' : 'Générer mon code' ?></button></div>
                    </form>
                <?php endif; ?>
            </div>
        </section>

    </main>
</body>
</html>
