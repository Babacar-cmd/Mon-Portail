<?php

namespace App\Http\Controllers;

use App\Models\Document;
use App\Models\Matiere;
use App\Models\Note;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class MatiereController extends Controller
{
    public function show(Request $request, int $id): JsonResponse
    {
        $matiere = Matiere::with(['ue.semestre', 'documents', 'notes', 'videos'])
            ->where('id', $id)
            ->whereHas('ue', fn($q) => $q->where('user_id', $request->user()->id))
            ->firstOrFail();

        return response()->json([
            'matiere' => [
                'id' => $matiere->id,
                'nom_matiere' => $matiere->nom_matiere,
                'ue_id' => $matiere->ue_id,
                'statut' => $matiere->statut,
                'nom_ue' => $matiere->ue->nom_ue,
                'nom_semestre' => $matiere->ue->semestre->nom_semestre,
            ],
            'documents' => $matiere->documents,
            'videos' => $matiere->videos,
            'notes' => $matiere->notes,
        ]);
    }

    public function uploadDocuments(Request $request, int $id): JsonResponse
    {
        $matiere = Matiere::where('id', $id)
            ->whereHas('ue', fn($q) => $q->where('user_id', $request->user()->id))
            ->firstOrFail();

        $ajoutes = 0;
        $refuses = [];
        foreach ((array) $request->file('documents', []) as $file) {
            $ext = strtolower($file->getClientOriginalExtension());
            if (!in_array($ext, ['pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'txt'], true)) {
                $refuses[] = $file->getClientOriginalName() . ' : type non autorisé';
                continue;
            }
            $stored = $file->store('uploads');
            Document::create([
                'matiere_id' => $matiere->id,
                'document_path' => $stored,
                'document_name' => $file->getClientOriginalName(),
                'file_size' => $file->getSize(),
                'mime_type' => $file->getMimeType(),
            ]);
            $ajoutes++;
        }
        return response()->json(['ok' => true, 'ajoutes' => $ajoutes, 'refuses' => $refuses]);
    }

    public function serveDocument(Request $request, int $id)
    {
        $doc = Document::with('matiere.ue')->findOrFail($id);
        $user = $request->user();
        abort_unless($doc->matiere->ue->user_id === $user->id || $user->role === 'admin', 403);
        return response()->file(storage_path('app/' . $doc->document_path));
    }

    public function deleteDocument(Request $request, int $id, int $docId): JsonResponse
    {
        Document::where('id', $docId)
            ->where('matiere_id', $id)
            ->whereHas('matiere.ue', fn($q) => $q->where('user_id', $request->user()->id))
            ->delete();
        return response()->json(['ok' => true]);
    }

    public function addNote(Request $request, int $id): JsonResponse
    {
        $matiere = Matiere::where('id', $id)
            ->whereHas('ue', fn($q) => $q->where('user_id', $request->user()->id))
            ->firstOrFail();
        $data = $request->validate(['titre' => 'required|string|max:150', 'contenu' => 'required|string']);
        Note::create(['matiere_id' => $matiere->id, 'titre' => $data['titre'], 'contenu' => $data['contenu']]);
        return response()->json(['ok' => true]);
    }

    public function editNote(Request $request, int $id, int $noteId): JsonResponse
    {
        $data = $request->validate(['titre' => 'required|string|max:150', 'contenu' => 'required|string']);
        Note::where('id', $noteId)
            ->where('matiere_id', $id)
            ->whereHas('matiere.ue', fn($q) => $q->where('user_id', $request->user()->id))
            ->update($data);
        return response()->json(['ok' => true]);
    }

    public function deleteNote(Request $request, int $id, int $noteId): JsonResponse
    {
        Note::where('id', $noteId)
            ->where('matiere_id', $id)
            ->whereHas('matiere.ue', fn($q) => $q->where('user_id', $request->user()->id))
            ->delete();
        return response()->json(['ok' => true]);
    }
}
