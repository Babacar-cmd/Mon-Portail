<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Note extends Model
{
    public $timestamps = false;
    protected $fillable = ['matiere_id', 'titre', 'contenu'];

    public function matiere(): BelongsTo
    {
        return $this->belongsTo(Matiere::class);
    }
}
