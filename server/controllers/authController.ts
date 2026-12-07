import type { Request, Response } from 'express';
import {
  checkEmailDomainMx,
  createRecoveryCodeForUser,
  DbEmailVerification,
  DbUser,
  ensureDb,
  ensureDefaultPortailForUser,
  execute,
  generateSixDigitOtp,
  getSessionSecret,
  hashPassword,
  isPlatformInstalled,
  listPortailsForUser,
  normalizeEmail,
  normalizeRecoveryCode,
  passwordVersion,
  queryOne,
  seedGlarStarterForUser,
  signSessionToken,
  validateEmailFormat,
  validatePasswordRule,
  verifyPassword,
} from '../models/databaseModel.ts';
import {
  checkRateLimit,
  clientIp,
  requireAuth,
  resolveSessionUser,
  SESSION_COOKIE_NAME,
  setAppCookie,
} from '../middleware/authMiddleware.ts';
import { sendVerificationCodeEmail } from '../services/mailService.ts';

function sanitizeUser(u: DbUser) {
  return {
    id: Number(u.id),
    username: u.username,
    email: u.email || null,
    email_verified: Number(u.email_verified) === 1,
    role: u.role,
    is_active: Number(u.is_active) === 1,
    has_recovery_code: Boolean(u.recovery_hash),
    created_at: u.created_at,
    last_login_at: u.last_login_at,
  };
}

function sanitizePortailList(list: Awaited<ReturnType<typeof listPortailsForUser>>) {
  return list.map((p) => ({
    id: Number(p.id),
    user_id: Number(p.user_id),
    nom: p.nom,
    sous_titre: p.sous_titre || '',
    code_badge: p.code_badge || 'L3',
    theme_couleur: p.theme_couleur || 'emerald',
    is_default: Number(p.is_default) === 1,
    created_at: p.created_at,
  }));
}

async function issueSession(req: Request, res: Response, user: DbUser): Promise<string> {
  const secret = await getSessionSecret();
  const now = Date.now();
  const token = signSessionToken(
    {
      uid: Number(user.id),
      t0: now,
      exp: now + 7 * 24 * 60 * 60 * 1000,
      pwv: passwordVersion(user.password),
    },
    secret
  );
  setAppCookie(req, res, SESSION_COOKIE_NAME, token, 7 * 24 * 60 * 60);
  return token;
}

export async function health(_req: Request, res: Response): Promise<void> {
  const { driver } = await ensureDb();
  res.json({ ok: true, driver, app: 'GLAR Portail' });
}

export async function bootstrap(req: Request, res: Response): Promise<void> {
  await ensureDb();
  const installed = await isPlatformInstalled();
  const user = await resolveSessionUser(req);
  const portails = user ? sanitizePortailList(await listPortailsForUser(Number(user.id))) : [];
  res.json({
    installed,
    user: user ? sanitizeUser(user) : null,
    portails,
  });
}

export async function installAdmin(req: Request, res: Response): Promise<void> {
  await ensureDb();
  const already = await isPlatformInstalled();
  if (already) {
    res.status(409).json({ error: 'La plateforme est déjà installée avec un compte administrateur.' });
    return;
  }

  const username = String(req.body?.username || '').trim();
  const rawEmail = String(req.body?.email || '').trim();
  const email = rawEmail ? normalizeEmail(rawEmail) : null;
  const password = String(req.body?.password || '').trim();
  const passwordConfirm = String(req.body?.passwordConfirm || '').trim();
  const seedStarter = req.body?.seedStarter !== false;

  if (!username || !password) {
    res.status(400).json({ error: 'Veuillez remplir tous les champs.' });
    return;
  }
  if (username.length < 3 || username.length > 30) {
    res.status(400).json({ error: "Le nom d'utilisateur doit contenir entre 3 et 30 caractères." });
    return;
  }
  if (email) {
    const emailErr = validateEmailFormat(email);
    if (emailErr) {
      res.status(400).json({ error: emailErr });
      return;
    }
  }
  if (password !== passwordConfirm) {
    res.status(400).json({ error: 'Les deux mots de passe ne correspondent pas.' });
    return;
  }
  const pwdErr = validatePasswordRule(password);
  if (pwdErr) {
    res.status(400).json({ error: pwdErr });
    return;
  }

  const existing = await queryOne<DbUser>('SELECT id FROM users WHERE LOWER(username) = LOWER(?)', [username]);
  if (existing) {
    res.status(409).json({ error: "Ce nom d'utilisateur est déjà utilisé." });
    return;
  }

  const nowIso = new Date().toISOString();
  const ins = await execute(
    'INSERT INTO users (username, email, email_verified, email_verified_at, password, role, is_active, last_login_at) VALUES (?, ?, 1, ?, ?, ?, 1, ?)',
    [username, email, nowIso, hashPassword(password), 'admin', nowIso]
  );
  const recoveryCode = await createRecoveryCodeForUser(ins.lastInsertId);
  const defaultPortail = await ensureDefaultPortailForUser(ins.lastInsertId);
  if (seedStarter) {
    await seedGlarStarterForUser(ins.lastInsertId, defaultPortail.id);
  }

  const created = await queryOne<DbUser>('SELECT * FROM users WHERE id = ?', [ins.lastInsertId]);
  if (!created) {
    res.status(500).json({ error: 'Erreur lors de la création du compte administrateur.' });
    return;
  }
  const token = await issueSession(req, res, created);
  const portails = sanitizePortailList(await listPortailsForUser(Number(created.id)));
  res.json({
    ok: true,
    user: sanitizeUser(created),
    portails,
    token,
    recoveryCode,
  });
}

export async function login(req: Request, res: Response): Promise<void> {
  await ensureDb();
  const ip = clientIp(req);
  if (!checkRateLimit(`login:${ip}`, 20, 5 * 60 * 1000)) {
    res.status(429).json({ error: 'Trop de tentatives. Réessayez dans quelques minutes.' });
    return;
  }

  const identifier = String(req.body?.username || '').trim();
  const password = String(req.body?.password || '').trim();

  if (!identifier || !password) {
    res.status(400).json({ error: 'Veuillez remplir tous les champs.' });
    return;
  }

  const user = await queryOne<DbUser>(
    'SELECT * FROM users WHERE LOWER(username) = LOWER(?) OR (email IS NOT NULL AND LOWER(email) = LOWER(?))',
    [identifier, identifier]
  );
  if (!user || !verifyPassword(password, user.password)) {
    res.status(401).json({ error: 'Identifiants ou mot de passe incorrects.' });
    return;
  }
  if (Number(user.is_active) !== 1) {
    res.status(403).json({ error: "Ce compte a été suspendu par l'administrateur." });
    return;
  }
  if (Number(user.email_verified) !== 1) {
    res.status(403).json({
      error: 'Votre adresse e-mail n’est pas encore vérifiée. Saisissez le code de vérification.',
      requiresVerification: true,
      email: user.email,
    });
    return;
  }

  const nowIso = new Date().toISOString();
  await execute('UPDATE users SET last_login_at = ? WHERE id = ?', [nowIso, user.id]);
  const updated = (await queryOne<DbUser>('SELECT * FROM users WHERE id = ?', [user.id])) || user;
  const portails = sanitizePortailList(await listPortailsForUser(Number(updated.id)));
  const token = await issueSession(req, res, updated);

  res.json({
    ok: true,
    user: sanitizeUser(updated),
    portails,
    token,
  });
}

export async function register(req: Request, res: Response): Promise<void> {
  await ensureDb();
  const ip = clientIp(req);
  if (!checkRateLimit(`register:${ip}`, 12, 10 * 60 * 1000)) {
    res.status(429).json({ error: 'Trop de créations de compte récentes. Patientez un moment.' });
    return;
  }

  const username = String(req.body?.username || '').trim();
  const email = normalizeEmail(String(req.body?.email || ''));
  const password = String(req.body?.password || '').trim();
  const passwordConfirm = String(req.body?.passwordConfirm || '').trim();
  const seedStarter = req.body?.seedStarter === true;

  if (!username || !email || !password) {
    res.status(400).json({ error: 'Veuillez remplir tous les champs (identifiant, e-mail et mot de passe).' });
    return;
  }
  if (username.length < 3 || username.length > 30) {
    res.status(400).json({ error: "Le nom d'utilisateur doit contenir entre 3 et 30 caractères." });
    return;
  }
  const emailErr = validateEmailFormat(email);
  if (emailErr) {
    res.status(400).json({ error: emailErr });
    return;
  }
  const mxCheck = await checkEmailDomainMx(email);
  if (!mxCheck.valid) {
    res.status(400).json({ error: mxCheck.reason || "Cette adresse e-mail n'est pas valide." });
    return;
  }
  if (password !== passwordConfirm) {
    res.status(400).json({ error: 'Les deux mots de passe ne correspondent pas.' });
    return;
  }
  const pwdErr = validatePasswordRule(password);
  if (pwdErr) {
    res.status(400).json({ error: pwdErr });
    return;
  }

  // Clean up expired unverified registrations older than 30 minutes
  const staleCutoff = new Date(Date.now() - 30 * 60 * 1000).toISOString();
  await execute('DELETE FROM users WHERE email_verified = 0 AND role = ? AND created_at < ?', ['user', staleCutoff]);

  const byUsername = await queryOne<DbUser>('SELECT * FROM users WHERE LOWER(username) = LOWER(?)', [username]);
  const byEmail = await queryOne<DbUser>('SELECT * FROM users WHERE email IS NOT NULL AND LOWER(email) = LOWER(?)', [
    email,
  ]);

  let targetUserId = 0;

  if (byUsername && Number(byUsername.email_verified) === 1) {
    res.status(409).json({ error: "Ce nom d'utilisateur est déjà utilisé." });
    return;
  }
  if (byEmail && Number(byEmail.email_verified) === 1) {
    res.status(409).json({ error: 'Cette adresse e-mail est déjà associée à un compte vérifié.' });
    return;
  }

  // If the same unverified registration is retried cleanly, refresh it
  if (byUsername && byEmail && Number(byUsername.id) === Number(byEmail.id)) {
    targetUserId = Number(byUsername.id);
    await execute('UPDATE users SET password = ?, seed_starter_pending = ? WHERE id = ?', [
      hashPassword(password),
      seedStarter ? 1 : 0,
      targetUserId,
    ]);
  } else if (byUsername) {
    res.status(409).json({ error: "Ce nom d'utilisateur est en cours d'inscription." });
    return;
  } else if (byEmail) {
    res.status(409).json({ error: "Cette adresse e-mail est déjà en attente de vérification." });
    return;
  } else {
    const ins = await execute(
      'INSERT INTO users (username, email, email_verified, password, role, is_active, seed_starter_pending) VALUES (?, ?, 0, ?, ?, 1, ?)',
      [username, email, hashPassword(password), 'user', seedStarter ? 1 : 0]
    );
    targetUserId = ins.lastInsertId;
  }

  await execute('DELETE FROM email_verifications WHERE user_id = ?', [targetUserId]);
  const otp = generateSixDigitOtp();
  const expiresAt = Date.now() + 15 * 60 * 1000;
  await execute(
    'INSERT INTO email_verifications (user_id, email, code_hash, attempts, expires_at) VALUES (?, ?, ?, 0, ?)',
    [targetUserId, email, hashPassword(otp), expiresAt]
  );

  let mailResult: { delivery: 'smtp' | 'preview'; previewCode?: string };
  try {
    mailResult = await sendVerificationCodeEmail({ to: email, username, code: otp });
  } catch (err) {
    console.error('[Mail] Envoi code échoué :', (err as Error).message);
    res.status(502).json({
      error: "Impossible d'envoyer le code de vérification à cette adresse e-mail. Vérifiez l'adresse saisie.",
    });
    return;
  }

  res.json({
    ok: true,
    requiresVerification: true,
    email,
    emailDelivery: mailResult.delivery,
    ...(mailResult.previewCode ? { previewCode: mailResult.previewCode } : {}),
    message:
      mailResult.delivery === 'smtp'
        ? `Un code de vérification à 6 chiffres vient d'être envoyé à ${email}.`
        : `Code de vérification généré pour ${email}. Saisissez-le pour activer votre compte.`,
  });
}

export async function verifyEmail(req: Request, res: Response): Promise<void> {
  await ensureDb();
  const ip = clientIp(req);
  if (!checkRateLimit(`verify:${ip}`, 20, 10 * 60 * 1000)) {
    res.status(429).json({ error: 'Trop de tentatives. Patientez quelques minutes.' });
    return;
  }

  const email = normalizeEmail(String(req.body?.email || ''));
  const code = String(req.body?.code || '').replace(/\D/g, '');

  if (!email || code.length !== 6) {
    res.status(400).json({ error: 'Veuillez saisir votre adresse e-mail et le code à 6 chiffres.' });
    return;
  }

  const user = await queryOne<DbUser>(
    'SELECT * FROM users WHERE email IS NOT NULL AND LOWER(email) = LOWER(?)',
    [email]
  );
  if (!user) {
    res.status(404).json({ error: 'Aucun compte en attente pour cette adresse e-mail.' });
    return;
  }
  if (Number(user.email_verified) === 1) {
    res.status(400).json({ error: 'Cette adresse e-mail est déjà vérifiée. Vous pouvez vous connecter.' });
    return;
  }

  const verif = await queryOne<DbEmailVerification>(
    'SELECT * FROM email_verifications WHERE user_id = ? AND LOWER(email) = LOWER(?) ORDER BY id DESC LIMIT 1',
    [user.id, email]
  );
  if (!verif) {
    res.status(400).json({ error: 'Aucun code actif trouvé. Demandez un nouveau code.' });
    return;
  }
  if (Date.now() > Number(verif.expires_at)) {
    res.status(400).json({ error: 'Ce code a expiré (validité 15 min). Cliquez sur « Renvoyer le code ».' });
    return;
  }
  if (Number(verif.attempts) >= 5) {
    res.status(429).json({ error: 'Nombre maximal d’essais atteint. Demandez un nouveau code.' });
    return;
  }

  if (!verifyPassword(code, verif.code_hash)) {
    const nextAttempts = Number(verif.attempts) + 1;
    await execute('UPDATE email_verifications SET attempts = ? WHERE id = ?', [nextAttempts, verif.id]);
    const remaining = Math.max(0, 5 - nextAttempts);
    res.status(403).json({
      error:
        remaining > 0
          ? `Code de vérification incorrect. Il vous reste ${remaining} essai${remaining > 1 ? 's' : ''}.`
          : 'Code incorrect. Limite atteinte : veuillez demander un nouveau code.',
    });
    return;
  }

  const nowIso = new Date().toISOString();
  await execute(
    'UPDATE users SET email_verified = 1, email_verified_at = ?, last_login_at = ?, seed_starter_pending = 0 WHERE id = ?',
    [nowIso, nowIso, user.id]
  );
  await execute('DELETE FROM email_verifications WHERE user_id = ?', [user.id]);

  const recoveryCode = await createRecoveryCodeForUser(Number(user.id));
  const defaultPortail = await ensureDefaultPortailForUser(Number(user.id));
  if (Number(user.seed_starter_pending) === 1) {
    await seedGlarStarterForUser(Number(user.id), defaultPortail.id);
  }

  const verifiedUser = (await queryOne<DbUser>('SELECT * FROM users WHERE id = ?', [user.id])) || user;
  const portails = sanitizePortailList(await listPortailsForUser(Number(verifiedUser.id)));
  const token = await issueSession(req, res, verifiedUser);

  res.json({
    ok: true,
    user: sanitizeUser(verifiedUser),
    portails,
    token,
    recoveryCode,
    message: 'Adresse e-mail vérifiée ! Votre compte est désormais activé.',
  });
}

export async function resendVerificationCode(req: Request, res: Response): Promise<void> {
  await ensureDb();
  const ip = clientIp(req);
  if (!checkRateLimit(`resend:${ip}`, 8, 10 * 60 * 1000)) {
    res.status(429).json({ error: 'Trop de renvois demandés. Patientez quelques minutes.' });
    return;
  }

  const email = normalizeEmail(String(req.body?.email || ''));
  const emailErr = validateEmailFormat(email);
  if (emailErr) {
    res.status(400).json({ error: emailErr });
    return;
  }

  const user = await queryOne<DbUser>(
    'SELECT * FROM users WHERE email IS NOT NULL AND LOWER(email) = LOWER(?)',
    [email]
  );
  if (!user) {
    res.status(404).json({ error: 'Aucun compte associé à cette adresse e-mail.' });
    return;
  }
  if (Number(user.email_verified) === 1) {
    res.status(400).json({ error: 'Ce compte est déjà vérifié. Vous pouvez vous connecter.' });
    return;
  }

  if (!checkRateLimit(`resend-email:${email}`, 3, 2 * 60 * 1000)) {
    res.status(429).json({ error: 'Veuillez patienter un moment avant de redemander un code.' });
    return;
  }

  await execute('DELETE FROM email_verifications WHERE user_id = ?', [user.id]);
  const otp = generateSixDigitOtp();
  const expiresAt = Date.now() + 15 * 60 * 1000;
  await execute(
    'INSERT INTO email_verifications (user_id, email, code_hash, attempts, expires_at) VALUES (?, ?, ?, 0, ?)',
    [user.id, email, hashPassword(otp), expiresAt]
  );

  const mailResult = await sendVerificationCodeEmail({ to: email, username: user.username, code: otp });

  res.json({
    ok: true,
    email,
    emailDelivery: mailResult.delivery,
    ...(mailResult.previewCode ? { previewCode: mailResult.previewCode } : {}),
    message:
      mailResult.delivery === 'smtp'
        ? `Un nouveau code à 6 chiffres a été envoyé à ${email}.`
        : `Nouveau code généré pour ${email}.`,
  });
}

export async function resetPassword(req: Request, res: Response): Promise<void> {
  await ensureDb();
  const ip = clientIp(req);
  if (!checkRateLimit(`reset:${ip}`, 12, 10 * 60 * 1000)) {
    res.status(429).json({ error: 'Trop de tentatives. Réessayez plus tard.' });
    return;
  }

  const identifier = String(req.body?.username || '').trim();
  const code = String(req.body?.code || '').trim();
  const password = String(req.body?.password || '').trim();
  const passwordConfirm = String(req.body?.passwordConfirm || '').trim();

  if (!identifier || !code || !password) {
    res.status(400).json({ error: 'Veuillez remplir tous les champs.' });
    return;
  }
  if (password !== passwordConfirm) {
    res.status(400).json({ error: 'Les deux mots de passe ne correspondent pas.' });
    return;
  }
  const pwdErr = validatePasswordRule(password);
  if (pwdErr) {
    res.status(400).json({ error: pwdErr });
    return;
  }

  const user = await queryOne<DbUser>(
    'SELECT * FROM users WHERE LOWER(username) = LOWER(?) OR (email IS NOT NULL AND LOWER(email) = LOWER(?))',
    [identifier, identifier]
  );
  const valid = Boolean(
    user && user.recovery_hash && verifyPassword(normalizeRecoveryCode(code), user.recovery_hash)
  );
  if (!valid || !user) {
    res.status(403).json({ error: "Identifiant ou code de récupération incorrect." });
    return;
  }

  await execute('UPDATE users SET password = ?, min_session_ts = ? WHERE id = ?', [
    hashPassword(password),
    Date.now(),
    user.id,
  ]);
  const newRecoveryCode = await createRecoveryCodeForUser(Number(user.id));

  res.json({
    ok: true,
    recoveryCode: newRecoveryCode,
    message: 'Mot de passe modifié. Vous pouvez maintenant vous connecter.',
  });
}

export async function logout(req: Request, res: Response): Promise<void> {
  setAppCookie(req, res, SESSION_COOKIE_NAME, '', 0);
  res.json({ ok: true });
}

export async function changePassword(req: Request, res: Response): Promise<void> {
  const ctx = await requireAuth(req, res);
  if (!ctx) return;

  const currentPassword = String(req.body?.currentPassword || '').trim();
  const newPassword = String(req.body?.newPassword || '').trim();
  const newPasswordConfirm = String(req.body?.newPasswordConfirm || '').trim();

  if (!currentPassword || !newPassword || !newPasswordConfirm) {
    res.status(400).json({ error: 'Veuillez remplir tous les champs.' });
    return;
  }
  if (!verifyPassword(currentPassword, ctx.user.password)) {
    res.status(403).json({ error: 'Le mot de passe actuel est incorrect.' });
    return;
  }
  if (newPassword !== newPasswordConfirm) {
    res.status(400).json({ error: 'Les deux nouveaux mots de passe ne correspondent pas.' });
    return;
  }
  if (newPassword === currentPassword) {
    res.status(400).json({ error: "Le nouveau mot de passe doit être différent de l'ancien." });
    return;
  }
  const pwdErr = validatePasswordRule(newPassword);
  if (pwdErr) {
    res.status(400).json({ error: pwdErr });
    return;
  }

  const nowTs = Date.now();
  const newHash = hashPassword(newPassword);
  await execute('UPDATE users SET password = ?, min_session_ts = ? WHERE id = ?', [
    newHash,
    nowTs,
    ctx.user.id,
  ]);
  const refreshedUser = { ...ctx.user, password: newHash, min_session_ts: nowTs };
  const token = await issueSession(req, res, refreshedUser);

  res.json({
    ok: true,
    token,
    message: 'Votre mot de passe a été modifié.',
  });
}

export async function regenerateRecoveryCode(req: Request, res: Response): Promise<void> {
  const ctx = await requireAuth(req, res);
  if (!ctx) return;

  const currentPassword = String(req.body?.currentPassword || '').trim();
  if (!currentPassword) {
    res.status(400).json({ error: 'Saisissez votre mot de passe actuel pour générer un code.' });
    return;
  }
  if (!verifyPassword(currentPassword, ctx.user.password)) {
    res.status(403).json({ error: 'Le mot de passe actuel est incorrect.' });
    return;
  }

  const recoveryCode = await createRecoveryCodeForUser(Number(ctx.user.id));
  res.json({
    ok: true,
    recoveryCode,
  });
}

export async function requestEmailChange(req: Request, res: Response): Promise<void> {
  const ctx = await requireAuth(req, res);
  if (!ctx) return;

  const currentPassword = String(req.body?.currentPassword || '').trim();
  const email = normalizeEmail(String(req.body?.email || ''));

  if (!currentPassword || !email) {
    res.status(400).json({ error: 'Veuillez renseigner la nouvelle adresse e-mail et votre mot de passe.' });
    return;
  }
  if (!verifyPassword(currentPassword, ctx.user.password)) {
    res.status(403).json({ error: 'Mot de passe actuel incorrect.' });
    return;
  }
  const emailErr = validateEmailFormat(email);
  if (emailErr) {
    res.status(400).json({ error: emailErr });
    return;
  }
  const mxCheck = await checkEmailDomainMx(email);
  if (!mxCheck.valid) {
    res.status(400).json({ error: mxCheck.reason || "Adresse e-mail non valide." });
    return;
  }

  const other = await queryOne<DbUser>(
    'SELECT id FROM users WHERE email IS NOT NULL AND LOWER(email) = LOWER(?) AND id != ?',
    [email, ctx.user.id]
  );
  if (other) {
    res.status(409).json({ error: 'Cette adresse e-mail est déjà utilisée par un autre compte.' });
    return;
  }

  await execute('DELETE FROM email_verifications WHERE user_id = ?', [ctx.user.id]);
  const otp = generateSixDigitOtp();
  await execute(
    'INSERT INTO email_verifications (user_id, email, code_hash, attempts, expires_at) VALUES (?, ?, ?, 0, ?)',
    [ctx.user.id, email, hashPassword(otp), Date.now() + 15 * 60 * 1000]
  );

  const mailResult = await sendVerificationCodeEmail({ to: email, username: ctx.user.username, code: otp });
  res.json({
    ok: true,
    email,
    emailDelivery: mailResult.delivery,
    ...(mailResult.previewCode ? { previewCode: mailResult.previewCode } : {}),
    message:
      mailResult.delivery === 'smtp'
        ? `Code envoyé à ${email}.`
        : `Code généré pour valider ${email}.`,
  });
}

export async function verifyEmailChange(req: Request, res: Response): Promise<void> {
  const ctx = await requireAuth(req, res);
  if (!ctx) return;

  const email = normalizeEmail(String(req.body?.email || ''));
  const code = String(req.body?.code || '').replace(/\D/g, '');
  if (!email || code.length !== 6) {
    res.status(400).json({ error: 'Code à 6 chiffres et e-mail requis.' });
    return;
  }

  const verif = await queryOne<DbEmailVerification>(
    'SELECT * FROM email_verifications WHERE user_id = ? AND LOWER(email) = LOWER(?) ORDER BY id DESC LIMIT 1',
    [ctx.user.id, email]
  );
  if (!verif || Date.now() > Number(verif.expires_at) || Number(verif.attempts) >= 5) {
    res.status(400).json({ error: 'Code expiré ou invalide. Demandez un nouveau code.' });
    return;
  }
  if (!verifyPassword(code, verif.code_hash)) {
    await execute('UPDATE email_verifications SET attempts = ? WHERE id = ?', [
      Number(verif.attempts) + 1,
      verif.id,
    ]);
    res.status(403).json({ error: 'Code de vérification incorrect.' });
    return;
  }

  const nowIso = new Date().toISOString();
  await execute('UPDATE users SET email = ?, email_verified = 1, email_verified_at = ? WHERE id = ?', [
    email,
    nowIso,
    ctx.user.id,
  ]);
  await execute('DELETE FROM email_verifications WHERE user_id = ?', [ctx.user.id]);

  const updated = (await queryOne<DbUser>('SELECT * FROM users WHERE id = ?', [ctx.user.id])) || ctx.user;
  res.json({
    ok: true,
    user: sanitizeUser(updated),
    message: 'Adresse e-mail mise à jour et vérifiée.',
  });
}
