import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type Express } from 'express';
import cookieParser from 'cookie-parser';
import multer from 'multer';
import { z } from 'zod';
import {
  cardConfigSchema,
  guildConfigSchema,
  previewRequestSchema,
} from '../shared/schema.js';
import type { ConfigStore } from '../storage/configStore.js';
import type { AssetStore } from '../storage/assetStore.js';
import type { BotService } from '../bot/client.js';
import { renderCard } from '../renderer/cardRenderer.js';
import { AuthManager, SESSION_COOKIE_NAME } from './auth.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function readAppVersion(): string {
  try {
    const pkgPath = path.resolve(__dirname, '../../package.json');
    const raw = fs.readFileSync(pkgPath, 'utf8');
    const parsed = JSON.parse(raw) as { version?: unknown };
    return typeof parsed.version === 'string' && parsed.version.trim()
      ? parsed.version.trim()
      : '0.0.0';
  } catch {
    return '0.0.0';
  }
}

const APP_VERSION = readAppVersion();

export interface WebAppDeps {
  configStore: ConfigStore;
  assetStore: AssetStore;
  bot: BotService;
  auth: AuthManager;
  publicDir?: string;
}

const guildIdSchema = z.string().regex(/^(default|\d{17,22})$/, '無效的伺服器 ID');
const cardTypeSchema = z.enum(['welcome', 'leave']);

export function createWebApp(deps: WebAppDeps): Express {
  const { configStore, assetStore, bot, auth, publicDir } = deps;
  const app = express();

  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());

  const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
      fileSize: 5 * 1024 * 1024, // 5MB
      files: 1,
    },
  });

  // Public health endpoint for Docker HEALTHCHECK
  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      version: APP_VERSION,
      bot: bot.getStatus(),
    });
  });

  // Authentication routes
  app.get('/api/auth/me', (req, res) => {
    res.json({ authenticated: auth.isAuthenticated(req) });
  });

  app.post('/api/auth/login', (req, res) => {
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!auth.verifyPassword(password)) {
      res.status(401).json({ error: '管理員密碼錯誤' });
      return;
    }
    const token = auth.createSessionToken();
    res.cookie(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.COOKIE_SECURE === 'true',
      maxAge: 7 * 24 * 60 * 60 * 1000,
      path: '/',
    });
    res.json({ authenticated: true });
  });

  app.post('/api/auth/logout', (_req, res) => {
    res.clearCookie(SESSION_COOKIE_NAME, { path: '/' });
    res.json({ authenticated: false });
  });

  // Protected API routes
  app.get('/api/bot/status', auth.requireAuth, (_req, res) => {
    res.json(bot.getStatus());
  });

  app.get('/api/guilds', auth.requireAuth, (_req, res) => {
    res.json({
      guilds: bot.listGuilds(),
      configuredGuildIds: configStore.listConfiguredGuildIds(),
    });
  });

  app.get('/api/guilds/:guildId/config', auth.requireAuth, (req, res) => {
    const parsedId = guildIdSchema.safeParse(req.params.guildId);
    if (!parsedId.success) {
      res.status(400).json({ error: '無效的伺服器 ID' });
      return;
    }
    res.json(configStore.getGuildConfig(parsedId.data));
  });

  app.put('/api/guilds/:guildId/config', auth.requireAuth, async (req, res) => {
    const parsedId = guildIdSchema.safeParse(req.params.guildId);
    if (!parsedId.success) {
      res.status(400).json({ error: '無效的伺服器 ID' });
      return;
    }
    const parsedConfig = guildConfigSchema.safeParse(req.body);
    if (!parsedConfig.success) {
      res.status(400).json({
        error: '設定格式驗證失敗',
        details: parsedConfig.error.flatten(),
      });
      return;
    }
    const saved = await configStore.setGuildConfig(parsedId.data, parsedConfig.data);
    res.json(saved);
  });

  // Live preview rendering endpoint
  app.post('/api/preview', auth.requireAuth, async (req, res) => {
    const parsed = previewRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: '預覽參數格式錯誤',
        details: parsed.error.flatten(),
      });
      return;
    }
    try {
      const png = await renderCard(
        parsed.data.config,
        {
          user: parsed.data.sample.user,
          username: parsed.data.sample.username,
          server: parsed.data.sample.server,
          memberCount: parsed.data.sample.memberCount,
          avatarUrl: null,
        },
        assetStore,
      );
      res.setHeader('Content-Type', 'image/png');
      res.setHeader('Cache-Control', 'no-store');
      res.send(png);
    } catch (err) {
      console.error('[Web] Preview render error:', err);
      res.status(500).json({ error: '預覽圖片產生失敗' });
    }
  });

  // Send test card to configured Discord channel
  app.post('/api/guilds/:guildId/test/:type', auth.requireAuth, async (req, res) => {
    const parsedId = guildIdSchema.safeParse(req.params.guildId);
    const parsedType = cardTypeSchema.safeParse(req.params.type);
    if (!parsedId.success || !parsedType.success) {
      res.status(400).json({ error: '無效的伺服器 ID 或訊息類型' });
      return;
    }

    let overrideConfig = undefined;
    if (req.body && typeof req.body === 'object' && 'config' in req.body) {
      const parsedCard = cardConfigSchema.safeParse(req.body.config);
      if (!parsedCard.success) {
        res.status(400).json({ error: '測試設定格式無效' });
        return;
      }
      overrideConfig = parsedCard.data;
    }

    try {
      await bot.sendTestCard(parsedId.data, parsedType.data, overrideConfig);
      res.json({ ok: true });
    } catch (err: unknown) {
      res.status(400).json({
        error: err instanceof Error ? err.message : '發送測試訊息失敗',
      });
    }
  });

  // Asset management (custom backgrounds & PNG frames)
  app.get('/api/assets/:category', auth.requireAuth, async (req, res) => {
    const { category } = req.params;
    if (!assetStore.isValidCategory(category)) {
      res.status(400).json({ error: '無效的素材分類' });
      return;
    }
    const items = await assetStore.listAssets(category);
    res.json({ items });
  });

  app.post(
    '/api/assets/:category',
    auth.requireAuth,
    (req, res, next) => {
      upload.single('file')(req, res, (err) => {
        if (err) {
          res.status(400).json({ error: err.message || '檔案上傳失敗（上限 5MB）' });
          return;
        }
        next();
      });
    },
    async (req, res) => {
      const { category } = req.params;
      if (!assetStore.isValidCategory(category)) {
        res.status(400).json({ error: '無效的素材分類' });
        return;
      }
      if (!req.file) {
        res.status(400).json({ error: '請選擇要上傳的圖片檔案' });
        return;
      }
      try {
        const item = await assetStore.saveAsset(
          category,
          req.file.originalname,
          req.file.buffer,
        );
        res.status(201).json(item);
      } catch (err: unknown) {
        res.status(400).json({
          error: err instanceof Error ? err.message : '圖片格式不支援',
        });
      }
    },
  );

  app.delete('/api/assets/:category/:filename', auth.requireAuth, async (req, res) => {
    const { category, filename } = req.params;
    if (!assetStore.isValidCategory(category)) {
      res.status(400).json({ error: '無效的素材分類' });
      return;
    }
    const deleted = await assetStore.deleteAsset(category, filename);
    if (!deleted) {
      res.status(404).json({ error: '找不到指定的素材檔案' });
      return;
    }
    res.json({ ok: true });
  });

  // Serve uploaded assets only to authenticated sessions
  app.use('/uploads', auth.requireAuth, express.static(assetStore.uploadsDir));

  // Serve built frontend static assets
  if (publicDir && fs.existsSync(publicDir)) {
    app.use(express.static(publicDir));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/') || req.path.startsWith('/uploads/')) {
        next();
        return;
      }
      res.sendFile(path.join(publicDir, 'index.html'));
    });
  }

  return app;
}
