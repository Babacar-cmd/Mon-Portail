<?php
require_once 'config.php';
require_once 'csrf.php';
require_once 'soutenance_lib.php';
require_once 'layout.php';

if (!isset($_SESSION['user_id'])) {
    header('Location: index.php');
    exit();
}

$user_id = $_SESSION['user_id'];
csrf_require();

sout_traiter_actions($pdo, $user_id);

$flash = sout_flash_take();
$pret = sout_pret($pdo);

$infos = $pret ? sout_infos($pdo, $user_id) : ['titre' => '', 'date_soutenance' => null, 'lieu' => '', 'jury' => '', 'duree_min' => null];
$taches = $pret ? sout_liste($pdo, 'soutenance_taches', $user_id) : [];
$plan = $pret ? sout_liste($pdo, 'soutenance_plan', $user_id) : [];
$questions = $pret ? sout_liste($pdo, 'soutenance_questions', $user_id) : [];

$nb_taches = count($taches);
$nb_faites = 0;
foreach ($taches as $t) { if ((int)$t['fait'] === 1) { $nb_faites++; } }
$pct_taches = $nb_taches > 0 ? (int)round(100 * $nb_faites / $nb_taches) : 0;

$total_plan = 0;
foreach ($plan as $p) { $total_plan += (int)$p['minutes']; }
$duree = $infos['duree_min'] !== null ? (int)$infos['duree_min'] : null;

// Compte à rebours (affichage initial ; le navigateur le met à jour chaque seconde)
$cible = null;
$jours_restants = null;
$passee = false;
if (!empty($infos['date_soutenance'])) {
    $ts = strtotime($infos['date_soutenance']);
    if ($ts !== false) {
        $cible = date('Y-m-d\TH:i:s', $ts);
        $diff = $ts - time();
        $passee = $diff <= 0;
        $jours_restants = $passee ? 0 : (int)floor($diff / 86400);
    }
}

// Durée visée pour le chronomètre : la durée annoncée, sinon le total du plan
$objectif_min = $duree ?? ($total_plan > 0 ? $total_plan : 0);

function pluriel($n, $un, $plusieurs) { return $n > 1 ? $plusieurs : $un; }
?>
<!DOCTYPE html>
<html lang="fr">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta name="theme-color" content="#ffffff">
    <title>Soutenance - GLAR Portal</title>
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,500..800&family=Instrument+Sans:wght@400..700&display=swap" rel="stylesheet">
    <link rel="stylesheet" href="style.css">
</head>
<body>

    <?php afficher_topbar('soutenance'); ?>

    <main class="page">

        <div class="page-head">
            <div>
                <h1 class="page-title">Soutenance</h1>
                <p class="page-lead">Votre espace pour arriver prêt le jour J : date, plan de l'exposé, répétition chronométrée, questions du jury et liste de préparation.</p>
            </div>
        </div>

        <div class="stack">
            <?php if ($flash): ?>
                <div class="alert <?= !empty($flash['ok']) ? 'alert-success' : 'alert-error' ?>" role="<?= !empty($flash['ok']) ? 'status' : 'alert' ?>">
                    <svg fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="<?= !empty($flash['ok']) ? 'M5 13l4 4L19 7' : 'M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z' ?>"></path></svg>
                    <span><?= vh($flash['msg']) ?></span>
                </div>
            <?php endif; ?>

            <?php if (!$pret): ?>
                <div class="alert alert-error" role="alert">
                    <span>La préparation de la soutenance est indisponible : les tables n'ont pas pu être créées. Exécutez la partie « soutenance » de <strong>migration.sql</strong> dans phpMyAdmin.</span>
                </div>
            <?php else: ?>

            <!-- Compte à rebours -->
            <section class="countdown" aria-labelledby="count-title"<?= $cible ? ' data-cible="' . vh($cible) . '"' : '' ?>>
                <div class="countdown-main">
                    <p class="countdown-kicker" id="count-title"><?= $infos['titre'] !== '' ? vh($infos['titre']) : 'Ma soutenance' ?></p>
                    <?php if ($cible === null): ?>
                        <p class="countdown-big">Date à fixer</p>
                        <p class="countdown-sub">Renseignez la date et l'heure ci-dessous pour lancer le compte à rebours.</p>
                    <?php else: ?>
                        <p class="countdown-big" id="count-big"><?= $passee ? 'Terminée' : ($jours_restants >= 1 ? 'J-' . $jours_restants : "Aujourd'hui") ?></p>
                        <p class="countdown-sub" id="count-sub"><?= vh(sout_date_fr($infos['date_soutenance'])) ?></p>
                    <?php endif; ?>
                </div>
                <?php if ($cible !== null): ?>
                    <dl class="countdown-units" id="count-units" aria-hidden="true"<?= $passee ? ' hidden' : '' ?>>
                        <div><dt>Jours</dt><dd id="cu-j">0</dd></div>
                        <div><dt>Heures</dt><dd id="cu-h">0</dd></div>
                        <div><dt>Min</dt><dd id="cu-m">0</dd></div>
                        <div><dt>Sec</dt><dd id="cu-s">0</dd></div>
                    </dl>
                <?php endif; ?>
                <?php if ($infos['lieu'] !== '' || $infos['jury'] !== ''): ?>
                    <ul class="countdown-meta">
                        <?php if ($infos['lieu'] !== ''): ?><li><span>Lieu</span> <?= vh($infos['lieu']) ?></li><?php endif; ?>
                        <?php if ($infos['jury'] !== ''): ?><li><span>Jury</span> <?= vh($infos['jury']) ?></li><?php endif; ?>
                    </ul>
                <?php endif; ?>
            </section>

            <!-- Informations -->
            <section class="panel" aria-labelledby="infos-title">
                <div class="panel-head">
                    <h2 class="panel-title" id="infos-title">Informations</h2>
                </div>
                <div class="panel-body">
                    <form method="POST" class="sout-form">
                        <?= csrf_field() ?>
                        <div class="field field-wide">
                            <label for="s-titre">Sujet de la soutenance</label>
                            <input type="text" id="s-titre" name="titre" class="input" maxlength="200" value="<?= vh($infos['titre']) ?>" placeholder="ex : Conception d'une plateforme de révision">
                        </div>
                        <div class="field">
                            <label for="s-date">Date et heure</label>
                            <input type="datetime-local" id="s-date" name="date_soutenance" class="input" value="<?= $cible ? vh(substr($cible, 0, 16)) : '' ?>">
                        </div>
                        <div class="field">
                            <label for="s-duree">Durée de l'exposé (minutes)</label>
                            <input type="number" id="s-duree" name="duree_min" class="input" min="1" max="300" inputmode="numeric" value="<?= $duree !== null ? $duree : '' ?>" placeholder="ex : 15">
                        </div>
                        <div class="field">
                            <label for="s-lieu">Lieu</label>
                            <input type="text" id="s-lieu" name="lieu" class="input" maxlength="150" value="<?= vh($infos['lieu']) ?>" placeholder="ex : Amphi B, bâtiment principal">
                        </div>
                        <div class="field">
                            <label for="s-jury">Jury</label>
                            <input type="text" id="s-jury" name="jury" class="input" maxlength="300" value="<?= vh($infos['jury']) ?>" placeholder="ex : M. Diop (président), Mme Ba">
                        </div>
                        <div class="field-wide"><button type="submit" name="save_infos" value="1" class="btn btn-primary">Enregistrer</button></div>
                    </form>
                </div>
            </section>

            <!-- Plan de l'exposé + répétition -->
            <div class="sout-duo">
                <section class="panel" aria-labelledby="plan-title">
                    <div class="panel-head">
                        <h2 class="panel-title" id="plan-title">Plan de l'exposé</h2>
                        <span class="panel-count"><?php if ($total_plan > 0): ?><?= $total_plan ?> min<?php if ($duree !== null): ?> sur <?= $duree ?><?php endif; ?><?php else: ?>Aucune partie<?php endif; ?></span>
                    </div>
                    <div class="panel-body">
                        <?php if (!empty($plan)): ?>
                            <?php if ($duree !== null): ?>
                                <?php $ratio = min(100, (int)round(100 * $total_plan / $duree)); $etat = $total_plan > $duree ? 'over' : ($total_plan === $duree ? 'full' : ''); ?>
                                <div>
                                    <div class="meter <?= $etat ?>" role="img" aria-label="<?= $total_plan ?> minutes de plan pour <?= $duree ?> minutes d'exposé"><span style="width:<?= $ratio ?>%"></span></div>
                                    <p class="meter-note <?= $etat ?>">
                                        <?php if ($total_plan > $duree): ?>Le plan dépasse l'exposé de <?= $total_plan - $duree ?> min : raccourcissez une partie.
                                        <?php elseif ($total_plan === $duree): ?>Le plan occupe exactement le temps prévu.
                                        <?php else: ?>Il reste <?= $duree - $total_plan ?> min à répartir.<?php endif; ?>
                                    </p>
                                </div>
                            <?php endif; ?>
                            <ol class="plan">
                                <?php foreach ($plan as $p): ?>
                                    <li>
                                        <span class="plan-titre"><?= vh($p['titre']) ?></span>
                                        <span class="plan-min"><?= (int)$p['minutes'] ?> min</span>
                                        <form method="POST">
                                            <?= csrf_field() ?>
                                            <input type="hidden" name="id" value="<?= (int)$p['id'] ?>">
                                            <button type="submit" name="delete_plan" value="1" class="icon-btn" aria-label="Retirer la partie <?= vh($p['titre']) ?>" title="Retirer">
                                                <svg fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 6l12 12M18 6L6 18"/></svg>
                                            </button>
                                        </form>
                                    </li>
                                <?php endforeach; ?>
                            </ol>
                        <?php else: ?>
                            <div class="empty empty-inline" style="margin-top:0">
                                <h3>Aucune partie pour l'instant</h3>
                                <p>Découpez votre exposé en parties et donnez une durée à chacune.</p>
                                <form method="POST"><?= csrf_field() ?><button type="submit" name="seed_plan" value="1" class="btn btn-outline">Proposer un plan type</button></form>
                            </div>
                        <?php endif; ?>

                        <form method="POST" class="sout-add">
                            <?= csrf_field() ?>
                            <div class="field">
                                <label for="p-titre">Nouvelle partie</label>
                                <input type="text" id="p-titre" name="titre" class="input" required maxlength="150" placeholder="ex : Démonstration">
                            </div>
                            <div class="field field-min">
                                <label for="p-min">Minutes</label>
                                <input type="number" id="p-min" name="minutes" class="input" required min="1" max="180" inputmode="numeric" value="2">
                            </div>
                            <button type="submit" name="add_plan" value="1" class="btn btn-outline">Ajouter</button>
                        </form>
                    </div>
                </section>

                <section class="panel" aria-labelledby="chrono-title">
                    <div class="panel-head">
                        <h2 class="panel-title" id="chrono-title">Répétition chronométrée</h2>
                        <span class="panel-count"><?= $objectif_min > 0 ? 'Objectif : ' . $objectif_min . ' min' : 'Sans objectif' ?></span>
                    </div>
                    <div class="panel-body">
                        <div class="chrono" id="chrono" data-objectif="<?= (int)$objectif_min ?>">
                            <p class="chrono-time" id="chrono-time" role="timer" aria-label="Temps écoulé">00:00</p>
                            <div class="meter" id="chrono-meter" aria-hidden="true"><span style="width:0%"></span></div>
                            <p class="meter-note" id="chrono-note"><?= $objectif_min > 0 ? 'Lancez le chronomètre et déroulez votre exposé à voix haute.' : 'Indiquez la durée de l\'exposé (ou ajoutez des parties au plan) pour avoir un objectif.' ?></p>
                            <div class="actions">
                                <button type="button" class="btn btn-primary" id="chrono-go">Démarrer</button>
                                <button type="button" class="btn btn-outline" id="chrono-reset">Remettre à zéro</button>
                            </div>
                        </div>
                    </div>
                </section>
            </div>

            <!-- Questions du jury -->
            <section class="panel" aria-labelledby="qa-title">
                <div class="panel-head">
                    <h2 class="panel-title" id="qa-title">Questions du jury</h2>
                    <span class="panel-count"><?= count($questions) ?> <?= pluriel(count($questions), 'question', 'questions') ?></span>
                </div>
                <div class="panel-body">
                    <?php if (!empty($questions)): ?>
                        <p class="qa-hint">Entraînez-vous : lisez la question, répondez à voix haute, puis ouvrez-la pour comparer avec votre réponse préparée.
                            <button type="button" class="text-link" id="qa-toggle">Tout ouvrir</button></p>
                        <div class="qa">
                            <?php foreach ($questions as $q): ?>
                                <details class="qa-item">
                                    <summary><?= vh($q['question']) ?></summary>
                                    <div class="qa-body">
                                        <?php if (trim((string)$q['reponse']) !== ''): ?>
                                            <p class="qa-answer"><?= vh($q['reponse']) ?></p>
                                        <?php else: ?>
                                            <p class="qa-answer qa-empty">Pas encore de réponse préparée.</p>
                                        <?php endif; ?>
                                        <div class="qa-actions">
                                            <button type="button" class="btn btn-ghost btn-sm" data-id="<?= (int)$q['id'] ?>" data-question="<?= vh($q['question']) ?>" data-reponse="<?= vh($q['reponse']) ?>" onclick="openQuestionEdit(this)">Modifier</button>
                                            <form method="POST" onsubmit="return confirm('Supprimer cette question ?');">
                                                <?= csrf_field() ?>
                                                <input type="hidden" name="id" value="<?= (int)$q['id'] ?>">
                                                <button type="submit" name="delete_question" value="1" class="btn btn-danger btn-sm">Supprimer</button>
                                            </form>
                                        </div>
                                    </div>
                                </details>
                            <?php endforeach; ?>
                        </div>
                    <?php else: ?>
                        <div class="empty empty-inline" style="margin-top:0">
                            <h3>Aucune question pour l'instant</h3>
                            <p>Listez les questions que le jury pourrait poser et préparez une réponse courte pour chacune. Exemples : « Pourquoi ce choix technique ? », « Quelles sont les limites de votre solution ? ».</p>
                        </div>
                    <?php endif; ?>

                    <form method="POST" class="note-form">
                        <?= csrf_field() ?>
                        <p class="upload-title">Ajouter une question</p>
                        <div class="field">
                            <label for="q-question">Question</label>
                            <input type="text" id="q-question" name="question" class="input" required maxlength="300" placeholder="ex : Pourquoi avoir choisi cette architecture ?">
                        </div>
                        <div class="field">
                            <label for="q-reponse">Ma réponse</label>
                            <textarea id="q-reponse" name="reponse" rows="4" class="input" maxlength="4000" placeholder="Une réponse courte et claire, avec un exemple si possible"></textarea>
                        </div>
                        <div class="actions"><button type="submit" name="add_question" value="1" class="btn btn-primary">Ajouter la question</button></div>
                    </form>
                </div>
            </section>

            <!-- Liste de préparation -->
            <section class="panel" aria-labelledby="todo-title">
                <div class="panel-head">
                    <h2 class="panel-title" id="todo-title">Liste de préparation</h2>
                    <span class="panel-count"><?= $nb_taches > 0 ? $nb_faites . ' sur ' . $nb_taches . ' ' . pluriel($nb_faites, 'faite', 'faites') : 'Aucune tâche' ?></span>
                </div>
                <div class="panel-body">
                    <?php if ($nb_taches > 0): ?>
                        <div class="meter <?= $pct_taches === 100 ? 'full' : '' ?>" role="img" aria-label="<?= $pct_taches ?> % des tâches faites"><span style="width:<?= $pct_taches ?>%"></span></div>
                        <ul class="todo">
                            <?php foreach ($taches as $t): ?>
                                <?php $fait = (int)$t['fait'] === 1; ?>
                                <li class="<?= $fait ? 'done' : '' ?>">
                                    <form method="POST" class="todo-check">
                                        <?= csrf_field() ?>
                                        <input type="hidden" name="id" value="<?= (int)$t['id'] ?>">
                                        <input type="hidden" name="toggle_tache" value="1">
                                        <input type="hidden" name="fait" value="<?= $fait ? '0' : '1' ?>">
                                        <label>
                                            <input type="checkbox" <?= $fait ? 'checked' : '' ?> onchange="this.form.submit()">
                                            <span><?= vh($t['texte']) ?></span>
                                        </label>
                                        <noscript><button type="submit" class="btn btn-ghost btn-sm">Valider</button></noscript>
                                    </form>
                                    <form method="POST">
                                        <?= csrf_field() ?>
                                        <input type="hidden" name="id" value="<?= (int)$t['id'] ?>">
                                        <button type="submit" name="delete_tache" value="1" class="icon-btn" aria-label="Supprimer la tâche <?= vh($t['texte']) ?>" title="Supprimer">
                                            <svg fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 6l12 12M18 6L6 18"/></svg>
                                        </button>
                                    </form>
                                </li>
                            <?php endforeach; ?>
                        </ul>
                    <?php else: ?>
                        <div class="empty empty-inline" style="margin-top:0">
                            <h3>Aucune tâche pour l'instant</h3>
                            <p>Cochez au fur et à mesure ce qu'il reste à faire avant le jour J.</p>
                            <form method="POST"><?= csrf_field() ?><button type="submit" name="seed_taches" value="1" class="btn btn-outline">Proposer une liste type</button></form>
                        </div>
                    <?php endif; ?>

                    <form method="POST" class="sout-add">
                        <?= csrf_field() ?>
                        <div class="field">
                            <label for="t-texte">Nouvelle tâche</label>
                            <input type="text" id="t-texte" name="texte" class="input" required maxlength="200" placeholder="ex : Réserver l'impression du mémoire">
                        </div>
                        <button type="submit" name="add_tache" value="1" class="btn btn-outline">Ajouter</button>
                    </form>
                </div>
            </section>

            <?php endif; ?>
        </div>
    </main>

    <!-- Fenêtre : modifier une question -->
    <dialog id="modal-question" class="dialog dialog-wide" aria-labelledby="modal-question-title">
        <form method="POST" class="dialog-form">
            <?= csrf_field() ?>
            <input type="hidden" name="id" id="mq-id">
            <h3 class="dialog-title" id="modal-question-title">Modifier la question</h3>
            <div class="field">
                <label for="mq-question">Question</label>
                <input type="text" name="question" id="mq-question" class="input" required maxlength="300">
            </div>
            <div class="field">
                <label for="mq-reponse">Ma réponse</label>
                <textarea name="reponse" id="mq-reponse" rows="8" class="input" maxlength="4000"></textarea>
            </div>
            <div class="dialog-actions">
                <button type="button" class="btn btn-ghost" onclick="document.getElementById('modal-question').close()">Annuler</button>
                <button type="submit" name="edit_question" value="1" class="btn btn-primary">Enregistrer</button>
            </div>
        </form>
    </dialog>

    <script>
        /* --- Fenêtre de modification d'une question --- */
        var questionDialog = document.getElementById('modal-question');
        function openQuestionEdit(btn) {
            document.getElementById('mq-id').value = btn.dataset.id;
            document.getElementById('mq-question').value = btn.dataset.question;
            document.getElementById('mq-reponse').value = btn.dataset.reponse;
            questionDialog.showModal();
            document.getElementById('mq-question').select();
        }
        questionDialog.addEventListener('click', function (e) { if (e.target === questionDialog) questionDialog.close(); });

        /* --- Tout ouvrir / tout fermer --- */
        (function () {
            var bouton = document.getElementById('qa-toggle');
            if (!bouton) { return; }
            var items = document.querySelectorAll('.qa-item');
            bouton.addEventListener('click', function () {
                var ouvrir = bouton.textContent.indexOf('ouvrir') !== -1;
                items.forEach(function (d) { d.open = ouvrir; });
                bouton.textContent = ouvrir ? 'Tout fermer' : 'Tout ouvrir';
            });
        })();

        /* --- Compte à rebours --- */
        (function () {
            var zone = document.querySelector('.countdown[data-cible]');
            if (!zone) { return; }
            var p = zone.dataset.cible.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
            if (!p) { return; }
            var cible = new Date(+p[1], +p[2] - 1, +p[3], +p[4], +p[5]).getTime();
            var big = document.getElementById('count-big');
            var units = document.getElementById('count-units');
            function deux(n) { return (n < 10 ? '0' : '') + n; }
            function maj() {
                var diff = cible - Date.now();
                if (diff <= 0) {
                    big.textContent = 'Terminée';
                    units.hidden = true;
                    return false;
                }
                var s = Math.floor(diff / 1000);
                var j = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60);
                big.textContent = j >= 1 ? 'J-' + j : "Aujourd'hui";
                document.getElementById('cu-j').textContent = j;
                document.getElementById('cu-h').textContent = deux(h);
                document.getElementById('cu-m').textContent = deux(m);
                document.getElementById('cu-s').textContent = deux(s % 60);
                units.hidden = false;
                return true;
            }
            if (maj()) {
                var timer = setInterval(function () { if (!maj()) { clearInterval(timer); } }, 1000);
            }
        })();

        /* --- Chronomètre de répétition --- */
        (function () {
            var zone = document.getElementById('chrono');
            if (!zone) { return; }
            var objectif = parseInt(zone.dataset.objectif, 10) * 60; // en secondes (0 = pas d'objectif)
            var aff = document.getElementById('chrono-time');
            var meter = document.getElementById('chrono-meter');
            var barre = meter.firstElementChild;
            var note = document.getElementById('chrono-note');
            var go = document.getElementById('chrono-go');
            var raz = document.getElementById('chrono-reset');
            var ecoule = 0, debut = 0, tic = null;

            function deux(n) { return (n < 10 ? '0' : '') + n; }
            function fmt(s) { return deux(Math.floor(s / 60)) + ':' + deux(s % 60); }
            function maintenant() { return ecoule + (tic ? (Date.now() - debut) : 0); }
            function rendre() {
                var s = Math.floor(maintenant() / 1000);
                aff.textContent = fmt(s);
                var etat = '';
                if (objectif > 0) {
                    barre.style.width = Math.min(100, Math.round(100 * s / objectif)) + '%';
                    if (s > objectif) { etat = 'over'; note.textContent = 'Dépassement de ' + fmt(s - objectif) + ' : il faut raccourcir.'; }
                    else if (s >= objectif * 0.9) { etat = 'warn'; note.textContent = 'Il reste ' + fmt(objectif - s) + ' : pensez à conclure.'; }
                    else if (s > 0) { note.textContent = 'Il reste ' + fmt(objectif - s) + '.'; }
                }
                meter.className = 'meter ' + etat;
                note.className = 'meter-note ' + etat;
            }
            function demarrer() { debut = Date.now(); tic = setInterval(rendre, 250); go.textContent = 'Pause'; rendre(); }
            function pause() { ecoule += Date.now() - debut; clearInterval(tic); tic = null; go.textContent = 'Reprendre'; rendre(); }
            go.addEventListener('click', function () { if (tic) { pause(); } else { demarrer(); } });
            raz.addEventListener('click', function () {
                clearInterval(tic); tic = null; ecoule = 0; go.textContent = 'Démarrer';
                barre.style.width = '0%'; meter.className = 'meter'; note.className = 'meter-note';
                note.textContent = objectif > 0 ? 'Lancez le chronomètre et déroulez votre exposé à voix haute.' : note.textContent;
                aff.textContent = '00:00';
            });
        })();
    </script>
</body>
</html>
