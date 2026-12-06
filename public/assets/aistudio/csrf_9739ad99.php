<?php
// Protection CSRF : un jeton secret propre à la session est ajouté à chaque formulaire
// et vérifié par le serveur avant toute action (requête POST).
if (session_status() === PHP_SESSION_NONE) {
    session_start();
}

function csrf_token() {
    if (empty($_SESSION['csrf_token'])) {
        $_SESSION['csrf_token'] = bin2hex(random_bytes(32));
    }
    return $_SESSION['csrf_token'];
}

function csrf_field() {
    return '<input type="hidden" name="csrf_token" value="' . htmlspecialchars(csrf_token()) . '">';
}

function csrf_valid() {
    $sent = $_POST['csrf_token'] ?? '';
    return is_string($sent) && !empty($_SESSION['csrf_token']) && hash_equals($_SESSION['csrf_token'], $sent);
}

// À appeler avant de traiter un formulaire : refuse toute requête POST sans jeton valide.
function csrf_require() {
    if ($_SERVER['REQUEST_METHOD'] === 'POST' && !csrf_valid()) {
        http_response_code(403);
        die('<!DOCTYPE html><html lang="fr"><meta charset="UTF-8"><title>Requête refusée</title>'
          . '<body style="font-family:system-ui,sans-serif;max-width:32rem;margin:4rem auto;padding:0 1rem">'
          . '<h1>Requête refusée</h1><p>Votre session a expiré ou la requête n\'est pas valide. '
          . 'Rechargez la page et réessayez.</p><p><a href="index.php">Retour à l\'accueil</a></p></body></html>');
    }
}
