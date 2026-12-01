import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createCanvas } from '@napi-rs/canvas';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  createDefaultLeaveConfig,
  createDefaultWelcomeConfig,
  type FrameStyle,
} from '../src/shared/types.js';
import { AssetStore } from '../src/storage/assetStore.js';
import { ConfigStore } from '../src/storage/configStore.js';
import { renderCard } from '../src/renderer/cardRenderer.js';
import { resolveCardBackgroundForSend } from '../src/renderer/backgroundSelector.js';
import { initFonts } from '../src/renderer/fonts.js';
import { renderTemplate } from '../src/renderer/template.js';

const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function readPngDimensions(buf: Buffer): { width: number; height: number } {
  expect(buf.subarray(0, 8).equals(PNG_MAGIC)).toBe(true);
  return {
    width: buf.readUInt32BE(16),
    height: buf.readUInt32BE(20),
  };
}

describe('renderTemplate', () => {
  it('replaces all supported placeholders and keeps unknown tokens intact', () => {
    const out = renderTemplate(
      '歡迎 {mention} ({user}/{username}) 加入 {server}，第 {memberCount} 位・{date}・{unknown}',
      {
        user: '小明',
        username: 'xiaoming',
        userId: '123456789012345678',
        server: '測試伺服器',
        memberCount: 42,
        date: '2026-11-27',
      },
      { allowMention: true },
    );

    expect(out).toBe(
      '歡迎 <@123456789012345678> (小明/xiaoming) 加入 測試伺服器，第 42 位・2026-11-27・{unknown}',
    );
  });

  it('renders readable @name fallback when allowMention is false', () => {
    const out = renderTemplate(
      'Hi {mention}',
      { user: '小美', username: 'mei', userId: '999', server: 'Srv', memberCount: 5 },
      { allowMention: false },
    );
    expect(out).toBe('Hi @小美');
  });
});

describe('renderCard', () => {
  let tmpDir: string;
  let assetStore: AssetStore;
  let uploadedFrameFilename: string;
  let uploadedBgFilename: string;

  beforeAll(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'dw-render-test-'));
    initFonts(tmpDir);
    assetStore = new AssetStore(tmpDir);
    await assetStore.init();

    // Generate a transparent PNG custom frame overlay
    const frameCanvas = createCanvas(1024, 450);
    const fctx = frameCanvas.getContext('2d');
    fctx.strokeStyle = '#facc15';
    fctx.lineWidth = 18;
    fctx.strokeRect(12, 12, 1000, 426);
    const savedFrame = await assetStore.saveAsset(
      'frames',
      'gold-frame.png',
      frameCanvas.toBuffer('image/png'),
    );
    uploadedFrameFilename = savedFrame.filename;

    // Generate a multi-color background PNG so crop/pan differences produce distinct pixels
    const bgCanvas = createCanvas(800, 400);
    const bctx = bgCanvas.getContext('2d');
    bctx.fillStyle = '#0ea5e9';
    bctx.fillRect(0, 0, 400, 200);
    bctx.fillStyle = '#f97316';
    bctx.fillRect(400, 0, 400, 200);
    bctx.fillStyle = '#10b981';
    bctx.fillRect(0, 200, 400, 200);
    bctx.fillStyle = '#a855f7';
    bctx.fillRect(400, 200, 400, 200);
    const savedBg = await assetStore.saveAsset(
      'backgrounds',
      'sky-bg.png',
      bgCanvas.toBuffer('image/png'),
    );
    uploadedBgFilename = savedBg.filename;
  });

  afterAll(async () => {
    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  const frameStyles: FrameStyle[] = ['none', 'solid', 'gradient', 'double', 'neon', 'custom'];

  it.each(frameStyles)('renders a valid PNG card for frame style "%s"', async (style) => {
    const cfg = createDefaultWelcomeConfig();
    cfg.frame.style = style;
    if (style === 'custom') {
      cfg.frame.customFrameFile = uploadedFrameFilename;
    }

    const buf = await renderCard(
      cfg,
      {
        user: '繁體中文測試使用者',
        username: 'tc_tester',
        server: '測試歡樂群組',
        memberCount: 256,
      },
      assetStore,
    );

    const dims = readPngDimensions(buf);
    expect(dims).toEqual({ width: cfg.width, height: cfg.height });
    expect(buf.length).toBeGreaterThan(2000);
  });

  it('renders leave card with center avatar layout, custom background image, and combined PNG frame overlay', async () => {
    const cfg = createDefaultLeaveConfig();
    cfg.width = 960;
    cfg.height = 480;
    cfg.background.type = 'image';
    cfg.background.imageFile = uploadedBgFilename;
    cfg.frame.style = 'gradient';
    cfg.frame.customFrameFile = uploadedFrameFilename;
    cfg.frame.overlayCustomFrame = true;
    cfg.avatar.layout = 'center';
    cfg.avatar.shape = 'rounded';

    const buf = await renderCard(
      cfg,
      {
        user: 'VeryLongUsernameThatShouldAutomaticallyShrinkToFitInsideTheCardBorder',
        username: 'long_user',
        server: '離開測試伺服器',
        memberCount: 99,
      },
      assetStore,
    );

    const dims = readPngDimensions(buf);
    expect(dims).toEqual({ width: 960, height: 480 });
    expect(buf.length).toBeGreaterThan(2000);
  });

  it('produces distinct PNG outputs when background image crop/position changes', async () => {
    const baseCfg = createDefaultWelcomeConfig();
    baseCfg.background.type = 'image';
    baseCfg.background.imageFile = uploadedBgFilename;
    baseCfg.background.imageScale = 2;
    baseCfg.background.imagePosX = 0;
    baseCfg.background.imagePosY = 0;

    const shiftedCfg = createDefaultWelcomeConfig();
    shiftedCfg.background.type = 'image';
    shiftedCfg.background.imageFile = uploadedBgFilename;
    shiftedCfg.background.imageScale = 2;
    shiftedCfg.background.imagePosX = 100;
    shiftedCfg.background.imagePosY = 100;

    const sampleCtx = {
      user: '裁切測試',
      username: 'crop_tester',
      server: '測試伺服器',
      memberCount: 10,
    };

    const bufTopLeft = await renderCard(baseCfg, sampleCtx, assetStore);
    const bufBottomRight = await renderCard(shiftedCfg, sampleCtx, assetStore);

    expect(readPngDimensions(bufTopLeft)).toEqual({ width: baseCfg.width, height: baseCfg.height });
    expect(readPngDimensions(bufBottomRight)).toEqual({
      width: shiftedCfg.width,
      height: shiftedCfg.height,
    });
    expect(bufTopLeft.equals(bufBottomRight)).toBe(false);
  });

  it('renders right avatar layout and custom avatar/text offsets & alignments', async () => {
    const cfg = createDefaultWelcomeConfig();
    cfg.avatar.layout = 'right';
    cfg.avatar.offsetX = -30;
    cfg.avatar.offsetY = 20;
    cfg.textOffsetX = 18;
    cfg.textOffsetY = -12;
    cfg.title.align = 'center';
    cfg.title.offsetX = 10;
    cfg.title.offsetY = -8;
    cfg.subtitle.align = 'left';
    cfg.footer.align = 'right';
    cfg.footer.offsetY = 12;

    const buf = await renderCard(
      cfg,
      {
        user: '自訂排版測試',
        username: 'layout_tester',
        server: '測試伺服器',
        memberCount: 77,
      },
      assetStore,
    );

    const dims = readPngDimensions(buf);
    expect(dims).toEqual({ width: cfg.width, height: cfg.height });
    expect(buf.length).toBeGreaterThan(2000);
  });

  it('resolves fixed, rotate (skipping missing files), and random (non-repeating) backgrounds with per-image crops', async () => {
    const configStore = new ConfigStore(tmpDir);
    await configStore.init();

    // Save two additional solid-color backgrounds so rendered PNGs are clearly distinct
    const redCanvas = createCanvas(400, 200);
    const rctx = redCanvas.getContext('2d');
    rctx.fillStyle = '#ef4444';
    rctx.fillRect(0, 0, 400, 200);
    const bgRed = await assetStore.saveAsset('backgrounds', 'red-bg.png', redCanvas.toBuffer('image/png'));

    const greenCanvas = createCanvas(400, 200);
    const gctx = greenCanvas.getContext('2d');
    gctx.fillStyle = '#22c55e';
    gctx.fillRect(0, 0, 400, 200);
    const bgGreen = await assetStore.saveAsset('backgrounds', 'green-bg.png', greenCanvas.toBuffer('image/png'));

    // 1. Fixed mode returns config unchanged
    const fixedCfg = createDefaultWelcomeConfig();
    fixedCfg.background.type = 'image';
    fixedCfg.background.imageMode = 'fixed';
    fixedCfg.background.imageFile = bgRed.filename;
    fixedCfg.background.imageFiles = [bgGreen.filename];
    const resolvedFixed = await resolveCardBackgroundForSend(fixedCfg, {
      guildId: '111111111111111111',
      type: 'welcome',
      configStore,
      assetStore,
    });
    expect(resolvedFixed.background.imageFile).toBe(bgRed.filename);

    // 2. Rotate mode cycles in order, skips missing files, and applies per-image crops
    const rotateCfg = createDefaultWelcomeConfig();
    rotateCfg.background.type = 'image';
    rotateCfg.background.imageMode = 'rotate';
    rotateCfg.background.imageFiles = [bgRed.filename, 'deleted-missing.png', bgGreen.filename];
    rotateCfg.background.imageCrops = {
      [bgRed.filename]: { posX: 20, posY: 30, scale: 1.5 },
      [bgGreen.filename]: { posX: 80, posY: 70, scale: 1.8 },
    };

    const first = await resolveCardBackgroundForSend(rotateCfg, {
      guildId: '111111111111111111',
      type: 'welcome',
      configStore,
      assetStore,
    });
    const second = await resolveCardBackgroundForSend(rotateCfg, {
      guildId: '111111111111111111',
      type: 'welcome',
      configStore,
      assetStore,
    });
    const third = await resolveCardBackgroundForSend(rotateCfg, {
      guildId: '111111111111111111',
      type: 'welcome',
      configStore,
      assetStore,
    });

    expect(first.background.imageFile).toBe(bgRed.filename);
    expect(first.background.imagePosX).toBe(20);
    expect(first.background.imageScale).toBe(1.5);
    expect(second.background.imageFile).toBe(bgGreen.filename);
    expect(second.background.imagePosX).toBe(80);
    expect(second.background.imageScale).toBe(1.8);
    expect(third.background.imageFile).toBe(bgRed.filename);

    const sampleCtx = { user: '輪替測試', username: 'rot', server: 'Srv', memberCount: 5 };
    const pngFirst = await renderCard(first, sampleCtx, assetStore);
    const pngSecond = await renderCard(second, sampleCtx, assetStore);
    expect(pngFirst.equals(pngSecond)).toBe(false);

    // 3. Random mode avoids repeating the immediately previous image when >= 2 valid images exist
    const randomCfg = createDefaultLeaveConfig();
    randomCfg.background.type = 'image';
    randomCfg.background.imageMode = 'random';
    randomCfg.background.imageFiles = [bgRed.filename, bgGreen.filename];
    const lastRandomMap = new Map<string, string>();

    const r1 = await resolveCardBackgroundForSend(randomCfg, {
      guildId: '111111111111111111',
      type: 'leave',
      configStore,
      assetStore,
      lastRandomMap,
      rng: () => 0, // picks index 0 -> bgRed
    });
    const r2 = await resolveCardBackgroundForSend(randomCfg, {
      guildId: '111111111111111111',
      type: 'leave',
      configStore,
      assetStore,
      lastRandomMap,
      rng: () => 0, // bgRed excluded, must pick bgGreen
    });
    expect(r1.background.imageFile).toBe(bgRed.filename);
    expect(r2.background.imageFile).toBe(bgGreen.filename);
  });
});
