<?php

namespace App\Http\Controllers;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;

class DedicationController extends Controller
{
    private const SECRET_HASH = '$2y$10$sYaIeK0pIwD.DpVt3m0mYO6ccMpCxK8Unp7B7yl2MCljFbAyyFCQq';

    public function status(Request $request): JsonResponse
    {
        return response()->json(
            $request->session()->get('dedication_unlocked') ? $this->payload() : ['ok' => false]
        );
    }

    public function unlock(Request $request): JsonResponse
    {
        $secret = trim((string) $request->input('secret', ''));
        if (!Hash::check($secret, self::SECRET_HASH)) {
            return response()->json(['ok' => false], 403);
        }
        $request->session()->put('dedication_unlocked', true);
        return response()->json($this->payload());
    }

    public function lock(Request $request): JsonResponse
    {
        $request->session()->forget('dedication_unlocked');
        return response()->json(['ok' => false]);
    }

    public function photo(Request $request)
    {
        abort_unless($request->session()->get('dedication_unlocked'), 403);
        $path = public_path('assets/aistudio/AW_fd67255d.png');
        abort_unless(is_file($path), 404);
        return response()->file($path);
    }

    private function payload(): array
    {
        return [
            'ok' => true,
            'intro' => 'Plateforme dédiée avec toute mon affection à',
            'nom' => 'Skinny Awa',
            'photo' => '/api/dedication/photo',
        ];
    }
}
