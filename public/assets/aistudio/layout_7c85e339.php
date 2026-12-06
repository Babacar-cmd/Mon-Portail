<?php
// En-tête commun à toutes les pages connectées.
// $actif : 'programme', 'motivation', 'soutenance' ou 'compte' (met en évidence l'entrée courante)
function afficher_topbar($actif = '') {
    $courant = function ($page) use ($actif) {
        return $page === $actif ? ' aria-current="page"' : '';
    };
    ?>
    <header class="topbar">
        <div class="topbar-inner">
            <a class="brand" href="dashboard.php" aria-label="GLAR Portal, tableau de bord">
                <span class="brand-mark">L3</span>
                <span>
                    <span class="brand-name">GLAR Portal</span>
                    <span class="brand-sub brand-sub-desktop">Génie Logiciel et Administration Réseaux</span>
                </span>
            </a>
            <nav class="topnav" aria-label="Navigation principale">
                <a class="nav-link" href="dashboard.php"<?= $courant('programme') ?>>Mon programme</a>
                <a class="nav-link" href="motivation.php"<?= $courant('motivation') ?>>Motivation</a>
                <a class="nav-link" href="soutenance.php"<?= $courant('soutenance') ?>>Soutenance</a>
            </nav>
            <div class="user">
                <a href="compte.php" class="icon-btn icon-btn-edit user-icon" aria-label="Mon compte" title="Mon compte"<?= $courant('compte') ?>>
                    <svg fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"/></svg>
                </a>
                <span class="user-name"><?= htmlspecialchars($_SESSION['username'] ?? '') ?></span>
                <a href="logout.php" class="btn btn-outline btn-sm">Se déconnecter</a>
            </div>
        </div>
    </header>
    <?php
}
