import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createCanvas } from '@napi-rs/canvas';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createDefaultGuildConfig } from '../src/shared/types.js';
import { normalizeGuildConfig } from '../src/shared/schema.js';
import { ConfigStore } from '../src/storage/configStore.js';
import { AssetStore } from '../src/storage/assetStore.js';
import { AuthManager } from '../src/web/auth.js';
import { createWebApp } from '../src/web/server.js';
import type { BotService } from '../src/bot/client.js';

describe('Web API & ConfigStore', () => {
  let tmpDir: string;
  let configStore: ConfigStore;
  let assetStore: AssetStore;
  let app: ReturnType<typeof createWebApp>;
  const sendTestCardMock = vi.fn().mockResolvedValue(undefined);

  const mockBot: BotService = {
    getStatus: () => ({
      connected: true,
      mode: 'live',
      botTag: 'WelcomeBot#0001',
      botAvatarUrl: null,
      guildCount: 1,
      error: null,
    }),
    listGuilds: () => [
      {
        id: '111111111111111111',
        name: '測試伺服器',
        iconUrl: null,
        memberCount: 50,
        channels: [
          { id: '222222222222222222', name: '歡迎大廳', category: '資訊' },
          { id: '333333333333333333', name: '離開紀錄', category: '紀錄' },
        ],
      },
    ],
    sendTestCard: sendTestCardMock,
  };

  beforeAll(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'dw-web-test-'));
    configStore = new ConfigStore(tmpDir);
    await configStore.init();
    assetStore = new AssetStore(tmpDir);
    await assetStore.init();

    const auth = new AuthManager('super-secret-pass', 'unit-test-session-secret');
    app = createWebApp({ configStore, assetStore, bot: mockBot, auth });
  });

  afterAll(async () => {
    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  it('exposes public /api/health with package version and blocks protected routes without auth', async () => {
    const pkgRaw = await fs.readFile(path.resolve(process.cwd(), 'package.json'), 'utf8');
    const pkg = JSON.parse(pkgRaw) as { version: string };

    const health = await request(app).get('/api/health');
    expect(health.status).toBe(200);
    expect(health.body.ok).toBe(true);
    expect(health.body.version).toBe(pkg.version);

    const guilds = await request(app).get('/api/guilds');
    expect(guilds.status).toBe(401);
  });

  it('normalizes legacy guild config without new positioning/cropping fields', () => {
    const legacy = createDefaultGuildConfig();
    const rawWelcome = structuredClone(legacy.welcome) as Record<string, unknown>;
    delete rawWelcome.textOffsetX;
    delete rawWelcome.textOffsetY;
    delete (rawWelcome.background as Record<string, unknown>).imageMode;
    delete (rawWelcome.background as Record<string, unknown>).imageFiles;
    delete (rawWelcome.background as Record<string, unknown>).imageCrops;
    delete (rawWelcome.background as Record<string, unknown>).imagePosX;
    delete (rawWelcome.background as Record<string, unknown>).imagePosY;
    delete (rawWelcome.background as Record<string, unknown>).imageScale;
    delete (rawWelcome.avatar as Record<string, unknown>).offsetX;
    delete (rawWelcome.avatar as Record<string, unknown>).offsetY;
    delete (rawWelcome.title as Record<string, unknown>).offsetX;
    delete (rawWelcome.title as Record<string, unknown>).offsetY;
    delete (rawWelcome.title as Record<string, unknown>).align;

    const normalized = normalizeGuildConfig({ welcome: rawWelcome });
    expect(normalized.welcome.background.imageMode).toBe('fixed');
    expect(normalized.welcome.background.imageFiles).toEqual([]);
    expect(normalized.welcome.background.imageCrops).toEqual({});
    expect(normalized.welcome.background.imagePosX).toBe(50);
    expect(normalized.welcome.background.imagePosY).toBe(50);
    expect(normalized.welcome.background.imageScale).toBe(1);
    expect(normalized.welcome.avatar.offsetX).toBe(0);
    expect(normalized.welcome.avatar.offsetY).toBe(0);
    expect(normalized.welcome.textOffsetX).toBe(0);
    expect(normalized.welcome.textOffsetY).toBe(0);
    expect(normalized.welcome.title.align).toBe('auto');
  });

  it('supports login, separate welcome/leave channel persistence, live PNG preview, and asset upload', async () => {
    const agent = request.agent(app);

    const badLogin = await agent.post('/api/auth/login').send({ password: 'wrong' });
    expect(badLogin.status).toBe(401);

    const goodLogin = await agent
      .post('/api/auth/login')
      .send({ password: 'super-secret-pass' });
    expect(goodLogin.status).toBe(200);
    expect(goodLogin.body.authenticated).toBe(true);

    // Save separate welcome & leave channels
    const guildId = '111111111111111111';
    const nextCfg = createDefaultGuildConfig();
    nextCfg.welcome.enabled = true;
    nextCfg.welcome.channelId = '222222222222222222';
    nextCfg.welcome.frame.style = 'neon';
    nextCfg.welcome.background.imageMode = 'rotate';
    nextCfg.welcome.background.imageFiles = ['bg-one.png', 'bg-two.png'];
    nextCfg.welcome.background.imageCrops = {
      'bg-one.png': { posX: 25, posY: 75, scale: 1.6 },
      'bg-two.png': { posX: 60, posY: 40, scale: 1.2 },
    };
    nextCfg.welcome.background.imagePosX = 25;
    nextCfg.welcome.background.imagePosY = 75;
    nextCfg.welcome.background.imageScale = 1.6;
    nextCfg.welcome.avatar.layout = 'right';
    nextCfg.welcome.avatar.offsetX = -20;
    nextCfg.welcome.avatar.offsetY = 15;
    nextCfg.welcome.textOffsetX = 12;
    nextCfg.welcome.title.align = 'center';
    nextCfg.leave.enabled = true;
    nextCfg.leave.channelId = '333333333333333333';
    nextCfg.leave.frame.style = 'double';

    const saveRes = await agent.put(`/api/guilds/${guildId}/config`).send(nextCfg);
    expect(saveRes.status).toBe(200);
    expect(saveRes.body.welcome.channelId).toBe('222222222222222222');
    expect(saveRes.body.welcome.background.imageScale).toBe(1.6);
    expect(saveRes.body.welcome.avatar.layout).toBe('right');
    expect(saveRes.body.welcome.avatar.offsetX).toBe(-20);
    expect(saveRes.body.welcome.title.align).toBe('center');
    expect(saveRes.body.leave.channelId).toBe('333333333333333333');

    // Verify persistence across a fresh ConfigStore instance
    const reloadedStore = new ConfigStore(tmpDir);
    await reloadedStore.init();
    const persisted = reloadedStore.getGuildConfig(guildId);
    expect(persisted.welcome.channelId).toBe('222222222222222222');
    expect(persisted.welcome.background.imageMode).toBe('rotate');
    expect(persisted.welcome.background.imageFiles).toEqual(['bg-one.png', 'bg-two.png']);
    expect(persisted.welcome.background.imageCrops['bg-two.png']).toEqual({
      posX: 60,
      posY: 40,
      scale: 1.2,
    });
    expect(persisted.welcome.background.imagePosX).toBe(25);
    expect(persisted.welcome.background.imageScale).toBe(1.6);
    expect(persisted.welcome.avatar.offsetY).toBe(15);
    expect(persisted.welcome.textOffsetX).toBe(12);
    expect(persisted.leave.channelId).toBe('333333333333333333');

    // Live PNG preview endpoint
    const previewRes = await agent.post('/api/preview').send({
      config: nextCfg.welcome,
      sample: { user: '測試員', username: 'tester', server: '測試伺服器', memberCount: 88 },
    });
    expect(previewRes.status).toBe(200);
    expect(previewRes.headers['content-type']).toContain('image/png');
    expect(Buffer.isBuffer(previewRes.body)).toBe(true);
    expect(previewRes.body.subarray(0, 4).toString('hex')).toBe('89504e47');

    // Send test message endpoint
    const testSendRes = await agent
      .post(`/api/guilds/${guildId}/test/leave`)
      .send({ config: nextCfg.leave });
    expect(testSendRes.status).toBe(200);
    expect(sendTestCardMock).toHaveBeenCalledWith(guildId, 'leave', nextCfg.leave);

    // Asset upload validation: reject non-image payload
    const badUpload = await agent
      .post('/api/assets/frames')
      .attach('file', Buffer.from('not-an-image'), 'malicious.png');
    expect(badUpload.status).toBe(400);

    // Asset upload: accept valid PNG frame
    const samplePng = createCanvas(100, 100).toBuffer('image/png');
    const goodUpload = await agent
      .post('/api/assets/frames')
      .attach('file', samplePng, 'custom-border.png');
    expect(goodUpload.status).toBe(201);
    expect(goodUpload.body.filename).toMatch(/\.png$/);

    // Asset delete & path traversal guard
    const traversal = await agent.delete('/api/assets/frames/..%2Fconfig.json');
    expect(traversal.status).toBe(404);

    const delOk = await agent.delete(`/api/assets/frames/${goodUpload.body.filename}`);
    expect(delOk.status).toBe(200);
  });

  it('persists background rotation index across ConfigStore restarts', async () => {
    const guildId = '999999999999999999';
    expect(await configStore.advanceRotationIndex(guildId, 'welcome', 3)).toBe(0);
    expect(await configStore.advanceRotationIndex(guildId, 'welcome', 3)).toBe(1);

    const reloaded = new ConfigStore(tmpDir);
    await reloaded.init();
    expect(reloaded.getRotationIndex(guildId, 'welcome')).toBe(2);
    expect(await reloaded.advanceRotationIndex(guildId, 'welcome', 3)).toBe(2);
    expect(await reloaded.advanceRotationIndex(guildId, 'welcome', 3)).toBe(0);
  });
});
