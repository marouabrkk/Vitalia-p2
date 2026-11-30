import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import dotenv from 'dotenv';
import { Pool } from 'pg';

dotenv.config();

export type StorageMode = 'postgres' | 'sqlite' | 'tmp-sqlite';

export interface CategoryRow {
  id: string;
  slug: string;
  label: string;
  description: string;
  sort_order: number;
  is_system: number;
}

export interface MemoryRow {
  id: string;
  author_name: string | null;
  is_anonymous: number;
  category_slug: string;
  message: string;
  emoji: string | null;
  photo_url: string | null;
  status: string;
  likes_count: number;
  created_at: string;
}

export interface JokeRow {
  id: string;
  quote: string;
  author_name: string | null;
  heart_beats: number;
  status: string;
  created_at: string;
}

export interface TimelineRow {
  id: string;
  step_number: string;
  title: string;
  subtitle: string;
  date_label: string;
  description: string;
  sort_order: number;
}

export interface UploadedFileMeta {
  filename: string;
  url: string;
  sizeBytes: number;
  createdAt: string;
}

const DEFAULT_CATEGORIES: ReadonlyArray<[string, string, string, string, number, number]> = [
  ['cat-teachers', 'teachers', 'Un mot pour nos enseignants', 'Remerciements et hommages à nos professeurs .', 1, 1],
  ['cat-favorite', 'favorite', 'Mon meilleur souvenir', 'Un instant gravé durant ce module de cardiologie.', 2, 1],
  ['cat-funny', 'funny', 'Moment drôle en cardio', 'Anecdotes, fous rires en amphithéâtre ou en stage.', 3, 1],
  ['cat-future', 'future', 'Aux futurs étudiants', 'Conseils et encouragements pour les prochaines promotions.', 4, 1],
  ['cat-confession', 'confession', 'Confession anonyme', 'Un aveu sincère déposé sous le sceau du secret.', 5, 1],
];

const INITIAL_JOKES: ReadonlyArray<[string, string, string, number]> = [
  ['joke-1', 'On est venus étudier le cœur, on repart avec des palpitations.', 'Promotion Cardio 2026', 18],
  ['joke-2', 'L’ECG nous a diagnostiqués en détresse émotionnelle.', 'Promotion Cardio 2026', 24],
  ['joke-3', 'ST+, ST−, mais toujours positifs dans la vie.', 'Promotion Cardio 2026', 31],
  ['joke-4', 'Notre fréquence cardiaque augmente rien qu’en entendant le mot QCM.', 'Promotion Cardio 2026', 29],
];

const INITIAL_CHAPTERS: ReadonlyArray<[string, string, string, string, string, string, number]> = [
  [
    'chap-1',
    '01',
    'L’ouverture du module',
    'Le premier battement',
    'Chapitre I · Date personnalisable',
    'Les premiers polycopiés, la découverte de l’anatomie vasculaire et l’excitation d’un nouveau chapitre clinique.',
    1,
  ],
  [
    'chap-2',
    '02',
    'Notre premier ECG',
    'Apprendre à lire le rythme',
    'Chapitre II · Date personnalisable',
    'Entre ondes P discrètes, complexes QRS et axes électriques, nos premiers tracés déchiffrés ensemble.',
    2,
  ],
  [
    'chap-3',
    '03',
    'Les cours les plus intenses',
    'Physiologie & hémodynamique',
    'Chapitre III · Date personnalisable',
    'Ces amphithéâtres mémorables, les schémas annotés tard le soir et l’entraide précieuse entre camarades.',
    3,
  ],
  [
    'chap-4',
    '04',
    'Les QCM les plus redoutés',
    'Tachycardie sinusale collective',
    'Chapitre IV · Date personnalisable',
    'Révisions chronométrées, cafés partagés et ce réflexe commun dès que retentit le mot « épreuve ».',
    4,
  ],
  [
    'chap-5',
    '05',
    'L’examen final',
    'L’épreuve de vérité',
    'Chapitre V · Date personnalisable',
    'Le silence de la salle, la dernière relecture, puis ce soulagement immense partagé sur les marches de la faculté.',
    5,
  ],
  [
    'chap-6',
    '06',
    'La célébration Cardio P2 vitalia',
    'Un même battement de cœur',
    'Chapitre VI · Cardio P2 vitalia',
    'Le moment de lever nos verres, d’honorer nos enseignants et d’inscrire nos souvenirs dans cet album commun.',
    6,
  ],
];

export function generateId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID()}`;
}

export function getPostgresConnectionString(): string | null {
  const directCandidates = [
    process.env.STORAGE_POSTGRES_URL,
    process.env.STORAGE_DATABASE_URL,
    process.env.STORAGE_POSTGRES_PRISMA_URL,
    process.env.POSTGRES_URL,
    process.env.DATABASE_URL,
    process.env.POSTGRES_PRISMA_URL,
    process.env.NEON_DATABASE_URL,
    process.env.STORAGE_POSTGRES_URL_NON_POOLING,
    process.env.STORAGE_DATABASE_URL_UNPOOLED,
    process.env.POSTGRES_URL_NON_POOLING,
    process.env.DATABASE_URL_UNPOOLED,
  ];
  for (const candidate of directCandidates) {
    const trimmed = candidate?.trim();
    if (trimmed && /^postgres(ql)?:\/\//i.test(trimmed)) {
      return trimmed;
    }
  }

  for (const [key, value] of Object.entries(process.env)) {
    if (!/(_POSTGRES_URL|_DATABASE_URL)$/i.test(key)) continue;
    const trimmed = value?.trim();
    if (trimmed && /^postgres(ql)?:\/\//i.test(trimmed)) {
      return trimmed;
    }
  }
  return null;
}

const IS_VERCEL = process.env.VERCEL === '1' || Boolean(process.env.VERCEL_ENV);

export const LOCAL_UPLOADS_DIR = IS_VERCEL
  ? path.resolve('/tmp', 'cardiomania-uploads')
  : path.resolve(process.cwd(), 'uploads');

const LOCAL_DATA_DIR = IS_VERCEL
  ? path.resolve('/tmp', 'cardiomania-data')
  : path.resolve(process.cwd(), 'data');

export function getStorageMode(): StorageMode {
  if (getPostgresConnectionString()) return 'postgres';
  return IS_VERCEL ? 'tmp-sqlite' : 'sqlite';
}

export const STORAGE_MODE: StorageMode = getStorageMode();

let sqliteDb: DatabaseSync | null = null;
let pgPool: Pool | null = null;
let pgPoolUrl: string | null = null;
let initPromise: Promise<void> | null = null;

async function getSqlite(): Promise<DatabaseSync> {
  if (sqliteDb) return sqliteDb;
  if (!fs.existsSync(LOCAL_DATA_DIR)) {
    fs.mkdirSync(LOCAL_DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(LOCAL_UPLOADS_DIR)) {
    fs.mkdirSync(LOCAL_UPLOADS_DIR, { recursive: true });
  }
  const { DatabaseSync: SqliteDatabaseSync } = await import('node:sqlite');
  const dbPath = path.join(LOCAL_DATA_DIR, 'cardiomania.db');
  sqliteDb = new SqliteDatabaseSync(dbPath);
  sqliteDb.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA busy_timeout = 5000;
    PRAGMA foreign_keys = ON;
  `);
  return sqliteDb;
}

function getPgPool(): Pool {
  const connStr = getPostgresConnectionString();
  if (!connStr) {
    throw new Error('PostgreSQL connection string missing.');
  }
  if (pgPool && pgPoolUrl === connStr) return pgPool;
  const isLocalHost =
    connStr.includes('localhost') || connStr.includes('127.0.0.1');
  pgPool = new Pool({
    connectionString: connStr,
    ssl: isLocalHost ? false : { rejectUnauthorized: false },
    max: 3,
    idleTimeoutMillis: 10000,
    connectionTimeoutMillis: 10000,
  });
  pgPool.on('error', (err) => {
    console.error('Unexpected PostgreSQL pool error:', err);
  });
  pgPoolUrl = connStr;
  return pgPool;
}

async function initSqlite(): Promise<void> {
  const db = await getSqlite();
  db.exec(`
    CREATE TABLE IF NOT EXISTS categories (
      id TEXT PRIMARY KEY,
      slug TEXT UNIQUE NOT NULL,
      label TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0,
      is_system INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS memories (
      id TEXT PRIMARY KEY,
      author_name TEXT,
      is_anonymous INTEGER NOT NULL DEFAULT 0,
      category_slug TEXT NOT NULL,
      message TEXT NOT NULL,
      emoji TEXT,
      photo_url TEXT,
      status TEXT NOT NULL DEFAULT 'pending',
      likes_count INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_memories_status_created
      ON memories (status, created_at DESC);

    CREATE INDEX IF NOT EXISTS idx_memories_category
      ON memories (category_slug);

    CREATE TABLE IF NOT EXISTS inside_jokes (
      id TEXT PRIMARY KEY,
      quote TEXT NOT NULL,
      author_name TEXT,
      heart_beats INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'approved',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS timeline_chapters (
      id TEXT PRIMARY KEY,
      step_number TEXT NOT NULL,
      title TEXT NOT NULL,
      subtitle TEXT NOT NULL,
      date_label TEXT NOT NULL,
      description TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS app_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
  `);

  const existingCategories = db.prepare('SELECT COUNT(*) as count FROM categories').get() as { count: number };
  if (existingCategories.count === 0) {
    const insertCategory = db.prepare(`
      INSERT INTO categories (id, slug, label, description, sort_order, is_system)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    for (const cat of DEFAULT_CATEGORIES) {
      insertCategory.run(...cat);
    }
  }

  db.prepare("DELETE FROM categories WHERE slug = 'classmates'").run();
  db.prepare(
    "UPDATE timeline_chapters SET title = 'La célébration Cardio P2 vitalia', date_label = 'Chapitre VI · Cardio P2 vitalia' WHERE id = 'chap-6' AND title = 'La célébration Cardiomania'",
  ).run();

  const existingJokes = db.prepare('SELECT COUNT(*) as count FROM inside_jokes').get() as { count: number };
  if (existingJokes.count === 0) {
    const insertJoke = db.prepare(`
      INSERT INTO inside_jokes (id, quote, author_name, heart_beats, status, created_at)
      VALUES (?, ?, ?, ?, 'approved', ?)
    `);
    const now = new Date().toISOString();
    for (const [id, quote, author, beats] of INITIAL_JOKES) {
      insertJoke.run(id, quote, author, beats, now);
    }
  }

  const existingTimeline = db.prepare('SELECT COUNT(*) as count FROM timeline_chapters').get() as { count: number };
  if (existingTimeline.count === 0) {
    const insertChapter = db.prepare(`
      INSERT INTO timeline_chapters (id, step_number, title, subtitle, date_label, description, sort_order)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    for (const ch of INITIAL_CHAPTERS) {
      insertChapter.run(...ch);
    }
  }

  const autoApproveSetting = db.prepare('SELECT value FROM app_settings WHERE key = ?').get('auto_approve_memories') as
    | { value: string }
    | undefined;
  if (!autoApproveSetting) {
    db.prepare('INSERT INTO app_settings (key, value) VALUES (?, ?)').run('auto_approve_memories', 'false');
  }
}

async function initPostgres(): Promise<void> {
  const pool = getPgPool();
  await pool.query(`
    CREATE TABLE IF NOT EXISTS categories (
      id TEXT PRIMARY KEY,
      slug TEXT UNIQUE NOT NULL,
      label TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0,
      is_system INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS memories (
      id TEXT PRIMARY KEY,
      author_name TEXT,
      is_anonymous INTEGER NOT NULL DEFAULT 0,
      category_slug TEXT NOT NULL,
      message TEXT NOT NULL,
      emoji TEXT,
      photo_url TEXT,
      status TEXT NOT NULL DEFAULT 'pending',
      likes_count INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_memories_status_created
      ON memories (status, created_at DESC);

    CREATE INDEX IF NOT EXISTS idx_memories_category
      ON memories (category_slug);

    CREATE TABLE IF NOT EXISTS inside_jokes (
      id TEXT PRIMARY KEY,
      quote TEXT NOT NULL,
      author_name TEXT,
      heart_beats INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'approved',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS timeline_chapters (
      id TEXT PRIMARY KEY,
      step_number TEXT NOT NULL,
      title TEXT NOT NULL,
      subtitle TEXT NOT NULL,
      date_label TEXT NOT NULL,
      description TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS app_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS uploaded_files (
      filename TEXT PRIMARY KEY,
      mime_type TEXT NOT NULL,
      data_base64 TEXT NOT NULL,
      size_bytes INTEGER NOT NULL,
      created_at TEXT NOT NULL
    );
  `);

  const catCount = await pool.query<{ count: string }>('SELECT COUNT(*)::text as count FROM categories');
  if (Number(catCount.rows[0]?.count || 0) === 0) {
    for (const cat of DEFAULT_CATEGORIES) {
      await pool.query(
        `INSERT INTO categories (id, slug, label, description, sort_order, is_system)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (id) DO NOTHING`,
        [...cat],
      );
    }
  }

  await pool.query("DELETE FROM categories WHERE slug = 'classmates'");

  const jokeCount = await pool.query<{ count: string }>('SELECT COUNT(*)::text as count FROM inside_jokes');
  if (Number(jokeCount.rows[0]?.count || 0) === 0) {
    const now = new Date().toISOString();
    for (const [id, quote, author, beats] of INITIAL_JOKES) {
      await pool.query(
        `INSERT INTO inside_jokes (id, quote, author_name, heart_beats, status, created_at)
         VALUES ($1, $2, $3, $4, 'approved', $5)
         ON CONFLICT (id) DO NOTHING`,
        [id, quote, author, beats, now],
      );
    }
  }

  const chapCount = await pool.query<{ count: string }>('SELECT COUNT(*)::text as count FROM timeline_chapters');
  if (Number(chapCount.rows[0]?.count || 0) === 0) {
    for (const ch of INITIAL_CHAPTERS) {
      await pool.query(
        `INSERT INTO timeline_chapters (id, step_number, title, subtitle, date_label, description, sort_order)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT (id) DO NOTHING`,
        [...ch],
      );
    }
  }

  await pool.query(
    `INSERT INTO app_settings (key, value) VALUES ('auto_approve_memories', 'false')
     ON CONFLICT (key) DO NOTHING`,
  );
}

export async function ensureDbReady(): Promise<void> {
  if (!initPromise) {
    initPromise = (getStorageMode() === 'postgres' ? initPostgres() : initSqlite()).catch((err) => {
      initPromise = null;
      throw err;
    });
  }
  await initPromise;
}

export async function getSetting(key: string): Promise<string | null> {
  await ensureDbReady();
  if (getStorageMode() === 'postgres') {
    const res = await getPgPool().query<{ value: string }>(
      'SELECT value FROM app_settings WHERE key = $1',
      [key],
    );
    return res.rows[0]?.value ?? null;
  }
  const row = (await getSqlite()).prepare('SELECT value FROM app_settings WHERE key = ?').get(key) as
    | { value: string }
    | undefined;
  return row ? row.value : null;
}

export async function setSetting(key: string, value: string): Promise<void> {
  await ensureDbReady();
  if (getStorageMode() === 'postgres') {
    await getPgPool().query(
      `INSERT INTO app_settings (key, value) VALUES ($1, $2)
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`,
      [key, value],
    );
    return;
  }
  (await getSqlite())
    .prepare(
      `INSERT INTO app_settings (key, value) VALUES (?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
    )
    .run(key, value);
}

export async function claimAdminPasswordHash(hash: string): Promise<boolean> {
  await ensureDbReady();
  if (getStorageMode() === 'postgres') {
    const res = await getPgPool().query(
      `INSERT INTO app_settings (key, value) VALUES ('admin_password_hash', $1)
       ON CONFLICT (key) DO NOTHING
       RETURNING key`,
      [hash],
    );
    return (res.rowCount ?? 0) > 0;
  }
  const res = (await getSqlite())
    .prepare(
      `INSERT OR IGNORE INTO app_settings (key, value) VALUES ('admin_password_hash', ?)`,
    )
    .run(hash);
  return Number(res.changes) > 0;
}

export async function getOrCreateSigningSecret(): Promise<string> {
  const envSecret = process.env.SESSION_SECRET?.trim();
  if (envSecret) return envSecret;

  await ensureDbReady();
  const existing = await getSetting('session_signing_secret');
  if (existing) return existing;

  const generated = crypto.randomBytes(32).toString('hex');
  if (getStorageMode() === 'postgres') {
    await getPgPool().query(
      `INSERT INTO app_settings (key, value) VALUES ('session_signing_secret', $1)
       ON CONFLICT (key) DO NOTHING`,
      [generated],
    );
  } else {
    (await getSqlite())
      .prepare(`INSERT OR IGNORE INTO app_settings (key, value) VALUES ('session_signing_secret', ?)`)
      .run(generated);
  }
  return (await getSetting('session_signing_secret')) || generated;
}

export async function listCategories(): Promise<CategoryRow[]> {
  await ensureDbReady();
  if (getStorageMode() === 'postgres') {
    const res = await getPgPool().query<CategoryRow>(
      'SELECT id, slug, label, description, sort_order, is_system FROM categories ORDER BY sort_order ASC, label ASC',
    );
    return res.rows;
  }
  return (await getSqlite())
    .prepare('SELECT id, slug, label, description, sort_order, is_system FROM categories ORDER BY sort_order ASC, label ASC')
    .all() as unknown as CategoryRow[];
}

export async function getCategoryBySlug(slug: string): Promise<CategoryRow | undefined> {
  await ensureDbReady();
  if (getStorageMode() === 'postgres') {
    const res = await getPgPool().query<CategoryRow>(
      'SELECT id, slug, label, description, sort_order, is_system FROM categories WHERE slug = $1',
      [slug],
    );
    return res.rows[0];
  }
  return (await getSqlite())
    .prepare('SELECT id, slug, label, description, sort_order, is_system FROM categories WHERE slug = ?')
    .get(slug) as unknown as CategoryRow | undefined;
}

export async function getCategoryById(id: string): Promise<CategoryRow | undefined> {
  await ensureDbReady();
  if (getStorageMode() === 'postgres') {
    const res = await getPgPool().query<CategoryRow>(
      'SELECT id, slug, label, description, sort_order, is_system FROM categories WHERE id = $1',
      [id],
    );
    return res.rows[0];
  }
  return (await getSqlite())
    .prepare('SELECT id, slug, label, description, sort_order, is_system FROM categories WHERE id = ?')
    .get(id) as unknown as CategoryRow | undefined;
}

export async function createCategory(label: string, slug: string, description: string): Promise<CategoryRow> {
  await ensureDbReady();
  const id = generateId('cat');
  if (getStorageMode() === 'postgres') {
    const pool = getPgPool();
    const maxRes = await pool.query<{ maxorder: number }>(
      'SELECT COALESCE(MAX(sort_order), 0)::int as maxorder FROM categories',
    );
    const nextOrder = (maxRes.rows[0]?.maxorder ?? 0) + 1;
    const inserted = await pool.query<CategoryRow>(
      `INSERT INTO categories (id, slug, label, description, sort_order, is_system)
       VALUES ($1, $2, $3, $4, $5, 0)
       RETURNING id, slug, label, description, sort_order, is_system`,
      [id, slug, label, description, nextOrder],
    );
    return inserted.rows[0];
  }

  const db = await getSqlite();
  const maxOrder = db.prepare('SELECT COALESCE(MAX(sort_order), 0) as maxOrder FROM categories').get() as {
    maxOrder: number;
  };
  db.prepare(
    'INSERT INTO categories (id, slug, label, description, sort_order, is_system) VALUES (?, ?, ?, ?, ?, 0)',
  ).run(id, slug, label, description, maxOrder.maxOrder + 1);
  return db.prepare('SELECT * FROM categories WHERE id = ?').get(id) as unknown as CategoryRow;
}

export async function countMemoriesInCategory(slug: string): Promise<number> {
  await ensureDbReady();
  if (getStorageMode() === 'postgres') {
    const res = await getPgPool().query<{ count: string }>(
      'SELECT COUNT(*)::text as count FROM memories WHERE category_slug = $1',
      [slug],
    );
    return Number(res.rows[0]?.count || 0);
  }
  const row = (await getSqlite())
    .prepare('SELECT COUNT(*) as count FROM memories WHERE category_slug = ?')
    .get(slug) as { count: number };
  return row.count;
}

export async function deleteCategory(id: string): Promise<void> {
  await ensureDbReady();
  if (getStorageMode() === 'postgres') {
    await getPgPool().query('DELETE FROM categories WHERE id = $1', [id]);
    return;
  }
  (await getSqlite()).prepare('DELETE FROM categories WHERE id = ?').run(id);
}

export async function listApprovedMemories(opts: {
  category?: string;
  search?: string;
  limit: number;
  offset: number;
}): Promise<{ memories: MemoryRow[]; total: number }> {
  await ensureDbReady();
  const { category, search, limit, offset } = opts;

  if (getStorageMode() === 'postgres') {
    const pool = getPgPool();
    const conditions: string[] = ["status = 'approved'"];
    const params: unknown[] = [];

    if (category && category !== 'all') {
      params.push(category);
      conditions.push(`category_slug = $${params.length}`);
    }
    if (search) {
      params.push(`%${search}%`);
      const p = `$${params.length}`;
      conditions.push(`(LOWER(message) LIKE LOWER(${p}) OR LOWER(COALESCE(author_name, '')) LIKE LOWER(${p}))`);
    }

    const where = `WHERE ${conditions.join(' AND ')}`;
    const countRes = await pool.query<{ total: string }>(
      `SELECT COUNT(*)::text as total FROM memories ${where}`,
      params,
    );
    const total = Number(countRes.rows[0]?.total || 0);

    const dataParams = [...params, limit, offset];
    const rowsRes = await pool.query<MemoryRow>(
      `SELECT * FROM memories ${where} ORDER BY created_at DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      dataParams,
    );
    return { memories: rowsRes.rows, total };
  }

  const db = await getSqlite();
  const conditions: string[] = ["status = 'approved'"];
  const params: (string | number)[] = [];

  if (category && category !== 'all') {
    conditions.push('category_slug = ?');
    params.push(category);
  }
  if (search) {
    conditions.push("(LOWER(message) LIKE LOWER(?) OR LOWER(COALESCE(author_name, '')) LIKE LOWER(?))");
    params.push(`%${search}%`, `%${search}%`);
  }

  const whereClause = `WHERE ${conditions.join(' AND ')}`;
  const countRow = db.prepare(`SELECT COUNT(*) as total FROM memories ${whereClause}`).get(...params) as {
    total: number;
  };
  const memories = db
    .prepare(`SELECT * FROM memories ${whereClause} ORDER BY created_at DESC LIMIT ? OFFSET ?`)
    .all(...params, limit, offset) as unknown as MemoryRow[];
  return { memories, total: countRow.total };
}

export async function listAllMemories(): Promise<MemoryRow[]> {
  await ensureDbReady();
  if (getStorageMode() === 'postgres') {
    const res = await getPgPool().query<MemoryRow>('SELECT * FROM memories ORDER BY created_at DESC');
    return res.rows;
  }
  return (await getSqlite())
    .prepare('SELECT * FROM memories ORDER BY created_at DESC')
    .all() as unknown as MemoryRow[];
}

export async function getMemoryById(id: string): Promise<MemoryRow | undefined> {
  await ensureDbReady();
  if (getStorageMode() === 'postgres') {
    const res = await getPgPool().query<MemoryRow>('SELECT * FROM memories WHERE id = $1', [id]);
    return res.rows[0];
  }
  return (await getSqlite()).prepare('SELECT * FROM memories WHERE id = ?').get(id) as unknown as MemoryRow | undefined;
}

export async function createMemory(input: {
  authorName: string | null;
  isAnonymous: number;
  categorySlug: string;
  message: string;
  emoji: string | null;
  photoUrl: string | null;
  status: string;
}): Promise<MemoryRow> {
  await ensureDbReady();
  const id = generateId('mem');
  const createdAt = new Date().toISOString();

  if (getStorageMode() === 'postgres') {
    const res = await getPgPool().query<MemoryRow>(
      `INSERT INTO memories (id, author_name, is_anonymous, category_slug, message, emoji, photo_url, status, likes_count, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 0, $9)
       RETURNING *`,
      [
        id,
        input.authorName,
        input.isAnonymous,
        input.categorySlug,
        input.message,
        input.emoji,
        input.photoUrl,
        input.status,
        createdAt,
      ],
    );
    return res.rows[0];
  }

  const db = await getSqlite();
  db.prepare(
    `INSERT INTO memories (id, author_name, is_anonymous, category_slug, message, emoji, photo_url, status, likes_count, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`,
  ).run(
    id,
    input.authorName,
    input.isAnonymous,
    input.categorySlug,
    input.message,
    input.emoji,
    input.photoUrl,
    input.status,
    createdAt,
  );
  return db.prepare('SELECT * FROM memories WHERE id = ?').get(id) as unknown as MemoryRow;
}

export async function updateMemoryAdmin(
  id: string,
  status: string,
  photoUrl: string | null,
): Promise<MemoryRow | undefined> {
  await ensureDbReady();
  if (getStorageMode() === 'postgres') {
    const res = await getPgPool().query<MemoryRow>(
      'UPDATE memories SET status = $1, photo_url = $2 WHERE id = $3 RETURNING *',
      [status, photoUrl, id],
    );
    return res.rows[0];
  }
  const db = await getSqlite();
  db.prepare('UPDATE memories SET status = ?, photo_url = ? WHERE id = ?').run(status, photoUrl, id);
  return db.prepare('SELECT * FROM memories WHERE id = ?').get(id) as unknown as MemoryRow | undefined;
}

export async function deleteMemory(id: string): Promise<boolean> {
  await ensureDbReady();
  if (getStorageMode() === 'postgres') {
    const res = await getPgPool().query('DELETE FROM memories WHERE id = $1', [id]);
    return (res.rowCount ?? 0) > 0;
  }
  const res = (await getSqlite()).prepare('DELETE FROM memories WHERE id = ?').run(id);
  return Number(res.changes) > 0;
}

export async function incrementMemoryHeart(id: string): Promise<{ id: string; likes_count: number } | null> {
  await ensureDbReady();
  if (getStorageMode() === 'postgres') {
    const res = await getPgPool().query<{ id: string; likes_count: number }>(
      "UPDATE memories SET likes_count = likes_count + 1 WHERE id = $1 AND status = 'approved' RETURNING id, likes_count",
      [id],
    );
    return res.rows[0] || null;
  }
  const db = await getSqlite();
  const res = db
    .prepare("UPDATE memories SET likes_count = likes_count + 1 WHERE id = ? AND status = 'approved'")
    .run(id);
  if (Number(res.changes) === 0) return null;
  return db.prepare('SELECT id, likes_count FROM memories WHERE id = ?').get(id) as {
    id: string;
    likes_count: number;
  };
}

export async function listApprovedJokes(): Promise<JokeRow[]> {
  await ensureDbReady();
  if (getStorageMode() === 'postgres') {
    const res = await getPgPool().query<JokeRow>(
      "SELECT * FROM inside_jokes WHERE status = 'approved' ORDER BY created_at DESC",
    );
    return res.rows;
  }
  return (await getSqlite())
    .prepare("SELECT * FROM inside_jokes WHERE status = 'approved' ORDER BY created_at DESC")
    .all() as unknown as JokeRow[];
}

export async function listAllJokes(): Promise<JokeRow[]> {
  await ensureDbReady();
  if (getStorageMode() === 'postgres') {
    const res = await getPgPool().query<JokeRow>('SELECT * FROM inside_jokes ORDER BY created_at DESC');
    return res.rows;
  }
  return (await getSqlite())
    .prepare('SELECT * FROM inside_jokes ORDER BY created_at DESC')
    .all() as unknown as JokeRow[];
}

export async function createJoke(quote: string, authorName: string | null): Promise<JokeRow> {
  await ensureDbReady();
  const id = generateId('joke');
  const createdAt = new Date().toISOString();
  if (getStorageMode() === 'postgres') {
    const res = await getPgPool().query<JokeRow>(
      `INSERT INTO inside_jokes (id, quote, author_name, heart_beats, status, created_at)
       VALUES ($1, $2, $3, 0, 'approved', $4)
       RETURNING *`,
      [id, quote, authorName, createdAt],
    );
    return res.rows[0];
  }
  const db = await getSqlite();
  db.prepare(
    `INSERT INTO inside_jokes (id, quote, author_name, heart_beats, status, created_at)
     VALUES (?, ?, ?, 0, 'approved', ?)`,
  ).run(id, quote, authorName, createdAt);
  return db.prepare('SELECT * FROM inside_jokes WHERE id = ?').get(id) as unknown as JokeRow;
}

export async function incrementJokeBeat(id: string): Promise<{ id: string; heart_beats: number } | null> {
  await ensureDbReady();
  if (getStorageMode() === 'postgres') {
    const res = await getPgPool().query<{ id: string; heart_beats: number }>(
      "UPDATE inside_jokes SET heart_beats = heart_beats + 1 WHERE id = $1 AND status = 'approved' RETURNING id, heart_beats",
      [id],
    );
    return res.rows[0] || null;
  }
  const db = await getSqlite();
  const res = db
    .prepare("UPDATE inside_jokes SET heart_beats = heart_beats + 1 WHERE id = ? AND status = 'approved'")
    .run(id);
  if (Number(res.changes) === 0) return null;
  return db.prepare('SELECT id, heart_beats FROM inside_jokes WHERE id = ?').get(id) as {
    id: string;
    heart_beats: number;
  };
}

export async function deleteJoke(id: string): Promise<boolean> {
  await ensureDbReady();
  if (getStorageMode() === 'postgres') {
    const res = await getPgPool().query('DELETE FROM inside_jokes WHERE id = $1', [id]);
    return (res.rowCount ?? 0) > 0;
  }
  const res = (await getSqlite()).prepare('DELETE FROM inside_jokes WHERE id = ?').run(id);
  return Number(res.changes) > 0;
}

export async function listTimeline(): Promise<TimelineRow[]> {
  await ensureDbReady();
  if (getStorageMode() === 'postgres') {
    const res = await getPgPool().query<TimelineRow>(
      'SELECT id, step_number, title, subtitle, date_label, description, sort_order FROM timeline_chapters ORDER BY sort_order ASC',
    );
    return res.rows;
  }
  return (await getSqlite())
    .prepare('SELECT id, step_number, title, subtitle, date_label, description, sort_order FROM timeline_chapters ORDER BY sort_order ASC')
    .all() as unknown as TimelineRow[];
}

export async function updateTimelineChapter(
  id: string,
  title: string,
  subtitle: string,
  dateLabel: string,
  description: string,
): Promise<TimelineRow | undefined> {
  await ensureDbReady();
  if (getStorageMode() === 'postgres') {
    const res = await getPgPool().query<TimelineRow>(
      'UPDATE timeline_chapters SET title = $1, subtitle = $2, date_label = $3, description = $4 WHERE id = $5 RETURNING *',
      [title, subtitle, dateLabel, description, id],
    );
    return res.rows[0];
  }
  const db = await getSqlite();
  const res = db
    .prepare('UPDATE timeline_chapters SET title = ?, subtitle = ?, date_label = ?, description = ? WHERE id = ?')
    .run(title, subtitle, dateLabel, description, id);
  if (Number(res.changes) === 0) return undefined;
  return db.prepare('SELECT * FROM timeline_chapters WHERE id = ?').get(id) as unknown as TimelineRow;
}

export async function saveUploadedFile(filename: string, mimeType: string, buffer: Buffer): Promise<void> {
  await ensureDbReady();
  if (getStorageMode() === 'postgres') {
    const createdAt = new Date().toISOString();
    await getPgPool().query(
      `INSERT INTO uploaded_files (filename, mime_type, data_base64, size_bytes, created_at)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (filename) DO UPDATE SET mime_type = EXCLUDED.mime_type, data_base64 = EXCLUDED.data_base64, size_bytes = EXCLUDED.size_bytes`,
      [filename, mimeType, buffer.toString('base64'), buffer.length, createdAt],
    );
    return;
  }

  if (!fs.existsSync(LOCAL_UPLOADS_DIR)) {
    fs.mkdirSync(LOCAL_UPLOADS_DIR, { recursive: true });
  }
  const targetPath = path.resolve(LOCAL_UPLOADS_DIR, filename);
  if (!targetPath.startsWith(LOCAL_UPLOADS_DIR + path.sep)) {
    throw new Error('Chemin de fichier invalide.');
  }
  fs.writeFileSync(targetPath, buffer);
}

export async function readUploadedFile(
  filename: string,
): Promise<{ buffer: Buffer; mimeType: string } | null> {
  await ensureDbReady();
  if (getStorageMode() === 'postgres') {
    const res = await getPgPool().query<{ mime_type: string; data_base64: string }>(
      'SELECT mime_type, data_base64 FROM uploaded_files WHERE filename = $1',
      [filename],
    );
    const row = res.rows[0];
    if (!row) return null;
    return {
      buffer: Buffer.from(row.data_base64, 'base64'),
      mimeType: row.mime_type,
    };
  }

  const targetPath = path.resolve(LOCAL_UPLOADS_DIR, filename);
  if (!targetPath.startsWith(LOCAL_UPLOADS_DIR + path.sep) || !fs.existsSync(targetPath)) {
    return null;
  }
  const ext = path.extname(filename).toLowerCase();
  const mimeType = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
  return {
    buffer: fs.readFileSync(targetPath),
    mimeType,
  };
}

export async function listUploadedFiles(): Promise<UploadedFileMeta[]> {
  await ensureDbReady();
  if (getStorageMode() === 'postgres') {
    const res = await getPgPool().query<{ filename: string; size_bytes: number; created_at: string }>(
      'SELECT filename, size_bytes, created_at FROM uploaded_files ORDER BY created_at DESC',
    );
    return res.rows.map((r) => ({
      filename: r.filename,
      url: `/uploads/${r.filename}`,
      sizeBytes: Number(r.size_bytes),
      createdAt: r.created_at,
    }));
  }

  const files = fs.existsSync(LOCAL_UPLOADS_DIR) ? fs.readdirSync(LOCAL_UPLOADS_DIR) : [];
  return files
    .filter((f) => /^[a-zA-Z0-9_-]+\.(jpg|png|webp)$/.test(f))
    .map((filename) => {
      const fullPath = path.resolve(LOCAL_UPLOADS_DIR, filename);
      const stat = fs.statSync(fullPath);
      return {
        filename,
        url: `/uploads/${filename}`,
        sizeBytes: stat.size,
        createdAt: stat.birthtime.toISOString(),
      };
    });
}

export async function deleteUploadedFileAndReferences(filename: string): Promise<void> {
  await ensureDbReady();
  const photoUrl = `/uploads/${filename}`;
  if (getStorageMode() === 'postgres') {
    const pool = getPgPool();
    await pool.query('DELETE FROM uploaded_files WHERE filename = $1', [filename]);
    await pool.query('UPDATE memories SET photo_url = NULL WHERE photo_url = $1', [photoUrl]);
    return;
  }

  const targetPath = path.resolve(LOCAL_UPLOADS_DIR, filename);
  if (!targetPath.startsWith(LOCAL_UPLOADS_DIR + path.sep)) {
    throw new Error('Accès refusé.');
  }
  if (fs.existsSync(targetPath)) {
    fs.unlinkSync(targetPath);
  }
  (await getSqlite()).prepare('UPDATE memories SET photo_url = NULL WHERE photo_url = ?').run(photoUrl);
}
