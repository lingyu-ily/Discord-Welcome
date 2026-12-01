import { z } from 'zod';
import {
  createDefaultGuildConfig,
  createDefaultLeaveConfig,
  createDefaultWelcomeConfig,
  type CardConfig,
  type GuildConfig,
} from './types.js';

const hexColorSchema = z
  .string()
  .regex(/^#[0-9a-fA-F]{6}$/, '必須為標準 6 碼色碼（例如 #38bdf8）');

const assetFilenameSchema = z
  .string()
  .min(1)
  .max(200)
  .regex(/^[a-zA-Z0-9._-]+$/, '檔名包含不合法字元');

const safeFilenameSchema = assetFilenameSchema.nullable();

export const backgroundImageCropSchema = z.object({
  posX: z.number().min(0).max(100),
  posY: z.number().min(0).max(100),
  scale: z.number().min(1).max(3),
});

export const backgroundConfigSchema = z.object({
  type: z.enum(['solid', 'gradient', 'image']),
  color1: hexColorSchema,
  color2: hexColorSchema,
  gradientAngle: z.number().min(0).max(360),
  imageMode: z.enum(['fixed', 'rotate', 'random']),
  imageFile: safeFilenameSchema,
  imageFiles: z.array(assetFilenameSchema).max(50),
  imageCrops: z.record(assetFilenameSchema, backgroundImageCropSchema),
  imagePosX: z.number().min(0).max(100),
  imagePosY: z.number().min(0).max(100),
  imageScale: z.number().min(1).max(3),
  overlayColor: hexColorSchema,
  overlayOpacity: z.number().min(0).max(0.95),
});

export const frameConfigSchema = z.object({
  style: z.enum(['none', 'solid', 'gradient', 'double', 'neon', 'custom']),
  color1: hexColorSchema,
  color2: hexColorSchema,
  thickness: z.number().min(0).max(40),
  radius: z.number().min(0).max(100),
  inset: z.number().min(0).max(60),
  glowBlur: z.number().min(0).max(60),
  customFrameFile: safeFilenameSchema,
  overlayCustomFrame: z.boolean(),
});

export const avatarConfigSchema = z.object({
  enabled: z.boolean(),
  layout: z.enum(['left', 'center', 'right']),
  shape: z.enum(['circle', 'rounded']),
  size: z.number().min(80).max(280),
  borderWidth: z.number().min(0).max(24),
  borderColor: hexColorSchema,
  shadow: z.boolean(),
  offsetX: z.number().min(-600).max(600),
  offsetY: z.number().min(-400).max(400),
});

export const textLineConfigSchema = z.object({
  text: z.string().max(160),
  fontSize: z.number().min(12).max(110),
  color: hexColorSchema,
  bold: z.boolean(),
  offsetX: z.number().min(-600).max(600),
  offsetY: z.number().min(-400).max(400),
  align: z.enum(['auto', 'left', 'center', 'right']),
});

export const cardConfigSchema = z.object({
  enabled: z.boolean(),
  channelId: z.string().max(40).regex(/^(\d{17,22})?$/, '無效的頻道 ID'),
  messageText: z.string().max(1500),
  width: z.number().int().min(600).max(1600),
  height: z.number().int().min(250).max(900),
  background: backgroundConfigSchema,
  frame: frameConfigSchema,
  avatar: avatarConfigSchema,
  title: textLineConfigSchema,
  subtitle: textLineConfigSchema,
  footer: textLineConfigSchema,
  textShadow: z.boolean(),
  textOffsetX: z.number().min(-600).max(600),
  textOffsetY: z.number().min(-400).max(400),
});

export const guildConfigSchema = z.object({
  welcome: cardConfigSchema,
  leave: cardConfigSchema,
});

export const previewRequestSchema = z.object({
  config: cardConfigSchema,
  sample: z
    .object({
      user: z.string().max(64).default('小明'),
      username: z.string().max(64).default('xiaoming'),
      server: z.string().max(80).default('測試伺服器'),
      memberCount: z.number().int().min(0).max(10000000).default(128),
    })
    .default({}),
});

export function mergeWithCardDefaults(
  raw: unknown,
  fallbackFactory: () => CardConfig,
): CardConfig {
  const defaults = fallbackFactory();
  if (!raw || typeof raw !== 'object') {
    return defaults;
  }
  const input = raw as Record<string, unknown>;
  const merged = {
    ...defaults,
    ...input,
    background: {
      ...defaults.background,
      ...(typeof input.background === 'object' && input.background ? input.background : {}),
    },
    frame: {
      ...defaults.frame,
      ...(typeof input.frame === 'object' && input.frame ? input.frame : {}),
    },
    avatar: {
      ...defaults.avatar,
      ...(typeof input.avatar === 'object' && input.avatar ? input.avatar : {}),
    },
    title: {
      ...defaults.title,
      ...(typeof input.title === 'object' && input.title ? input.title : {}),
    },
    subtitle: {
      ...defaults.subtitle,
      ...(typeof input.subtitle === 'object' && input.subtitle ? input.subtitle : {}),
    },
    footer: {
      ...defaults.footer,
      ...(typeof input.footer === 'object' && input.footer ? input.footer : {}),
    },
  };
  const parsed = cardConfigSchema.safeParse(merged);
  return parsed.success ? parsed.data : defaults;
}

export function normalizeGuildConfig(raw: unknown): GuildConfig {
  if (!raw || typeof raw !== 'object') {
    return createDefaultGuildConfig();
  }
  const input = raw as Record<string, unknown>;
  return {
    welcome: mergeWithCardDefaults(input.welcome, createDefaultWelcomeConfig),
    leave: mergeWithCardDefaults(input.leave, createDefaultLeaveConfig),
  };
}
