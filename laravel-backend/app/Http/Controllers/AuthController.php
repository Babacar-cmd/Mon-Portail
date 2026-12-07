<?php

namespace App\Http\Controllers;

use App\Models\EmailVerification;
use App\Models\Portail;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Mail;

class AuthController extends Controller
{
    public function health(): JsonResponse
    {
        return response()->json(['ok' => true, 'driver' => config('database.default'), 'app' => 'GLAR Portail']);
    }

    public function bootstrap(Request $request): JsonResponse
    {
        $installed = User::where('role', 'admin')->exists();
        $user = $request->user();
        $portails = $user ? Portail::where('user_id', $user->id)->orderByDesc('is_default')->orderBy('id')->get() : [];
        return response()->json([
            'installed' => $installed,
            'user' => $user ? $this->sanitizeUser($user) : null,
            'portails' => $portails,
        ]);
    }

    public function installAdmin(Request $request): JsonResponse
    {
        if (User::where('role', 'admin')->exists()) {
            return response()->json(['error' => 'La plateforme est déjà installée.'], 409);
        }

        $data = $request->validate([
            'username' => ['required', 'string', 'min:3', 'max:30', 'unique:users,username'],
            'email' => ['nullable', 'email:rfc,dns', 'max:190'],
            'password' => ['required', 'string', 'min:8', 'max:72', 'regex:/[A-Za-z]/', 'regex:/\d/', 'same:passwordConfirm'],
        ]);

        $code = $this->generateRecoveryCode();
        $user = User::create([
            'username' => trim($data['username']),
            'email' => !empty($data['email']) ? strtolower(trim($data['email'])) : null,
            'email_verified' => true,
            'email_verified_at' => now(),
            'password' => Hash::make($data['password']),
            'recovery_hash' => Hash::make($this->normalizeCode($code)),
            'role' => 'admin',
            'is_active' => true,
            'last_login_at' => now(),
        ]);

        $portail = Portail::create([
            'user_id' => $user->id,
            'nom' => 'GLAR Portail',
            'sous_titre' => 'Génie Logiciel et Administration Réseaux',
            'code_badge' => 'L3',
            'theme_couleur' => 'emerald',
            'is_default' => true,
        ]);

        $token = $user->createToken('glar-pwa')->plainTextToken;
        return response()->json([
            'ok' => true,
            'user' => $this->sanitizeUser($user),
            'portails' => [$portail],
            'token' => $token,
            'recoveryCode' => $code,
        ]);
    }

    public function login(Request $request): JsonResponse
    {
        $identifier = trim((string) $request->input('username', ''));
        $password = trim((string) $request->input('password', ''));

        $user = User::where('username', $identifier)
            ->orWhere('email', strtolower($identifier))
            ->first();
        if (!$user || !Hash::check($password, $user->password)) {
            return response()->json(['error' => 'Identifiants ou mot de passe incorrects.'], 401);
        }
        if (!$user->is_active) {
            return response()->json(['error' => "Ce compte a été suspendu par l'administrateur."], 403);
        }
        if (!$user->email_verified) {
            return response()->json([
                'error' => 'Votre adresse e-mail n’est pas encore vérifiée.',
                'requiresVerification' => true,
                'email' => $user->email,
            ], 403);
        }

        $user->last_login_at = now();
        $user->save();
        $token = $user->createToken('glar-pwa')->plainTextToken;
        $portails = Portail::where('user_id', $user->id)->orderByDesc('is_default')->orderBy('id')->get();

        return response()->json([
            'ok' => true,
            'user' => $this->sanitizeUser($user),
            'portails' => $portails,
            'token' => $token,
        ]);
    }

    public function register(Request $request): JsonResponse
    {
        $data = $request->validate([
            'username' => ['required', 'string', 'min:3', 'max:30', 'unique:users,username'],
            'email' => ['required', 'email:rfc,dns', 'max:190', 'unique:users,email'],
            'password' => ['required', 'string', 'min:8', 'max:72', 'regex:/[A-Za-z]/', 'regex:/\d/', 'same:passwordConfirm'],
        ]);

        $email = strtolower(trim($data['email']));
        $user = User::create([
            'username' => trim($data['username']),
            'email' => $email,
            'email_verified' => false,
            'password' => Hash::make($data['password']),
            'role' => 'user',
            'is_active' => true,
            'seed_starter_pending' => $request->boolean('seedStarter'),
        ]);

        $otp = (string) random_int(100000, 999999);
        EmailVerification::create([
            'user_id' => $user->id,
            'email' => $email,
            'code_hash' => Hash::make($otp),
            'attempts' => 0,
            'expires_at' => (int) (now()->addMinutes(15)->getTimestampMs()),
        ]);

        if (config('mail.mailers.smtp.host')) {
            Mail::raw("Votre code de vérification GLAR Portail : {$otp}", function ($m) use ($email) {
                $m->to($email)->subject('Code de vérification GLAR Portail');
            });
        }

        return response()->json([
            'ok' => true,
            'requiresVerification' => true,
            'email' => $email,
            'emailDelivery' => config('mail.mailers.smtp.host') ? 'smtp' : 'preview',
            'message' => 'Code de vérification généré pour valider votre adresse e-mail.',
        ]);
    }

    public function verifyEmail(Request $request): JsonResponse
    {
        $email = strtolower(trim((string) $request->input('email', '')));
        $code = preg_replace('/\D/', '', (string) $request->input('code', ''));
        $user = User::where('email', $email)->first();

        if (!$user) {
            return response()->json(['error' => 'Compte introuvable.'], 404);
        }
        $verif = EmailVerification::where('user_id', $user->id)->where('email', $email)->latest('id')->first();
        if (!$verif || now()->getTimestampMs() > $verif->expires_at || $verif->attempts >= 5) {
            return response()->json(['error' => 'Code expiré ou invalide.'], 400);
        }
        if (!Hash::check($code, $verif->code_hash)) {
            $verif->increment('attempts');
            return response()->json(['error' => 'Code de vérification incorrect.'], 403);
        }

        $recovery = $this->generateRecoveryCode();
        $user->email_verified = true;
        $user->email_verified_at = now();
        $user->recovery_hash = Hash::make($this->normalizeCode($recovery));
        $user->last_login_at = now();
        $user->save();
        EmailVerification::where('user_id', $user->id)->delete();

        $portail = Portail::create([
            'user_id' => $user->id,
            'nom' => 'GLAR Portail',
            'sous_titre' => 'Génie Logiciel et Administration Réseaux',
            'code_badge' => 'L3',
            'theme_couleur' => 'emerald',
            'is_default' => true,
        ]);

        $token = $user->createToken('glar-pwa')->plainTextToken;
        return response()->json([
            'ok' => true,
            'user' => $this->sanitizeUser($user),
            'portails' => [$portail],
            'token' => $token,
            'recoveryCode' => $recovery,
            'message' => 'Adresse e-mail vérifiée ! Votre compte est activé.',
        ]);
    }

    public function resendVerificationCode(Request $request): JsonResponse
    {
        $email = strtolower(trim((string) $request->input('email', '')));
        $user = User::where('email', $email)->where('email_verified', false)->first();
        if (!$user) {
            return response()->json(['error' => 'Aucun compte en attente pour cet e-mail.'], 404);
        }
        EmailVerification::where('user_id', $user->id)->delete();
        $otp = (string) random_int(100000, 999999);
        EmailVerification::create([
            'user_id' => $user->id,
            'email' => $email,
            'code_hash' => Hash::make($otp),
            'attempts' => 0,
            'expires_at' => (int) (now()->addMinutes(15)->getTimestampMs()),
        ]);
        return response()->json(['ok' => true, 'email' => $email, 'message' => 'Nouveau code généré.']);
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

        $user = User::where('username', $username)->orWhere('email', strtolower($username))->first();
        if (!$user || !$user->recovery_hash || !Hash::check($this->normalizeCode($code), $user->recovery_hash)) {
            return response()->json(['error' => "Identifiant ou code de récupération incorrect."], 403);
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
            'email' => $u->email,
            'email_verified' => (bool) $u->email_verified,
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
