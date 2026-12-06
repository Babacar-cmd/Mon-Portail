<?php
// Règles de mot de passe et code de récupération (sans e-mail).

// Retourne un message d'erreur, ou une chaîne vide si le mot de passe est acceptable.
function mot_de_passe_erreur($mdp) {
    if (strlen($mdp) < 8) {
        return "Le mot de passe doit contenir au moins 8 caractères.";
    }
    if (strlen($mdp) > 72) {
        return "Le mot de passe ne peut pas dépasser 72 caractères.";
    }
    if (!preg_match('/[A-Za-z]/', $mdp) || !preg_match('/\d/', $mdp)) {
        return "Le mot de passe doit contenir au moins une lettre et un chiffre.";
    }
    return '';
}

// La récupération n'est active que si la colonne users.recovery_hash existe (voir migration.sql).
function recuperation_active(PDO $pdo) {
    static $actif = null;
    if ($actif === null) {
        try {
            $pdo->query("SELECT recovery_hash FROM users LIMIT 1");
            $actif = true;
        } catch (PDOException $e) {
            $actif = false;
        }
    }
    return $actif;
}

// Code de la forme ABCD-EFGH-JKLM-NPQR (sans caractères ambigus : 0/O, 1/I/L)
function generer_code_recuperation() {
    $alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
    $groupes = [];
    for ($g = 0; $g < 4; $g++) {
        $groupe = '';
        for ($i = 0; $i < 4; $i++) {
            $groupe .= $alphabet[random_int(0, strlen($alphabet) - 1)];
        }
        $groupes[] = $groupe;
    }
    return implode('-', $groupes);
}

function normaliser_code($code) {
    return strtoupper(preg_replace('/[^A-Za-z0-9]/', '', $code));
}

// Crée un nouveau code pour l'utilisateur, en stocke l'empreinte et retourne le code en clair
// (à n'afficher qu'une seule fois).
function creer_code_recuperation(PDO $pdo, $user_id) {
    $code = generer_code_recuperation();
    $stmt = $pdo->prepare("UPDATE users SET recovery_hash = ? WHERE id = ?");
    $stmt->execute([password_hash(normaliser_code($code), PASSWORD_BCRYPT), $user_id]);
    return $code;
}
