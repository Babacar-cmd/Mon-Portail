<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('users', function (Blueprint $table) {
            $table->id();
            $table->string('username', 30)->unique();
            $table->string('email', 190)->nullable()->unique();
            $table->boolean('email_verified')->default(false);
            $table->timestamp('email_verified_at')->nullable();
            $table->string('password');
            $table->string('recovery_hash')->nullable();
            $table->string('role', 20)->default('user');
            $table->boolean('is_active')->default(true);
            $table->boolean('seed_starter_pending')->default(false);
            $table->timestamp('created_at')->useCurrent();
            $table->timestamp('last_login_at')->nullable();
        });

        Schema::create('email_verifications', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->string('email', 190);
            $table->string('code_hash');
            $table->unsignedInteger('attempts')->default(0);
            $table->unsignedBigInteger('expires_at');
            $table->timestamp('created_at')->useCurrent();
        });

        Schema::create('portails', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->string('nom', 120);
            $table->string('sous_titre', 180)->default('');
            $table->string('code_badge', 10)->default('PT');
            $table->string('theme_couleur', 20)->default('emerald');
            $table->boolean('is_default')->default(false);
            $table->timestamp('created_at')->useCurrent();
        });

        Schema::create('semestres', function (Blueprint $table) {
            $table->id();
            $table->string('nom_semestre', 120);
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('portail_id')->constrained('portails')->cascadeOnDelete();
        });

        Schema::create('ues', function (Blueprint $table) {
            $table->id();
            $table->string('nom_ue', 120);
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('portail_id')->constrained('portails')->cascadeOnDelete();
            $table->foreignId('semestre_id')->constrained('semestres')->cascadeOnDelete();
        });

        Schema::create('matieres', function (Blueprint $table) {
            $table->id();
            $table->string('nom_matiere', 120);
            $table->foreignId('ue_id')->constrained('ues')->cascadeOnDelete();
            $table->enum('statut', ['A revoir', 'En cours', 'Revisée'])->default('A revoir');
        });

        Schema::create('documents', function (Blueprint $table) {
            $table->id();
            $table->foreignId('matiere_id')->constrained('matieres')->cascadeOnDelete();
            $table->string('document_path');
            $table->string('document_name', 200);
            $table->unsignedBigInteger('file_size')->default(0);
            $table->string('mime_type', 150)->nullable();
            $table->timestamp('created_at')->useCurrent();
        });

        Schema::create('notes', function (Blueprint $table) {
            $table->id();
            $table->foreignId('matiere_id')->constrained('matieres')->cascadeOnDelete();
            $table->string('titre', 150);
            $table->text('contenu');
            $table->timestamp('created_at')->useCurrent();
        });

        Schema::create('videos', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('portail_id')->constrained('portails')->cascadeOnDelete();
            $table->foreignId('matiere_id')->nullable()->constrained('matieres')->cascadeOnDelete();
            $table->string('titre', 150);
            $table->string('youtube_id', 11);
            $table->timestamp('created_at')->useCurrent();
        });

        Schema::create('soutenance', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('portail_id')->unique()->constrained('portails')->cascadeOnDelete();
            $table->string('titre', 200)->default('');
            $table->dateTime('date_soutenance')->nullable();
            $table->string('lieu', 150)->default('');
            $table->string('jury', 300)->default('');
            $table->integer('duree_min')->nullable();
        });

        Schema::create('soutenance_taches', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('portail_id')->constrained('portails')->cascadeOnDelete();
            $table->string('texte', 200);
            $table->boolean('fait')->default(false);
        });

        Schema::create('soutenance_plan', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('portail_id')->constrained('portails')->cascadeOnDelete();
            $table->string('titre', 150);
            $table->integer('minutes')->default(1);
        });

        Schema::create('soutenance_questions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('portail_id')->constrained('portails')->cascadeOnDelete();
            $table->string('question', 300);
            $table->text('reponse')->nullable();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('soutenance_questions');
        Schema::dropIfExists('soutenance_plan');
        Schema::dropIfExists('soutenance_taches');
        Schema::dropIfExists('soutenance');
        Schema::dropIfExists('videos');
        Schema::dropIfExists('notes');
        Schema::dropIfExists('documents');
        Schema::dropIfExists('matieres');
        Schema::dropIfExists('ues');
        Schema::dropIfExists('semestres');
        Schema::dropIfExists('portails');
        Schema::dropIfExists('email_verifications');
        Schema::dropIfExists('users');
    }
};
