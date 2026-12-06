<?php
require_once 'config.php';
require_once 'csrf.php';
require_once 'videos.php';
require_once 'layout.php';

if (!isset($_SESSION['user_id'])) {
    header('Location: index.php');
    exit();
}

$matiere_id = isset($_GET['id']) ? intval($_GET['id']) : 0;

// Vérifier que la matière appartient bien à l'utilisateur connecté
$stmt = $pdo->prepare("SELECT m.*, u.nom_ue FROM matieres m JOIN ues u ON m.ue_id = u.id WHERE m.id = ? AND u.user_id = ?");
$stmt->execute([$matiere_id, $_SESSION['user_id']]);
$matiere = $stmt->fetch();

if (!$matiere) {
    header('Location: dashboard.php');
    exit();
}

$error = '';
$success = '';

// --- Envoi de fichiers : règles ---
const MAX_UPLOAD_BYTES = 25 * 1024 * 1024; // 25 Mo par fichier (php.ini peut imposer une limite plus basse)

// Convertit une valeur de php.ini ("2M", "40M", "1G") en octets
function ini_en_octets($val) {
    $val = trim((string)$val);
    if ($val === '') { return 0; }
    $n = (float)$val;
    switch (strtolower(substr($val, -1))) {
        case 'g': $n *= 1073741824; break;
        case 'm': $n *= 1048576; break;
        case 'k': $n *= 1024; break;
    }
    return (int)$n;
}

function taille_lisible($octets) {
    if ($octets >= 1048576) { return str_replace('.', ',', (string)round($octets / 1048576, 1)) . ' Mo'; }
    return max(1, (int)round($octets / 1024)) . ' Ko';
}

// Limite réelle par fichier : la plus basse entre notre règle et celles de PHP (php.ini)
function limite_envoi() {
    $limites = [MAX_UPLOAD_BYTES];
    $u = ini_en_octets(ini_get('upload_max_filesize'));
    if ($u > 0) { $limites[] = $u; }
    $p = ini_en_octets(ini_get('post_max_size'));
    if ($p > 0) { $limites[] = $p; }
    return min($limites);
}

// Crée le dossier uploads et le ferme à l'accès direct (les fichiers passent par fichier.php)
function prepare_uploads_dir($dir) {
    if (!is_dir($dir)) { mkdir($dir, 0755, true); }
    if (!is_file($dir . '.htaccess')) {
        file_put_contents($dir . '.htaccess', "Options -Indexes\n<IfModule mod_authz_core.c>\n    Require all denied\n</IfModule>\n<IfModule !mod_authz_core.c>\n    Order deny,allow\n    Deny from all\n</IfModule>\n");
    }
    if (!is_file($dir . 'index.html')) { file_put_contents($dir . 'index.html', ''); }
}

// Vérifie le vrai contenu du fichier, pas seulement son extension
function contenu_correspond($chemin, $ext) {
    $debut = file_get_contents($chemin, false, null, 0, 8);
    if ($debut === false || $debut === '') { return false; }
    switch ($ext) {
        case 'pdf':
            return strncmp($debut, '%PDF-', 5) === 0;
        case 'doc':
            // ancien format Word (OLE), ou document RTF enregistré avec l'extension .doc
            return $debut === "\xD0\xCF\x11\xE0\xA1\xB1\x1A\xE1" || strncmp($debut, '{\rtf', 5) === 0;
        case 'xls':
        case 'ppt':
            return $debut === "\xD0\xCF\x11\xE0\xA1\xB1\x1A\xE1"; // ancien format Office
        case 'docx':
        case 'xlsx':
        case 'pptx':
            if (strncmp($debut, "PK\x03\x04", 4) !== 0) { return false; }
            if (!class_exists('ZipArchive')) { return true; }
            $zip = new ZipArchive();
            if ($zip->open($chemin) !== true) { return false; }
            // Chaque format OOXML contient un fichier principal bien précis
            $attendus = ['docx' => 'word/document.xml', 'xlsx' => 'xl/workbook.xml', 'pptx' => 'ppt/presentation.xml'];
            $ok = $zip->locateName($attendus[$ext]) !== false;
            $zip->close();
            return $ok;
        case 'txt':
            $echantillon = file_get_contents($chemin, false, null, 0, 8192);
            if (strpos($echantillon, "\0") !== false) { return false; }
            if (class_exists('finfo')) {
                $mime = (new finfo(FILEINFO_MIME_TYPE))->file($chemin);
                return strncmp($mime, 'text/', 5) === 0 || $mime === 'application/x-empty';
            }
            return true;
    }
    return false;
}

// Envoi plus gros que post_max_size : PHP vide alors $_POST et $_FILES (le jeton CSRF disparaît aussi)
if ($_SERVER['REQUEST_METHOD'] === 'POST' && empty($_POST) && empty($_FILES) && (int)($_SERVER['CONTENT_LENGTH'] ?? 0) > 0) {
    $_SESSION['flash_upload'] = ['ajoutes' => 0, 'refuses' => [
        'Envoi trop volumineux : la taille totale des fichiers dépasse la limite du serveur ('
        . taille_lisible(ini_en_octets(ini_get('post_max_size'))) . '). Envoyez moins de fichiers à la fois.'
    ]];
    header("Location: matiere.php?id=$matiere_id");
    exit();
}

csrf_require();

// Vidéos de la matière : ajouter, renommer, supprimer (la matière a été vérifiée plus haut)
traiter_actions_videos($pdo, $_SESSION['user_id'], $matiere_id, "matiere.php?id=$matiere_id");

// Gestion des actions POST (Documents multiples & Notes multiples)
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    // 1. Ajouter un ou plusieurs documents (type réel, taille et dossier vérifiés)
    if (isset($_POST['upload_doc'])) {
        if (isset($_FILES['documents']) && !empty($_FILES['documents']['name'][0])) {
            $ajoutes = 0;
            $refuses = [];
            $fileCount = count($_FILES['documents']['name']);
            $allowedExtensions = ['pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'txt'];
            $uploadFileDir = __DIR__ . '/uploads/';
            prepare_uploads_dir($uploadFileDir);

            for ($i = 0; $i < $fileCount; $i++) {
                $fileName = mb_substr(basename($_FILES['documents']['name'][$i]), 0, 200);
                $erreur = $_FILES['documents']['error'][$i];
                $fileTmpPath = $_FILES['documents']['tmp_name'][$i];
                $fileExtension = strtolower(pathinfo($fileName, PATHINFO_EXTENSION));

                if ($erreur === UPLOAD_ERR_INI_SIZE || $erreur === UPLOAD_ERR_FORM_SIZE) {
                    $refuses[] = $fileName . ' : dépasse la limite de ' . taille_lisible(limite_envoi());
                } elseif ($erreur !== UPLOAD_ERR_OK) {
                    $refuses[] = $fileName . ' : l\'envoi a échoué';
                } elseif (!in_array($fileExtension, $allowedExtensions, true)) {
                    $refuses[] = $fileName . ' : type non autorisé (PDF, Word, Excel, PowerPoint ou texte)';
                } elseif (filesize($fileTmpPath) > MAX_UPLOAD_BYTES) {
                    $refuses[] = $fileName . ' : dépasse la limite de ' . taille_lisible(MAX_UPLOAD_BYTES);
                } elseif (!contenu_correspond($fileTmpPath, $fileExtension)) {
                    $refuses[] = $fileName . ' : le contenu ne correspond pas à un fichier .' . $fileExtension;
                } else {
                    $newFileName = bin2hex(random_bytes(16)) . '.' . $fileExtension;
                    if (move_uploaded_file($fileTmpPath, $uploadFileDir . $newFileName)) {
                        $stmtInsertDoc = $pdo->prepare("INSERT INTO documents (matiere_id, document_path, document_name) VALUES (?, ?, ?)");
                        $stmtInsertDoc->execute([$matiere_id, './uploads/' . $newFileName, $fileName]);
                        $ajoutes++;
                    } else {
                        $refuses[] = $fileName . ' : enregistrement impossible';
                    }
                }
            }
            $_SESSION['flash_upload'] = ['ajoutes' => $ajoutes, 'refuses' => $refuses];
            header("Location: matiere.php?id=$matiere_id");
            exit();
        }
    }
    // 2. Supprimer un document spécifique
    elseif (isset($_POST['delete_doc_id'])) {
        $doc_id = intval($_POST['delete_doc_id']);
        $stmtDoc = $pdo->prepare("SELECT document_path FROM documents WHERE id = ? AND matiere_id = ?");
        $stmtDoc->execute([$doc_id, $matiere_id]);
        $doc = $stmtDoc->fetch();
        if ($doc) {
            $fichier = __DIR__ . '/uploads/' . basename($doc['document_path']);
            if (is_file($fichier)) { unlink($fichier); }
            $stmtDel = $pdo->prepare("DELETE FROM documents WHERE id = ?");
            $stmtDel->execute([$doc_id]);
        }
        header("Location: matiere.php?id=$matiere_id");
        exit();
    }
    // 3. Ajouter une note
    elseif (isset($_POST['add_note'])) {
        $titre = trim($_POST['titre']);
        $contenu = trim($_POST['contenu']);
        if (!empty($titre) && !empty($contenu)) {
            $stmtNote = $pdo->prepare("INSERT INTO notes (matiere_id, titre, contenu) VALUES (?, ?, ?)");
            $stmtNote->execute([$matiere_id, $titre, $contenu]);
            header("Location: matiere.php?id=$matiere_id");
            exit();
        }
    }
    // 4. Modifier une note
    elseif (isset($_POST['edit_note'])) {
        $note_id = intval($_POST['note_id']);
        $titre = trim($_POST['titre']);
        $contenu = trim($_POST['contenu']);
        if (!empty($titre) && !empty($contenu)) {
            $stmtEdit = $pdo->prepare("UPDATE notes SET titre = ?, contenu = ? WHERE id = ? AND matiere_id = ?");
            $stmtEdit->execute([$titre, $contenu, $note_id, $matiere_id]);
            header("Location: matiere.php?id=$matiere_id");
            exit();
        }
    }
    // 5. Supprimer une note
    elseif (isset($_POST['delete_note'])) {
        $note_id = intval($_POST['note_id']);
        $stmtDel = $pdo->prepare("DELETE FROM notes WHERE id = ? AND matiere_id = ?");
        $stmtDel->execute([$note_id, $matiere_id]);
        header("Location: matiere.php?id=$matiere_id");
        exit();
    }
}

// Résultat du dernier envoi de documents (affiché une seule fois)
$flash = $_SESSION['flash_upload'] ?? null;
unset($_SESSION['flash_upload']);

// Récupérer tous les documents de la matière
$stmtDocs = $pdo->prepare("SELECT * FROM documents WHERE matiere_id = ? ORDER BY id DESC");
$stmtDocs->execute([$matiere_id]);
$documents = $stmtDocs->fetchAll();

// Vidéos de la matière
$flash_video = video_flash_take();
$videos_ok = videos_pret($pdo);
$videos = $videos_ok ? videos_liste($pdo, $_SESSION['user_id'], $matiere_id) : [];

// Récupérer toutes les notes de la matière
$stmtNotes = $pdo->prepare("SELECT * FROM notes WHERE matiere_id = ? ORDER BY id DESC");
$stmtNotes->execute([$matiere_id]);
$notes = $stmtNotes->fetchAll();

// --- Affichage ---
$statut = $matiere['statut'] ?? '';
if ($statut === 'Revisée') { $tone = 'tone-v'; $statut_label = 'Révisée'; }
elseif ($statut === 'En cours') { $tone = 'tone-e'; $statut_label = 'En cours'; }
else { $tone = 'tone-a'; $statut_label = 'À revoir'; }

function ext_class($name) {
    $ext = strtolower(pathinfo($name, PATHINFO_EXTENSION));
    if ($ext === 'pdf') return 'ext-pdf';
    if ($ext === 'doc' || $ext === 'docx') return 'ext-doc';
    if ($ext === 'xls' || $ext === 'xlsx') return 'ext-xls';
    if ($ext === 'ppt' || $ext === 'pptx') return 'ext-ppt';
    return '';
}
function ext_label($name) {
    return htmlspecialchars(strtoupper(pathinfo($name, PATHINFO_EXTENSION)));
}
?>
<!DOCTYPE html>
<html lang="fr">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta name="theme-color" content="#ffffff">
    <title><?= htmlspecialchars($matiere['nom_matiere']) ?> - GLAR Portal</title>
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,500..800&family=Instrument+Sans:wght@400..700&display=swap" rel="stylesheet">
    <link rel="stylesheet" href="style.css">
</head>
<body>

    <?php afficher_topbar('programme'); ?>

    <main class="page page-narrow">

        <nav class="crumbs" aria-label="Fil d'Ariane">
            <a href="dashboard.php">Mon programme</a>
            <svg fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M9 5l7 7-7 7"/></svg>
            <span><?= htmlspecialchars($matiere['nom_ue']) ?></span>
        </nav>

        <div class="mat-head">
            <h1 class="mat-title"><?= htmlspecialchars($matiere['nom_matiere']) ?></h1>
            <span class="pill <?= $tone ?>">Statut : <?= $statut_label ?></span>
        </div>

        <?php if ($error): ?>
            <div class="alert alert-error" role="alert" style="margin-bottom:1.5rem"><span><?= htmlspecialchars($error) ?></span></div>
        <?php endif; ?>

        <?php if ($flash && $flash['ajoutes'] > 0): ?>
            <div class="alert alert-success" role="status" style="margin-bottom:1.5rem">
                <svg fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"></path></svg>
                <span><?= $flash['ajoutes'] ?> <?= $flash['ajoutes'] > 1 ? 'documents ajoutés' : 'document ajouté' ?>.</span>
            </div>
        <?php endif; ?>
        <?php if ($flash && !empty($flash['refuses'])): ?>
            <div class="alert alert-error" role="alert" style="margin-bottom:1.5rem">
                <svg fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>
                <div>
                    <strong>Certains fichiers ont été refusés :</strong>
                    <ul style="margin:.4rem 0 0;padding-left:1.1rem">
                        <?php foreach ($flash['refuses'] as $r): ?><li><?= htmlspecialchars($r) ?></li><?php endforeach; ?>
                    </ul>
                </div>
            </div>
        <?php endif; ?>

        <!-- Supports de cours -->
        <section class="panel" aria-labelledby="docs-title">
            <div class="panel-head">
                <h2 class="panel-title" id="docs-title">Supports de cours</h2>
                <span class="panel-count"><?= count($documents) ?> <?= count($documents) > 1 ? 'documents' : 'document' ?></span>
            </div>
            <div class="panel-body">

                <?php if (!empty($documents)): ?>
                    <ul class="docs">
                        <?php foreach ($documents as $doc): ?>
                            <?php
                            $ext = strtolower(pathinfo($doc['document_name'], PATHINFO_EXTENSION));
                            $ouvrable = in_array($ext, ['pdf', 'txt'], true); // les autres formats s'ouvrent dans leur application
                            $chemin = __DIR__ . '/uploads/' . basename($doc['document_path']);
                            $meta = strtoupper($ext) . ' · ' . (is_file($chemin) ? taille_lisible(filesize($chemin)) : 'fichier introuvable');
                            ?>
                            <li class="doc">
                                <span class="doc-ext <?= ext_class($doc['document_name']) ?>" aria-hidden="true"><?= ext_label($doc['document_name']) ?></span>
                                <span class="doc-info">
                                    <span class="doc-name"><?= htmlspecialchars($doc['document_name']) ?></span>
                                    <span class="doc-meta"><?= htmlspecialchars($meta) ?></span>
                                </span>
                                <div class="doc-actions">
                                    <?php if ($ouvrable): ?>
                                        <a href="fichier.php?id=<?= $doc['id'] ?>" target="_blank" rel="noopener" class="btn btn-primary btn-sm">Voir</a>
                                        <a href="fichier.php?id=<?= $doc['id'] ?>&amp;dl=1" class="btn btn-outline btn-sm">Télécharger</a>
                                    <?php else: ?>
                                        <a href="fichier.php?id=<?= $doc['id'] ?>&amp;dl=1" class="btn btn-primary btn-sm" title="Le fichier s'ouvre dans Word, Excel ou PowerPoint">Télécharger</a>
                                    <?php endif; ?>
                                    <form method="POST" onsubmit="return confirm('Voulez-vous supprimer ce document ?');">
                                        <?= csrf_field() ?>
                                        <input type="hidden" name="delete_doc_id" value="<?= $doc['id'] ?>">
                                        <button type="submit" class="btn btn-danger btn-sm">Supprimer</button>
                                    </form>
                                </div>
                            </li>
                        <?php endforeach; ?>
                    </ul>
                <?php endif; ?>

                <form method="POST" enctype="multipart/form-data" class="upload">
                    <?= csrf_field() ?>
                    <div>
                        <p class="upload-title"><?= empty($documents) ? 'Ajoutez votre premier support de cours' : 'Ajouter des documents' ?></p>
                        <p class="upload-hint">PDF, Word, Excel, PowerPoint ou texte, <?= taille_lisible(limite_envoi()) ?> maximum par fichier. Vous pouvez en choisir plusieurs à la fois.</p>
                    </div>
                    <div class="upload-row">
                        <input type="file" name="documents[]" multiple required class="file-input" accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt" aria-label="Choisir des documents">
                        <button type="submit" name="upload_doc" class="btn btn-primary">Enregistrer</button>
                    </div>
                </form>
            </div>
        </section>

        <!-- Vidéos -->
        <section class="panel" aria-labelledby="videos-title">
            <div class="panel-head">
                <h2 class="panel-title" id="videos-title">Vidéos</h2>
                <span class="panel-count"><?= count($videos) ?> <?= count($videos) > 1 ? 'vidéos' : 'vidéo' ?></span>
            </div>
            <div class="panel-body">
                <?php rendre_flash_video($flash_video); ?>
                <?php if (!$videos_ok): ?>
                    <div class="alert alert-error" role="alert">
                        <span>Les vidéos sont indisponibles : la table n'a pas pu être créée. Exécutez la commande « videos » de <strong>migration.sql</strong> dans phpMyAdmin.</span>
                    </div>
                <?php else: ?>
                    <?php rendre_grille_videos($videos); ?>
                    <?php rendre_formulaire_video('matiere', empty($videos)); ?>
                <?php endif; ?>
            </div>
        </section>

        <!-- Notes de cours -->
        <section class="panel" aria-labelledby="notes-title">
            <div class="panel-head">
                <h2 class="panel-title" id="notes-title">Notes et résumés</h2>
                <span class="panel-count"><?= count($notes) ?> <?= count($notes) > 1 ? 'notes' : 'note' ?></span>
            </div>
            <div class="panel-body">

                <?php if (!empty($notes)): ?>
                    <div class="notes">
                        <?php foreach ($notes as $note): ?>
                            <article class="note">
                                <div class="note-head">
                                    <h3 class="note-title"><?= htmlspecialchars($note['titre']) ?></h3>
                                    <span class="note-date"><?= date('d/m/Y', strtotime($note['created_at'])) ?></span>
                                </div>
                                <p class="note-text"><?= htmlspecialchars($note['contenu']) ?></p>
                                <div class="note-actions">
                                    <button type="button" class="btn btn-ghost btn-sm" onclick='openEditModal(<?= json_encode($note, JSON_HEX_TAG | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_HEX_AMP) ?>)'>Modifier</button>
                                    <form method="POST" onsubmit="return confirm('Supprimer cette note ?');">
                                        <?= csrf_field() ?>
                                        <input type="hidden" name="note_id" value="<?= $note['id'] ?>">
                                        <button type="submit" name="delete_note" class="btn btn-danger btn-sm">Supprimer</button>
                                    </form>
                                </div>
                            </article>
                        <?php endforeach; ?>
                    </div>
                <?php endif; ?>

                <form method="POST" class="note-form">
                    <?= csrf_field() ?>
                    <p class="upload-title"><?= empty($notes) ? 'Écrivez votre première note' : 'Ajouter une note' ?></p>
                    <div class="field">
                        <label for="note-titre">Titre</label>
                        <input type="text" id="note-titre" name="titre" class="input" required placeholder="ex : Chapitre 2, routage dynamique">
                    </div>
                    <div class="field">
                        <label for="note-contenu">Contenu</label>
                        <textarea id="note-contenu" name="contenu" rows="4" class="input" required placeholder="Rédigez votre résumé ici"></textarea>
                    </div>
                    <div class="actions">
                        <button type="submit" name="add_note" class="btn btn-primary">Enregistrer la note</button>
                    </div>
                </form>
            </div>
        </section>

    </main>

    <!-- Fenêtre : modifier une note -->
    <dialog id="modal-edit-note" class="dialog dialog-wide" aria-labelledby="modal-edit-title">
        <form method="POST" class="dialog-form">
            <?= csrf_field() ?>
            <h3 class="dialog-title" id="modal-edit-title">Modifier la note</h3>
            <input type="hidden" name="note_id" id="edit-note-id">
            <div class="field">
                <label for="edit-note-titre">Titre</label>
                <input type="text" name="titre" id="edit-note-titre" class="input" required>
            </div>
            <div class="field">
                <label for="edit-note-contenu">Contenu</label>
                <textarea name="contenu" id="edit-note-contenu" rows="8" class="input" required></textarea>
            </div>
            <div class="dialog-actions">
                <button type="button" class="btn btn-ghost" onclick="closeEditModal()">Annuler</button>
                <button type="submit" name="edit_note" class="btn btn-primary">Enregistrer les changements</button>
            </div>
        </form>
    </dialog>

    <?php rendre_dialogue_video(); ?>

    <script>
        const editDialog = document.getElementById('modal-edit-note');

        function openEditModal(note) {
            document.getElementById('edit-note-id').value = note.id;
            document.getElementById('edit-note-titre').value = note.titre;
            document.getElementById('edit-note-contenu').value = note.contenu;
            editDialog.showModal();
        }

        function closeEditModal() {
            editDialog.close();
        }

        // Un clic sur le fond assombri ferme la fenêtre
        editDialog.addEventListener('click', function (e) { if (e.target === editDialog) editDialog.close(); });
    </script>
</body>
</html>
