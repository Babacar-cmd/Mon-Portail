import type { Request, Response } from 'express';
import {
  createRecoveryCodeForUser,
  DbUser,
  ensureDb,
  execute,
  getSessionSecret,
  hashPassword,
  isPlatformInstalled,
  normalizeRecoveryCode,
  passwordVersion,
  queryOne,
  seedGlarStarterForUser,
  signSessionToken,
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

function sanitizeUser(u: DbUser) {
  return {
    id: u.id,
    username: u.username,
    role: u.role,
    is_active: Number(u.is_active) === 1,
    has_recovery_code: Boolean(u.recovery_hash),
    created_at: u.created_at,
    last_login_at: u.last_login_at,
  };
}

async function issueSession(req: Request, res: Response, user: DbUser): Promise<string> {
  const secret = await getSessionSecret();
  const now = Date.now();
  const token = signSessionToken(
    {
      uid: user.id,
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
  res.json({ ok: true, driver, app: 'GLAR Portal' });
}

export async function bootstrap(req: Request, res: Response): Promise<void> {
  await ensureDb();
  const installed = await isPlatformInstalled();
  const user = await resolveSessionUser(req);
  res.json({
    installed,
    user: user ? sanitizeUser(user) : null,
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
    'INSERT INTO users (username, password, role, is_active, last_login_at) VALUES (?, ?, ?, ?, ?)',
    [username, hashPassword(password), 'admin', 1, nowIso]
  );
  const recoveryCode = await createRecoveryCodeForUser(ins.lastInsertId);
  if (seedStarter) {
    await seedGlarStarterForUser(ins.lastInsertId);
  }

  const created = await queryOne<DbUser>('SELECT * FROM users WHERE id = ?', [ins.lastInsertId]);
  if (!created) {
    res.status(500).json({ error: 'Erreur lors de la création du compte administrateur.' });
    return;
  }
  const token = await issueSession(req, res, created);
  res.json({
    ok: true,
    user: sanitizeUser(created),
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

  const username = String(req.body?.username || '').trim();
  const password = String(req.body?.password || '').trim();

  if (!username || !password) {
    res.status(400).json({ error: 'Veuillez remplir tous les champs.' });
    return;
  }

  const user = await queryOne<DbUser>('SELECT * FROM users WHERE username = ?', [username]);
  if (!user || !verifyPassword(password, user.password)) {
    res.status(401).json({ error: 'Identifiants ou mot de passe incorrects.' });
    return;
  }
  if (Number(user.is_active) !== 1) {
    res.status(403).json({ error: "Ce compte a été suspendu par l'administrateur." });
    return;
  }

  const nowIso = new Date().toISOString();
  await execute('UPDATE users SET last_login_at = ? WHERE id = ?', [nowIso, user.id]);
  const updated = (await queryOne<DbUser>('SELECT * FROM users WHERE id = ?', [user.id])) || user;
  const token = await issueSession(req, res, updated);

  res.json({
    ok: true,
    user: sanitizeUser(updated),
    token,
  });
}

export async function register(req: Request, res: Response): Promise<void> {
  await ensureDb();
  const ip = clientIp(req);
  if (!checkRateLimit(`register:${ip}`, 10, 10 * 60 * 1000)) {
    res.status(429).json({ error: 'Trop de créations de compte récentes. Patientez un moment.' });
    return;
  }

  const username = String(req.body?.username || '').trim();
  const password = String(req.body?.password || '').trim();
  const passwordConfirm = String(req.body?.passwordConfirm || '').trim();
  const seedStarter = req.body?.seedStarter === true;

  if (!username || !password) {
    res.status(400).json({ error: 'Veuillez remplir tous les champs.' });
    return;
  }
  if (username.length < 3 || username.length > 30) {
    res.status(400).json({ error: "Le nom d'utilisateur doit contenir entre 3 et 30 caractères." });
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

  const existing = await queryOne<DbUser>('SELECT id FROM users WHERE LOWER(username) = LOWER(?)', [username]);
  if (existing) {
    res.status(409).json({ error: "Ce nom d'utilisateur est déjà utilisé." });
    return;
  }

  const ins = await execute('INSERT INTO users (username, password, role, is_active) VALUES (?, ?, ?, ?)', [
    username,
    hashPassword(password),
    'user',
    1,
  ]);
  const recoveryCode = await createRecoveryCodeForUser(ins.lastInsertId);
  if (seedStarter) {
    await seedGlarStarterForUser(ins.lastInsertId);
  }

  res.json({
    ok: true,
    recoveryCode,
    message: 'Compte créé avec succès ! Vous pouvez maintenant vous connecter.',
  });
}

export async function resetPassword(req: Request, res: Response): Promise<void> {
  await ensureDb();
  const ip = clientIp(req);
  if (!checkRateLimit(`reset:${ip}`, 12, 10 * 60 * 1000)) {
    res.status(429).json({ error: 'Trop de tentatives. Réessayez plus tard.' });
    return;
  }

  const username = String(req.body?.username || '').trim();
  const code = String(req.body?.code || '').trim();
  const password = String(req.body?.password || '').trim();
  const passwordConfirm = String(req.body?.passwordConfirm || '').trim();

  if (!username || !code || !password) {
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

  const user = await queryOne<DbUser>('SELECT * FROM users WHERE username = ?', [username]);
  const valid = Boolean(
    user && user.recovery_hash && verifyPassword(normalizeRecoveryCode(code), user.recovery_hash)
  );
  if (!valid || !user) {
    res.status(403).json({ error: "Nom d'utilisateur ou code de récupération incorrect." });
    return;
  }

  await execute('UPDATE users SET password = ?, min_session_ts = ? WHERE id = ?', [
    hashPassword(password),
    Date.now(),
    user.id,
  ]);
  const newRecoveryCode = await createRecoveryCodeForUser(user.id);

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

  const recoveryCode = await createRecoveryCodeForUser(ctx.user.id);
  res.json({
    ok: true,
    recoveryCode,
  });
}
