-- À exécuter UNE SEULE FOIS sur la base "revision_glar" (phpMyAdmin > onglet SQL).
-- Ajoute la colonne qui permet la récupération du mot de passe par code.
-- Tant que cette commande n'est pas exécutée, tout le reste fonctionne ;
-- seuls le code de récupération et « Mot de passe oublié » restent désactivés.
ALTER TABLE users ADD COLUMN recovery_hash VARCHAR(255) NULL;

-- ---------------------------------------------------------------------------
-- Commande « videos » (espace Motivation et vidéos des matières).
-- NORMALEMENT INUTILE : la table se crée toute seule à la première ouverture de la page
-- « Motivation ». N'exécutez ceci que si cette page affiche « Les vidéos sont indisponibles ».
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS videos (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    matiere_id INT NULL,
    titre VARCHAR(150) NOT NULL,
    youtube_id VARCHAR(11) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_videos_user (user_id),
    INDEX idx_videos_matiere (matiere_id),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (matiere_id) REFERENCES matieres(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
-- Si la commande ci-dessus échoue (erreur de clé étrangère), retirez les deux lignes FOREIGN KEY
-- (et la virgule de la ligne INDEX qui les précède) puis relancez-la.

-- ---------------------------------------------------------------------------
-- Partie « soutenance » (page « Soutenance »).
-- NORMALEMENT INUTILE : les quatre tables se créent toutes seules à la première ouverture
-- de la page « Soutenance ». N'exécutez ceci que si cette page affiche
-- « La préparation de la soutenance est indisponible ».
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS soutenance (
    user_id INT NOT NULL PRIMARY KEY,
    titre VARCHAR(200) NOT NULL DEFAULT '',
    date_soutenance DATETIME NULL,
    lieu VARCHAR(150) NOT NULL DEFAULT '',
    jury VARCHAR(300) NOT NULL DEFAULT '',
    duree_min INT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS soutenance_taches (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    texte VARCHAR(200) NOT NULL,
    fait TINYINT(1) NOT NULL DEFAULT 0,
    INDEX idx_sout_taches_user (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS soutenance_plan (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    titre VARCHAR(150) NOT NULL,
    minutes INT NOT NULL DEFAULT 1,
    INDEX idx_sout_plan_user (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS soutenance_questions (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    question VARCHAR(300) NOT NULL,
    reponse TEXT NULL,
    INDEX idx_sout_questions_user (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
