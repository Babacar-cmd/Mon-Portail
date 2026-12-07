<?php

use App\Http\Controllers\AdminController;
use App\Http\Controllers\AuthController;
use App\Http\Controllers\DedicationController;
use App\Http\Controllers\MatiereController;
use App\Http\Controllers\PortailController;
use App\Http\Controllers\ProgrammeController;
use App\Http\Controllers\SoutenanceController;
use App\Http\Controllers\VideoController;
use App\Http\Middleware\EnsureAdmin;
use Illuminate\Support\Facades\Route;

Route::get('/health', [AuthController::class, 'health']);
Route::get('/bootstrap', [AuthController::class, 'bootstrap']);
Route::post('/install', [AuthController::class, 'installAdmin'])->middleware('throttle:6,1');

Route::middleware('throttle:12,1')->group(function () {
    Route::post('/auth/login', [AuthController::class, 'login']);
    Route::post('/auth/register', [AuthController::class, 'register']);
    Route::post('/auth/verify-email', [AuthController::class, 'verifyEmail']);
    Route::post('/auth/resend-code', [AuthController::class, 'resendVerificationCode']);
    Route::post('/auth/reset', [AuthController::class, 'resetPassword']);
    Route::post('/dedication/unlock', [DedicationController::class, 'unlock']);
});

Route::get('/dedication/status', [DedicationController::class, 'status']);
Route::post('/dedication/lock', [DedicationController::class, 'lock']);
Route::get('/dedication/photo', [DedicationController::class, 'photo']);

Route::middleware(['auth:sanctum', 'throttle:90,1'])->group(function () {
    Route::post('/auth/logout', [AuthController::class, 'logout']);
    Route::post('/account/password', [AuthController::class, 'changePassword']);
    Route::post('/account/recovery', [AuthController::class, 'regenerateRecoveryCode']);

    Route::get('/portails', [PortailController::class, 'index']);
    Route::post('/portails', [PortailController::class, 'store']);
    Route::patch('/portails/{id}', [PortailController::class, 'update']);
    Route::delete('/portails/{id}', [PortailController::class, 'destroy']);

    Route::get('/programme', [ProgrammeController::class, 'index']);
    Route::post('/programme/starter', [ProgrammeController::class, 'importStarter']);
    Route::post('/semestres', [ProgrammeController::class, 'addSemestre']);
    Route::delete('/semestres/{id}', [ProgrammeController::class, 'deleteSemestre']);
    Route::post('/ues', [ProgrammeController::class, 'addUe']);
    Route::delete('/ues/{id}', [ProgrammeController::class, 'deleteUe']);
    Route::post('/matieres', [ProgrammeController::class, 'addMatiere']);
    Route::patch('/matieres/{id}/statut', [ProgrammeController::class, 'updateMatiereStatut']);
    Route::delete('/matieres/{id}', [ProgrammeController::class, 'deleteMatiere']);
    Route::patch('/programme/rename', [ProgrammeController::class, 'rename']);

    Route::get('/matieres/{id}', [MatiereController::class, 'show']);
    Route::post('/matieres/{id}/documents', [MatiereController::class, 'uploadDocuments']);
    Route::delete('/matieres/{id}/documents/{docId}', [MatiereController::class, 'deleteDocument']);
    Route::get('/documents/{id}', [MatiereController::class, 'serveDocument']);
    Route::post('/matieres/{id}/notes', [MatiereController::class, 'addNote']);
    Route::put('/matieres/{id}/notes/{noteId}', [MatiereController::class, 'editNote']);
    Route::delete('/matieres/{id}/notes/{noteId}', [MatiereController::class, 'deleteNote']);

    Route::get('/motivation/videos', [VideoController::class, 'motivation']);
    Route::post('/videos', [VideoController::class, 'store']);
    Route::patch('/videos/{id}', [VideoController::class, 'rename']);
    Route::delete('/videos/{id}', [VideoController::class, 'destroy']);

    Route::get('/soutenance', [SoutenanceController::class, 'index']);
    Route::post('/soutenance/infos', [SoutenanceController::class, 'saveInfos']);
    Route::post('/soutenance/plan', [SoutenanceController::class, 'addPlan']);
    Route::post('/soutenance/plan/seed', [SoutenanceController::class, 'seedPlan']);
    Route::delete('/soutenance/plan/{id}', [SoutenanceController::class, 'deletePlan']);
    Route::post('/soutenance/questions', [SoutenanceController::class, 'addQuestion']);
    Route::put('/soutenance/questions/{id}', [SoutenanceController::class, 'editQuestion']);
    Route::delete('/soutenance/questions/{id}', [SoutenanceController::class, 'deleteQuestion']);
    Route::post('/soutenance/taches', [SoutenanceController::class, 'addTache']);
    Route::patch('/soutenance/taches/{id}', [SoutenanceController::class, 'toggleTache']);
    Route::post('/soutenance/taches/seed', [SoutenanceController::class, 'seedTaches']);
    Route::delete('/soutenance/taches/{id}', [SoutenanceController::class, 'deleteTache']);

    Route::middleware(EnsureAdmin::class)->prefix('admin')->group(function () {
        Route::get('/overview', [AdminController::class, 'overview']);
        Route::get('/users/{id}/inspect', [AdminController::class, 'inspect']);
        Route::post('/users/{id}/manage', [AdminController::class, 'manage']);
        Route::post('/users/{id}/delete-content', [AdminController::class, 'deleteContent']);
    });
});
