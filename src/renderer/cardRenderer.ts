import fs from 'node:fs/promises';
import { createCanvas, loadImage, type Image, type SKRSContext2D } from '@napi-rs/canvas';
import type { CardConfig, TextLineConfig } from '../shared/types.js';
import type { AssetStore } from '../storage/assetStore.js';
import { getFontFamily } from './fonts.js';
import { renderTemplate, type MemberTemplateContext } from './template.js';

export interface RenderCardContext extends MemberTemplateContext {
  avatarUrl?: string | null;
}

function drawRoundedRectPath(
  ctx: SKRSContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): void {
  const r = Math.max(0, Math.min(radius, width / 2, height / 2));
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + r);
  ctx.lineTo(x + width, y + height - r);
  ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  ctx.lineTo(x + r, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function createAngleGradient(
  ctx: SKRSContext2D,
  width: number,
  height: number,
  angleDeg: number,
  color1: string,
  color2: string,
) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  const cx = width / 2;
  const cy = height / 2;
  const halfDiag = Math.hypot(width, height) / 2;
  const x0 = cx - Math.cos(rad) * halfDiag;
  const y0 = cy - Math.sin(rad) * halfDiag;
  const x1 = cx + Math.cos(rad) * halfDiag;
  const y1 = cy + Math.sin(rad) * halfDiag;
  const grad = ctx.createLinearGradient(x0, y0, x1, y1);
  grad.addColorStop(0, color1);
  grad.addColorStop(1, color2);
  return grad;
}

function drawCoverImage(
  ctx: SKRSContext2D,
  img: Image,
  targetX: number,
  targetY: number,
  targetW: number,
  targetH: number,
  posX = 50,
  posY = 50,
  scale = 1,
): void {
  const imgRatio = img.width / img.height;
  const targetRatio = targetW / targetH;
  const baseW = imgRatio > targetRatio ? targetH * imgRatio : targetW;
  const baseH = imgRatio > targetRatio ? targetH : targetW / imgRatio;
  const clampedScale = Math.max(1, scale);
  const drawW = baseW * clampedScale;
  const drawH = baseH * clampedScale;
  const maxOffsetX = Math.max(0, drawW - targetW);
  const maxOffsetY = Math.max(0, drawH - targetH);
  const clampedPosX = Math.min(100, Math.max(0, posX));
  const clampedPosY = Math.min(100, Math.max(0, posY));
  const offsetX = targetX - maxOffsetX * (clampedPosX / 100);
  const offsetY = targetY - maxOffsetY * (clampedPosY / 100);

  ctx.drawImage(img, offsetX, offsetY, drawW, drawH);
}

async function loadLocalImage(filePath: string | null): Promise<Image | null> {
  if (!filePath) return null;
  try {
    const buf = await fs.readFile(filePath);
    return await loadImage(buf);
  } catch {
    return null;
  }
}

async function loadRemoteAvatar(avatarUrl?: string | null): Promise<Image | null> {
  if (!avatarUrl) return null;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(avatarUrl, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) return null;
    const arrayBuf = await res.arrayBuffer();
    return await loadImage(Buffer.from(arrayBuf));
  } catch {
    return null;
  }
}

function drawFallbackAvatar(
  ctx: SKRSContext2D,
  cx: number,
  cy: number,
  size: number,
  userLabel: string,
  color1: string,
  color2: string,
): void {
  const grad = ctx.createLinearGradient(cx - size / 2, cy - size / 2, cx + size / 2, cy + size / 2);
  grad.addColorStop(0, color1);
  grad.addColorStop(1, color2);
  ctx.fillStyle = grad;
  ctx.fillRect(cx - size / 2, cy - size / 2, size, size);

  const initial = Array.from(userLabel.trim())[0]?.toUpperCase() || '?';
  ctx.fillStyle = '#ffffff';
  ctx.font = `bold ${Math.round(size * 0.45)}px ${getFontFamily()}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(initial, cx, cy + size * 0.03);
}

function fitAndDrawText(
  ctx: SKRSContext2D,
  line: TextLineConfig,
  renderedText: string,
  x: number,
  y: number,
  maxWidth: number,
  align: 'left' | 'center' | 'right',
  withShadow: boolean,
): void {
  const trimmed = renderedText.trim();
  if (!trimmed) return;

  const weight = line.bold ? 'bold' : 'normal';
  const family = getFontFamily();
  let fontSize = line.fontSize;
  const minFontSize = Math.max(12, Math.round(line.fontSize * 0.55));

  ctx.font = `${weight} ${fontSize}px ${family}`;
  while (ctx.measureText(trimmed).width > maxWidth && fontSize > minFontSize) {
    fontSize -= 2;
    ctx.font = `${weight} ${fontSize}px ${family}`;
  }

  let output = trimmed;
  if (ctx.measureText(output).width > maxWidth) {
    const chars = Array.from(output);
    while (chars.length > 1 && ctx.measureText(`${chars.join('')}…`).width > maxWidth) {
      chars.pop();
    }
    output = `${chars.join('')}…`;
  }

  ctx.save();
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  if (withShadow) {
    ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
    ctx.shadowBlur = 10;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 3;
  }
  ctx.fillStyle = line.color;
  ctx.fillText(output, x, y);
  ctx.restore();
}

function drawBuiltInFrame(ctx: SKRSContext2D, config: CardConfig): void {
  const { frame, width, height } = config;
  if (frame.style === 'none' || frame.style === 'custom' || frame.thickness <= 0) {
    return;
  }

  const inset = frame.inset + frame.thickness / 2;
  const fw = width - inset * 2;
  const fh = height - inset * 2;
  if (fw <= 10 || fh <= 10) return;

  const innerRadius = Math.max(0, frame.radius - frame.inset * 0.6);

  ctx.save();
  drawRoundedRectPath(ctx, inset, inset, fw, fh, innerRadius);
  ctx.lineWidth = frame.thickness;

  if (frame.style === 'solid') {
    ctx.strokeStyle = frame.color1;
    ctx.stroke();
  } else if (frame.style === 'gradient') {
    ctx.strokeStyle = createAngleGradient(ctx, width, height, 135, frame.color1, frame.color2);
    ctx.stroke();
  } else if (frame.style === 'double') {
    const outerThick = Math.max(2, frame.thickness * 0.65);
    const innerThick = Math.max(1.5, frame.thickness * 0.35);
    ctx.lineWidth = outerThick;
    ctx.strokeStyle = createAngleGradient(ctx, width, height, 135, frame.color1, frame.color2);
    ctx.stroke();

    const gap = outerThick + 6;
    const ix = inset + gap;
    const iy = inset + gap;
    const iw = width - ix * 2;
    const ih = height - iy * 2;
    if (iw > 20 && ih > 20) {
      drawRoundedRectPath(ctx, ix, iy, iw, ih, Math.max(0, innerRadius - gap * 0.6));
      ctx.globalAlpha = 0.72;
      ctx.lineWidth = innerThick;
      ctx.strokeStyle = frame.color2;
      ctx.stroke();
    }
  } else if (frame.style === 'neon') {
    const grad = createAngleGradient(ctx, width, height, 135, frame.color1, frame.color2);
    ctx.shadowColor = frame.color1;
    ctx.shadowBlur = Math.max(6, frame.glowBlur);
    ctx.strokeStyle = grad;
    ctx.lineWidth = frame.thickness;
    ctx.stroke();

    // Crisp bright inner core
    ctx.shadowColor = frame.color2;
    ctx.shadowBlur = Math.max(4, frame.glowBlur * 0.5);
    ctx.strokeStyle = '#ffffff';
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = Math.max(1.5, frame.thickness * 0.3);
    ctx.stroke();
  }

  ctx.restore();
}

export async function renderCard(
  config: CardConfig,
  memberCtx: RenderCardContext,
  assetStore?: AssetStore,
): Promise<Buffer> {
  const { width, height, background, frame, avatar } = config;
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext('2d');

  // 1. Clip entire card to outer border radius
  ctx.save();
  drawRoundedRectPath(ctx, 0, 0, width, height, frame.radius);
  ctx.clip();

  // 2. Background layer
  if (background.type === 'solid') {
    ctx.fillStyle = background.color1;
    ctx.fillRect(0, 0, width, height);
  } else if (background.type === 'gradient') {
    ctx.fillStyle = createAngleGradient(
      ctx,
      width,
      height,
      background.gradientAngle,
      background.color1,
      background.color2,
    );
    ctx.fillRect(0, 0, width, height);
  } else if (background.type === 'image') {
    const bgPath = assetStore?.resolveAssetPath('backgrounds', background.imageFile) ?? null;
    const bgImg = await loadLocalImage(bgPath);
    if (bgImg) {
      drawCoverImage(
        ctx,
        bgImg,
        0,
        0,
        width,
        height,
        background.imagePosX,
        background.imagePosY,
        background.imageScale,
      );
    } else {
      ctx.fillStyle = createAngleGradient(
        ctx,
        width,
        height,
        background.gradientAngle,
        background.color1,
        background.color2,
      );
      ctx.fillRect(0, 0, width, height);
    }
  }

  // Subtle decorative sheen for non-image backgrounds
  if (background.type !== 'image') {
    const sheen = ctx.createRadialGradient(
      width * 0.2,
      height * 0.15,
      10,
      width * 0.2,
      height * 0.15,
      Math.max(width, height) * 0.85,
    );
    sheen.addColorStop(0, 'rgba(255, 255, 255, 0.09)');
    sheen.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, width, height);
  }

  // Background readability overlay
  if (background.overlayOpacity > 0) {
    ctx.save();
    ctx.globalAlpha = background.overlayOpacity;
    ctx.fillStyle = background.overlayColor;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }

  // 3. Built-in frame layer
  drawBuiltInFrame(ctx, config);

  // Compute safe inner area inside frame
  const padBase =
    frame.style === 'none' ? 32 : Math.max(36, frame.inset + frame.thickness + 24);
  const innerX = padBase;
  const innerY = padBase;
  const innerW = width - padBase * 2;
  const innerH = height - padBase * 2;

  // 4. Avatar & Text layout
  const titleText = renderTemplate(config.title.text, memberCtx, { allowMention: false });
  const subtitleText = renderTemplate(config.subtitle.text, memberCtx, { allowMention: false });
  const footerText = renderTemplate(config.footer.text, memberCtx, { allowMention: false });

  const avatarImg = avatar.enabled ? await loadRemoteAvatar(memberCtx.avatarUrl) : null;

  const drawAvatarPath = (cx: number, cy: number, size: number) => {
    if (avatar.shape === 'circle') {
      ctx.beginPath();
      ctx.arc(cx, cy, size / 2, 0, Math.PI * 2);
      ctx.closePath();
    } else {
      const x = cx - size / 2;
      const y = cy - size / 2;
      drawRoundedRectPath(ctx, x, y, size, size, Math.round(size * 0.22));
    }
  };

  const drawAvatarAt = (cx: number, cy: number, size: number) => {
    const x = cx - size / 2;
    const y = cy - size / 2;

    // Shadow behind avatar
    if (avatar.shadow) {
      ctx.save();
      ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
      ctx.shadowBlur = 20;
      ctx.shadowOffsetY = 8;
      ctx.fillStyle = '#0f172a';
      drawAvatarPath(cx, cy, size);
      ctx.fill();
      ctx.restore();
    }

    // Clipped avatar image / fallback
    ctx.save();
    drawAvatarPath(cx, cy, size);
    ctx.clip();
    if (avatarImg) {
      drawCoverImage(ctx, avatarImg, x, y, size, size);
    } else {
      drawFallbackAvatar(ctx, cx, cy, size, memberCtx.user, frame.color1, frame.color2);
    }
    ctx.restore();

    // Avatar border ring
    if (avatar.borderWidth > 0) {
      ctx.save();
      drawAvatarPath(cx, cy, size);
      ctx.lineWidth = avatar.borderWidth;
      ctx.strokeStyle = avatar.borderColor;
      ctx.stroke();
      ctx.restore();
    }
  };

  const lines: Array<{ cfg: TextLineConfig; text: string }> = [
    { cfg: config.title, text: titleText },
    { cfg: config.subtitle, text: subtitleText },
    { cfg: config.footer, text: footerText },
  ].filter((item) => item.text.trim().length > 0);

  const resolveTextLineAnchor = (
    line: TextLineConfig,
    boxLeft: number,
    boxRight: number,
    defaultAlign: 'left' | 'center' | 'right',
  ): { x: number; align: 'left' | 'center' | 'right' } => {
    const resolvedAlign = line.align === 'auto' ? defaultAlign : line.align;
    const baseX =
      resolvedAlign === 'left'
        ? boxLeft
        : resolvedAlign === 'right'
          ? boxRight
          : (boxLeft + boxRight) / 2;
    return {
      x: baseX + config.textOffsetX + line.offsetX,
      align: resolvedAlign,
    };
  };

  if (avatar.enabled && (avatar.layout === 'left' || avatar.layout === 'right')) {
    const isRight = avatar.layout === 'right';
    const avatarSize = Math.min(avatar.size, innerH - 12);
    const baseAvatarCx = isRight
      ? width - padBase - avatarSize / 2 - 12
      : innerX + avatarSize / 2 + 12;
    const baseAvatarCy = height / 2;
    drawAvatarAt(baseAvatarCx + avatar.offsetX, baseAvatarCy + avatar.offsetY, avatarSize);

    const gap = 40;
    const boxLeft = isRight ? innerX : baseAvatarCx + avatarSize / 2 + gap;
    const boxRight = isRight ? baseAvatarCx - avatarSize / 2 - gap : width - padBase;
    const textMaxW = Math.max(120, boxRight - boxLeft);
    const defaultAlign: 'left' | 'right' = isRight ? 'right' : 'left';

    const lineHeights = lines.map((l) => l.cfg.fontSize * 1.28);
    const totalH = lineHeights.reduce((acc, h) => acc + h, 0);
    let cursorY = height / 2 - totalH / 2;

    for (let i = 0; i < lines.length; i++) {
      const h = lineHeights[i];
      const { x, align } = resolveTextLineAnchor(lines[i].cfg, boxLeft, boxRight, defaultAlign);
      fitAndDrawText(
        ctx,
        lines[i].cfg,
        lines[i].text,
        x,
        cursorY + h / 2 + config.textOffsetY + lines[i].cfg.offsetY,
        textMaxW,
        align,
        config.textShadow,
      );
      cursorY += h;
    }
  } else if (avatar.enabled && avatar.layout === 'center') {
    const avatarSize = Math.min(avatar.size, Math.round(innerH * 0.46));
    const baseAvatarCx = width / 2;
    const baseAvatarCy = innerY + avatarSize / 2 + 6;
    drawAvatarAt(baseAvatarCx + avatar.offsetX, baseAvatarCy + avatar.offsetY, avatarSize);

    const textAreaTop = baseAvatarCy + avatarSize / 2 + 22;
    const textAreaBottom = height - padBase;
    const availableH = Math.max(60, textAreaBottom - textAreaTop);
    const lineHeights = lines.map((l) => l.cfg.fontSize * 1.18);
    const totalH = lineHeights.reduce((acc, h) => acc + h, 0);
    const scale = totalH > availableH ? availableH / totalH : 1;
    let cursorY = textAreaTop + (availableH - totalH * scale) / 2;

    const boxLeft = innerX + 12;
    const boxRight = width - padBase - 12;
    const textMaxW = Math.max(120, innerW - 24);

    for (let i = 0; i < lines.length; i++) {
      const scaledCfg: TextLineConfig = {
        ...lines[i].cfg,
        fontSize: Math.max(12, Math.round(lines[i].cfg.fontSize * scale)),
      };
      const h = lineHeights[i] * scale;
      const { x, align } = resolveTextLineAnchor(lines[i].cfg, boxLeft, boxRight, 'center');
      fitAndDrawText(
        ctx,
        scaledCfg,
        lines[i].text,
        x,
        cursorY + h / 2 + config.textOffsetY + lines[i].cfg.offsetY,
        textMaxW,
        align,
        config.textShadow,
      );
      cursorY += h;
    }
  } else {
    // Text-only centered layout when avatar disabled
    const lineHeights = lines.map((l) => l.cfg.fontSize * 1.3);
    const totalH = lineHeights.reduce((acc, h) => acc + h, 0);
    let cursorY = height / 2 - totalH / 2;
    const boxLeft = innerX + 12;
    const boxRight = width - padBase - 12;
    const textMaxW = Math.max(120, innerW - 24);

    for (let i = 0; i < lines.length; i++) {
      const h = lineHeights[i];
      const { x, align } = resolveTextLineAnchor(lines[i].cfg, boxLeft, boxRight, 'center');
      fitAndDrawText(
        ctx,
        lines[i].cfg,
        lines[i].text,
        x,
        cursorY + h / 2 + config.textOffsetY + lines[i].cfg.offsetY,
        textMaxW,
        align,
        config.textShadow,
      );
      cursorY += h;
    }
  }

  // 5. Custom PNG frame overlay (either as primary frame style or combined overlay)
  if (
    frame.customFrameFile &&
    (frame.style === 'custom' || frame.overlayCustomFrame)
  ) {
    const framePath = assetStore?.resolveAssetPath('frames', frame.customFrameFile) ?? null;
    const frameImg = await loadLocalImage(framePath);
    if (frameImg) {
      ctx.drawImage(frameImg, 0, 0, width, height);
    }
  }

  ctx.restore();
  return canvas.toBuffer('image/png');
}
