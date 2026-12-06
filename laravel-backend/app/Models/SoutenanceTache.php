<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class SoutenanceTache extends Model
{
    protected $table = 'soutenance_taches';
    public $timestamps = false;
    protected $fillable = ['user_id', 'texte', 'fait'];

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
