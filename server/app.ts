import path from 'node:path';
import crypto from 'node:crypto';
import express, { type Express, type NextFunction, type Request, type Response } from 'express';
import {
  claimAdminPasswordHash,
  countMemoriesInCategory,
  createCategory,
  createJoke,
  createMemory,
  deleteCategory,
  deleteJoke,
  deleteMemory,
  deleteUploadedFileAndReferences,
  ensureDbReady,
  generateId,
  getCategoryById,
  getCategoryBySlug,
  getMemoryById,
  getOrCreateSigningSecret,
  getSetting,
  getStorageMode,
  incrementJokeBeat,
  incrementMemoryHeart,
  listAllJokes,
  listAllMemories,
  listApprovedJokes,
  listApprovedMemories,
  listCategories,
  listTimeline,
  listUploadedFiles,
  readUploadedFile,
  saveUploadedFile,
  setSetting,
  updateMemoryAdmin,
  updateTimelineChapter,
} from './db.ts';

const DEFAULT_HERO_PHOTO = '/src/assets/images/hero_sculptural_heart_1796073607970.jpg';
const DEFAULT_TRIBUTE_PHOTO = '/src/assets/images/tribute_amphitheater_1796073608769.jpg';
const TOKEN_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours

type AsyncRoute = (req: Request, res: Response, next: NextFunction) => Promise<void>;

function asyncHandler(fn: AsyncRoute) {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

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

async function issueAdminToken(): Promise<string> {
  const signingSecret = await getOrCreateSigningSecret();
  const payload = Buffer.from(
    JSON.stringify({
      role: 'admin',
      iat: Date.now(),
      exp: Date.now() + TOKEN_TTL_MS,
      nonce: crypto.randomBytes(8).toString('hex'),
    }),
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', signingSecret).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

async function verifyAdminToken(token: string): Promise<boolean> {
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  const signingSecret = await getOrCreateSigningSecret();
  const expectedSig = crypto.createHmac('sha256', signingSecret).update(payload).digest('base64url');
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

const requireAdmin = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentification administrateur requise.' });
    return;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!(await verifyAdminToken(token))) {
    res.status(401).json({ error: 'Session expirée ou invalide.' });
    return;
  }
  next();
});

function detectImageType(buffer: Buffer): { mime: string; ext: string } | null {
  if (buffer.length < 12) return null;
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { mime: 'image/jpeg', ext: 'jpg' };
  }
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
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { mime: 'image/webp', ext: 'webp' };
  }
  return null;
}

function sanitizeSafePhotoUrl(rawUrl: unknown): string | null {
  if (typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  if (/^\/uploads\/[a-zA-Z0-9_-]+\.(jpg|png|webp)$/.test(trimmed)) {
    return trimmed;
  }
  if (/^\/src\/assets\/images\/[a-zA-Z0-9_-]+\.(jpg|png|webp)$/.test(trimmed)) {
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

export function createApiApp(): Express {
  const app = express();

  app.use(express.json({ limit: '7mb' }));

  // Serve uploaded images safely from Postgres or local/tmp storage
  app.get(
    '/uploads/:filename',
    asyncHandler(async (req: Request, res: Response) => {
      const filename = path.basename(String(req.params.filename || ''));
      if (!/^[a-zA-Z0-9_-]+\.(jpg|png|webp)$/.test(filename)) {
        res.status(404).end();
        return;
      }

      const file = await readUploadedFile(filename);
      if (!file) {
        res.status(404).end();
        return;
      }

      res.setHeader('Content-Type', file.mimeType);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      res.send(file.buffer);
    }),
  );

  // ---------------- PUBLIC API ----------------

  app.get(
    '/api/health',
    asyncHandler(async (_req: Request, res: Response) => {
      await ensureDbReady();
      res.json({
        ok: true,
        storageMode: getStorageMode(),
      });
    }),
  );

  app.get(
    '/api/config',
    asyncHandler(async (req: Request, res: Response) => {
      const autoApprove = (await getSetting('auto_approve_memories')) === 'true';
      const heroPhotoUrl = (await getSetting('hero_photo_url')) || DEFAULT_HERO_PHOTO;
      const tributePhotoUrl = (await getSetting('tribute_photo_url')) || DEFAULT_TRIBUTE_PHOTO;
      const forwardedHost = req.headers['x-forwarded-host'] || req.headers.host;
      const protocol = (req.headers['x-forwarded-proto'] as string) || req.protocol || 'https';
      const inferredUrl = forwardedHost ? `${protocol}://${forwardedHost}` : '';
      res.json({
        storageMode: getStorageMode(),
        autoApprove,
        appUrl: process.env.APP_URL?.trim() || inferredUrl,
        heroPhotoUrl,
        tributePhotoUrl,
      });
    }),
  );

  app.get(
    '/api/categories',
    asyncHandler(async (_req: Request, res: Response) => {
      const categories = await listCategories();
      res.json({ categories });
    }),
  );

  app.get(
    '/api/memories',
    asyncHandler(async (req: Request, res: Response) => {
      const category = typeof req.query.category === 'string' ? req.query.category.trim() : 'all';
      const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
      const limit = Math.min(Math.max(Number(req.query.limit) || 12, 1), 60);
      const offset = Math.max(Number(req.query.offset) || 0, 0);

      const { memories, total } = await listApprovedMemories({ category, search, limit, offset });

      res.json({
        memories,
        total,
        hasMore: offset + memories.length < total,
      });
    }),
  );

  app.post(
    '/api/memories',
    asyncHandler(async (req: Request, res: Response) => {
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

      const categoryExists = await getCategoryBySlug(categorySlug);
      if (!categoryExists) {
        res.status(400).json({ error: 'Catégorie sélectionnée invalide.' });
        return;
      }

      const autoApprove = (await getSetting('auto_approve_memories')) === 'true';
      const status = autoApprove ? 'approved' : 'pending';
      const storedName = isAnonymous || !rawName ? null : rawName;

      const created = await createMemory({
        authorName: storedName,
        isAnonymous: isAnonymous ? 1 : 0,
        categorySlug,
        message: rawMessage,
        emoji: rawEmoji || null,
        photoUrl: safePhotoUrl,
        status,
      });

      res.status(201).json({
        memory: created,
        autoApproved: autoApprove,
      });
    }),
  );

  app.post(
    '/api/memories/:id/heart',
    asyncHandler(async (req: Request, res: Response) => {
      const id = String(req.params.id || '');
      const updated = await incrementMemoryHeart(id);
      if (!updated) {
        res.status(404).json({ error: 'Souvenir introuvable.' });
        return;
      }
      res.json(updated);
    }),
  );

  app.post(
    '/api/upload',
    asyncHandler(async (req: Request, res: Response) => {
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
      if (!detected || detected.mime !== match[1]) {
        res.status(400).json({ error: 'Fichier image corrompu ou invalide.' });
        return;
      }

      const filename = `${generateId('photo')}.${detected.ext}`;
      await saveUploadedFile(filename, detected.mime, buffer);
      res.status(201).json({ photoUrl: `/uploads/${filename}` });
    }),
  );

  app.get(
    '/api/jokes',
    asyncHandler(async (_req: Request, res: Response) => {
      const jokes = await listApprovedJokes();
      res.json({ jokes });
    }),
  );

  app.post(
    '/api/jokes',
    asyncHandler(async (req: Request, res: Response) => {
      const body = req.body as Record<string, unknown>;
      const quote = typeof body.quote === 'string' ? body.quote.trim() : '';
      const authorName = typeof body.author_name === 'string' ? body.author_name.trim().slice(0, 60) : '';

      if (quote.length < 5 || quote.length > 260) {
        res.status(400).json({ error: 'La perle doit contenir entre 5 et 260 caractères.' });
        return;
      }

      const created = await createJoke(quote, authorName || null);
      res.status(201).json({ joke: created });
    }),
  );

  app.post(
    '/api/jokes/:id/beat',
    asyncHandler(async (req: Request, res: Response) => {
      const id = String(req.params.id || '');
      const updated = await incrementJokeBeat(id);
      if (!updated) {
        res.status(404).json({ error: 'Citation introuvable.' });
        return;
      }
      res.json(updated);
    }),
  );

  app.get(
    '/api/timeline',
    asyncHandler(async (_req: Request, res: Response) => {
      const chapters = await listTimeline();
      res.json({ chapters });
    }),
  );

  // ---------------- ADMIN AUTH & MODERATION ----------------

  app.get(
    '/api/admin/status',
    asyncHandler(async (_req: Request, res: Response) => {
      const envPass = process.env.ADMIN_PASSCODE?.trim();
      const storedHash = await getSetting('admin_password_hash');
      res.json({
        envConfigured: Boolean(envPass),
        claimed: Boolean(storedHash),
        storageMode: getStorageMode(),
      });
    }),
  );

  app.post(
    '/api/admin/claim',
    asyncHandler(async (req: Request, res: Response) => {
      const envPass = process.env.ADMIN_PASSCODE?.trim();
      if (envPass) {
        res.status(403).json({ error: 'Un mot de passe administrateur est déjà défini par la configuration serveur.' });
        return;
      }

      const body = req.body as Record<string, unknown>;
      const password = typeof body.password === 'string' ? body.password.trim() : '';
      if (password.length < 6 || password.length > 100) {
        res.status(400).json({ error: 'Choisissez un mot de passe d’au moins 6 caractères.' });
        return;
      }

      const hashed = hashPassword(password);
      const claimed = await claimAdminPasswordHash(hashed);
      if (!claimed) {
        res.status(409).json({ error: 'L’accès administrateur a déjà été configuré.' });
        return;
      }

      const token = await issueAdminToken();
      res.status(201).json({ token });
    }),
  );

  app.post(
    '/api/admin/login',
    asyncHandler(async (req: Request, res: Response) => {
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
        res.json({ token: await issueAdminToken() });
        return;
      }

      const storedHash = await getSetting('admin_password_hash');
      if (!storedHash) {
        res.status(400).json({ error: 'Aucun accès administrateur configuré pour le moment.' });
        return;
      }

      if (!verifyScryptPassword(password, storedHash)) {
        res.status(401).json({ error: 'Mot de passe incorrect.' });
        return;
      }

      res.json({ token: await issueAdminToken() });
    }),
  );

  app.get(
    '/api/admin/overview',
    requireAdmin,
    asyncHandler(async (_req: Request, res: Response) => {
      const [memories, categories, jokes, timeline, rawPhotos, autoApproveVal, heroPhoto, tributePhoto] =
        await Promise.all([
          listAllMemories(),
          listCategories(),
          listAllJokes(),
          listTimeline(),
          listUploadedFiles(),
          getSetting('auto_approve_memories'),
          getSetting('hero_photo_url'),
          getSetting('tribute_photo_url'),
        ]);

      const photos = rawPhotos.map((file) => ({
        ...file,
        referencedByCount: memories.filter((m) => m.photo_url === file.url).length,
      }));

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
        autoApprove: autoApproveVal === 'true',
        storageMode: getStorageMode(),
        heroPhotoUrl: heroPhoto || DEFAULT_HERO_PHOTO,
        tributePhotoUrl: tributePhoto || DEFAULT_TRIBUTE_PHOTO,
        memories,
        categories,
        jokes,
        timeline,
        photos,
      });
    }),
  );

  app.put(
    '/api/admin/site-photos',
    requireAdmin,
    asyncHandler(async (req: Request, res: Response) => {
      const body = req.body as Record<string, unknown>;
      const slot = body.slot === 'hero' ? 'hero' : body.slot === 'tribute' ? 'tribute' : null;
      if (!slot) {
        res.status(400).json({ error: 'Emplacement photo invalide.' });
        return;
      }

      const settingKey = slot === 'hero' ? 'hero_photo_url' : 'tribute_photo_url';
      const defaultValue = slot === 'hero' ? DEFAULT_HERO_PHOTO : DEFAULT_TRIBUTE_PHOTO;

      if (body.photoUrl === null || body.photoUrl === '') {
        await setSetting(settingKey, defaultValue);
        res.json({ slot, photoUrl: defaultValue });
        return;
      }

      const safeUrl = sanitizeSafePhotoUrl(body.photoUrl);
      if (!safeUrl) {
        res.status(400).json({ error: 'URL de photo invalide.' });
        return;
      }

      await setSetting(settingKey, safeUrl);
      res.json({ slot, photoUrl: safeUrl });
    }),
  );

  app.patch(
    '/api/admin/memories/:id',
    requireAdmin,
    asyncHandler(async (req: Request, res: Response) => {
      const id = String(req.params.id || '');
      const body = req.body as Record<string, unknown>;

      const existing = await getMemoryById(id);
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

      const updated = await updateMemoryAdmin(id, nextStatus, nextPhotoUrl);
      res.json({ memory: updated });
    }),
  );

  app.delete(
    '/api/admin/memories/:id',
    requireAdmin,
    asyncHandler(async (req: Request, res: Response) => {
      const id = String(req.params.id || '');
      const deleted = await deleteMemory(id);
      if (!deleted) {
        res.status(404).json({ error: 'Souvenir introuvable.' });
        return;
      }
      res.json({ deleted: true });
    }),
  );

  app.post(
    '/api/admin/categories',
    requireAdmin,
    asyncHandler(async (req: Request, res: Response) => {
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

      const exists = await getCategoryBySlug(slug);
      if (exists) {
        res.status(409).json({ error: 'Cette catégorie existe déjà.' });
        return;
      }

      const created = await createCategory(label, slug, description);
      res.status(201).json({ category: created });
    }),
  );

  app.delete(
    '/api/admin/categories/:id',
    requireAdmin,
    asyncHandler(async (req: Request, res: Response) => {
      const id = String(req.params.id || '');
      const category = await getCategoryById(id);

      if (!category) {
        res.status(404).json({ error: 'Catégorie introuvable.' });
        return;
      }
      if (category.is_system === 1) {
        res.status(400).json({ error: 'Les catégories principales du livre d’or ne peuvent pas être supprimées.' });
        return;
      }

      const inUseCount = await countMemoriesInCategory(category.slug);
      if (inUseCount > 0) {
        res.status(400).json({ error: 'Impossible de supprimer une catégorie contenant déjà des souvenirs.' });
        return;
      }

      await deleteCategory(id);
      res.json({ deleted: true });
    }),
  );

  app.put(
    '/api/admin/timeline/:id',
    requireAdmin,
    asyncHandler(async (req: Request, res: Response) => {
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

      const updated = await updateTimelineChapter(
        id,
        title,
        subtitle || title,
        dateLabel || 'Date à préciser',
        description,
      );
      if (!updated) {
        res.status(404).json({ error: 'Chapitre introuvable.' });
        return;
      }

      res.json({ chapter: updated });
    }),
  );

  app.delete(
    '/api/admin/jokes/:id',
    requireAdmin,
    asyncHandler(async (req: Request, res: Response) => {
      const id = String(req.params.id || '');
      const deleted = await deleteJoke(id);
      if (!deleted) {
        res.status(404).json({ error: 'Citation introuvable.' });
        return;
      }
      res.json({ deleted: true });
    }),
  );

  app.patch(
    '/api/admin/settings',
    requireAdmin,
    asyncHandler(async (req: Request, res: Response) => {
      const body = req.body as Record<string, unknown>;
      if (typeof body.autoApprove === 'boolean') {
        await setSetting('auto_approve_memories', body.autoApprove ? 'true' : 'false');
      }
      const current = await getSetting('auto_approve_memories');
      res.json({
        autoApprove: current === 'true',
      });
    }),
  );

  app.delete(
    '/api/admin/photos/:filename',
    requireAdmin,
    asyncHandler(async (req: Request, res: Response) => {
      const filename = path.basename(String(req.params.filename || ''));
      if (!/^[a-zA-Z0-9_-]+\.(jpg|png|webp)$/.test(filename)) {
        res.status(400).json({ error: 'Nom de fichier invalide.' });
        return;
      }
      await deleteUploadedFileAndReferences(filename);
      res.json({ deleted: true });
    }),
  );

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    console.error('Server API error:', err);
    if (!res.headersSent) {
      res.status(500).json({ error: 'Erreur serveur interne.' });
    }
  });

  return app;
}
