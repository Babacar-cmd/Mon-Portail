<?php
// Vérification du mot de passe de la dédicace, côté serveur.
// Le mot de passe n'apparaît nulle part dans le code envoyé au navigateur,
// et le contenu de la dédicace n'est renvoyé qu'après un mot de passe correct.
// Pour changer le mot de passe : php -r 'echo password_hash("NouveauMotDePasse", PASSWORD_BCRYPT);'
// puis remplacer la valeur de SECRET_HASH ci-dessous.
session_start();
require_once 'csrf.php';
header('Content-Type: application/json; charset=utf-8');

const SECRET_HASH = '$2y$10$sYaIeK0pIwD.DpVt3m0mYO6ccMpCxK8Unp7B7yl2MCljFbAyyFCQq';

function dedication_content() {
    return [
        'ok'    => true,
        'intro' => 'Plateforme dédiée avec toute mon affection à',
        'nom'   => 'Skinny Awa',
        'photo' => 'AW.png',
    ];
}

$action = $_POST['action'] ?? '';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(['ok' => false]);
    exit();
}

if (!csrf_valid()) {
    http_response_code(403);
    echo json_encode(['ok' => false]);
    exit();
}

if ($action === 'status') {
    echo json_encode(!empty($_SESSION['dedication_unlocked']) ? dedication_content() : ['ok' => false]);
} elseif ($action === 'unlock') {
    if (password_verify(trim($_POST['secret'] ?? ''), SECRET_HASH)) {
        $_SESSION['dedication_unlocked'] = true;
        echo json_encode(dedication_content());
    } else {
        usleep(700000); // ralentit les essais répétés
        http_response_code(403);
        echo json_encode(['ok' => false]);
    }
} elseif ($action === 'lock') {
    unset($_SESSION['dedication_unlocked']);
    echo json_encode(['ok' => false]);
} else {
    http_response_code(400);
    echo json_encode(['ok' => false]);
}
