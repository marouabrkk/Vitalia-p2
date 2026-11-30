import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_PATH = path.join(DATA_DIR, 'cardiomania.db');

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

export const db = new DatabaseSync(DB_PATH);

// Enable WAL mode and busy timeout for smooth concurrent QR submissions during the celebration
db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA busy_timeout = 5000;
  PRAGMA foreign_keys = ON;
`);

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

function seedInitialData() {
  const existingCategories = db.prepare('SELECT COUNT(*) as count FROM categories').get() as { count: number };
  if (existingCategories.count === 0) {
    const insertCategory = db.prepare(`
      INSERT INTO categories (id, slug, label, description, sort_order, is_system)
      VALUES (?, ?, ?, ?, ?, ?)
    `);

    const defaultCategories = [
      ['cat-teachers', 'teachers', 'Un mot pour nos enseignants', 'Remerciements et hommages à nos professeurs et encadrants.', 1, 1],
      ['cat-favorite', 'favorite', 'Mon meilleur souvenir', 'Un instant gravé durant ce module de cardiologie.', 2, 1],
      ['cat-funny', 'funny', 'Moment drôle en cardio', 'Anecdotes, fous rires en amphithéâtre ou en stage.', 3, 1],
      ['cat-future', 'future', 'Aux futurs étudiants', 'Conseils et encouragements pour les prochaines promotions.', 4, 1],
      ['cat-confession', 'confession', 'Confession anonyme', 'Un aveu sincère déposé sous le sceau du secret.', 5, 1],
    ] as const;

    for (const cat of defaultCategories) {
      insertCategory.run(...cat);
    }
  }

  // Ensure removed category and updated title are reflected in existing persisted databases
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
    const initialJokes = [
      ['joke-1', 'On est venus étudier le cœur, on repart avec des palpitations.', 'Promotion Cardio 2026', 18],
      ['joke-2', 'L’ECG nous a diagnostiqués en détresse émotionnelle.', 'Promotion Cardio 2026', 24],
      ['joke-3', 'ST+, ST−, mais toujours positifs dans la vie.', 'Promotion Cardio 2026', 31],
      ['joke-4', 'Notre fréquence cardiaque augmente rien qu’en entendant le mot QCM.', 'Promotion Cardio 2026', 29],
    ] as const;

    for (const [id, quote, author, beats] of initialJokes) {
      insertJoke.run(id, quote, author, beats, now);
    }
  }

  const existingTimeline = db.prepare('SELECT COUNT(*) as count FROM timeline_chapters').get() as { count: number };
  if (existingTimeline.count === 0) {
    const insertChapter = db.prepare(`
      INSERT INTO timeline_chapters (id, step_number, title, subtitle, date_label, description, sort_order)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    const chapters = [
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
    ] as const;

    for (const ch of chapters) {
      insertChapter.run(...ch);
    }
  }

  const autoApproveSetting = db.prepare('SELECT value FROM app_settings WHERE key = ?').get('auto_approve_memories') as { value: string } | undefined;
  if (!autoApproveSetting) {
    db.prepare('INSERT INTO app_settings (key, value) VALUES (?, ?)').run('auto_approve_memories', 'false');
  }
}

seedInitialData();

export function getSetting(key: string): string | null {
  const row = db.prepare('SELECT value FROM app_settings WHERE key = ?').get(key) as { value: string } | undefined;
  return row ? row.value : null;
}

export function setSetting(key: string, value: string): void {
  db.prepare(`
    INSERT INTO app_settings (key, value) VALUES (?, ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value
  `).run(key, value);
}

export function isSupabaseConfigured(): boolean {
  return Boolean(process.env.SUPABASE_URL?.trim() && process.env.SUPABASE_SERVICE_ROLE_KEY?.trim());
}

export function generateId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID()}`;
}
