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

// Traitement des actions POST
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    if (isset($_POST['add_semestre'])) {
        $nom_semestre = trim($_POST['nom_semestre']);
        if (!empty($nom_semestre)) {
            $stmt = $pdo->prepare("INSERT INTO semestres (nom_semestre, user_id) VALUES (?, ?)");
            $stmt->execute([$nom_semestre, $user_id]);
        }
    } elseif (isset($_POST['add_ue'])) {
        $nom_ue = trim($_POST['nom_ue']);
        $semestre_id = intval($_POST['semestre_id']);
        if (!empty($nom_ue) && !empty($semestre_id)) {
            // Le semestre doit appartenir à l'utilisateur connecté
            $check = $pdo->prepare("SELECT id FROM semestres WHERE id = ? AND user_id = ?");
            $check->execute([$semestre_id, $user_id]);
            if ($check->fetch()) {
                $stmt = $pdo->prepare("INSERT INTO ues (nom_ue, user_id, semestre_id) VALUES (?, ?, ?)");
                $stmt->execute([$nom_ue, $user_id, $semestre_id]);
            }
        }
    } elseif (isset($_POST['add_matiere'])) {
        $nom_matiere = trim($_POST['nom_matiere']);
        $ue_id = intval($_POST['ue_id']);
        if (!empty($nom_matiere) && !empty($ue_id)) {
            // L'UE doit appartenir à l'utilisateur connecté
            $check = $pdo->prepare("SELECT id FROM ues WHERE id = ? AND user_id = ?");
            $check->execute([$ue_id, $user_id]);
            if ($check->fetch()) {
                $stmt = $pdo->prepare("INSERT INTO matieres (nom_matiere, ue_id) VALUES (?, ?)");
                $stmt->execute([$nom_matiere, $ue_id]);
            }
        }
    } elseif (isset($_POST['delete_matiere'])) {
        $matiere_id = intval($_POST['matiere_id']);
        videos_supprimer_pour($pdo, 'matiere', $matiere_id, $user_id);
        // Seulement si la matière appartient à une UE de l'utilisateur connecté
        $stmt = $pdo->prepare("DELETE FROM matieres WHERE id = ? AND ue_id IN (SELECT id FROM ues WHERE user_id = ?)");
        $stmt->execute([$matiere_id, $user_id]);
    } elseif (isset($_POST['delete_ue'])) {
        $ue_id = intval($_POST['ue_id']);
        videos_supprimer_pour($pdo, 'ue', $ue_id, $user_id);
        $stmt = $pdo->prepare("DELETE FROM ues WHERE id = ? AND user_id = ?");
        $stmt->execute([$ue_id, $user_id]);
    } elseif (isset($_POST['delete_semestre'])) {
        $semestre_id = intval($_POST['semestre_id']);
        videos_supprimer_pour($pdo, 'semestre', $semestre_id, $user_id);
        $stmt = $pdo->prepare("DELETE FROM semestres WHERE id = ? AND user_id = ?");
        $stmt->execute([$semestre_id, $user_id]);
    } elseif (isset($_POST['rename'])) {
        $type = $_POST['rename_type'] ?? '';
        $rename_id = intval($_POST['rename_id'] ?? 0);
        $nom = mb_substr(trim($_POST['nom'] ?? ''), 0, 120);
        if ($nom !== '' && $rename_id > 0) {
            if ($type === 'semestre') {
                $stmt = $pdo->prepare("UPDATE semestres SET nom_semestre = ? WHERE id = ? AND user_id = ?");
                $stmt->execute([$nom, $rename_id, $user_id]);
            } elseif ($type === 'ue') {
                $stmt = $pdo->prepare("UPDATE ues SET nom_ue = ? WHERE id = ? AND user_id = ?");
                $stmt->execute([$nom, $rename_id, $user_id]);
            } elseif ($type === 'matiere') {
                // Seulement si la matière appartient à une UE de l'utilisateur connecté
                $stmt = $pdo->prepare("UPDATE matieres SET nom_matiere = ? WHERE id = ? AND ue_id IN (SELECT id FROM ues WHERE user_id = ?)");
                $stmt->execute([$nom, $rename_id, $user_id]);
            }
        }
    } elseif (isset($_POST['update_statut'])) {
        $matiere_id = intval($_POST['matiere_id']);
        $statut = $_POST['statut'];
        if (in_array($statut, ['A revoir', 'En cours', 'Revisée'])) {
            // Seulement si la matière appartient à une UE de l'utilisateur connecté
            $stmt = $pdo->prepare("UPDATE matieres SET statut = ? WHERE id = ? AND ue_id IN (SELECT id FROM ues WHERE user_id = ?)");
            $stmt->execute([$statut, $matiere_id, $user_id]);
        }
    }
    header('Location: dashboard.php');
    exit();
}

// Récupération des semestres de l'utilisateur
$stmtSem = $pdo->prepare("SELECT * FROM semestres WHERE user_id = ? ORDER BY id ASC");
$stmtSem->execute([$user_id]);
$semestres = $stmtSem->fetchAll();

// Statistiques globales
$stmtTotalSem = count($semestres);
$stmtTotalUe = $pdo->prepare("SELECT COUNT(*) FROM ues u JOIN semestres s ON u.semestre_id = s.id WHERE s.user_id = ?");
$stmtTotalUe->execute([$user_id]);
$total_ues = $stmtTotalUe->fetchColumn();

$stmtTotalMat = $pdo->prepare("SELECT COUNT(*) FROM matieres m JOIN ues u ON m.ue_id = u.id JOIN semestres s ON u.semestre_id = s.id WHERE s.user_id = ?");
$stmtTotalMat->execute([$user_id]);
$total_matieres = $stmtTotalMat->fetchColumn();

// --- Affichage : regroupement des UE et matières, et répartition des statuts ---
// v = révisée, e = en cours, a = à revoir
function statut_key($statut) {
    if ($statut === 'Revisée') return 'v';
    if ($statut === 'En cours') return 'e';
    return 'a';
}

function pl($n, $un, $plusieurs) { return $n > 1 ? $plusieurs : $un; }

function flag_bar(array $t, $class = '') {
    $total = $t['v'] + $t['e'] + $t['a'];
    $label = $t['v'] . ' révisée(s), ' . $t['e'] . ' en cours, ' . $t['a'] . ' à revoir';
    if ($total === 0) {
        return '<div class="flag ' . $class . '" role="img" aria-label="Aucune matière"></div>';
    }
    $html = '<div class="flag ' . $class . '" role="img" aria-label="' . $label . '">';
    foreach (['v' => 'flag-v', 'e' => 'flag-a', 'a' => 'flag-r'] as $k => $cls) {
        if ($t[$k] > 0) {
            $html .= '<span class="' . $cls . '" style="flex:' . $t[$k] . ' 1 0"></span>';
        }
    }
    return $html . '</div>';
}

$stmtUe = $pdo->prepare("SELECT * FROM ues WHERE semestre_id = ? ORDER BY id DESC");
$stmtMat = $pdo->prepare("SELECT * FROM matieres WHERE ue_id = ? ORDER BY id DESC");
$global = ['v' => 0, 'e' => 0, 'a' => 0];

foreach ($semestres as &$sem) {
    $sem['tally'] = ['v' => 0, 'e' => 0, 'a' => 0];
    $stmtUe->execute([$sem['id']]);
    $sem['ues'] = $stmtUe->fetchAll();
    foreach ($sem['ues'] as &$ue) {
        $ue['tally'] = ['v' => 0, 'e' => 0, 'a' => 0];
        $stmtMat->execute([$ue['id']]);
        $ue['matieres'] = $stmtMat->fetchAll();
        foreach ($ue['matieres'] as $m) {
            $k = statut_key($m['statut'] ?? '');
            $ue['tally'][$k]++;
            $sem['tally'][$k]++;
            $global[$k]++;
        }
    }
    unset($ue);
}
unset($sem);

$total_suivies = $global['v'] + $global['e'] + $global['a'];
?>
<!DOCTYPE html>
<html lang="fr">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta name="theme-color" content="#ffffff">
    <title>Mon programme - GLAR Portal</title>
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,500..800&family=Instrument+Sans:wght@400..700&display=swap" rel="stylesheet">
    <link rel="stylesheet" href="style.css">
</head>
<body>

    <?php afficher_topbar('programme'); ?>

    <main class="page">

        <div class="page-head">
            <div>
                <h1 class="page-title">Bonjour, <?= htmlspecialchars($_SESSION['username']) ?></h1>
                <p class="page-lead">Voici où en sont vos révisions. Changez le statut d'une matière à mesure que vous avancez.</p>
            </div>
            <div class="actions">
                <button type="button" class="btn btn-primary" onclick="openModal('modal-matiere')">Ajouter une matière</button>
                <button type="button" class="btn btn-outline" onclick="openModal('modal-ue')">Ajouter une UE</button>
                <button type="button" class="btn btn-outline" onclick="openModal('modal-semestre')">Ajouter un semestre</button>
            </div>
        </div>

        <!-- Progression globale -->
        <section class="summary" aria-labelledby="summary-title">
            <div>
                <h2 class="summary-title" id="summary-title">Progression globale</h2>
                <?php if ($total_suivies > 0): ?>
                    <p class="summary-text"><?= $global['v'] ?> <?= pl($global['v'], 'matière révisée', 'matières révisées') ?> sur <?= $total_suivies ?>.</p>
                <?php else: ?>
                    <p class="summary-text">Ajoutez vos matières pour suivre votre progression.</p>
                <?php endif; ?>
                <?= flag_bar($global, 'flag-lg') ?>
                <div class="legend">
                    <span class="legend-item legend-v"><b><?= $global['v'] ?></b> <?= pl($global['v'], 'révisée', 'révisées') ?></span>
                    <span class="legend-item legend-a"><b><?= $global['e'] ?></b> en cours</span>
                    <span class="legend-item legend-r"><b><?= $global['a'] ?></b> à revoir</span>
                </div>
            </div>
            <div class="counters">
                <div class="counter">
                    <span class="counter-num"><?= $stmtTotalSem ?></span>
                    <span class="counter-label">Semestres</span>
                </div>
                <div class="counter">
                    <span class="counter-num"><?= $total_ues ?></span>
                    <span class="counter-label">UE</span>
                </div>
                <div class="counter">
                    <span class="counter-num"><?= $total_matieres ?></span>
                    <span class="counter-label">Matières</span>
                </div>
            </div>
        </section>

        <!-- Semestres -->
        <?php if (empty($semestres)): ?>
            <div class="empty empty-inline">
                <h2>Aucun semestre pour l'instant</h2>
                <p>Créez un semestre, par exemple Semestre 5, pour y ranger vos UE et vos matières.</p>
                <button type="button" class="btn btn-primary" onclick="openModal('modal-semestre')">Ajouter un semestre</button>
            </div>
        <?php else: ?>
            <?php foreach ($semestres as $sem): ?>
                <?php
                $nb_ues = count($sem['ues']);
                $nb_mat = $sem['tally']['v'] + $sem['tally']['e'] + $sem['tally']['a'];
                ?>
                <section class="semester" aria-labelledby="sem-<?= $sem['id'] ?>">
                    <div class="semester-head">
                        <div>
                            <h2 class="semester-name" id="sem-<?= $sem['id'] ?>"><?= htmlspecialchars($sem['nom_semestre']) ?></h2>
                            <p class="semester-meta"><?= $nb_ues ?> UE, <?= $nb_mat ?> <?= pl($nb_mat, 'matière', 'matières') ?></p>
                        </div>
                        <div class="semester-progress">
                            <?= flag_bar($sem['tally']) ?>
                            <p><?php if ($nb_mat > 0): ?><b><?= $sem['tally']['v'] ?></b> sur <?= $nb_mat ?> <?= pl($sem['tally']['v'], 'révisée', 'révisées') ?><?php else: ?>Aucune matière à suivre<?php endif; ?></p>
                        </div>
                        <div class="semester-actions">
                            <button type="button" class="btn btn-ghost btn-sm" data-type="semestre" data-id="<?= $sem['id'] ?>" data-nom="<?= htmlspecialchars($sem['nom_semestre']) ?>" onclick="openRename(this)">Renommer</button>
                            <form method="POST" onsubmit="return confirm('Supprimer ce semestre, ses UE et toutes ses matières ?');">
                                <?= csrf_field() ?>
                                <input type="hidden" name="semestre_id" value="<?= $sem['id'] ?>">
                                <button type="submit" name="delete_semestre" class="btn btn-danger btn-sm">Supprimer le semestre</button>
                            </form>
                        </div>
                    </div>

                    <?php if (empty($sem['ues'])): ?>
                        <div class="empty empty-inline">
                            <h3>Aucune UE dans ce semestre</h3>
                            <p>Ajoutez une UE pour y ranger vos matières.</p>
                            <button type="button" class="btn btn-outline" onclick="openModalWithSemestre('modal-ue', '<?= $sem['id'] ?>')">Ajouter une UE</button>
                        </div>
                    <?php else: ?>
                        <div class="ue-grid">
                            <?php foreach ($sem['ues'] as $ue): ?>
                                <article class="ue">
                                    <?= flag_bar($ue['tally'], 'flag-xs') ?>
                                    <div class="ue-body">
                                        <div class="ue-head">
                                            <h3 class="ue-name"><?= htmlspecialchars($ue['nom_ue']) ?></h3>
<div class="tools">
                                                <button type="button" class="icon-btn icon-btn-edit" data-type="ue" data-id="<?= $ue['id'] ?>" data-nom="<?= htmlspecialchars($ue['nom_ue']) ?>" onclick="openRename(this)" aria-label="Renommer l'UE <?= htmlspecialchars($ue['nom_ue']) ?>" title="Renommer l'UE">
                                                    <svg fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15.232 5.232l3.536 3.536M9 13l-1 4 4-1 8.5-8.5a2.5 2.5 0 00-3.536-3.536L9 13z"/></svg>
                                                </button>
                                                                                            <form method="POST" onsubmit="return confirm('Supprimer cette UE et ses matières ?');">
                                                    <?= csrf_field() ?>
                                                    <input type="hidden" name="ue_id" value="<?= $ue['id'] ?>">
                                                    <button type="submit" name="delete_ue" class="icon-btn" aria-label="Supprimer l'UE <?= htmlspecialchars($ue['nom_ue']) ?>" title="Supprimer l'UE">
                                                        <svg fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 6l12 12M18 6L6 18"/></svg>
                                                    </button>
                                                </form>
                                            </div>
                                        </div>

                                        <?php if (empty($ue['matieres'])): ?>
                                            <p class="ue-empty">Aucune matière. Ajoutez la première.</p>
                                        <?php else: ?>
                                            <ul class="matieres">
                                                <?php foreach ($ue['matieres'] as $matiere): ?>
                                                    <?php
                                                    $k = statut_key($matiere['statut'] ?? '');
                                                    $nom = htmlspecialchars($matiere['nom_matiere']);
                                                    ?>
                                                    <li class="matiere">
                                                        <div class="matiere-row">
                                                            <a href="matiere.php?id=<?= $matiere['id'] ?>" class="matiere-link"><?= $nom ?></a>
<div class="tools">
                                                                <button type="button" class="icon-btn icon-btn-edit" data-type="matiere" data-id="<?= $matiere['id'] ?>" data-nom="<?= htmlspecialchars($matiere['nom_matiere']) ?>" onclick="openRename(this)" aria-label="Renommer la matière <?= $nom ?>" title="Renommer la matière">
                                                                    <svg fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15.232 5.232l3.536 3.536M9 13l-1 4 4-1 8.5-8.5a2.5 2.5 0 00-3.536-3.536L9 13z"/></svg>
                                                                </button>
                                                                                                                            <form method="POST">
                                                                    <?= csrf_field() ?>
                                                                    <input type="hidden" name="matiere_id" value="<?= $matiere['id'] ?>">
                                                                    <button type="submit" name="delete_matiere" class="icon-btn" aria-label="Supprimer la matière <?= $nom ?>" title="Supprimer la matière">
                                                                        <svg fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 6l12 12M18 6L6 18"/></svg>
                                                                    </button>
                                                                </form>
                                                            </div>
                                                        </div>
                                                        <form method="POST" class="matiere-status">
                                                            <?= csrf_field() ?>
                                                            <input type="hidden" name="matiere_id" value="<?= $matiere['id'] ?>">
                                                            <input type="hidden" name="update_statut" value="1">
                                                            <label for="statut-<?= $matiere['id'] ?>">Statut</label>
                                                            <select id="statut-<?= $matiere['id'] ?>" name="statut" onchange="this.form.submit()"
                                                                    class="status <?= $k === 'v' ? 'tone-v' : ($k === 'e' ? 'tone-e' : 'tone-a') ?>">
                                                                <option value="A revoir" <?= $k === 'a' ? 'selected' : '' ?>>À revoir</option>
                                                                <option value="En cours" <?= $k === 'e' ? 'selected' : '' ?>>En cours</option>
                                                                <option value="Revisée" <?= $k === 'v' ? 'selected' : '' ?>>Révisée</option>
                                                            </select>
                                                        </form>
                                                    </li>
                                                <?php endforeach; ?>
                                            </ul>
                                        <?php endif; ?>
                                    </div>
                                    <div class="ue-foot">
                                        <button type="button" class="btn btn-sm" onclick="openModalWithUE('modal-matiere', '<?= $ue['id'] ?>')">Ajouter une matière</button>
                                    </div>
                                </article>
                            <?php endforeach; ?>
                        </div>
                    <?php endif; ?>
                </section>
            <?php endforeach; ?>
        <?php endif; ?>
    </main>

    <!-- Fenêtre : ajouter un semestre -->
    <dialog id="modal-semestre" class="dialog" aria-labelledby="modal-semestre-title">
        <form method="POST" class="dialog-form">
            <?= csrf_field() ?>
            <h3 class="dialog-title" id="modal-semestre-title">Ajouter un semestre</h3>
            <div class="field">
                <label for="nom_semestre">Nom du semestre</label>
                <input type="text" id="nom_semestre" name="nom_semestre" class="input" required placeholder="ex : Semestre 5">
            </div>
            <div class="dialog-actions">
                <button type="button" class="btn btn-ghost" onclick="closeModal('modal-semestre')">Annuler</button>
                <button type="submit" name="add_semestre" class="btn btn-primary">Ajouter le semestre</button>
            </div>
        </form>
    </dialog>

    <!-- Fenêtre : ajouter une UE -->
    <dialog id="modal-ue" class="dialog" aria-labelledby="modal-ue-title">
        <form method="POST" class="dialog-form">
            <?= csrf_field() ?>
            <h3 class="dialog-title" id="modal-ue-title">Ajouter une UE</h3>
            <div class="field">
                <label for="modal-semestre-select">Semestre</label>
                <select name="semestre_id" id="modal-semestre-select" class="input" required>
                    <option value="">Choisir un semestre</option>
                    <?php foreach ($semestres as $sem): ?>
                        <option value="<?= $sem['id'] ?>"><?= htmlspecialchars($sem['nom_semestre']) ?></option>
                    <?php endforeach; ?>
                </select>
            </div>
            <div class="field">
                <label for="nom_ue">Nom de l'UE</label>
                <input type="text" id="nom_ue" name="nom_ue" class="input" required placeholder="ex : UE Réseaux avancés">
            </div>
            <div class="dialog-actions">
                <button type="button" class="btn btn-ghost" onclick="closeModal('modal-ue')">Annuler</button>
                <button type="submit" name="add_ue" class="btn btn-primary">Ajouter l'UE</button>
            </div>
        </form>
    </dialog>

    <!-- Fenêtre : ajouter une matière -->
    <dialog id="modal-matiere" class="dialog" aria-labelledby="modal-matiere-title">
        <form method="POST" class="dialog-form">
            <?= csrf_field() ?>
            <h3 class="dialog-title" id="modal-matiere-title">Ajouter une matière</h3>
            <div class="field">
                <label for="modal-ue-select">UE</label>
                <select name="ue_id" id="modal-ue-select" class="input" required>
                    <option value="">Choisir une UE</option>
                    <?php
                    $stmtAllUe = $pdo->prepare("SELECT u.id, u.nom_ue, s.nom_semestre FROM ues u JOIN semestres s ON u.semestre_id = s.id WHERE s.user_id = ?");
                    $stmtAllUe->execute([$user_id]);
                    while ($ueOpt = $stmtAllUe->fetch()):
                    ?>
                        <option value="<?= $ueOpt['id'] ?>"><?= htmlspecialchars($ueOpt['nom_semestre'] . ' - ' . $ueOpt['nom_ue']) ?></option>
                    <?php endwhile; ?>
                </select>
            </div>
            <div class="field">
                <label for="nom_matiere">Nom de la matière</label>
                <input type="text" id="nom_matiere" name="nom_matiere" class="input" required placeholder="ex : Sécurité des réseaux">
            </div>
            <div class="dialog-actions">
                <button type="button" class="btn btn-ghost" onclick="closeModal('modal-matiere')">Annuler</button>
                <button type="submit" name="add_matiere" class="btn btn-primary">Ajouter la matière</button>
            </div>
        </form>
    </dialog>

    <!-- Fenêtre : renommer -->
    <dialog id="modal-rename" class="dialog" aria-labelledby="modal-rename-title">
        <form method="POST" class="dialog-form">
            <?= csrf_field() ?>
            <input type="hidden" name="rename_type" id="rename-type">
            <input type="hidden" name="rename_id" id="rename-id">
            <h3 class="dialog-title" id="modal-rename-title">Renommer</h3>
            <div class="field">
                <label for="rename-nom">Nouveau nom</label>
                <input type="text" id="rename-nom" name="nom" class="input" required maxlength="120">
            </div>
            <div class="dialog-actions">
                <button type="button" class="btn btn-ghost" onclick="closeModal('modal-rename')">Annuler</button>
                <button type="submit" name="rename" value="1" class="btn btn-primary">Enregistrer</button>
            </div>
        </form>
    </dialog>

    <script>
        var RENAME_TITLES = { semestre: 'Renommer le semestre', ue: "Renommer l'UE", matiere: 'Renommer la matière' };
        function openRename(btn) {
            document.getElementById('rename-type').value = btn.dataset.type;
            document.getElementById('rename-id').value = btn.dataset.id;
            document.getElementById('rename-nom').value = btn.dataset.nom;
            document.getElementById('modal-rename-title').textContent = RENAME_TITLES[btn.dataset.type];
            openModal('modal-rename');
            document.getElementById('rename-nom').select();
        }
        function openModal(id) { document.getElementById(id).showModal(); }
        function closeModal(id) { document.getElementById(id).close(); }
        function openModalWithUE(modalId, ueId) {
            document.getElementById('modal-ue-select').value = ueId;
            openModal(modalId);
        }
        function openModalWithSemestre(modalId, semId) {
            document.getElementById('modal-semestre-select').value = semId;
            openModal(modalId);
        }
        // Un clic sur le fond assombri ferme la fenêtre
        document.querySelectorAll('dialog.dialog').forEach(function (d) {
            d.addEventListener('click', function (e) { if (e.target === d) d.close(); });
        });
    </script>
</body>
</html>
