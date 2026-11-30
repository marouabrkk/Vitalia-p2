import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import express, { type Request, type Response, type NextFunction } from 'express';
import dotenv from 'dotenv';
import { createServer as createViteServer } from 'vite';
import { db, generateId, getSetting, isSupabaseConfigured, setSetting } from './server/db.ts';

dotenv.config();

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';
const UPLOADS_DIR = path.resolve(process.cwd(), 'uploads');
const DIST_DIR = path.resolve(process.cwd(), 'dist');
const DEFAULT_HERO_PHOTO = '/src/assets/images/hero_sculptural_heart_1796073607970.jpg';
const DEFAULT_TRIBUTE_PHOTO = '/src/assets/images/tribute_amphitheater_1796073608769.jpg';

if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

// Ephemeral fallback signing key if SESSION_SECRET is unset (kept in memory only)
const SIGNING_SECRET = process.env.SESSION_SECRET?.trim() || crypto.randomBytes(32).toString('hex');
const TOKEN_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyScryptPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, originalHex] = parts;
  const derivedBuf = crypto.scryptSync(password, salt, 64);
  const originalBuf = Buffer.from(originalHex, 'hex');
  if (derivedBuf.length !== originalBuf.length) return false;
  return crypto.timingSafeEqual(derivedBuf, originalBuf);
}

function timingSafeTextEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function issueAdminToken(): string {
  const payload = Buffer.from(
    JSON.stringify({
      role: 'admin',
      iat: Date.now(),
      exp: Date.now() + TOKEN_TTL_MS,
      nonce: crypto.randomBytes(8).toString('hex'),
    }),
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', SIGNING_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyAdminToken(token: string): boolean {
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', SIGNING_SECRET).update(payload).digest('base64url');
  if (!timingSafeTextEqual(sig, expectedSig)) return false;

  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      role?: string;
      exp?: number;
    };
    return parsed.role === 'admin' && typeof parsed.exp === 'number' && parsed.exp > Date.now();
  } catch {
    return false;
  }
}

function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentification administrateur requise.' });
    return;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!verifyAdminToken(token)) {
    res.status(401).json({ error: 'Session expirée ou invalide.' });
    return;
  }
  next();
}

function detectImageType(buffer: Buffer): { mime: string; ext: string } | null {
  if (buffer.length < 12) return null;
  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { mime: 'image/jpeg', ext: 'jpg' };
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return { mime: 'image/png', ext: 'png' };
  }
  // WebP: RIFF .... WEBP
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { mime: 'image/webp', ext: 'webp' };
  }
  return null;
}

function sanitizeSafePhotoUrl(raw: unknown): string | null {
  if (typeof raw !== 'string' || !raw.trim()) return null;
  const trimmed = raw.trim();
  if (/^\/uploads\/[a-zA-Z0-9_-]+\.(jpg|jpeg|png|webp)$/.test(trimmed)) {
    return trimmed;
  }
  return null;
}

function slugifyCategory(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
}

async function startServer() {
  const app = express();
  app.set('trust proxy', true);
  app.use(express.json({ limit: '7mb' }));

  // Serve validated uploaded photos safely with path confinement
  app.get('/uploads/:filename', (req: Request, res: Response) => {
    const filename = path.basename(String(req.params.filename || ''));
    if (!/^[a-zA-Z0-9_-]+\.(jpg|png|webp)$/.test(filename)) {
      res.status(400).json({ error: 'Nom de fichier invalide.' });
      return;
    }
    const resolvedPath = path.resolve(UPLOADS_DIR, filename);
    if (!resolvedPath.startsWith(UPLOADS_DIR + path.sep)) {
      res.status(403).json({ error: 'Accès refusé.' });
      return;
    }
    if (!fs.existsSync(resolvedPath)) {
      res.status(404).json({ error: 'Image introuvable.' });
      return;
    }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.sendFile(resolvedPath);
  });

  // Health & public config
  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, timestamp: new Date().toISOString() });
  });

  app.get('/api/config', (req: Request, res: Response) => {
    const autoApprove = getSetting('auto_approve_memories') === 'true';
    const envUrl = process.env.APP_URL && process.env.APP_URL !== 'MY_APP_URL' ? process.env.APP_URL : '';
    const forwardedHost = req.get('x-forwarded-host') || req.get('host');
    const protocol = req.get('x-forwarded-proto') || req.protocol || 'https';
    const computedUrl = forwardedHost ? `${protocol}://${forwardedHost}` : '';

    res.json({
      storageMode: isSupabaseConfigured() ? 'supabase' : 'sqlite',
      autoApprove,
      appUrl: envUrl || computedUrl,
      heroPhotoUrl: getSetting('hero_photo_url') || DEFAULT_HERO_PHOTO,
      tributePhotoUrl: getSetting('tribute_photo_url') || DEFAULT_TRIBUTE_PHOTO,
    });
  });

  // Public Categories
  app.get('/api/categories', (_req: Request, res: Response) => {
    const rows = db.prepare('SELECT id, slug, label, description, sort_order, is_system FROM categories ORDER BY sort_order ASC, label ASC').all();
    res.json({ categories: rows });
  });

  // Public Approved Memories with search, category filter, and pagination
  app.get('/api/memories', (req: Request, res: Response) => {
    const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const limit = Math.min(Math.max(Number(req.query.limit) || 12, 1), 60);
    const offset = Math.max(Number(req.query.offset) || 0, 0);

    const conditions: string[] = ["status = 'approved'"];
    const params: (string | number)[] = [];

    if (category && category !== 'all') {
      conditions.push('category_slug = ?');
      params.push(category);
    }

    if (search) {
      conditions.push('(message LIKE ? OR COALESCE(author_name, \'\') LIKE ?)');
      const term = `%${search}%`;
      params.push(term, term);
    }

    const whereClause = conditions.join(' AND ');
    const countRow = db
      .prepare(`SELECT COUNT(*) as total FROM memories WHERE ${whereClause}`)
      .get(...params) as { total: number };

    const memories = db
      .prepare(
        `SELECT id, author_name, is_anonymous, category_slug, message, emoji, photo_url, status, likes_count, created_at
         FROM memories
         WHERE ${whereClause}
         ORDER BY created_at DESC
         LIMIT ? OFFSET ?`,
      )
      .all(...params, limit, offset);

    res.json({
      memories,
      total: countRow.total,
      hasMore: offset + memories.length < countRow.total,
    });
  });

  // Submit a new memory
  app.post('/api/memories', (req: Request, res: Response) => {
    const body = req.body as Record<string, unknown>;
    const rawMessage = typeof body.message === 'string' ? body.message.trim() : '';
    const rawName = typeof body.author_name === 'string' ? body.author_name.trim() : '';
    const isAnonymous = Boolean(body.is_anonymous);
    const categorySlug = typeof body.category_slug === 'string' ? body.category_slug.trim() : '';
    const rawEmoji = typeof body.emoji === 'string' ? body.emoji.trim().slice(0, 8) : null;
    const safePhotoUrl = sanitizeSafePhotoUrl(body.photo_url);

    if (rawMessage.length < 3 || rawMessage.length > 1200) {
      res.status(400).json({ error: 'Le message doit contenir entre 3 et 1 200 caractères.' });
      return;
    }

    if (rawName.length > 80) {
      res.status(400).json({ error: 'Le prénom ou surnom ne doit pas dépasser 80 caractères.' });
      return;
    }

    const categoryExists = db.prepare('SELECT slug FROM categories WHERE slug = ?').get(categorySlug);
    if (!categoryExists) {
      res.status(400).json({ error: 'Catégorie sélectionnée invalide.' });
      return;
    }

    const autoApprove = getSetting('auto_approve_memories') === 'true';
    const status = autoApprove ? 'approved' : 'pending';
    const id = generateId('mem');
    const createdAt = new Date().toISOString();
    const storedName = isAnonymous || !rawName ? null : rawName;

    db.prepare(
      `INSERT INTO memories (id, author_name, is_anonymous, category_slug, message, emoji, photo_url, status, likes_count, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`,
    ).run(id, storedName, isAnonymous ? 1 : 0, categorySlug, rawMessage, rawEmoji || null, safePhotoUrl, status, createdAt);

    const created = db.prepare('SELECT * FROM memories WHERE id = ?').get(id);
    res.status(201).json({
      memory: created,
      autoApproved: autoApprove,
    });
  });

  // Heart reaction on a memory
  app.post('/api/memories/:id/heart', (req: Request, res: Response) => {
    const id = String(req.params.id || '');
    const result = db
      .prepare("UPDATE memories SET likes_count = likes_count + 1 WHERE id = ? AND status = 'approved'")
      .run(id);

    if (result.changes === 0) {
      res.status(404).json({ error: 'Souvenir introuvable.' });
      return;
    }

    const updated = db.prepare('SELECT id, likes_count FROM memories WHERE id = ?').get(id);
    res.json(updated);
  });

  // Upload photo (validated magic bytes + size limit)
  app.post('/api/upload', (req: Request, res: Response) => {
    const body = req.body as Record<string, unknown>;
    const dataUrl = typeof body.dataUrl === 'string' ? body.dataUrl : '';

    const match = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
    if (!match) {
      res.status(400).json({ error: 'Format d’image non pris en charge. Utilisez JPG, PNG ou WebP.' });
      return;
    }

    const buffer = Buffer.from(match[2], 'base64');
    if (buffer.length === 0 || buffer.length > 4 * 1024 * 1024) {
      res.status(400).json({ error: 'La taille de l’image doit être inférieure à 4 Mo.' });
      return;
    }

    const detected = detectImageType(buffer);
    if (!detected) {
      res.status(400).json({ error: 'Le fichier ne correspond pas à une image valide (JPG, PNG ou WebP).' });
      return;
    }

    const safeFilename = `${crypto.randomUUID()}.${detected.ext}`;
    const targetPath = path.resolve(UPLOADS_DIR, safeFilename);
    if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) {
      res.status(403).json({ error: 'Chemin de fichier invalide.' });
      return;
    }

    fs.writeFileSync(targetPath, buffer);
    res.status(201).json({ photoUrl: `/uploads/${safeFilename}` });
  });

  // Inside Jokes endpoints
  app.get('/api/jokes', (_req: Request, res: Response) => {
    const jokes = db
      .prepare("SELECT id, quote, author_name, heart_beats, status, created_at FROM inside_jokes WHERE status = 'approved' ORDER BY created_at DESC")
      .all();
    res.json({ jokes });
  });

  app.post('/api/jokes', (req: Request, res: Response) => {
    const body = req.body as Record<string, unknown>;
    const quote = typeof body.quote === 'string' ? body.quote.trim() : '';
    const authorName = typeof body.author_name === 'string' ? body.author_name.trim().slice(0, 60) : '';

    if (quote.length < 5 || quote.length > 280) {
      res.status(400).json({ error: 'La phrase doit contenir entre 5 et 280 caractères.' });
      return;
    }

    const id = generateId('joke');
    const createdAt = new Date().toISOString();
    db.prepare(
      `INSERT INTO inside_jokes (id, quote, author_name, heart_beats, status, created_at)
       VALUES (?, ?, ?, 1, 'approved', ?)`,
    ).run(id, quote, authorName || 'Anonyme en cardio', createdAt);

    const joke = db.prepare('SELECT * FROM inside_jokes WHERE id = ?').get(id);
    res.status(201).json({ joke });
  });

  app.post('/api/jokes/:id/pulse', (req: Request, res: Response) => {
    const id = String(req.params.id || '');
    const result = db.prepare('UPDATE inside_jokes SET heart_beats = heart_beats + 1 WHERE id = ?').run(id);
    if (result.changes === 0) {
      res.status(404).json({ error: 'Citation introuvable.' });
      return;
    }
    const updated = db.prepare('SELECT id, heart_beats FROM inside_jokes WHERE id = ?').get(id);
    res.json(updated);
  });

  // Timeline Chapters
  app.get('/api/timeline', (_req: Request, res: Response) => {
    const chapters = db
      .prepare('SELECT id, step_number, title, subtitle, date_label, description, sort_order FROM timeline_chapters ORDER BY sort_order ASC')
      .all();
    res.json({ chapters });
  });

  // ---------------- ADMIN AUTH & MODERATION ----------------

  app.get('/api/admin/status', (_req: Request, res: Response) => {
    const envPass = process.env.ADMIN_PASSCODE?.trim();
    const storedHash = getSetting('admin_password_hash');
    res.json({
      envConfigured: Boolean(envPass),
      claimed: Boolean(storedHash),
    });
  });

  app.post('/api/admin/claim', (req: Request, res: Response) => {
    const envPass = process.env.ADMIN_PASSCODE?.trim();
    if (envPass) {
      res.status(403).json({ error: 'Un mot de passe administrateur est déjà défini par la configuration serveur.' });
      return;
    }

    const existingHash = getSetting('admin_password_hash');
    if (existingHash) {
      res.status(409).json({ error: 'L’accès administrateur a déjà été configuré.' });
      return;
    }

    const body = req.body as Record<string, unknown>;
    const password = typeof body.password === 'string' ? body.password.trim() : '';
    if (password.length < 6 || password.length > 100) {
      res.status(400).json({ error: 'Choisissez un mot de passe d’au moins 6 caractères.' });
      return;
    }

    const hashed = hashPassword(password);
    setSetting('admin_password_hash', hashed);
    const token = issueAdminToken();
    res.status(201).json({ token });
  });

  app.post('/api/admin/login', (req: Request, res: Response) => {
    const body = req.body as Record<string, unknown>;
    const password = typeof body.password === 'string' ? body.password.trim() : '';
    if (!password) {
      res.status(400).json({ error: 'Veuillez saisir le mot de passe administrateur.' });
      return;
    }

    const envPass = process.env.ADMIN_PASSCODE?.trim();
    if (envPass) {
      if (!timingSafeTextEqual(password, envPass)) {
        res.status(401).json({ error: 'Mot de passe incorrect.' });
        return;
      }
      res.json({ token: issueAdminToken() });
      return;
    }

    const storedHash = getSetting('admin_password_hash');
    if (!storedHash) {
      res.status(400).json({ error: 'Aucun accès administrateur configuré pour le moment.' });
      return;
    }

    if (!verifyScryptPassword(password, storedHash)) {
      res.status(401).json({ error: 'Mot de passe incorrect.' });
      return;
    }

    res.json({ token: issueAdminToken() });
  });

  app.get('/api/admin/overview', requireAdmin, (_req: Request, res: Response) => {
    const memories = db.prepare('SELECT * FROM memories ORDER BY created_at DESC').all() as Array<{
      id: string;
      status: string;
      photo_url: string | null;
    }>;
    const categories = db.prepare('SELECT * FROM categories ORDER BY sort_order ASC, label ASC').all();
    const jokes = db.prepare('SELECT * FROM inside_jokes ORDER BY created_at DESC').all();
    const timeline = db.prepare('SELECT * FROM timeline_chapters ORDER BY sort_order ASC').all();

    const files = fs.existsSync(UPLOADS_DIR) ? fs.readdirSync(UPLOADS_DIR) : [];
    const photos = files
      .filter((f) => /^[a-zA-Z0-9_-]+\.(jpg|png|webp)$/.test(f))
      .map((filename) => {
        const fullPath = path.resolve(UPLOADS_DIR, filename);
        const stat = fs.statSync(fullPath);
        const url = `/uploads/${filename}`;
        const referencedByCount = memories.filter((m) => m.photo_url === url).length;
        return {
          filename,
          url,
          sizeBytes: stat.size,
          createdAt: stat.birthtime.toISOString(),
          referencedByCount,
        };
      });

    const stats = {
      totalMemories: memories.length,
      pendingMemories: memories.filter((m) => m.status === 'pending').length,
      approvedMemories: memories.filter((m) => m.status === 'approved').length,
      rejectedMemories: memories.filter((m) => m.status === 'rejected').length,
      totalJokes: jokes.length,
      totalPhotos: photos.length,
    };

    res.json({
      stats,
      autoApprove: getSetting('auto_approve_memories') === 'true',
      storageMode: isSupabaseConfigured() ? 'supabase' : 'sqlite',
      heroPhotoUrl: getSetting('hero_photo_url') || DEFAULT_HERO_PHOTO,
      tributePhotoUrl: getSetting('tribute_photo_url') || DEFAULT_TRIBUTE_PHOTO,
      memories,
      categories,
      jokes,
      timeline,
      photos,
    });
  });

  app.put('/api/admin/site-photos', requireAdmin, (req: Request, res: Response) => {
    const body = req.body as Record<string, unknown>;
    const slot = body.slot === 'hero' ? 'hero' : body.slot === 'tribute' ? 'tribute' : null;
    if (!slot) {
      res.status(400).json({ error: 'Emplacement photo invalide.' });
      return;
    }

    const settingKey = slot === 'hero' ? 'hero_photo_url' : 'tribute_photo_url';
    const defaultValue = slot === 'hero' ? DEFAULT_HERO_PHOTO : DEFAULT_TRIBUTE_PHOTO;

    if (body.photoUrl === null || body.photoUrl === '') {
      setSetting(settingKey, defaultValue);
      res.json({ slot, photoUrl: defaultValue });
      return;
    }

    const safeUrl = sanitizeSafePhotoUrl(body.photoUrl);
    if (!safeUrl) {
      res.status(400).json({ error: 'URL de photo invalide.' });
      return;
    }

    setSetting(settingKey, safeUrl);
    res.json({ slot, photoUrl: safeUrl });
  });

  app.patch('/api/admin/memories/:id', requireAdmin, (req: Request, res: Response) => {
    const id = String(req.params.id || '');
    const body = req.body as Record<string, unknown>;

    const existing = db.prepare('SELECT * FROM memories WHERE id = ?').get(id) as
      | { id: string; status: string; photo_url: string | null }
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Souvenir introuvable.' });
      return;
    }

    let nextStatus = existing.status;
    if (body.status !== undefined) {
      if (typeof body.status !== 'string' || !['pending', 'approved', 'rejected'].includes(body.status)) {
        res.status(400).json({ error: 'Statut de modération invalide.' });
        return;
      }
      nextStatus = body.status;
    }

    let nextPhotoUrl = existing.photo_url;
    if ('photo_url' in body) {
      if (body.photo_url === null || body.photo_url === '') {
        nextPhotoUrl = null;
      } else {
        const safeUrl = sanitizeSafePhotoUrl(body.photo_url);
        if (!safeUrl) {
          res.status(400).json({ error: 'URL de photo invalide.' });
          return;
        }
        nextPhotoUrl = safeUrl;
      }
    }

    db.prepare('UPDATE memories SET status = ?, photo_url = ? WHERE id = ?').run(nextStatus, nextPhotoUrl, id);
    const updated = db.prepare('SELECT * FROM memories WHERE id = ?').get(id);
    res.json({ memory: updated });
  });

  app.delete('/api/admin/memories/:id', requireAdmin, (req: Request, res: Response) => {
    const id = String(req.params.id || '');
    const result = db.prepare('DELETE FROM memories WHERE id = ?').run(id);
    if (result.changes === 0) {
      res.status(404).json({ error: 'Souvenir introuvable.' });
      return;
    }
    res.json({ deleted: true });
  });

  app.post('/api/admin/categories', requireAdmin, (req: Request, res: Response) => {
    const body = req.body as Record<string, unknown>;
    const label = typeof body.label === 'string' ? body.label.trim() : '';
    const description = typeof body.description === 'string' ? body.description.trim().slice(0, 160) : '';

    if (label.length < 2 || label.length > 60) {
      res.status(400).json({ error: 'Le nom de catégorie doit contenir entre 2 et 60 caractères.' });
      return;
    }

    const slug = slugifyCategory(label);
    if (!slug) {
      res.status(400).json({ error: 'Nom de catégorie invalide.' });
      return;
    }

    const exists = db.prepare('SELECT id FROM categories WHERE slug = ?').get(slug);
    if (exists) {
      res.status(409).json({ error: 'Cette catégorie existe déjà.' });
      return;
    }

    const maxOrder = db.prepare('SELECT COALESCE(MAX(sort_order), 0) as maxOrder FROM categories').get() as {
      maxOrder: number;
    };
    const id = generateId('cat');
    db.prepare(
      'INSERT INTO categories (id, slug, label, description, sort_order, is_system) VALUES (?, ?, ?, ?, ?, 0)',
    ).run(id, slug, label, description, maxOrder.maxOrder + 1);

    const created = db.prepare('SELECT * FROM categories WHERE id = ?').get(id);
    res.status(201).json({ category: created });
  });

  app.delete('/api/admin/categories/:id', requireAdmin, (req: Request, res: Response) => {
    const id = String(req.params.id || '');
    const category = db.prepare('SELECT * FROM categories WHERE id = ?').get(id) as
      | { id: string; slug: string; is_system: number }
      | undefined;

    if (!category) {
      res.status(404).json({ error: 'Catégorie introuvable.' });
      return;
    }
    if (category.is_system === 1) {
      res.status(400).json({ error: 'Les catégories principales du livre d’or ne peuvent pas être supprimées.' });
      return;
    }

    const inUse = db.prepare('SELECT COUNT(*) as count FROM memories WHERE category_slug = ?').get(category.slug) as {
      count: number;
    };
    if (inUse.count > 0) {
      res.status(400).json({ error: 'Impossible de supprimer une catégorie contenant déjà des souvenirs.' });
      return;
    }

    db.prepare('DELETE FROM categories WHERE id = ?').run(id);
    res.json({ deleted: true });
  });

  app.put('/api/admin/timeline/:id', requireAdmin, (req: Request, res: Response) => {
    const id = String(req.params.id || '');
    const body = req.body as Record<string, unknown>;
    const title = typeof body.title === 'string' ? body.title.trim().slice(0, 80) : '';
    const subtitle = typeof body.subtitle === 'string' ? body.subtitle.trim().slice(0, 80) : '';
    const dateLabel = typeof body.date_label === 'string' ? body.date_label.trim().slice(0, 60) : '';
    const description = typeof body.description === 'string' ? body.description.trim().slice(0, 320) : '';

    if (!title || !description) {
      res.status(400).json({ error: 'Le titre et la description du chapitre sont requis.' });
      return;
    }

    const result = db
      .prepare('UPDATE timeline_chapters SET title = ?, subtitle = ?, date_label = ?, description = ? WHERE id = ?')
      .run(title, subtitle || title, dateLabel || 'Date à préciser', description, id);

    if (result.changes === 0) {
      res.status(404).json({ error: 'Chapitre introuvable.' });
      return;
    }

    const updated = db.prepare('SELECT * FROM timeline_chapters WHERE id = ?').get(id);
    res.json({ chapter: updated });
  });

  app.delete('/api/admin/jokes/:id', requireAdmin, (req: Request, res: Response) => {
    const id = String(req.params.id || '');
    const result = db.prepare('DELETE FROM inside_jokes WHERE id = ?').run(id);
    if (result.changes === 0) {
      res.status(404).json({ error: 'Citation introuvable.' });
      return;
    }
    res.json({ deleted: true });
  });

  app.patch('/api/admin/settings', requireAdmin, (req: Request, res: Response) => {
    const body = req.body as Record<string, unknown>;
    if (typeof body.autoApprove === 'boolean') {
      setSetting('auto_approve_memories', body.autoApprove ? 'true' : 'false');
    }
    res.json({
      autoApprove: getSetting('auto_approve_memories') === 'true',
    });
  });

  app.delete('/api/admin/photos/:filename', requireAdmin, (req: Request, res: Response) => {
    const filename = path.basename(String(req.params.filename || ''));
    if (!/^[a-zA-Z0-9_-]+\.(jpg|png|webp)$/.test(filename)) {
      res.status(400).json({ error: 'Nom de fichier invalide.' });
      return;
    }
    const targetPath = path.resolve(UPLOADS_DIR, filename);
    if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) {
      res.status(403).json({ error: 'Accès refusé.' });
      return;
    }

    if (fs.existsSync(targetPath)) {
      fs.unlinkSync(targetPath);
    }

    const photoUrl = `/uploads/${filename}`;
    db.prepare('UPDATE memories SET photo_url = NULL WHERE photo_url = ?').run(photoUrl);
    res.json({ deleted: true });
  });

  // Vite dev middleware or static dist serving
  if (!IS_PROD) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(DIST_DIR));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(DIST_DIR, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CARDIOMANIA 2026 server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start CARDIOMANIA server:', err);
  process.exit(1);
});
