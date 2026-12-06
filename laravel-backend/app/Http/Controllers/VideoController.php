<?php

namespace App\Http\Controllers;

use App\Models\Matiere;
use App\Models\Video;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class VideoController extends Controller
{
    public function motivation(Request $request): JsonResponse
    {
        $videos = Video::where('user_id', $request->user()->id)->whereNull('matiere_id')->orderByDesc('id')->get();
        return response()->json(['videos' => $videos]);
    }

    public function store(Request $request): JsonResponse
    {
        $userId = $request->user()->id;
        $matiereId = $request->input('matiere_id');
        if ($matiereId !== null) {
            Matiere::where('id', (int) $matiereId)->whereHas('ue', fn($q) => $q->where('user_id', $userId))->firstOrFail();
        }
        $ytId = $this->extractYoutubeId((string) $request->input('video_url', ''));
        if (!$ytId) {
            return response()->json(['error' => 'Lien YouTube invalide.'], 400);
        }
        $titre = mb_substr(trim((string) $request->input('video_titre', '')), 0, 120) ?: 'Vidéo YouTube';
        Video::create(['user_id' => $userId, 'matiere_id' => $matiereId, 'titre' => $titre, 'youtube_id' => $ytId]);
        return response()->json(['ok' => true, 'message' => 'Vidéo ajoutée.']);
    }

    public function rename(Request $request, int $id): JsonResponse
    {
        $titre = mb_substr(trim((string) $request->input('video_titre', '')), 0, 120);
        if ($titre === '') {
            return response()->json(['error' => 'Le titre ne peut pas être vide.'], 400);
        }
        Video::where('id', $id)->where('user_id', $request->user()->id)->update(['titre' => $titre]);
        return response()->json(['ok' => true]);
    }

    public function destroy(Request $request, int $id): JsonResponse
    {
        Video::where('id', $id)->where('user_id', $request->user()->id)->delete();
        return response()->json(['ok' => true]);
    }

    private function extractYoutubeId(string $input): ?string
    {
        if (preg_match('/^[A-Za-z0-9_-]{11}$/', trim($input))) return trim($input);
        if (preg_match('/(?:v=|youtu\.be\/|embed\/|shorts\/)([A-Za-z0-9_-]{11})/', $input, $m)) return $m[1];
        return null;
    }
}
