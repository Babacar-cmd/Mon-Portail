<?php
require_once 'config.php';
require_once 'csrf.php';
require_once 'videos.php';
require_once 'layout.php';

if (!isset($_SESSION['user_id'])) {
    header('Location: index.php');
    exit();
}

$user_id = $_SESSION['user_id'];
csrf_require();

// Ajouter, renommer ou supprimer une vidéo (matiere_id = null : espace Motivation)
traiter_actions_videos($pdo, $user_id, null, 'motivation.php');

$flash = video_flash_take();
$pret = videos_pret($pdo);
$videos = $pret ? videos_liste($pdo, $user_id, null) : [];
$nb = count($videos);
?>
<!DOCTYPE html>
<html lang="fr">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta name="theme-color" content="#ffffff">
    <title>Motivation - GLAR Portal</title>
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,500..800&family=Instrument+Sans:wght@400..700&display=swap" rel="stylesheet">
    <link rel="stylesheet" href="style.css">
</head>
<body>

    <?php afficher_topbar('motivation'); ?>

    <main class="page">

        <div class="page-head">
            <div>
                <h1 class="page-title">Motivation</h1>
                <p class="page-lead">Vos vidéos pour garder le cap quand la fatigue arrive : un discours, un témoignage, une musique.
                    <?php if ($nb > 0): ?><span class="page-count"><?= $nb ?> <?= $nb > 1 ? 'vidéos' : 'vidéo' ?></span><?php endif; ?>
                </p>
            </div>
            <?php if ($nb > 0): ?>
                <div class="actions">
                    <button type="button" class="btn btn-primary" onclick="playRandomVideo()">
                        <svg fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 4l5 5M20 4h-5m5 0v5m0-5l-6 6M4 20l5-5m11 5h-5m5 0v-5m0 5l-5-5"/></svg>
                        Une vidéo au hasard
                    </button>
                </div>
            <?php endif; ?>
        </div>

        <div class="stack">
            <?php rendre_flash_video($flash); ?>

            <?php if (!$pret): ?>
                <div class="alert alert-error" role="alert">
                    <span>Les vidéos sont indisponibles : la table n'a pas pu être créée. Exécutez la commande « videos » de <strong>migration.sql</strong> dans phpMyAdmin.</span>
                </div>
            <?php else: ?>
                <?php rendre_formulaire_video('motivation', $nb === 0); ?>

                <?php if ($nb === 0): ?>
                    <div class="empty empty-inline" style="margin-top:0">
                        <h2>Aucune vidéo pour l'instant</h2>
                        <p>Collez le lien d'une vidéo qui vous donne de l'énergie. Elle apparaîtra ici, prête à être lancée en un clic.</p>
                    </div>
                <?php else: ?>
                    <?php rendre_grille_videos($videos); ?>
                <?php endif; ?>
            <?php endif; ?>
        </div>
    </main>

    <?php rendre_dialogue_video(); ?>
</body>
</html>
