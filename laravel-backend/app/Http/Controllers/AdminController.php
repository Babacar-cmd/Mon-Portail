<?php

namespace App\Http\Controllers;

use App\Models\Document;
use App\Models\Note;
use App\Models\Semestre;
use App\Models\Soutenance;
use App\Models\SoutenancePlan;
use App\Models\SoutenanceQuestion;
use App\Models\SoutenanceTache;
use App\Models\Ue;
use App\Models\User;
use App\Models\Video;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;

class AdminController extends Controller
{
    public function overview(): JsonResponse
    {
        $prog = new ProgrammeController();
        $users = User::orderByDesc('role')->orderBy('id')->get()->map(function ($u) use ($prog) {
            $tree = $prog->buildTree($u->id);
            return [
                'id' => $u->id,
                'username' => $u->username,
                'role' => $u->role,
                'is_active' => (bool) $u->is_active,
                'created_at' => $u->created_at,
                'last_login_at' => $u->last_login_at,
                'stats' => [
                    'semestres' => $tree['totals']['semestres'],
                    'ues' => $tree['totals']['ues'],
                    'matieres' => $tree['totals']['matieres'],
                    'tally' => $tree['global'],
                    'documents' => Document::whereHas('matiere.ue', fn($q) => $q->where('user_id', $u->id))->count(),
                    'notes' => Note::whereHas('matiere.ue', fn($q) => $q->where('user_id', $u->id))->count(),
                    'videos' => Video::where('user_id', $u->id)->count(),
                ],
            ];
        });

        return response()->json(['users' => $users]);
    }

    public function inspect(int $id): JsonResponse
    {
        $user = User::findOrFail($id);
        $prog = new ProgrammeController();
        return response()->json([
            'user' => $user,
            'programme' => $prog->buildTree($id),
            'documents' => Document::whereHas('matiere.ue', fn($q) => $q->where('user_id', $id))->get(),
            'notes' => Note::whereHas('matiere.ue', fn($q) => $q->where('user_id', $id))->get(),
            'videos' => Video::where('user_id', $id)->get(),
            'soutenance' => [
                'infos' => Soutenance::find($id),
                'taches' => SoutenanceTache::where('user_id', $id)->get(),
                'plan' => SoutenancePlan::where('user_id', $id)->get(),
                'questions' => SoutenanceQuestion::where('user_id', $id)->get(),
            ],
        ]);
    }

    public function manage(Request $request, int $id): JsonResponse
    {
        $target = User::findOrFail($id);
        $action = (string) $request->input('action');

        if ($action === 'toggle_active' && $target->id !== $request->user()->id) {
            $target->is_active = !$target->is_active;
            $target->save();
        } elseif ($action === 'set_role' && $target->id !== $request->user()->id) {
            $target->role = $request->input('role') === 'admin' ? 'admin' : 'user';
            $target->save();
        } elseif ($action === 'set_password') {
            $target->password = Hash::make((string) $request->input('newPassword'));
            $target->tokens()->delete();
            $target->save();
        } elseif ($action === 'delete_user' && $target->id !== $request->user()->id) {
            $target->delete();
        }

        return response()->json(['ok' => true]);
    }

    public function deleteContent(Request $request, int $id): JsonResponse
    {
        $kind = (string) $request->input('kind');
        $itemId = (int) $request->input('itemId');
        match ($kind) {
            'semestre' => Semestre::where('id', $itemId)->where('user_id', $id)->delete(),
            'ue' => Ue::where('id', $itemId)->where('user_id', $id)->delete(),
            'video' => Video::where('id', $itemId)->where('user_id', $id)->delete(),
            'document' => Document::where('id', $itemId)->whereHas('matiere.ue', fn($q) => $q->where('user_id', $id))->delete(),
            'note' => Note::where('id', $itemId)->whereHas('matiere.ue', fn($q) => $q->where('user_id', $id))->delete(),
            default => null,
        };
        return response()->json(['ok' => true]);
    }
}
