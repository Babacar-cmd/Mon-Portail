<?php
// Préparation de la soutenance : tables, données et actions.
// Quatre petites tables, toutes propres à l'utilisateur (user_id dans chaque requête) :
//   soutenance            infos générales (sujet, date, lieu, jury, durée)
//   soutenance_taches     checklist de préparation
//   soutenance_plan       parties de l'exposé avec leur durée en minutes
//   soutenance_questions  questions probables du jury et réponses préparées
// Les tables se créent toutes seules au premier usage (le même SQL est dans migration.sql).

require_once __DIR__ . '/videos.php'; // vh()

const SOUT_MAX_TACHES = 100;
const SOUT_MAX_PLAN = 50;
const SOUT_MAX_QUESTIONS = 100;

/* ---------------------------------------------------------------------------
   Tables
   --------------------------------------------------------------------------- */

function sout_ddl(PDO $pdo) {
    if ($pdo->getAttribute(PDO::ATTR_DRIVER_NAME) === 'sqlite') {
        return [
            "CREATE TABLE IF NOT EXISTS soutenance (user_id INTEGER PRIMARY KEY, titre TEXT NOT NULL DEFAULT '',
                date_soutenance TEXT NULL, lieu TEXT NOT NULL DEFAULT '', jury TEXT NOT NULL DEFAULT '', duree_min INT NULL)",
            "CREATE TABLE IF NOT EXISTS soutenance_taches (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INT NOT NULL,
                texte TEXT NOT NULL, fait INT NOT NULL DEFAULT 0)",
            "CREATE TABLE IF NOT EXISTS soutenance_plan (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INT NOT NULL,
                titre TEXT NOT NULL, minutes INT NOT NULL DEFAULT 1)",
            "CREATE TABLE IF NOT EXISTS soutenance_questions (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INT NOT NULL,
                question TEXT NOT NULL, reponse TEXT NULL)",
        ];
    }
    $fin = ") ENGINE=InnoDB DEFAULT CHARSET=utf8mb4";
    return [
        "CREATE TABLE IF NOT EXISTS soutenance (
            user_id INT NOT NULL PRIMARY KEY,
            titre VARCHAR(200) NOT NULL DEFAULT '',
            date_soutenance DATETIME NULL,
            lieu VARCHAR(150) NOT NULL DEFAULT '',
            jury VARCHAR(300) NOT NULL DEFAULT '',
            duree_min INT NULL $fin",
        "CREATE TABLE IF NOT EXISTS soutenance_taches (
            id INT AUTO_INCREMENT PRIMARY KEY,
            user_id INT NOT NULL,
            texte VARCHAR(200) NOT NULL,
            fait TINYINT(1) NOT NULL DEFAULT 0,
            INDEX idx_sout_taches_user (user_id) $fin",
        "CREATE TABLE IF NOT EXISTS soutenance_plan (
            id INT AUTO_INCREMENT PRIMARY KEY,
            user_id INT NOT NULL,
            titre VARCHAR(150) NOT NULL,
            minutes INT NOT NULL DEFAULT 1,
            INDEX idx_sout_plan_user (user_id) $fin",
        "CREATE TABLE IF NOT EXISTS soutenance_questions (
            id INT AUTO_INCREMENT PRIMARY KEY,
            user_id INT NOT NULL,
            question VARCHAR(300) NOT NULL,
            reponse TEXT NULL,
            INDEX idx_sout_questions_user (user_id) $fin",
    ];
}

// Vrai si les quatre tables existent (elles sont créées au besoin).
function sout_pret(PDO $pdo) {
    static $pret = null;
    if ($pret !== null) { return $pret; }
    if (!empty($_SESSION['sout_tables_ok'])) { return $pret = true; }
    try {
        foreach (['soutenance', 'soutenance_taches', 'soutenance_plan', 'soutenance_questions'] as $t) {
            $pdo->query("SELECT 1 FROM $t LIMIT 1");
        }
        $pret = true;
    } catch (PDOException $e) {
        $pret = true;
        try {
            foreach (sout_ddl($pdo) as $sql) { $pdo->exec($sql); }
        } catch (PDOException $e2) {
            $pret = false;
        }
    }
    if ($pret) { $_SESSION['sout_tables_ok'] = true; }
    return $pret;
}

/* ---------------------------------------------------------------------------
   Nettoyage des saisies
   La connexion MySQL du projet est en utf8 (3 octets) : les émojis sont retirés.
   --------------------------------------------------------------------------- */

// Une seule ligne : sans retours à la ligne ni caractères invisibles.
function sout_ligne($t, $max) {
    if (!is_string($t)) { return ''; }
    foreach ([['/[\x{10000}-\x{10FFFF}\p{Cf}]/u', ''], ['/\p{Cc}+/u', ' '], ['/\s+/u', ' ']] as [$motif, $par]) {
        $r = preg_replace($motif, $par, $t);
        if ($r === null) { return ''; } // pas de l'UTF-8 valide
        $t = $r;
    }
    return mb_substr(trim($t), 0, $max);
}

// Plusieurs lignes : on garde les retours à la ligne, pas plus d'une ligne vide d'affilée.
function sout_texte($t, $max) {
    if (!is_string($t)) { return ''; }
    $t = str_replace(["\r\n", "\r"], "\n", $t);
    foreach ([['/[\x{10000}-\x{10FFFF}\p{Cf}]/u', ''], ['/[^\P{Cc}\n\t]/u', ''], ['/\n{3,}/', "\n\n"]] as [$motif, $par]) {
        $r = preg_replace($motif, $par, $t);
        if ($r === null) { return ''; }
        $t = $r;
    }
    return mb_substr(trim($t), 0, $max);
}

/* ---------------------------------------------------------------------------
   Messages (affichés une seule fois après une action)
   --------------------------------------------------------------------------- */

function sout_flash($ok, $msg) { $_SESSION['flash_sout'] = ['ok' => (bool)$ok, 'msg' => $msg]; }

function sout_flash_take() {
    $f = $_SESSION['flash_sout'] ?? null;
    unset($_SESSION['flash_sout']);
    return $f;
}

/* ---------------------------------------------------------------------------
   Lecture
   --------------------------------------------------------------------------- */

function sout_infos(PDO $pdo, $user_id) {
    $st = $pdo->prepare("SELECT * FROM soutenance WHERE user_id = ?");
    $st->execute([$user_id]);
    $r = $st->fetch();
    return $r ?: ['titre' => '', 'date_soutenance' => null, 'lieu' => '', 'jury' => '', 'duree_min' => null];
}

function sout_liste(PDO $pdo, $table, $user_id) {
    // $table vient d'une liste fermée (jamais de la saisie)
    if (!in_array($table, ['soutenance_taches', 'soutenance_plan', 'soutenance_questions'], true)) { return []; }
    $st = $pdo->prepare("SELECT * FROM $table WHERE user_id = ? ORDER BY id ASC");
    $st->execute([$user_id]);
    return $st->fetchAll();
}

function sout_compte(PDO $pdo, $table, $user_id) {
    if (!in_array($table, ['soutenance_taches', 'soutenance_plan', 'soutenance_questions'], true)) { return 0; }
    $st = $pdo->prepare("SELECT COUNT(*) FROM $table WHERE user_id = ?");
    $st->execute([$user_id]);
    return (int)$st->fetchColumn();
}

/* ---------------------------------------------------------------------------
   Actions (formulaires POST). Chaque requête filtre sur user_id : on ne peut
   toucher qu'à ses propres lignes, quel que soit l'identifiant envoyé.
   --------------------------------------------------------------------------- */

function sout_traiter_actions(PDO $pdo, $user_id) {
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') { return; }
    $actions = ['save_infos', 'add_tache', 'toggle_tache', 'delete_tache', 'seed_taches',
                'add_plan', 'delete_plan', 'seed_plan', 'add_question', 'edit_question', 'delete_question'];
    $action = null;
    foreach ($actions as $a) { if (isset($_POST[$a])) { $action = $a; } }
    if ($action === null) { return; }

    if (!sout_pret($pdo)) {
        sout_flash(false, "La préparation de la soutenance est indisponible : les tables n'ont pas pu être créées. Exécutez la partie « soutenance » de migration.sql dans phpMyAdmin.");
        header('Location: soutenance.php');
        exit();
    }

    $id = intval($_POST['id'] ?? 0);

    switch ($action) {
        case 'save_infos':
            $titre = sout_ligne($_POST['titre'] ?? '', 200);
            $lieu = sout_ligne($_POST['lieu'] ?? '', 150);
            $jury = sout_ligne($_POST['jury'] ?? '', 300);
            $date = null;
            $duree = null;
            $erreur = '';

            $d = is_string($_POST['date_soutenance'] ?? '') ? trim($_POST['date_soutenance'] ?? '') : '';
            if ($d !== '') {
                $o = DateTime::createFromFormat('Y-m-d\TH:i', $d);
                $e = DateTime::getLastErrors();
                if (!$o || ($e && ($e['warning_count'] || $e['error_count']))) {
                    $erreur = "La date n'est pas valide.";
                } else {
                    $date = $o->format('Y-m-d H:i:s');
                }
            }
            $m = is_string($_POST['duree_min'] ?? '') ? trim($_POST['duree_min'] ?? '') : '';
            if ($erreur === '' && $m !== '') {
                if (!ctype_digit($m) || (int)$m < 1 || (int)$m > 300) {
                    $erreur = "La durée de présentation doit être comprise entre 1 et 300 minutes.";
                } else {
                    $duree = (int)$m;
                }
            }

            if ($erreur !== '') {
                sout_flash(false, $erreur);
                break;
            }
            $st = $pdo->prepare("SELECT 1 FROM soutenance WHERE user_id = ?");
            $st->execute([$user_id]);
            if ($st->fetchColumn()) {
                $pdo->prepare("UPDATE soutenance SET titre = ?, date_soutenance = ?, lieu = ?, jury = ?, duree_min = ? WHERE user_id = ?")
                    ->execute([$titre, $date, $lieu, $jury, $duree, $user_id]);
            } else {
                $pdo->prepare("INSERT INTO soutenance (user_id, titre, date_soutenance, lieu, jury, duree_min) VALUES (?, ?, ?, ?, ?, ?)")
                    ->execute([$user_id, $titre, $date, $lieu, $jury, $duree]);
            }
            sout_flash(true, "Informations enregistrées.");
            break;

        case 'add_tache':
            $texte = sout_ligne($_POST['texte'] ?? '', 200);
            if ($texte === '') {
                sout_flash(false, "Écrivez la tâche à ajouter.");
            } elseif (sout_compte($pdo, 'soutenance_taches', $user_id) >= SOUT_MAX_TACHES) {
                sout_flash(false, "Vous avez atteint la limite de " . SOUT_MAX_TACHES . " tâches.");
            } else {
                $pdo->prepare("INSERT INTO soutenance_taches (user_id, texte, fait) VALUES (?, ?, 0)")->execute([$user_id, $texte]);
            }
            break;

        case 'toggle_tache':
            $fait = (isset($_POST['fait']) && $_POST['fait'] === '1') ? 1 : 0;
            $pdo->prepare("UPDATE soutenance_taches SET fait = ? WHERE id = ? AND user_id = ?")->execute([$fait, $id, $user_id]);
            break;

        case 'delete_tache':
            $pdo->prepare("DELETE FROM soutenance_taches WHERE id = ? AND user_id = ?")->execute([$id, $user_id]);
            break;

        case 'seed_taches':
            if (sout_compte($pdo, 'soutenance_taches', $user_id) === 0) {
                $ins = $pdo->prepare("INSERT INTO soutenance_taches (user_id, texte, fait) VALUES (?, ?, 0)");
                foreach ([
                    "Terminer la rédaction du mémoire",
                    "Relire le mémoire et corriger les fautes",
                    "Faire relire le mémoire par l'encadrant",
                    "Imprimer et relier les exemplaires du jury",
                    "Préparer le diaporama",
                    "Prévoir une démonstration, et une version de secours sans connexion",
                    "Répéter l'exposé à voix haute, chronomètre en main",
                    "Préparer les réponses aux questions du jury",
                    "Copier le diaporama sur une clé USB et en ligne",
                    "Préparer la tenue et les pièces à apporter",
                    "Repérer la salle et prévoir d'arriver en avance",
                ] as $t) {
                    $ins->execute([$user_id, $t]);
                }
            }
            break;

        case 'add_plan':
            $titre = sout_ligne($_POST['titre'] ?? '', 150);
            $mn = is_string($_POST['minutes'] ?? '') ? trim($_POST['minutes'] ?? '') : '';
            if ($titre === '') {
                sout_flash(false, "Donnez un titre à cette partie de l'exposé.");
            } elseif (!ctype_digit($mn) || (int)$mn < 1 || (int)$mn > 180) {
                sout_flash(false, "La durée d'une partie doit être comprise entre 1 et 180 minutes.");
            } elseif (sout_compte($pdo, 'soutenance_plan', $user_id) >= SOUT_MAX_PLAN) {
                sout_flash(false, "Vous avez atteint la limite de " . SOUT_MAX_PLAN . " parties.");
            } else {
                $pdo->prepare("INSERT INTO soutenance_plan (user_id, titre, minutes) VALUES (?, ?, ?)")->execute([$user_id, $titre, (int)$mn]);
            }
            break;

        case 'delete_plan':
            $pdo->prepare("DELETE FROM soutenance_plan WHERE id = ? AND user_id = ?")->execute([$id, $user_id]);
            break;

        case 'seed_plan':
            if (sout_compte($pdo, 'soutenance_plan', $user_id) === 0) {
                $ins = $pdo->prepare("INSERT INTO soutenance_plan (user_id, titre, minutes) VALUES (?, ?, ?)");
                foreach ([["Introduction et contexte", 2], ["Problématique et objectifs", 2], ["Solution et réalisation", 5],
                          ["Démonstration", 3], ["Bilan et perspectives", 2], ["Conclusion", 1]] as [$t, $mn]) {
                    $ins->execute([$user_id, $t, $mn]);
                }
            }
            break;

        case 'add_question':
        case 'edit_question':
            $question = sout_ligne($_POST['question'] ?? '', 300);
            $reponse = sout_texte($_POST['reponse'] ?? '', 4000);
            if ($question === '') {
                sout_flash(false, "Écrivez la question du jury.");
            } elseif ($action === 'add_question') {
                if (sout_compte($pdo, 'soutenance_questions', $user_id) >= SOUT_MAX_QUESTIONS) {
                    sout_flash(false, "Vous avez atteint la limite de " . SOUT_MAX_QUESTIONS . " questions.");
                } else {
                    $pdo->prepare("INSERT INTO soutenance_questions (user_id, question, reponse) VALUES (?, ?, ?)")->execute([$user_id, $question, $reponse]);
                }
            } else {
                $pdo->prepare("UPDATE soutenance_questions SET question = ?, reponse = ? WHERE id = ? AND user_id = ?")->execute([$question, $reponse, $id, $user_id]);
                sout_flash(true, "Question modifiée.");
            }
            break;

        case 'delete_question':
            $pdo->prepare("DELETE FROM soutenance_questions WHERE id = ? AND user_id = ?")->execute([$id, $user_id]);
            break;
    }
    header('Location: soutenance.php');
    exit();
}

/* ---------------------------------------------------------------------------
   Affichage : dates en français
   --------------------------------------------------------------------------- */

function sout_date_fr($datetime) {
    static $jours = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
    static $mois = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
    $t = strtotime($datetime);
    if ($t === false) { return ''; }
    return $jours[(int)date('w', $t)] . ' ' . (int)date('j', $t) . ($t && date('j', $t) === '1' ? 'er' : '') . ' '
         . $mois[(int)date('n', $t) - 1] . ' ' . date('Y', $t) . ' à ' . date('H\hi', $t);
}
