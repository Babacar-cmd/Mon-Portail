<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

class Portail extends Model
{
    public $timestamps = false;

    protected $fillable = [
        'user_id',
        'nom',
        'sous_titre',
        'code_badge',
        'theme_couleur',
        'is_default',
    ];

    protected $casts = [
        'is_default' => 'boolean',
    ];

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function semestres(): HasMany
    {
        return $this->hasMany(Semestre::class);
    }

    public function videos(): HasMany
    {
        return $this->hasMany(Video::class);
    }

    public function soutenance(): HasOne
    {
        return $this->hasOne(Soutenance::class);
    }
}
