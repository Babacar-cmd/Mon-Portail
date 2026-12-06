-- ============================================================================
-- Base de données : revision_glar (GLAR Portal — PWA MVC React + Laravel/API)
-- Regroupe le schéma initial de GLAR Portal + migration.sql + supervision admin
-- ============================================================================

CREATE TABLE IF NOT EXISTS users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    username VARCHAR(30) NOT NULL UNIQUE,
    password VARCHAR(255) NOT NULL,
    recovery_hash VARCHAR(255) NULL,
    role VARCHAR(20) NOT NULL DEFAULT 'user', -- 'admin' | 'user'
    is_active TINYINT(1) NOT NULL DEFAULT 1,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    last_login_at TIMESTAMP NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS semestres (
    id INT AUTO_INCREMENT PRIMARY KEY,
    nom_semestre VARCHAR(120) NOT NULL,
    user_id INT NOT NULL,
    INDEX idx_semestres_user (user_id),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS ues (
    id INT AUTO_INCREMENT PRIMARY KEY,
    nom_ue VARCHAR(120) NOT NULL,
    user_id INT NOT NULL,
    semestre_id INT NOT NULL,
    INDEX idx_ues_user (user_id),
    INDEX idx_ues_semestre (semestre_id),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (semestre_id) REFERENCES semestres(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS matieres (
    id INT AUTO_INCREMENT PRIMARY KEY,
    nom_matiere VARCHAR(120) NOT NULL,
    ue_id INT NOT NULL,
    statut ENUM('A revoir', 'En cours', 'Revisée') NOT NULL DEFAULT 'A revoir',
    INDEX idx_matieres_ue (ue_id),
    FOREIGN KEY (ue_id) REFERENCES ues(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS documents (
    id INT AUTO_INCREMENT PRIMARY KEY,
    matiere_id INT NOT NULL,
    document_path VARCHAR(255) NOT NULL,
    document_name VARCHAR(200) NOT NULL,
    file_size BIGINT NOT NULL DEFAULT 0,
    mime_type VARCHAR(150) NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_documents_matiere (matiere_id),
    FOREIGN KEY (matiere_id) REFERENCES matieres(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS notes (
    id INT AUTO_INCREMENT PRIMARY KEY,
    matiere_id INT NOT NULL,
    titre VARCHAR(150) NOT NULL,
    contenu TEXT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_notes_matiere (matiere_id),
    FOREIGN KEY (matiere_id) REFERENCES matieres(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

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

CREATE TABLE IF NOT EXISTS soutenance (
    user_id INT NOT NULL PRIMARY KEY,
    titre VARCHAR(200) NOT NULL DEFAULT '',
    date_soutenance DATETIME NULL,
    lieu VARCHAR(150) NOT NULL DEFAULT '',
    jury VARCHAR(300) NOT NULL DEFAULT '',
    duree_min INT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS soutenance_taches (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    texte VARCHAR(200) NOT NULL,
    fait TINYINT(1) NOT NULL DEFAULT 0,
    INDEX idx_sout_taches_user (user_id),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS soutenance_plan (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    titre VARCHAR(150) NOT NULL,
    minutes INT NOT NULL DEFAULT 1,
    INDEX idx_sout_plan_user (user_id),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS soutenance_questions (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    question VARCHAR(300) NOT NULL,
    reponse TEXT NULL,
    INDEX idx_sout_questions_user (user_id),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
