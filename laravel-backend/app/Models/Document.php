<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Document extends Model
{
    public $timestamps = false;
    protected $fillable = ['matiere_id', 'document_path', 'document_name', 'file_size', 'mime_type'];

    public function matiere(): BelongsTo
    {
        return $this->belongsTo(Matiere::class);
    }
}
