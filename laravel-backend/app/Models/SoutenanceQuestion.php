<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class SoutenanceQuestion extends Model
{
    protected $table = 'soutenance_questions';
    public $timestamps = false;
    protected $fillable = ['user_id', 'question', 'reponse'];

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
