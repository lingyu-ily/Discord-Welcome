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
import { renderCard } from '../src/renderer/cardRenderer.js';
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

    // Generate a background PNG
    const bgCanvas = createCanvas(800, 400);
    const bctx = bgCanvas.getContext('2d');
    bctx.fillStyle = '#0ea5e9';
    bctx.fillRect(0, 0, 800, 400);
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
});
