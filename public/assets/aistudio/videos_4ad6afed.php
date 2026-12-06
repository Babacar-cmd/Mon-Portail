<?php
// Vidéos YouTube : une seule table "videos" sert à deux endroits.
//   - l'espace Motivation : matiere_id est NULL
//   - chaque matière      : matiere_id est renseigné
// La table se crée toute seule au premier usage (le même SQL est dans migration.sql au cas où).
// Seul l'identifiant de la vidéo (11 caractères) est enregistré : l'adresse de lecture
// est toujours reconstruite par le serveur, jamais recopiée depuis la saisie.

function vh($s) {
    return htmlspecialchars((string)$s, ENT_QUOTES, 'UTF-8');
}

/* ---------------------------------------------------------------------------
   Table
   --------------------------------------------------------------------------- */

function videos_ddl(PDO $pdo) {
    if ($pdo->getAttribute(PDO::ATTR_DRIVER_NAME) === 'sqlite') {
        return ["CREATE TABLE IF NOT EXISTS videos (
            id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INT NOT NULL, matiere_id INT NULL,
            titre TEXT NOT NULL, youtube_id TEXT NOT NULL, created_at TEXT DEFAULT CURRENT_TIMESTAMP)"];
    }
    $colonnes = "id INT AUTO_INCREMENT PRIMARY KEY,
        user_id INT NOT NULL,
        matiere_id INT NULL,
        titre VARCHAR(150) NOT NULL,
        youtube_id VARCHAR(11) NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_videos_user (user_id),
        INDEX idx_videos_matiere (matiere_id)";
    $fin = ") ENGINE=InnoDB DEFAULT CHARSET=utf8mb4";
    return [
        // 1) avec suppression en cascade (une matière supprimée emporte ses vidéos)
        "CREATE TABLE IF NOT EXISTS videos ($colonnes,
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
            FOREIGN KEY (matiere_id) REFERENCES matieres(id) ON DELETE CASCADE $fin",
        // 2) sans clés étrangères, si les types de colonnes des autres tables ne le permettent pas
        "CREATE TABLE IF NOT EXISTS videos ($colonnes $fin",
    ];
}

// Vrai si la table existe (elle est créée au besoin).
function videos_pret(PDO $pdo) {
    static $pret = null;
    if ($pret !== null) { return $pret; }
    if (!empty($_SESSION['videos_table_ok'])) { return $pret = true; }
    try {
        $pdo->query("SELECT 1 FROM videos LIMIT 1");
        $pret = true;
    } catch (PDOException $e) {
        $pret = false;
        foreach (videos_ddl($pdo) as $sql) {
            try { $pdo->exec($sql); $pret = true; break; } catch (PDOException $e2) { /* essai suivant */ }
        }
    }
    if ($pret) { $_SESSION['videos_table_ok'] = true; }
    return $pret;
}

/* ---------------------------------------------------------------------------
   Lien YouTube -> identifiant, titre
   --------------------------------------------------------------------------- */

// Accepte watch?v=, youtu.be/, /embed/, /shorts/, /live/ ou l'identifiant seul. Retourne null sinon.
function youtube_id($saisie) {
    if (!is_string($saisie)) { return null; } // ex. video_url[]=… envoyé à la main
    $saisie = trim($saisie);
    if ($saisie === '' || strlen($saisie) > 300) { return null; }
    if (preg_match('/^[A-Za-z0-9_-]{11}$/', $saisie)) { return $saisie; }
    if (!preg_match('#^[a-z][a-z0-9+.-]*://#i', $saisie)) { $saisie = 'https://' . $saisie; }
    $u = parse_url($saisie);
    if (!$u || empty($u['host']) || !in_array(strtolower($u['scheme'] ?? ''), ['http', 'https'], true)) { return null; }

    $hote = preg_replace('/^www\./', '', strtolower($u['host']));
    if (!in_array($hote, ['youtube.com', 'm.youtube.com', 'music.youtube.com', 'youtube-nocookie.com', 'youtu.be'], true)) {
        return null;
    }
    $chemin = $u['path'] ?? '';
    $id = null;
    if ($hote === 'youtu.be') {
        $id = explode('/', trim($chemin, '/'))[0];
    } elseif (preg_match('#^/(embed|shorts|live|v)/([^/?]+)#', $chemin, $m)) {
        $id = $m[2];
    } elseif (rtrim($chemin, '/') === '/watch') {
        parse_str($u['query'] ?? '', $q);
        $id = $q['v'] ?? null;
    }
    return (is_string($id) && preg_match('/^[A-Za-z0-9_-]{11}$/', $id)) ? $id : null;
}

// Titre propre : sans retours à la ligne ni caractères de contrôle, 120 caractères au plus.
// Les caractères sur 4 octets (émojis) sont retirés : la connexion MySQL du projet est en utf8.
function nettoyer_titre($t) {
    if (!is_string($t)) { return ''; }
    // Supprimés : émojis (4 octets) et caractères de format invisibles (espace de largeur nulle,
    // marques de sens d'écriture…). Remplacés par une espace : retours à la ligne, tabulations, etc.
    foreach ([['/[\x{10000}-\x{10FFFF}\p{Cf}]/u', ''], ['/\p{Cc}+/u', ' '], ['/\s+/u', ' ']] as [$motif, $par]) {
        $r = preg_replace($motif, $par, $t);
        if ($r === null) { return ''; } // texte qui n'est pas de l'UTF-8 valide
        $t = $r;
    }
    return mb_substr(trim($t), 0, 120);
}

// Titre officiel de la vidéo via YouTube (oEmbed). Retourne null si le serveur n'a pas accès à Internet.
function titre_youtube($id) {
    $base = defined('YOUTUBE_OEMBED_URL') ? YOUTUBE_OEMBED_URL : 'https://www.youtube.com/oembed';
    $url = $base . '?format=json&url=' . rawurlencode('https://www.youtube.com/watch?v=' . $id);
    $ctx = stream_context_create(['http' => ['timeout' => 3, 'ignore_errors' => true, 'header' => "User-Agent: GLAR-Portal\r\n"]]);
    $json = @file_get_contents($url, false, $ctx);
    if ($json === false) { return null; }
    $d = json_decode($json, true);
    if (!is_array($d) || empty($d['title']) || !is_string($d['title'])) { return null; }
    $titre = nettoyer_titre($d['title']);
    return $titre !== '' ? $titre : null;
}

/* ---------------------------------------------------------------------------
   Messages (affichés une seule fois après une action)
   --------------------------------------------------------------------------- */

function video_flash($ok, $msg) {
    $_SESSION['flash_video'] = ['ok' => (bool)$ok, 'msg' => $msg];
}

function video_flash_take() {
    $f = $_SESSION['flash_video'] ?? null;
    unset($_SESSION['flash_video']);
    return $f;
}

/* ---------------------------------------------------------------------------
   Données
   --------------------------------------------------------------------------- */

// $matiere_id = null : vidéos de l'espace Motivation
function videos_liste(PDO $pdo, $user_id, $matiere_id) {
    if ($matiere_id === null) {
        $st = $pdo->prepare("SELECT * FROM videos WHERE user_id = ? AND matiere_id IS NULL ORDER BY id DESC");
        $st->execute([$user_id]);
    } else {
        $st = $pdo->prepare("SELECT * FROM videos WHERE user_id = ? AND matiere_id = ? ORDER BY id DESC");
        $st->execute([$user_id, $matiere_id]);
    }
    return $st->fetchAll();
}

function video_existe(PDO $pdo, $user_id, $matiere_id, $youtube_id) {
    if ($matiere_id === null) {
        $st = $pdo->prepare("SELECT id FROM videos WHERE user_id = ? AND matiere_id IS NULL AND youtube_id = ?");
        $st->execute([$user_id, $youtube_id]);
    } else {
        $st = $pdo->prepare("SELECT id FROM videos WHERE user_id = ? AND matiere_id = ? AND youtube_id = ?");
        $st->execute([$user_id, $matiere_id, $youtube_id]);
    }
    return (bool)$st->fetchColumn();
}

// Retire les vidéos des matières sur le point d'être supprimées ($portee : matiere, ue ou semestre).
// Utile si la base n'a pas de suppression en cascade ; sans effet si la table n'existe pas encore.
function videos_supprimer_pour(PDO $pdo, $portee, $id, $user_id) {
    try {
        if ($portee === 'matiere') {
            $sql = "DELETE FROM videos WHERE user_id = ? AND matiere_id = ?";
        } elseif ($portee === 'ue') {
            $sql = "DELETE FROM videos WHERE user_id = ? AND matiere_id IN (SELECT id FROM matieres WHERE ue_id = ?)";
        } else {
            $sql = "DELETE FROM videos WHERE user_id = ? AND matiere_id IN (SELECT m.id FROM matieres m JOIN ues u ON m.ue_id = u.id WHERE u.semestre_id = ?)";
        }
        $pdo->prepare($sql)->execute([$user_id, $id]);
    } catch (PDOException $e) {
        // table absente : rien à nettoyer
    }
}

/* ---------------------------------------------------------------------------
   Actions (formulaires POST) : ajouter, renommer, supprimer
   $matiere_id doit déjà avoir été vérifié par la page (null = espace Motivation).
   --------------------------------------------------------------------------- */

function traiter_actions_videos(PDO $pdo, $user_id, $matiere_id, $retour) {
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') { return; }
    $action = null;
    foreach (['add_video', 'rename_video', 'delete_video'] as $a) {
        if (isset($_POST[$a])) { $action = $a; }
    }
    if ($action === null) { return; }

    if (!videos_pret($pdo)) {
        video_flash(false, "Les vidéos sont indisponibles : la table n'a pas pu être créée. Exécutez la commande « videos » de migration.sql dans phpMyAdmin.");
    } elseif ($action === 'add_video') {
        $id = youtube_id($_POST['video_url'] ?? '');
        if ($id === null) {
            video_flash(false, "Ce lien ne ressemble pas à une vidéo YouTube. Copiez l'adresse de la vidéo (youtube.com/watch… ou youtu.be/…).");
        } elseif (video_existe($pdo, $user_id, $matiere_id, $id)) {
            video_flash(false, "Cette vidéo est déjà dans la liste.");
        } else {
            $titre = nettoyer_titre($_POST['video_titre'] ?? '');
            if ($titre === '') { $titre = titre_youtube($id) ?? 'Vidéo YouTube'; }
            $st = $pdo->prepare("INSERT INTO videos (user_id, matiere_id, titre, youtube_id) VALUES (?, ?, ?, ?)");
            $st->execute([$user_id, $matiere_id, $titre, $id]);
            video_flash(true, "Vidéo ajoutée.");
        }
    } else {
        $video_id = intval($_POST['video_id'] ?? 0);
        // La vidéo doit appartenir à l'utilisateur ET à l'endroit courant (Motivation ou cette matière)
        $portee = ($matiere_id === null) ? "matiere_id IS NULL" : "matiere_id = " . intval($matiere_id);
        if ($action === 'rename_video') {
            $titre = nettoyer_titre($_POST['video_titre'] ?? '');
            if ($titre === '') {
                video_flash(false, "Le titre ne peut pas être vide.");
            } else {
                $st = $pdo->prepare("UPDATE videos SET titre = ? WHERE id = ? AND user_id = ? AND $portee");
                $st->execute([$titre, $video_id, $user_id]);
                video_flash(true, "Titre modifié.");
            }
        } else {
            $st = $pdo->prepare("DELETE FROM videos WHERE id = ? AND user_id = ? AND $portee");
            $st->execute([$video_id, $user_id]);
            video_flash(true, "Vidéo supprimée.");
        }
    }
    header('Location: ' . $retour);
    exit();
}

/* ---------------------------------------------------------------------------
   Affichage
   --------------------------------------------------------------------------- */

function rendre_flash_video($flash) {
    if (!$flash) { return; }
    $ok = !empty($flash['ok']);
    ?>
    <div class="alert <?= $ok ? 'alert-success' : 'alert-error' ?>" role="<?= $ok ? 'status' : 'alert' ?>">
        <svg fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="<?= $ok ? 'M5 13l4 4L19 7' : 'M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z' ?>"></path></svg>
        <span><?= vh($flash['msg']) ?></span>
    </div>
    <?php
}

// Formulaire d'ajout : un lien, un titre facultatif. $suffixe rend les identifiants uniques dans la page.
function rendre_formulaire_video($suffixe, $premiere) {
    ?>
    <form method="POST" class="video-form">
        <?= csrf_field() ?>
        <div>
            <p class="upload-title"><?= $premiere ? 'Ajoutez votre première vidéo' : 'Ajouter une vidéo' ?></p>
            <p class="upload-hint">Collez l'adresse d'une vidéo YouTube. Sans titre, celui de YouTube est repris quand c'est possible.</p>
        </div>
        <div class="video-form-row">
            <div class="field">
                <label for="video-url-<?= vh($suffixe) ?>">Lien YouTube</label>
                <input type="text" id="video-url-<?= vh($suffixe) ?>" name="video_url" class="input" required inputmode="url"
                       autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="https://www.youtube.com/watch?v=…">
            </div>
            <div class="field">
                <label for="video-titre-<?= vh($suffixe) ?>">Titre (facultatif)</label>
                <input type="text" id="video-titre-<?= vh($suffixe) ?>" name="video_titre" class="input" maxlength="120" autocomplete="off">
            </div>
            <button type="submit" name="add_video" value="1" class="btn btn-primary">Ajouter la vidéo</button>
        </div>
    </form>
    <?php
}

function rendre_grille_videos(array $videos) {
    if (empty($videos)) { return; }
    ?>
    <div class="videos">
        <?php foreach ($videos as $v): ?>
            <?php $yt = $v['youtube_id']; ?>
            <article class="video">
                <div class="video-frame">
                    <button type="button" class="video-play" data-yt="<?= vh($yt) ?>" data-titre="<?= vh($v['titre']) ?>" onclick="playVideo(this)" aria-label="Lire la vidéo : <?= vh($v['titre']) ?>">
                        <img src="https://i.ytimg.com/vi/<?= vh($yt) ?>/hqdefault.jpg" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">
                        <span class="video-badge" aria-hidden="true">
                            <svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.14v13.72a1 1 0 001.5.86l11-6.86a1 1 0 000-1.72l-11-6.86A1 1 0 008 5.14z"/></svg>
                        </span>
                    </button>
                </div>
                <div class="video-body">
                    <h3 class="video-title"><?= vh($v['titre']) ?></h3>
                    <div class="video-actions">
                        <a class="btn btn-ghost btn-sm" href="https://www.youtube.com/watch?v=<?= vh($yt) ?>" target="_blank" rel="noopener noreferrer">Ouvrir sur YouTube</a>
                        <button type="button" class="btn btn-ghost btn-sm" data-id="<?= (int)$v['id'] ?>" data-titre="<?= vh($v['titre']) ?>" onclick="openVideoRename(this)">Renommer</button>
                        <form method="POST" onsubmit="return confirm('Supprimer cette vidéo de la liste ?');">
                            <?= csrf_field() ?>
                            <input type="hidden" name="video_id" value="<?= (int)$v['id'] ?>">
                            <button type="submit" name="delete_video" value="1" class="btn btn-danger btn-sm">Supprimer</button>
                        </form>
                    </div>
                </div>
            </article>
        <?php endforeach; ?>
    </div>
    <?php
}

// Fenêtre « Renommer la vidéo » + le JavaScript qui lance les vidéos (à placer une fois, en fin de page)
function rendre_dialogue_video() {
    ?>
    <dialog id="modal-video-rename" class="dialog" aria-labelledby="modal-video-rename-title">
        <form method="POST" class="dialog-form">
            <?= csrf_field() ?>
            <input type="hidden" name="video_id" id="video-rename-id">
            <h3 class="dialog-title" id="modal-video-rename-title">Renommer la vidéo</h3>
            <div class="field">
                <label for="video-rename-titre">Titre</label>
                <input type="text" id="video-rename-titre" name="video_titre" class="input" required maxlength="120">
            </div>
            <div class="dialog-actions">
                <button type="button" class="btn btn-ghost" onclick="document.getElementById('modal-video-rename').close()">Annuler</button>
                <button type="submit" name="rename_video" value="1" class="btn btn-primary">Enregistrer</button>
            </div>
        </form>
    </dialog>
    <script>
        // La vidéo ne se charge qu'au clic : la page reste légère même avec beaucoup de vidéos.
        function playVideo(btn) {
            var frame = btn.closest('.video-frame');
            var iframe = document.createElement('iframe');
            iframe.src = 'https://www.youtube-nocookie.com/embed/' + encodeURIComponent(btn.dataset.yt) + '?autoplay=1&rel=0&playsinline=1';
            iframe.title = btn.dataset.titre || 'Vidéo YouTube';
            iframe.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';
            iframe.referrerPolicy = 'strict-origin-when-cross-origin';
            iframe.allowFullscreen = true;
            frame.replaceChildren(iframe);
        }
        function playRandomVideo() {
            var boutons = document.querySelectorAll('.video-play');
            if (!boutons.length) { return; }
            var btn = boutons[Math.floor(Math.random() * boutons.length)];
            btn.closest('.video').scrollIntoView({ behavior: 'smooth', block: 'center' });
            playVideo(btn);
        }
        var videoRenameDialog = document.getElementById('modal-video-rename');
        function openVideoRename(btn) {
            document.getElementById('video-rename-id').value = btn.dataset.id;
            document.getElementById('video-rename-titre').value = btn.dataset.titre;
            videoRenameDialog.showModal();
            document.getElementById('video-rename-titre').select();
        }
        videoRenameDialog.addEventListener('click', function (e) { if (e.target === videoRenameDialog) videoRenameDialog.close(); });
    </script>
    <?php
}
