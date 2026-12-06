<?php

namespace App\Http\Controllers;

use App\Models\Matiere;
use App\Models\Semestre;
use App\Models\Ue;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ProgrammeController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        return response()->json($this->buildTree($request->user()->id));
    }

    public function addSemestre(Request $request): JsonResponse
    {
        $nom = mb_substr(trim((string) $request->input('nom_semestre', '')), 0, 120);
        if ($nom === '') {
            return response()->json(['error' => 'Le nom du semestre est requis.'], 400);
        }
        Semestre::create(['nom_semestre' => $nom, 'user_id' => $request->user()->id]);
        return response()->json(['ok' => true] + $this->buildTree($request->user()->id));
    }

    public function addUe(Request $request): JsonResponse
    {
        $nom = mb_substr(trim((string) $request->input('nom_ue', '')), 0, 120);
        $semId = (int) $request->input('semestre_id', 0);
        $sem = Semestre::where('id', $semId)->where('user_id', $request->user()->id)->first();
        if ($nom === '' || !$sem) {
            return response()->json(['error' => "Le semestre et le nom de l'UE sont requis."], 400);
        }
        Ue::create(['nom_ue' => $nom, 'user_id' => $request->user()->id, 'semestre_id' => $sem->id]);
        return response()->json(['ok' => true] + $this->buildTree($request->user()->id));
    }

    public function addMatiere(Request $request): JsonResponse
    {
        $nom = mb_substr(trim((string) $request->input('nom_matiere', '')), 0, 120);
        $ueId = (int) $request->input('ue_id', 0);
        $ue = Ue::where('id', $ueId)->where('user_id', $request->user()->id)->first();
        if ($nom === '' || !$ue) {
            return response()->json(['error' => "L'UE et le nom de la matière sont requis."], 400);
        }
        Matiere::create(['nom_matiere' => $nom, 'ue_id' => $ue->id, 'statut' => 'A revoir']);
        return response()->json(['ok' => true] + $this->buildTree($request->user()->id));
    }

    public function rename(Request $request): JsonResponse
    {
        $type = (string) $request->input('type', '');
        $id = (int) $request->input('id', 0);
        $nom = mb_substr(trim((string) $request->input('nom', '')), 0, 120);
        $userId = $request->user()->id;

        if ($nom === '' || $id <= 0) {
            return response()->json(['error' => 'Nom invalide.'], 400);
        }

        match ($type) {
            'semestre' => Semestre::where('id', $id)->where('user_id', $userId)->update(['nom_semestre' => $nom]),
            'ue' => Ue::where('id', $id)->where('user_id', $userId)->update(['nom_ue' => $nom]),
            'matiere' => Matiere::where('id', $id)->whereHas('ue', fn($q) => $q->where('user_id', $userId))->update(['nom_matiere' => $nom]),
            default => null,
        };

        return response()->json(['ok' => true] + $this->buildTree($userId));
    }

    public function updateMatiereStatut(Request $request, int $id): JsonResponse
    {
        $statut = (string) $request->input('statut', '');
        if (!in_array($statut, ['A revoir', 'En cours', 'Revisée'], true)) {
            return response()->json(['error' => 'Statut invalide.'], 400);
        }
        Matiere::where('id', $id)->whereHas('ue', fn($q) => $q->where('user_id', $request->user()->id))->update(['statut' => $statut]);
        return response()->json(['ok' => true] + $this->buildTree($request->user()->id));
    }

    public function deleteSemestre(Request $request, int $id): JsonResponse
    {
        Semestre::where('id', $id)->where('user_id', $request->user()->id)->delete();
        return response()->json(['ok' => true] + $this->buildTree($request->user()->id));
    }

    public function deleteUe(Request $request, int $id): JsonResponse
    {
        Ue::where('id', $id)->where('user_id', $request->user()->id)->delete();
        return response()->json(['ok' => true] + $this->buildTree($request->user()->id));
    }

    public function deleteMatiere(Request $request, int $id): JsonResponse
    {
        Matiere::where('id', $id)->whereHas('ue', fn($q) => $q->where('user_id', $request->user()->id))->delete();
        return response()->json(['ok' => true] + $this->buildTree($request->user()->id));
    }

    public function buildTree(int $userId): array
    {
        $semestres = Semestre::where('user_id', $userId)->with(['ues.matieres'])->orderBy('id')->get();
        $global = ['v' => 0, 'e' => 0, 'a' => 0];
        $ueCount = 0;
        $matCount = 0;

        $mapped = $semestres->map(function ($sem) use (&$global, &$ueCount, &$matCount) {
            $semTally = ['v' => 0, 'e' => 0, 'a' => 0];
            $ues = $sem->ues->sortByDesc('id')->values()->map(function ($ue) use (&$semTally, &$global, &$ueCount, &$matCount) {
                $ueCount++;
                $ueTally = ['v' => 0, 'e' => 0, 'a' => 0];
                $mats = $ue->matieres->sortByDesc('id')->values()->map(function ($m) use (&$ueTally, &$semTally, &$global, &$matCount) {
                    $matCount++;
                    $k = $m->statut === 'Revisée' ? 'v' : ($m->statut === 'En cours' ? 'e' : 'a');
                    $ueTally[$k]++;
                    $semTally[$k]++;
                    $global[$k]++;
                    return $m;
                });
                return ['id' => $ue->id, 'nom_ue' => $ue->nom_ue, 'semestre_id' => $ue->semestre_id, 'tally' => $ueTally, 'matieres' => $mats];
            });
            return ['id' => $sem->id, 'nom_semestre' => $sem->nom_semestre, 'tally' => $semTally, 'ues' => $ues];
        });

        return [
            'semestres' => $mapped,
            'global' => $global,
            'totals' => ['semestres' => $semestres->count(), 'ues' => $ueCount, 'matieres' => $matCount],
        ];
    }
}
