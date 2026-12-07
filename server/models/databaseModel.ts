import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import dns from 'dns';
import fs from 'fs';
import path from 'path';
import { Pool } from 'pg';
import initSqlJs, { type Database as SqlJsDatabase, type SqlValue } from 'sql.js';

export type UserRole = 'admin' | 'user';
export type MatiereStatut = 'A revoir' | 'En cours' | 'Revisée';
export type PortailTheme = 'emerald' | 'cobalt' | 'amber' | 'burgundy';

export interface DbUser {
  id: number;
  username: string;
  email: string | null;
  email_verified: number;
  email_verified_at: string | null;
  password: string;
  recovery_hash: string | null;
  role: UserRole;
  is_active: number;
  seed_starter_pending: number;
  min_session_ts: number;
  created_at: string;
  last_login_at: string | null;
}

export interface DbEmailVerification {
  id: number;
  user_id: number;
  email: string;
  code_hash: string;
  attempts: number;
  expires_at: number;
  created_at: string;
}

export interface DbPortail {
  id: number;
  user_id: number;
  nom: string;
  sous_titre: string;
  code_badge: string;
  theme_couleur: PortailTheme;
  is_default: number;
  created_at: string;
}

export interface DbSemestre {
  id: number;
  nom_semestre: string;
  user_id: number;
  portail_id: number;
}

export interface DbUe {
  id: number;
  nom_ue: string;
  user_id: number;
  portail_id: number;
  semestre_id: number;
}

export interface DbMatiere {
  id: number;
  nom_matiere: string;
  ue_id: number;
  statut: MatiereStatut;
}

export interface DbDocument {
  id: number;
  matiere_id: number;
  document_path: string;
  document_name: string;
  file_size: number;
  mime_type: string | null;
  file_data_base64: string | null;
  created_at: string;
}

export interface DbNote {
  id: number;
  matiere_id: number;
  titre: string;
  contenu: string;
  created_at: string;
}

export interface DbVideo {
  id: number;
  user_id: number;
  portail_id: number;
  matiere_id: number | null;
  titre: string;
  youtube_id: string;
  created_at: string;
}

export interface DbSoutenance {
  id?: number;
  user_id: number;
  portail_id: number;
  titre: string;
  date_soutenance: string | null;
  lieu: string;
  jury: string;
  duree_min: number | null;
}

export interface DbSoutenanceTache {
  id: number;
  user_id: number;
  portail_id: number;
  texte: string;
  fait: number;
}

export interface DbSoutenancePlan {
  id: number;
  user_id: number;
  portail_id: number;
  titre: string;
  minutes: number;
}

export interface DbSoutenanceQuestion {
  id: number;
  user_id: number;
  portail_id: number;
  question: string;
  reponse: string | null;
}

type DbDriver = 'postgres' | 'sqlite';

const pgUrl = process.env.DATABASE_URL || process.env.POSTGRES_URL || '';
const isPostgres = Boolean(pgUrl.trim());

let pgPool: Pool | null = null;
let sqliteDb: SqlJsDatabase | null = null;
let initPromise: Promise<void> | null = null;
let cachedSessionSecret = '';

const SQLITE_DIR = path.resolve(process.cwd(), 'data');
const SQLITE_FILE = path.join(SQLITE_DIR, 'revision_glar.sqlite');

function convertPlaceholdersToPg(sql: string): string {
  let idx = 0;
  return sql.replace(/\?/g, () => `$${++idx}`);
}

function getSqliteWasmPath(): string {
  const candidates = [
    path.resolve(process.cwd(), 'node_modules/sql.js/dist/sql-wasm.wasm'),
    path.resolve(process.cwd(), 'public/sql-wasm.wasm'),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return candidates[0];
}

function persistSqlite(): void {
  if (!sqliteDb) return;
  try {
    if (!fs.existsSync(SQLITE_DIR)) {
      fs.mkdirSync(SQLITE_DIR, { recursive: true });
    }
    const data = sqliteDb.export();
    fs.writeFileSync(SQLITE_FILE, Buffer.from(data));
  } catch (err) {
    console.warn('[DB] Impossible de persister SQLite sur disque :', (err as Error).message);
  }
}

async function initPgSchema(pool: Pool): Promise<void> {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS app_config (
      k VARCHAR(100) PRIMARY KEY,
      v TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      username VARCHAR(30) NOT NULL UNIQUE,
      email VARCHAR(190) NULL UNIQUE,
      email_verified SMALLINT NOT NULL DEFAULT 0,
      email_verified_at TIMESTAMPTZ NULL,
      password VARCHAR(255) NOT NULL,
      recovery_hash VARCHAR(255) NULL,
      role VARCHAR(20) NOT NULL DEFAULT 'user',
      is_active SMALLINT NOT NULL DEFAULT 1,
      seed_starter_pending SMALLINT NOT NULL DEFAULT 0,
      min_session_ts BIGINT NOT NULL DEFAULT 0,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      last_login_at TIMESTAMPTZ NULL
    );
    CREATE TABLE IF NOT EXISTS email_verifications (
      id SERIAL PRIMARY KEY,
      user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      email VARCHAR(190) NOT NULL,
      code_hash VARCHAR(255) NOT NULL,
      attempts INT NOT NULL DEFAULT 0,
      expires_at BIGINT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS portails (
      id SERIAL PRIMARY KEY,
      user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      nom VARCHAR(120) NOT NULL,
      sous_titre VARCHAR(180) NOT NULL DEFAULT '',
      code_badge VARCHAR(10) NOT NULL DEFAULT 'PT',
      theme_couleur VARCHAR(20) NOT NULL DEFAULT 'emerald',
      is_default SMALLINT NOT NULL DEFAULT 0,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS semestres (
      id SERIAL PRIMARY KEY,
      nom_semestre VARCHAR(120) NOT NULL,
      user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      portail_id INT NULL REFERENCES portails(id) ON DELETE CASCADE
    );
    CREATE TABLE IF NOT EXISTS ues (
      id SERIAL PRIMARY KEY,
      nom_ue VARCHAR(120) NOT NULL,
      user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      portail_id INT NULL REFERENCES portails(id) ON DELETE CASCADE,
      semestre_id INT NOT NULL REFERENCES semestres(id) ON DELETE CASCADE
    );
    CREATE TABLE IF NOT EXISTS matieres (
      id SERIAL PRIMARY KEY,
      nom_matiere VARCHAR(120) NOT NULL,
      ue_id INT NOT NULL REFERENCES ues(id) ON DELETE CASCADE,
      statut VARCHAR(20) NOT NULL DEFAULT 'A revoir' CHECK (statut IN ('A revoir', 'En cours', 'Revisée'))
    );
    CREATE TABLE IF NOT EXISTS documents (
      id SERIAL PRIMARY KEY,
      matiere_id INT NOT NULL REFERENCES matieres(id) ON DELETE CASCADE,
      document_path VARCHAR(255) NOT NULL,
      document_name VARCHAR(200) NOT NULL,
      file_size BIGINT NOT NULL DEFAULT 0,
      mime_type VARCHAR(150) NULL,
      file_data_base64 TEXT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS notes (
      id SERIAL PRIMARY KEY,
      matiere_id INT NOT NULL REFERENCES matieres(id) ON DELETE CASCADE,
      titre VARCHAR(150) NOT NULL,
      contenu TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS videos (
      id SERIAL PRIMARY KEY,
      user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      portail_id INT NULL REFERENCES portails(id) ON DELETE CASCADE,
      matiere_id INT NULL REFERENCES matieres(id) ON DELETE CASCADE,
      titre VARCHAR(150) NOT NULL,
      youtube_id VARCHAR(11) NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS soutenance (
      id SERIAL PRIMARY KEY,
      user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      portail_id INT NULL UNIQUE REFERENCES portails(id) ON DELETE CASCADE,
      titre VARCHAR(200) NOT NULL DEFAULT '',
      date_soutenance TIMESTAMP NULL,
      lieu VARCHAR(150) NOT NULL DEFAULT '',
      jury VARCHAR(300) NOT NULL DEFAULT '',
      duree_min INT NULL
    );
    CREATE TABLE IF NOT EXISTS soutenance_taches (
      id SERIAL PRIMARY KEY,
      user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      portail_id INT NULL REFERENCES portails(id) ON DELETE CASCADE,
      texte VARCHAR(200) NOT NULL,
      fait SMALLINT NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS soutenance_plan (
      id SERIAL PRIMARY KEY,
      user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      portail_id INT NULL REFERENCES portails(id) ON DELETE CASCADE,
      titre VARCHAR(150) NOT NULL,
      minutes INT NOT NULL DEFAULT 1
    );
    CREATE TABLE IF NOT EXISTS soutenance_questions (
      id SERIAL PRIMARY KEY,
      user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      portail_id INT NULL REFERENCES portails(id) ON DELETE CASCADE,
      question VARCHAR(300) NOT NULL,
      reponse TEXT NULL
    );
  `);

  // Safe idempotent migrations for pre-existing Postgres databases
  await pool.query(`
    ALTER TABLE users ADD COLUMN IF NOT EXISTS email VARCHAR(190) NULL;
    ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verified SMALLINT NOT NULL DEFAULT 0;
    ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verified_at TIMESTAMPTZ NULL;
    ALTER TABLE users ADD COLUMN IF NOT EXISTS seed_starter_pending SMALLINT NOT NULL DEFAULT 0;
    CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email_unique ON users (LOWER(email)) WHERE email IS NOT NULL;
    ALTER TABLE semestres ADD COLUMN IF NOT EXISTS portail_id INT NULL REFERENCES portails(id) ON DELETE CASCADE;
    ALTER TABLE ues ADD COLUMN IF NOT EXISTS portail_id INT NULL REFERENCES portails(id) ON DELETE CASCADE;
    ALTER TABLE videos ADD COLUMN IF NOT EXISTS portail_id INT NULL REFERENCES portails(id) ON DELETE CASCADE;
    ALTER TABLE soutenance_taches ADD COLUMN IF NOT EXISTS portail_id INT NULL REFERENCES portails(id) ON DELETE CASCADE;
    ALTER TABLE soutenance_plan ADD COLUMN IF NOT EXISTS portail_id INT NULL REFERENCES portails(id) ON DELETE CASCADE;
    ALTER TABLE soutenance_questions ADD COLUMN IF NOT EXISTS portail_id INT NULL REFERENCES portails(id) ON DELETE CASCADE;
  `);

  // Migrate legacy soutenance PK (user_id -> id + portail_id) if needed
  const soutCols = await pool.query(
    `SELECT column_name FROM information_schema.columns WHERE table_name = 'soutenance'`
  );
  const colNames = new Set(soutCols.rows.map((r) => String(r.column_name)));
  if (!colNames.has('portail_id')) {
    await pool.query(`
      ALTER TABLE soutenance DROP CONSTRAINT IF EXISTS soutenance_pkey;
      ALTER TABLE soutenance ADD COLUMN IF NOT EXISTS id SERIAL PRIMARY KEY;
      ALTER TABLE soutenance ADD COLUMN IF NOT EXISTS portail_id INT NULL UNIQUE REFERENCES portails(id) ON DELETE CASCADE;
    `);
  }

  // Legacy users created without email stay active/verified
  await pool.query(`UPDATE users SET email_verified = 1 WHERE email IS NULL AND email_verified = 0`);

  // Create default GLAR Portail for every user missing one & backfill portail_id
  const usersRes = await pool.query('SELECT id FROM users');
  for (const row of usersRes.rows) {
    const uid = Number(row.id);
    const pRes = await pool.query('SELECT id FROM portails WHERE user_id = $1 ORDER BY is_default DESC, id ASC LIMIT 1', [uid]);
    let portailId = pRes.rows[0]?.id ? Number(pRes.rows[0].id) : 0;
    if (!portailId) {
      const ins = await pool.query(
        `INSERT INTO portails (user_id, nom, sous_titre, code_badge, theme_couleur, is_default)
         VALUES ($1, $2, $3, $4, $5, 1) RETURNING id`,
        [uid, 'GLAR Portail', 'Génie Logiciel et Administration Réseaux', 'L3', 'emerald']
      );
      portailId = Number(ins.rows[0].id);
    }
    await pool.query('UPDATE semestres SET portail_id = $1 WHERE user_id = $2 AND portail_id IS NULL', [portailId, uid]);
    await pool.query('UPDATE ues SET portail_id = $1 WHERE user_id = $2 AND portail_id IS NULL', [portailId, uid]);
    await pool.query('UPDATE videos SET portail_id = $1 WHERE user_id = $2 AND portail_id IS NULL', [portailId, uid]);
    await pool.query('UPDATE soutenance SET portail_id = $1 WHERE user_id = $2 AND portail_id IS NULL', [portailId, uid]);
    await pool.query('UPDATE soutenance_taches SET portail_id = $1 WHERE user_id = $2 AND portail_id IS NULL', [portailId, uid]);
    await pool.query('UPDATE soutenance_plan SET portail_id = $1 WHERE user_id = $2 AND portail_id IS NULL', [portailId, uid]);
    await pool.query('UPDATE soutenance_questions SET portail_id = $1 WHERE user_id = $2 AND portail_id IS NULL', [portailId, uid]);
  }
}

function sqliteHasColumn(db: SqlJsDatabase, table: string, column: string): boolean {
  const res = db.exec(`PRAGMA table_info(${table})`);
  const rows = res[0]?.values || [];
  return rows.some((r) => String(r[1]) === column);
}

function initSqliteSchema(db: SqlJsDatabase): void {
  db.run(`
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS app_config (
      k TEXT PRIMARY KEY,
      v TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      email TEXT NULL,
      email_verified INTEGER NOT NULL DEFAULT 0,
      email_verified_at TEXT NULL,
      password TEXT NOT NULL,
      recovery_hash TEXT NULL,
      role TEXT NOT NULL DEFAULT 'user',
      is_active INTEGER NOT NULL DEFAULT 1,
      seed_starter_pending INTEGER NOT NULL DEFAULT 0,
      min_session_ts INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      last_login_at TEXT NULL
    );
    CREATE TABLE IF NOT EXISTS email_verifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      email TEXT NOT NULL,
      code_hash TEXT NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0,
      expires_at INTEGER NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS portails (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      nom TEXT NOT NULL,
      sous_titre TEXT NOT NULL DEFAULT '',
      code_badge TEXT NOT NULL DEFAULT 'PT',
      theme_couleur TEXT NOT NULL DEFAULT 'emerald',
      is_default INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS semestres (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nom_semestre TEXT NOT NULL,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      portail_id INTEGER NULL REFERENCES portails(id) ON DELETE CASCADE
    );
    CREATE TABLE IF NOT EXISTS ues (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nom_ue TEXT NOT NULL,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      portail_id INTEGER NULL REFERENCES portails(id) ON DELETE CASCADE,
      semestre_id INTEGER NOT NULL REFERENCES semestres(id) ON DELETE CASCADE
    );
    CREATE TABLE IF NOT EXISTS matieres (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nom_matiere TEXT NOT NULL,
      ue_id INTEGER NOT NULL REFERENCES ues(id) ON DELETE CASCADE,
      statut TEXT NOT NULL DEFAULT 'A revoir'
    );
    CREATE TABLE IF NOT EXISTS documents (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      matiere_id INTEGER NOT NULL REFERENCES matieres(id) ON DELETE CASCADE,
      document_path TEXT NOT NULL,
      document_name TEXT NOT NULL,
      file_size INTEGER NOT NULL DEFAULT 0,
      mime_type TEXT NULL,
      file_data_base64 TEXT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS notes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      matiere_id INTEGER NOT NULL REFERENCES matieres(id) ON DELETE CASCADE,
      titre TEXT NOT NULL,
      contenu TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS videos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      portail_id INTEGER NULL REFERENCES portails(id) ON DELETE CASCADE,
      matiere_id INTEGER NULL REFERENCES matieres(id) ON DELETE CASCADE,
      titre TEXT NOT NULL,
      youtube_id TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS soutenance (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      portail_id INTEGER NULL UNIQUE REFERENCES portails(id) ON DELETE CASCADE,
      titre TEXT NOT NULL DEFAULT '',
      date_soutenance TEXT NULL,
      lieu TEXT NOT NULL DEFAULT '',
      jury TEXT NOT NULL DEFAULT '',
      duree_min INTEGER NULL
    );
    CREATE TABLE IF NOT EXISTS soutenance_taches (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      portail_id INTEGER NULL REFERENCES portails(id) ON DELETE CASCADE,
      texte TEXT NOT NULL,
      fait INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS soutenance_plan (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      portail_id INTEGER NULL REFERENCES portails(id) ON DELETE CASCADE,
      titre TEXT NOT NULL,
      minutes INTEGER NOT NULL DEFAULT 1
    );
    CREATE TABLE IF NOT EXISTS soutenance_questions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      portail_id INTEGER NULL REFERENCES portails(id) ON DELETE CASCADE,
      question TEXT NOT NULL,
      reponse TEXT NULL
    );
  `);

  // Migrate pre-existing SQLite DB columns cleanly
  if (!sqliteHasColumn(db, 'users', 'email')) {
    db.run('ALTER TABLE users ADD COLUMN email TEXT NULL');
  }
  if (!sqliteHasColumn(db, 'users', 'email_verified')) {
    db.run('ALTER TABLE users ADD COLUMN email_verified INTEGER NOT NULL DEFAULT 0');
  }
  if (!sqliteHasColumn(db, 'users', 'email_verified_at')) {
    db.run('ALTER TABLE users ADD COLUMN email_verified_at TEXT NULL');
  }
  if (!sqliteHasColumn(db, 'users', 'seed_starter_pending')) {
    db.run('ALTER TABLE users ADD COLUMN seed_starter_pending INTEGER NOT NULL DEFAULT 0');
  }
  db.run('CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email_unique ON users (email) WHERE email IS NOT NULL');
  db.run('UPDATE users SET email_verified = 1 WHERE email IS NULL AND email_verified = 0');

  for (const tbl of ['semestres', 'ues', 'videos', 'soutenance_taches', 'soutenance_plan', 'soutenance_questions']) {
    if (!sqliteHasColumn(db, tbl, 'portail_id')) {
      db.run(`ALTER TABLE ${tbl} ADD COLUMN portail_id INTEGER NULL REFERENCES portails(id) ON DELETE CASCADE`);
    }
  }

  // Ensure every existing user has a default GLAR Portail
  const usersRes = db.exec('SELECT id FROM users');
  const userIds = (usersRes[0]?.values || []).map((v) => Number(v[0]));
  const userPortailMap = new Map<number, number>();

  for (const uid of userIds) {
    const stmt = db.prepare('SELECT id FROM portails WHERE user_id = ? ORDER BY is_default DESC, id ASC LIMIT 1');
    stmt.bind([uid]);
    let pid = 0;
    if (stmt.step()) {
      pid = Number(stmt.get()[0]);
    }
    stmt.free();

    if (!pid) {
      db.run(
        'INSERT INTO portails (user_id, nom, sous_titre, code_badge, theme_couleur, is_default) VALUES (?, ?, ?, ?, ?, 1)',
        [uid, 'GLAR Portail', 'Génie Logiciel et Administration Réseaux', 'L3', 'emerald']
      );
      const idRes = db.exec('SELECT last_insert_rowid()');
      pid = Number(idRes[0].values[0][0]);
    }
    userPortailMap.set(uid, pid);

    for (const tbl of ['semestres', 'ues', 'videos', 'soutenance_taches', 'soutenance_plan', 'soutenance_questions']) {
      db.run(`UPDATE ${tbl} SET portail_id = ? WHERE user_id = ? AND portail_id IS NULL`, [pid, uid]);
    }
  }

  // Migrate legacy soutenance table (which previously had user_id PRIMARY KEY and no portail_id)
  if (!sqliteHasColumn(db, 'soutenance', 'portail_id')) {
    db.run('PRAGMA foreign_keys = OFF');
    db.run('ALTER TABLE soutenance RENAME TO soutenance_legacy');
    db.run(`
      CREATE TABLE soutenance (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        portail_id INTEGER NULL UNIQUE REFERENCES portails(id) ON DELETE CASCADE,
        titre TEXT NOT NULL DEFAULT '',
        date_soutenance TEXT NULL,
        lieu TEXT NOT NULL DEFAULT '',
        jury TEXT NOT NULL DEFAULT '',
        duree_min INTEGER NULL
      )
    `);
    const legacy = db.exec('SELECT user_id, titre, date_soutenance, lieu, jury, duree_min FROM soutenance_legacy');
    for (const row of legacy[0]?.values || []) {
      const uid = Number(row[0]);
      const pid = userPortailMap.get(uid) || null;
      db.run(
        'INSERT INTO soutenance (user_id, portail_id, titre, date_soutenance, lieu, jury, duree_min) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [uid, pid, row[1], row[2], row[3], row[4], row[5]]
      );
    }
    db.run('DROP TABLE soutenance_legacy');
    db.run('PRAGMA foreign_keys = ON');
  } else {
    for (const [uid, pid] of userPortailMap.entries()) {
      db.run('UPDATE soutenance SET portail_id = ? WHERE user_id = ? AND portail_id IS NULL', [pid, uid]);
    }
  }
}

export async function ensureDb(): Promise<{ driver: DbDriver }> {
  if (!initPromise) {
    initPromise = (async () => {
      if (isPostgres) {
        pgPool = new Pool({
          connectionString: pgUrl,
          ssl: pgUrl.includes('localhost') || pgUrl.includes('127.0.0.1') ? false : { rejectUnauthorized: false },
          max: 10,
        });
        await initPgSchema(pgPool);
      } else {
        const wasmPath = getSqliteWasmPath();
        const SQL = await initSqlJs({
          locateFile: () => wasmPath,
        });
        if (fs.existsSync(SQLITE_FILE)) {
          const buf = fs.readFileSync(SQLITE_FILE);
          sqliteDb = new SQL.Database(buf);
        } else {
          sqliteDb = new SQL.Database();
        }
        initSqliteSchema(sqliteDb);
        persistSqlite();
      }
      await ensureEnvAdminIfConfigured();
    })().catch((err) => {
      initPromise = null;
      throw err;
    });
  }
  await initPromise;
  return { driver: isPostgres ? 'postgres' : 'sqlite' };
}

export async function queryAll<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
  await ensureDb();
  if (isPostgres && pgPool) {
    const res = await pgPool.query(convertPlaceholdersToPg(sql), params);
    return res.rows as T[];
  }
  if (!sqliteDb) throw new Error('Base SQLite non initialisée.');
  const stmt = sqliteDb.prepare(sql);
  try {
    stmt.bind(params as SqlValue[]);
    const rows: T[] = [];
    while (stmt.step()) {
      rows.push(stmt.getAsObject() as T);
    }
    return rows;
  } finally {
    stmt.free();
  }
}

export async function queryOne<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T | null> {
  const rows = await queryAll<T>(sql, params);
  return rows[0] ?? null;
}

export async function execute(
  sql: string,
  params: unknown[] = []
): Promise<{ lastInsertId: number; rowCount: number }> {
  await ensureDb();
  if (isPostgres && pgPool) {
    let pgSql = convertPlaceholdersToPg(sql);
    const trimmed = pgSql.trim().toUpperCase();
    const isInsert = trimmed.startsWith('INSERT ') && !trimmed.includes(' RETURNING ');
    if (isInsert && !trimmed.includes('INTO APP_CONFIG ')) {
      pgSql += ' RETURNING id';
    }
    const res = await pgPool.query(pgSql, params);
    const lastId = res.rows?.[0]?.id ? Number(res.rows[0].id) : 0;
    return { lastInsertId: lastId, rowCount: res.rowCount ?? 0 };
  }
  if (!sqliteDb) throw new Error('Base SQLite non initialisée.');
  sqliteDb.run(sql, params as SqlValue[]);
  const res = sqliteDb.exec('SELECT last_insert_rowid() AS id, changes() AS changes');
  const lastInsertId = res[0]?.values?.[0]?.[0] ? Number(res[0].values[0][0]) : 0;
  const rowCount = res[0]?.values?.[0]?.[1] ? Number(res[0].values[0][1]) : 0;
  persistSqlite();
  return { lastInsertId, rowCount };
}

export async function getSessionSecret(): Promise<string> {
  const envSecret = process.env.SESSION_SECRET?.trim();
  if (envSecret && envSecret.length >= 16) return envSecret;
  if (cachedSessionSecret) return cachedSessionSecret;
  const row = await queryOne<{ v: string }>('SELECT v FROM app_config WHERE k = ?', ['session_secret']);
  if (row?.v) {
    cachedSessionSecret = row.v;
    return cachedSessionSecret;
  }
  const generated = crypto.randomBytes(32).toString('hex');
  await execute('INSERT INTO app_config (k, v) VALUES (?, ?)', ['session_secret', generated]);
  cachedSessionSecret = generated;
  return generated;
}

// ============================================================================
// Validation E-mail, Mot de passe & Code de récupération
// ============================================================================

export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

export function validateEmailFormat(email: string): string {
  if (!email) return "L'adresse e-mail est requise.";
  if (email.length > 190) return "L'adresse e-mail est trop longue.";
  if (!/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/i.test(email)) {
    return "Le format de l'adresse e-mail n'est pas valide.";
  }
  const domain = email.split('@')[1] || '';
  if (!domain.includes('.') || domain.endsWith('.con') || domain.endsWith('.cm') === false && domain.split('.').pop()!.length < 2) {
    if (domain.endsWith('.con')) {
      return "Vérifiez l'extension de votre adresse e-mail (.com au lieu de .con ?).";
    }
    if (domain.split('.').pop()!.length < 2) {
      return "Le nom de domaine de l'adresse e-mail n'est pas valide.";
    }
  }
  return '';
}

export async function checkEmailDomainMx(email: string): Promise<{ valid: boolean; reason?: string }> {
  const domain = email.split('@')[1]?.toLowerCase() || '';
  if (!domain) return { valid: false, reason: 'Domaine e-mail manquant.' };
  const blockedDomains = new Set(['test.com', 'example.com', 'example.org', 'example.net', 'mailinator.com', 'yopmail.com', 'tempmail.com', '10minutemail.com']);
  if (blockedDomains.has(domain)) {
    return { valid: false, reason: 'Veuillez utiliser une adresse e-mail personnelle ou universitaire valide.' };
  }
  try {
    const mx = await Promise.race([
      dns.promises.resolveMx(domain),
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error('DNS_TIMEOUT')), 2500)),
    ]);
    if (!Array.isArray(mx) || mx.length === 0) {
      return { valid: false, reason: `Le domaine « ${domain} » ne semble pas recevoir d'e-mails.` };
    }
    return { valid: true };
  } catch (err) {
    const code = (err as NodeJS.ErrnoException)?.code || (err as Error)?.message || '';
    if (code === 'ENOTFOUND' || code === 'ENODATA' || code === 'NXDOMAIN') {
      return { valid: false, reason: `Le domaine « ${domain} » est introuvable ou ne dispose pas de serveur mail.` };
    }
    // Transient DNS timeout in sandbox/offline environments: allow format-verified email to proceed to OTP check
    return { valid: true };
  }
}

export function validatePasswordRule(mdp: string): string {
  if (mdp.length < 8) return 'Le mot de passe doit contenir au moins 8 caractères.';
  if (mdp.length > 72) return 'Le mot de passe ne peut pas dépasser 72 caractères.';
  if (!/[A-Za-z]/.test(mdp) || !/\d/.test(mdp)) {
    return 'Le mot de passe doit contenir au moins une lettre et un chiffre.';
  }
  return '';
}

export function hashPassword(plain: string): string {
  return bcrypt.hashSync(plain, 10);
}

export function verifyPassword(plain: string, storedHash: string): boolean {
  if (!storedHash) return false;
  const normalized = storedHash.startsWith('$2y$') ? '$2a$' + storedHash.slice(4) : storedHash;
  try {
    return bcrypt.compareSync(plain, normalized);
  } catch {
    return false;
  }
}

export function passwordVersion(hash: string): string {
  return crypto.createHash('sha256').update(hash).digest('hex').slice(0, 12);
}

export function generateRecoveryCode(): string {
  const alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  const groups: string[] = [];
  for (let g = 0; g < 4; g++) {
    let part = '';
    for (let i = 0; i < 4; i++) {
      part += alphabet[crypto.randomInt(0, alphabet.length)];
    }
    groups.push(part);
  }
  return groups.join('-');
}

export function normalizeRecoveryCode(code: string): string {
  return code.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
}

export async function createRecoveryCodeForUser(userId: number): Promise<string> {
  const code = generateRecoveryCode();
  const hash = hashPassword(normalizeRecoveryCode(code));
  await execute('UPDATE users SET recovery_hash = ? WHERE id = ?', [hash, userId]);
  return code;
}

export function generateSixDigitOtp(): string {
  return String(crypto.randomInt(100000, 1000000));
}

// ============================================================================
// Signed Session Tokens (HMAC-SHA256)
// ============================================================================

export interface SessionPayload {
  uid: number;
  t0: number;
  exp: number;
  pwv: string;
}

export function signSessionToken(payload: SessionPayload, secret: string): string {
  const b64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(b64).digest('base64url');
  return `${b64}.${sig}`;
}

export function verifySessionToken(token: string, secret: string): SessionPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [b64, sig] = parts;
  const expected = crypto.createHmac('sha256', secret).update(b64).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(b64, 'base64url').toString('utf8')) as SessionPayload;
    if (!parsed.uid || !parsed.exp || Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

// ============================================================================
// Portails Management (GLAR Portail + Custom Portails per User)
// ============================================================================

export async function ensureDefaultPortailForUser(userId: number): Promise<DbPortail> {
  const existing = await queryOne<DbPortail>(
    'SELECT * FROM portails WHERE user_id = ? ORDER BY is_default DESC, id ASC LIMIT 1',
    [userId]
  );
  if (existing) return existing;

  const ins = await execute(
    'INSERT INTO portails (user_id, nom, sous_titre, code_badge, theme_couleur, is_default) VALUES (?, ?, ?, ?, ?, 1)',
    [userId, 'GLAR Portail', 'Génie Logiciel et Administration Réseaux', 'L3', 'emerald']
  );
  const created = await queryOne<DbPortail>('SELECT * FROM portails WHERE id = ?', [ins.lastInsertId]);
  if (!created) throw new Error('Impossible de créer le portail par défaut.');
  return created;
}

export async function listPortailsForUser(userId: number): Promise<DbPortail[]> {
  await ensureDefaultPortailForUser(userId);
  return queryAll<DbPortail>('SELECT * FROM portails WHERE user_id = ? ORDER BY is_default DESC, id ASC', [userId]);
}

// ============================================================================
// Admin Bootstrap & Pre-seeded L3 GLAR Starter Curriculum + Attached Course PDFs
// ============================================================================

async function ensureEnvAdminIfConfigured(): Promise<void> {
  const envAdminPass = process.env.ADMIN_PASSWORD?.trim();
  if (!envAdminPass) return;
  const envAdminUser = (process.env.ADMIN_USERNAME?.trim() || 'admin').slice(0, 30);
  const existing = await queryOne<DbUser>('SELECT * FROM users WHERE username = ?', [envAdminUser]);
  if (!existing) {
    const res = await execute(
      'INSERT INTO users (username, email_verified, password, role, is_active) VALUES (?, ?, ?, ?, ?)',
      [envAdminUser, 1, hashPassword(envAdminPass), 'admin', 1]
    );
    if (res.lastInsertId) {
      await createRecoveryCodeForUser(res.lastInsertId);
      const defaultPortail = await ensureDefaultPortailForUser(res.lastInsertId);
      await seedGlarStarterForUser(res.lastInsertId, defaultPortail.id);
    }
  } else {
    const updates: string[] = [];
    const vals: unknown[] = [];
    if (existing.role !== 'admin') {
      updates.push('role = ?');
      vals.push('admin');
    }
    if (Number(existing.email_verified) !== 1) {
      updates.push('email_verified = ?');
      vals.push(1);
    }
    if (!verifyPassword(envAdminPass, existing.password)) {
      updates.push('password = ?');
      vals.push(hashPassword(envAdminPass));
    }
    if (updates.length > 0) {
      vals.push(existing.id);
      await execute(`UPDATE users SET ${updates.join(', ')} WHERE id = ?`, vals);
    }
    await ensureDefaultPortailForUser(existing.id);
  }
}

export async function isPlatformInstalled(): Promise<boolean> {
  const row = await queryOne<{ cnt: number }>('SELECT COUNT(*) AS cnt FROM users WHERE role = ?', ['admin']);
  return Number(row?.cnt || 0) > 0;
}

const ATTACHED_ASSET_CATALOG: Array<{
  ue: string;
  semestre: string;
  matiere: string;
  statut: MatiereStatut;
  docs: Array<{ file: string; label: string; mime: string }>;
  note?: { titre: string; contenu: string };
}> = [
  {
    semestre: 'Semestre 5 (L3 GLAR)',
    ue: 'UE Génie Logiciel & Modélisation',
    matiere: 'Génie Logiciel & UML',
    statut: 'En cours',
    docs: [
      { file: '769b1aec6fb7d846ab4f4ac04043cde7_2f4f5ede.pdf', label: 'Les bases du génie logiciel - Dr E.H. Bassirou.pdf', mime: 'application/pdf' },
      { file: '7113682a7949bbfc8faa0a1d32c5a39d_d1128c1e.pdf', label: 'Modélisation UML et Processus UP.pdf', mime: 'application/pdf' },
      { file: '42b9238d3657794a635cc6c82670f6fc_7900491d.pdf', label: "Construction d'applications & Modèles.pdf", mime: 'application/pdf' },
      { file: '7a0bedaf242ff3fe41f59ce9f5891ee8_36368b6a.pdf', label: 'Cours Complet Génie Logiciel.pdf', mime: 'application/pdf' },
      { file: 'bcdbcd4576058106bc7d0e0a1de43d1d_c2fb361d.pdf', label: 'Guide Conception Logicielle.pdf', mime: 'application/pdf' },
    ],
    note: {
      titre: 'Architecture MVC & Cycle en V',
      contenu:
        "Le modèle MVC sépare strictement les données (Models), l'interface utilisateur (Views) et la logique applicative (Controllers). Penser à revoir les diagrammes de séquence et de classes UML avant l'examen.",
    },
  },
  {
    semestre: 'Semestre 5 (L3 GLAR)',
    ue: 'UE Génie Logiciel & Modélisation',
    matiere: 'Programmation Orientée Objet',
    statut: 'Revisée',
    docs: [
      { file: 'b36058be359ea0cbbde9e8a4210318b5_094af4b3.pdf', label: 'Exercices POO Débutant.pdf', mime: 'application/pdf' },
      { file: 'b2bc11519251e436b634607554dba59d_00578d64.pdf', label: 'Exercices Pratiques GLAR.pdf', mime: 'application/pdf' },
    ],
    note: {
      titre: 'Piliers de la POO',
      contenu: 'Encapsulation, héritage, polymorphisme et abstraction. Bien distinguer interface et classe abstraite.',
    },
  },
  {
    semestre: 'Semestre 5 (L3 GLAR)',
    ue: 'UE Développement Web & Client-Serveur',
    matiere: 'Programmation Client-Serveur',
    statut: 'En cours',
    docs: [
      { file: '06de690fb7b7422bc0e8ca22094641fe_098ac1a9.pdf', label: 'Chapitre 1 C-S - Les notions de base.pdf', mime: 'application/pdf' },
      { file: '11b1066e86ceaab1bdd2956912a812ac_7d1f4185.pdf', label: 'Fiche de révision - Programmation client-serveur.pdf', mime: 'application/pdf' },
      { file: 'a9da49dbacf95e6ab1e3d62dc2486de6_bde82d95.pdf', label: 'Notes de Synthèse Rapide.pdf', mime: 'application/pdf' },
    ],
  },
  {
    semestre: 'Semestre 5 (L3 GLAR)',
    ue: 'UE Développement Web & Client-Serveur',
    matiere: 'JavaScript Moderne & React',
    statut: 'En cours',
    docs: [
      { file: '09eaf838541d31f6b60204f30188ea1c_0f90fe42.pdf', label: 'JavaScript Moderne - Fatou NGOM.pdf', mime: 'application/pdf' },
      { file: '9ce2474350a30bc8e2233c2e32f3bde1_d786df4f.pdf', label: 'Technologies Web Front-End JS.pdf', mime: 'application/pdf' },
      { file: '2ed7d1682a932faf245b419562a13be0_2e908bf6.txt', label: "Ressources et plateformes d'autoformation.txt", mime: 'text/plain; charset=utf-8' },
    ],
  },
  {
    semestre: 'Semestre 6 (L3 GLAR)',
    ue: 'UE Administration Réseaux & Cloud',
    matiere: 'Cloud et Virtualisation',
    statut: 'A revoir',
    docs: [
      { file: 'ce1664ba69f30e199ec25c07fc3f4156_07698508.pdf', label: 'Cloud et Virtualisation - Dr Kéba Gueye.pdf', mime: 'application/pdf' },
    ],
  },
  {
    semestre: 'Semestre 6 (L3 GLAR)',
    ue: 'UE Administration Réseaux & Cloud',
    matiere: 'Réseaux Mobiles & Protocoles',
    statut: 'A revoir',
    docs: [
      { file: '9a67a9156b7ba51c14cef8dca1426a55_45a2b698.pdf', label: 'Réseaux Mobiles GSM GPRS EDGE.pdf', mime: 'application/pdf' },
      { file: 'ae3248cdc5bd843b42a98b1fc2715cf4_38819ca5.pdf', label: 'Architecture Réseaux et Protocoles.pdf', mime: 'application/pdf' },
      { file: 'b0296f5ddce72707778f66c2371b3b0d_63b23c19.pdf', label: 'Polycopié Réseaux et Systèmes.pdf', mime: 'application/pdf' },
    ],
  },
  {
    semestre: 'Semestre 6 (L3 GLAR)',
    ue: 'UE Systèmes, Sécurité & Bases de Données',
    matiere: 'Administration Systèmes & Sécurité',
    statut: 'A revoir',
    docs: [
      { file: '08e82373a0ad2dadc6d32976f9481ecf_b8e25dfb.pdf', label: 'Support de cours L3 GLAR - Module 1.pdf', mime: 'application/pdf' },
      { file: '224a54111bbb4c3ccda672ef37e2382b_fa2ea3d0.pdf', label: 'Support de cours L3 GLAR - Module 2.pdf', mime: 'application/pdf' },
      { file: '8d305a12b75ea310c49405a0542de00f_014f12cb.pdf', label: 'Support de cours L3 GLAR - Module 5.pdf', mime: 'application/pdf' },
      { file: '84f1b0d47df5748d645ef66397d35f52_ec1562eb.pdf', label: 'Support de cours L3 GLAR - Travaux Pratiques.pdf', mime: 'application/pdf' },
    ],
  },
  {
    semestre: 'Semestre 6 (L3 GLAR)',
    ue: 'UE Systèmes, Sécurité & Bases de Données',
    matiere: 'Bases de Données & Méthodologie',
    statut: 'A revoir',
    docs: [
      { file: '528f4d42a95324a68c530bd208fb0ffb_f95dc6de.pdf', label: 'Support de cours L3 GLAR - Module 3.pdf', mime: 'application/pdf' },
      { file: '74f14c0b988247aca7f558bb08b1bf33_82180f02.pdf', label: 'Support de cours L3 GLAR - Module 4.pdf', mime: 'application/pdf' },
      { file: '090db447c7c54b73fffdd66f96bbbd40_724499cf.pdf', label: 'Fiche Méthodologie & Connecteurs.pdf', mime: 'application/pdf' },
      { file: '8d776d0ff49a572406195e36fff5acb4_34961053.pdf', label: 'Guide Rédaction & Logique.pdf', mime: 'application/pdf' },
      { file: '9a018413d5ee929dda003d4c5054b7fd_db236d20.pdf', label: 'Support Complémentaire A.pdf', mime: 'application/pdf' },
    ],
  },
];

export async function seedGlarStarterForUser(userId: number, portailId?: number): Promise<void> {
  const targetPortail = portailId
    ? await queryOne<DbPortail>('SELECT * FROM portails WHERE id = ? AND user_id = ?', [portailId, userId])
    : await ensureDefaultPortailForUser(userId);
  if (!targetPortail) return;

  const existingSem = await queryOne<{ cnt: number }>(
    'SELECT COUNT(*) AS cnt FROM semestres WHERE user_id = ? AND portail_id = ?',
    [userId, targetPortail.id]
  );
  if (Number(existingSem?.cnt || 0) > 0) return;

  const semMap = new Map<string, number>();
  const ueMap = new Map<string, number>();
  const assetsDir = path.resolve(process.cwd(), 'public/assets/aistudio');

  for (const item of ATTACHED_ASSET_CATALOG) {
    let semId = semMap.get(item.semestre);
    if (!semId) {
      const ins = await execute('INSERT INTO semestres (nom_semestre, user_id, portail_id) VALUES (?, ?, ?)', [
        item.semestre,
        userId,
        targetPortail.id,
      ]);
      semId = ins.lastInsertId;
      semMap.set(item.semestre, semId);
    }

    const ueKey = `${semId}:${item.ue}`;
    let ueId = ueMap.get(ueKey);
    if (!ueId) {
      const ins = await execute('INSERT INTO ues (nom_ue, user_id, portail_id, semestre_id) VALUES (?, ?, ?, ?)', [
        item.ue,
        userId,
        targetPortail.id,
        semId,
      ]);
      ueId = ins.lastInsertId;
      ueMap.set(ueKey, ueId);
    }

    const matIns = await execute('INSERT INTO matieres (nom_matiere, ue_id, statut) VALUES (?, ?, ?)', [
      item.matiere,
      ueId,
      item.statut,
    ]);
    const matId = matIns.lastInsertId;

    for (const doc of item.docs) {
      const fullPath = path.join(assetsDir, doc.file);
      let fileSize = 0;
      if (fs.existsSync(fullPath)) {
        try {
          fileSize = fs.statSync(fullPath).size;
        } catch {
          fileSize = 0;
        }
      }
      await execute(
        'INSERT INTO documents (matiere_id, document_path, document_name, file_size, mime_type) VALUES (?, ?, ?, ?, ?)',
        [matId, `asset:${doc.file}`, doc.label, fileSize, doc.mime]
      );
    }

    if (item.note) {
      await execute('INSERT INTO notes (matiere_id, titre, contenu) VALUES (?, ?, ?)', [
        matId,
        item.note.titre,
        item.note.contenu,
      ]);
    }
  }
}
