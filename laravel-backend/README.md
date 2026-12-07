# GLAR Portail — Backend Laravel 13 MVC

Ce dossier contient l'implémentation complète du backend **Laravel 13 (PHP 8.3+)** respectant le patron **MVC (Models, Views, Controllers)** et le schéma SQL consolidé dans `../database/revision_glar.sql`.

## Architecture & Sécurité Laravel 13

- **Bootstrap & Middleware** (`bootstrap/app.php`, `app/Http/Middleware/`) :
  - Configuration moderne Laravel 13 (`Application::configure()`) sans noyau HTTP hérité.
  - `SecurityHeadersMiddleware` : vérification `Sec-Fetch-Site` contre les requêtes inter-sites, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: same-origin` et `Cache-Control: no-store` sur `/api/*`.
  - `EnsureAdmin` : vérification stricte du rôle `admin` et du statut actif du compte.
  - Limitation de débit (`throttle:12,1` sur l'authentification/vérification e-mail et `throttle:90,1` sur l'API Sanctum).
- **Models** (`app/Models/`) : `User`, `EmailVerification`, `Portail`, `Semestre`, `Ue`, `Matiere`, `Document`, `Note`, `Video`, `Soutenance`, `SoutenanceTache`, `SoutenancePlan`, `SoutenanceQuestion`.
- **Controllers** (`app/Http/Controllers/`) : `AuthController`, `PortailController`, `DedicationController`, `ProgrammeController`, `MatiereController`, `VideoController`, `SoutenanceController`, `AdminController`.
- **Migrations & Routes** (`database/migrations/`, `routes/api.php`).

## Déploiement sur serveur PHP 8.3+ / Laravel 13

```bash
cd laravel-backend
cp .env.example .env
composer install
php artisan key:generate
# Importer ../database/revision_glar.sql ou exécuter :
php artisan migrate
php artisan serve
```

> Note : Dans cet environnement Node.js / Vercel Serverless, l'API active (`server/app.ts` et `api/index.ts`) implémente exactement le même contrat MVC et la même base SQL via Express + SQLite / PostgreSQL.
