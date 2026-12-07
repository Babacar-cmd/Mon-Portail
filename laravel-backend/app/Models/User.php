<?php

namespace App\Models;

use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Laravel\Sanctum\HasApiTokens;

class User extends Authenticatable
{
    use HasApiTokens;

    public $timestamps = false;

    protected $fillable = [
        'username',
        'email',
        'email_verified',
        'email_verified_at',
        'password',
        'recovery_hash',
        'role',
        'is_active',
        'seed_starter_pending',
        'last_login_at',
    ];

    protected $hidden = ['password', 'recovery_hash'];

    protected $casts = [
        'is_active' => 'boolean',
        'email_verified' => 'boolean',
        'seed_starter_pending' => 'boolean',
    ];

    public function portails(): HasMany
    {
        return $this->hasMany(Portail::class);
    }

    public function semestres(): HasMany
    {
        return $this->hasMany(Semestre::class);
    }

    public function ues(): HasMany
    {
        return $this->hasMany(Ue::class);
    }

    public function videos(): HasMany
    {
        return $this->hasMany(Video::class);
    }

    public function soutenance(): HasOne
    {
        return $this->hasOne(Soutenance::class, 'user_id', 'id');
    }

    public function soutenanceTaches(): HasMany
    {
        return $this->hasMany(SoutenanceTache::class);
    }

    public function soutenancePlan(): HasMany
    {
        return $this->hasMany(SoutenancePlan::class);
    }

    public function soutenanceQuestions(): HasMany
    {
        return $this->hasMany(SoutenanceQuestion::class);
    }
}
