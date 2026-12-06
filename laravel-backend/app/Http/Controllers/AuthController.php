<?php

namespace App\Http\Controllers;

use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;

class AuthController extends Controller
{
    public function health(): JsonResponse
    {
        return response()->json(['ok' => true, 'driver' => config('database.default'), 'app' => 'GLAR Portal']);
    }

    public function bootstrap(Request $request): JsonResponse
    {
        $installed = User::where('role', 'admin')->exists();
        $user = $request->user();
        return response()->json([
            'installed' => $installed,
            'user' => $user ? $this->sanitizeUser($user) : null,
        ]);
    }

    public function installAdmin(Request $request): JsonResponse
    {
        if (User::where('role', 'admin')->exists()) {
            return response()->json(['error' => 'La plateforme est déjà installée.'], 409);
        }

        $data = $request->validate([
            'username' => ['required', 'string', 'min:3', 'max:30', 'unique:users,username'],
            'password' => ['required', 'string', 'min:8', 'max:72', 'regex:/[A-Za-z]/', 'regex:/\d/', 'same:passwordConfirm'],
        ]);

        $code = $this->generateRecoveryCode();
        $user = User::create([
            'username' => trim($data['username']),
            'password' => Hash::make($data['password']),
            'recovery_hash' => Hash::make($this->normalizeCode($code)),
            'role' => 'admin',
            'is_active' => true,
            'last_login_at' => now(),
        ]);

        $token = $user->createToken('glar-pwa')->plainTextToken;
        return response()->json([
            'ok' => true,
            'user' => $this->sanitizeUser($user),
            'token' => $token,
            'recoveryCode' => $code,
        ]);
    }

    public function login(Request $request): JsonResponse
    {
        $username = trim((string) $request->input('username', ''));
        $password = trim((string) $request->input('password', ''));

        $user = User::where('username', $username)->first();
        if (!$user || !Hash::check($password, $user->password)) {
            return response()->json(['error' => 'Identifiants ou mot de passe incorrects.'], 401);
        }
        if (!$user->is_active) {
            return response()->json(['error' => "Ce compte a été suspendu par l'administrateur."], 403);
        }

        $user->last_login_at = now();
        $user->save();
        $token = $user->createToken('glar-pwa')->plainTextToken;

        return response()->json([
            'ok' => true,
            'user' => $this->sanitizeUser($user),
            'token' => $token,
        ]);
    }

    public function register(Request $request): JsonResponse
    {
        $data = $request->validate([
            'username' => ['required', 'string', 'min:3', 'max:30', 'unique:users,username'],
            'password' => ['required', 'string', 'min:8', 'max:72', 'regex:/[A-Za-z]/', 'regex:/\d/', 'same:passwordConfirm'],
        ]);

        $code = $this->generateRecoveryCode();
        User::create([
            'username' => trim($data['username']),
            'password' => Hash::make($data['password']),
            'recovery_hash' => Hash::make($this->normalizeCode($code)),
            'role' => 'user',
            'is_active' => true,
        ]);

        return response()->json([
            'ok' => true,
            'recoveryCode' => $code,
            'message' => 'Compte créé avec succès ! Vous pouvez maintenant vous connecter.',
        ]);
    }

    public function resetPassword(Request $request): JsonResponse
    {
        $username = trim((string) $request->input('username', ''));
        $code = (string) $request->input('code', '');
        $password = trim((string) $request->input('password', ''));
        $confirm = trim((string) $request->input('passwordConfirm', ''));

        if ($password !== $confirm || strlen($password) < 8 || !preg_match('/[A-Za-z]/', $password) || !preg_match('/\d/', $password)) {
            return response()->json(['error' => 'Mot de passe invalide (8 caractères min, lettre + chiffre).'], 400);
        }

        $user = User::where('username', $username)->first();
        if (!$user || !$user->recovery_hash || !Hash::check($this->normalizeCode($code), $user->recovery_hash)) {
            return response()->json(['error' => "Nom d'utilisateur ou code de récupération incorrect."], 403);
        }

        $newCode = $this->generateRecoveryCode();
        $user->password = Hash::make($password);
        $user->recovery_hash = Hash::make($this->normalizeCode($newCode));
        $user->tokens()->delete();
        $user->save();

        return response()->json([
            'ok' => true,
            'recoveryCode' => $newCode,
            'message' => 'Mot de passe modifié. Vous pouvez maintenant vous connecter.',
        ]);
    }

    public function logout(Request $request): JsonResponse
    {
        $request->user()?->currentAccessToken()?->delete();
        return response()->json(['ok' => true]);
    }

    public function changePassword(Request $request): JsonResponse
    {
        $user = $request->user();
        $current = trim((string) $request->input('currentPassword', ''));
        $next = trim((string) $request->input('newPassword', ''));
        $confirm = trim((string) $request->input('newPasswordConfirm', ''));

        if (!Hash::check($current, $user->password)) {
            return response()->json(['error' => 'Le mot de passe actuel est incorrect.'], 403);
        }
        if ($next !== $confirm || strlen($next) < 8 || !preg_match('/[A-Za-z]/', $next) || !preg_match('/\d/', $next)) {
            return response()->json(['error' => 'Le nouveau mot de passe ne respecte pas les règles.'], 400);
        }

        $user->password = Hash::make($next);
        $user->tokens()->delete();
        $user->save();

        return response()->json([
            'ok' => true,
            'token' => $user->createToken('glar-pwa')->plainTextToken,
            'message' => 'Votre mot de passe a été modifié.',
        ]);
    }

    public function regenerateRecoveryCode(Request $request): JsonResponse
    {
        $user = $request->user();
        $current = trim((string) $request->input('currentPassword', ''));
        if (!Hash::check($current, $user->password)) {
            return response()->json(['error' => 'Le mot de passe actuel est incorrect.'], 403);
        }

        $code = $this->generateRecoveryCode();
        $user->recovery_hash = Hash::make($this->normalizeCode($code));
        $user->save();

        return response()->json(['ok' => true, 'recoveryCode' => $code]);
    }

    private function sanitizeUser(User $u): array
    {
        return [
            'id' => $u->id,
            'username' => $u->username,
            'role' => $u->role,
            'is_active' => (bool) $u->is_active,
            'has_recovery_code' => !empty($u->recovery_hash),
            'created_at' => $u->created_at,
            'last_login_at' => $u->last_login_at,
        ];
    }

    private function generateRecoveryCode(): string
    {
        $alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
        $groups = [];
        for ($g = 0; $g < 4; $g++) {
            $part = '';
            for ($i = 0; $i < 4; $i++) {
                $part .= $alphabet[random_int(0, strlen($alphabet) - 1)];
            }
            $groups[] = $part;
        }
        return implode('-', $groups);
    }

    private function normalizeCode(string $code): string
    {
        return strtoupper((string) preg_replace('/[^A-Za-z0-9]/', '', $code));
    }
}
