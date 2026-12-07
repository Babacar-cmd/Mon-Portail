<?php

namespace App\Http\Controllers;

use App\Models\Portail;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class PortailController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $portails = $this->ensureDefault($request->user()->id);
        return response()->json(['portails' => $portails]);
    }

    public function store(Request $request): JsonResponse
    {
        $userId = $request->user()->id;
        $this->ensureDefault($userId);

        $data = $request->validate([
            'nom' => ['required', 'string', 'min:2', 'max:120'],
            'sous_titre' => ['nullable', 'string', 'max:180'],
            'code_badge' => ['nullable', 'string', 'max:10'],
            'theme_couleur' => ['nullable', 'in:emerald,cobalt,amber,burgundy'],
        ]);

        $nom = trim($data['nom']);
        if (Portail::where('user_id', $userId)->whereRaw('LOWER(nom) = ?', [strtolower($nom)])->exists()) {
            return response()->json(['error' => 'Vous avez déjà un portail portant ce nom.'], 409);
        }

        $badge = strtoupper(preg_replace('/[^A-Za-z0-9]/', '', (string) ($data['code_badge'] ?? '')) ?: 'PT');
        $portail = Portail::create([
            'user_id' => $userId,
            'nom' => $nom,
            'sous_titre' => trim((string) ($data['sous_titre'] ?? '')),
            'code_badge' => substr($badge, 0, 4),
            'theme_couleur' => $data['theme_couleur'] ?? 'cobalt',
            'is_default' => false,
        ]);

        return response()->json([
            'ok' => true,
            'portail' => $portail,
            'portails' => Portail::where('user_id', $userId)->orderByDesc('is_default')->orderBy('id')->get(),
        ]);
    }

    public function update(Request $request, int $id): JsonResponse
    {
        $userId = $request->user()->id;
        $portail = Portail::where('id', $id)->where('user_id', $userId)->firstOrFail();

        $nom = mb_substr(trim((string) $request->input('nom', $portail->nom)), 0, 120);
        if (mb_strlen($nom) < 2) {
            return response()->json(['error' => 'Nom du portail invalide.'], 400);
        }

        $portail->nom = $nom;
        $portail->sous_titre = mb_substr(trim((string) $request->input('sous_titre', $portail->sous_titre)), 0, 180);
        $badge = strtoupper(preg_replace('/[^A-Za-z0-9]/', '', (string) $request->input('code_badge', $portail->code_badge)));
        $portail->code_badge = substr($badge ?: 'PT', 0, 4);
        $theme = (string) $request->input('theme_couleur', $portail->theme_couleur);
        if (in_array($theme, ['emerald', 'cobalt', 'amber', 'burgundy'], true)) {
            $portail->theme_couleur = $theme;
        }
        $portail->save();

        return response()->json([
            'ok' => true,
            'portail' => $portail,
            'portails' => Portail::where('user_id', $userId)->orderByDesc('is_default')->orderBy('id')->get(),
        ]);
    }

    public function destroy(Request $request, int $id): JsonResponse
    {
        $userId = $request->user()->id;
        $portail = Portail::where('id', $id)->where('user_id', $userId)->firstOrFail();
        if ($portail->is_default) {
            return response()->json(['error' => 'Le portail principal GLAR Portail ne peut pas être supprimé.'], 400);
        }
        $portail->delete();
        return response()->json([
            'ok' => true,
            'portails' => Portail::where('user_id', $userId)->orderByDesc('is_default')->orderBy('id')->get(),
        ]);
    }

    private function ensureDefault(int $userId)
    {
        $list = Portail::where('user_id', $userId)->orderByDesc('is_default')->orderBy('id')->get();
        if ($list->isEmpty()) {
            Portail::create([
                'user_id' => $userId,
                'nom' => 'GLAR Portail',
                'sous_titre' => 'Génie Logiciel et Administration Réseaux',
                'code_badge' => 'L3',
                'theme_couleur' => 'emerald',
                'is_default' => true,
            ]);
            $list = Portail::where('user_id', $userId)->orderByDesc('is_default')->orderBy('id')->get();
        }
        return $list;
    }
}
