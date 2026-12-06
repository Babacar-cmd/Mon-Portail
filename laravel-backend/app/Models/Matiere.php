<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Matiere extends Model
{
    public $timestamps = false;
    protected $fillable = ['nom_matiere', 'ue_id', 'statut'];

    public function ue(): BelongsTo
    {
        return $this->belongsTo(Ue::class);
    }

    public function documents(): HasMany
    {
        return $this->hasMany(Document::class);
    }

    public function notes(): HasMany
    {
        return $this->hasMany(Note::class);
    }

    public function videos(): HasMany
    {
        return $this->hasMany(Video::class);
    }
}
