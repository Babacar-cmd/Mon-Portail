<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Soutenance extends Model
{
    protected $table = 'soutenance';
    protected $primaryKey = 'user_id';
    public $incrementing = false;
    public $timestamps = false;

    protected $fillable = ['user_id', 'titre', 'date_soutenance', 'lieu', 'jury', 'duree_min'];

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
