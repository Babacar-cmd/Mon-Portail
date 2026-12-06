<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class SoutenancePlan extends Model
{
    protected $table = 'soutenance_plan';
    public $timestamps = false;
    protected $fillable = ['user_id', 'titre', 'minutes'];

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
