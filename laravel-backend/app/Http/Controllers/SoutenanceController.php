<?php

namespace App\Http\Controllers;

use App\Models\Soutenance;
use App\Models\SoutenancePlan;
use App\Models\SoutenanceQuestion;
use App\Models\SoutenanceTache;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class SoutenanceController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        return response()->json($this->payload($request->user()->id));
    }

    public function saveInfos(Request $request): JsonResponse
    {
        $userId = $request->user()->id;
        Soutenance::updateOrCreate(
            ['user_id' => $userId],
            $request->only(['titre', 'date_soutenance', 'lieu', 'jury', 'duree_min'])
        );
        return response()->json(['ok' => true, 'message' => 'Informations enregistrées.'] + $this->payload($userId));
    }

    public function addPlan(Request $request): JsonResponse
    {
        $userId = $request->user()->id;
        SoutenancePlan::create([
            'user_id' => $userId,
            'titre' => mb_substr(trim((string) $request->input('titre')), 0, 150),
            'minutes' => max(1, min(180, (int) $request->input('minutes', 1))),
        ]);
        return response()->json(['ok' => true] + $this->payload($userId));
    }

    public function seedPlan(Request $request): JsonResponse
    {
        $userId = $request->user()->id;
        if (SoutenancePlan::where('user_id', $userId)->count() === 0) {
            foreach ([['Introduction et contexte', 2], ['Problématique et objectifs', 2], ['Solution et réalisation', 5], ['Démonstration', 3], ['Bilan et perspectives', 2], ['Conclusion', 1]] as [$t, $m]) {
                SoutenancePlan::create(['user_id' => $userId, 'titre' => $t, 'minutes' => $m]);
            }
        }
        return response()->json(['ok' => true] + $this->payload($userId));
    }

    public function deletePlan(Request $request, int $id): JsonResponse
    {
        SoutenancePlan::where('id', $id)->where('user_id', $request->user()->id)->delete();
        return response()->json(['ok' => true] + $this->payload($request->user()->id));
    }

    public function addQuestion(Request $request): JsonResponse
    {
        $userId = $request->user()->id;
        SoutenanceQuestion::create([
            'user_id' => $userId,
            'question' => mb_substr(trim((string) $request->input('question')), 0, 300),
            'reponse' => (string) $request->input('reponse', ''),
        ]);
        return response()->json(['ok' => true] + $this->payload($userId));
    }

    public function editQuestion(Request $request, int $id): JsonResponse
    {
        $userId = $request->user()->id;
        SoutenanceQuestion::where('id', $id)->where('user_id', $userId)->update([
            'question' => mb_substr(trim((string) $request->input('question')), 0, 300),
            'reponse' => (string) $request->input('reponse', ''),
        ]);
        return response()->json(['ok' => true] + $this->payload($userId));
    }

    public function deleteQuestion(Request $request, int $id): JsonResponse
    {
        SoutenanceQuestion::where('id', $id)->where('user_id', $request->user()->id)->delete();
        return response()->json(['ok' => true] + $this->payload($request->user()->id));
    }

    public function addTache(Request $request): JsonResponse
    {
        $userId = $request->user()->id;
        SoutenanceTache::create(['user_id' => $userId, 'texte' => mb_substr(trim((string) $request->input('texte')), 0, 200), 'fait' => 0]);
        return response()->json(['ok' => true] + $this->payload($userId));
    }

    public function toggleTache(Request $request, int $id): JsonResponse
    {
        $userId = $request->user()->id;
        SoutenanceTache::where('id', $id)->where('user_id', $userId)->update(['fait' => $request->boolean('fait') ? 1 : 0]);
        return response()->json(['ok' => true] + $this->payload($userId));
    }

    public function seedTaches(Request $request): JsonResponse
    {
        $userId = $request->user()->id;
        if (SoutenanceTache::where('user_id', $userId)->count() === 0) {
            foreach (['Terminer la rédaction du mémoire', 'Relire le mémoire et corriger les fautes', "Faire relire le mémoire par l'encadrant", 'Imprimer et relier les exemplaires du jury', 'Préparer le diaporama', 'Prévoir une démonstration, et une version de secours sans connexion', "Répéter l'exposé à voix haute, chronomètre en main", 'Préparer les réponses aux questions du jury', 'Copier le diaporama sur une clé USB et en ligne', 'Préparer la tenue et les pièces à apporter', "Repérer la salle et prévoir d'arriver en avance"] as $t) {
                SoutenanceTache::create(['user_id' => $userId, 'texte' => $t, 'fait' => 0]);
            }
        }
        return response()->json(['ok' => true] + $this->payload($userId));
    }

    public function deleteTache(Request $request, int $id): JsonResponse
    {
        SoutenanceTache::where('id', $id)->where('user_id', $request->user()->id)->delete();
        return response()->json(['ok' => true] + $this->payload($request->user()->id));
    }

    private function payload(int $userId): array
    {
        return [
            'infos' => Soutenance::find($userId) ?? ['user_id' => $userId, 'titre' => '', 'date_soutenance' => null, 'lieu' => '', 'jury' => '', 'duree_min' => null],
            'taches' => SoutenanceTache::where('user_id', $userId)->orderBy('id')->get(),
            'plan' => SoutenancePlan::where('user_id', $userId)->orderBy('id')->get(),
            'questions' => SoutenanceQuestion::where('user_id', $userId)->orderBy('id')->get(),
        ];
    }
}
