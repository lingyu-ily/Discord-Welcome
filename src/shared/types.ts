export type BackgroundType = 'solid' | 'gradient' | 'image';
export type FrameStyle = 'none' | 'solid' | 'gradient' | 'double' | 'neon' | 'custom';
export type AvatarLayout = 'left' | 'center';
export type AvatarShape = 'circle' | 'rounded';
export type CardType = 'welcome' | 'leave';
export type AssetCategory = 'backgrounds' | 'frames';

export interface BackgroundConfig {
  type: BackgroundType;
  color1: string;
  color2: string;
  gradientAngle: number;
  imageFile: string | null;
  overlayColor: string;
  overlayOpacity: number;
}

export interface FrameConfig {
  style: FrameStyle;
  color1: string;
  color2: string;
  thickness: number;
  radius: number;
  inset: number;
  glowBlur: number;
  customFrameFile: string | null;
  overlayCustomFrame: boolean;
}

export interface AvatarConfig {
  enabled: boolean;
  layout: AvatarLayout;
  shape: AvatarShape;
  size: number;
  borderWidth: number;
  borderColor: string;
  shadow: boolean;
}

export interface TextLineConfig {
  text: string;
  fontSize: number;
  color: string;
  bold: boolean;
}

export interface CardConfig {
  enabled: boolean;
  channelId: string;
  messageText: string;
  width: number;
  height: number;
  background: BackgroundConfig;
  frame: FrameConfig;
  avatar: AvatarConfig;
  title: TextLineConfig;
  subtitle: TextLineConfig;
  footer: TextLineConfig;
  textShadow: boolean;
}

export interface GuildConfig {
  welcome: CardConfig;
  leave: CardConfig;
}

export interface GuildChannelSummary {
  id: string;
  name: string;
  category: string | null;
}

export interface GuildSummary {
  id: string;
  name: string;
  iconUrl: string | null;
  memberCount: number;
  channels: GuildChannelSummary[];
}

export interface BotStatus {
  connected: boolean;
  mode: 'live' | 'preview';
  botTag: string | null;
  botAvatarUrl: string | null;
  guildCount: number;
  error: string | null;
}

export interface AssetItem {
  filename: string;
  url: string;
  size: number;
  updatedAt: string;
}

export function createDefaultWelcomeConfig(): CardConfig {
  return {
    enabled: true,
    channelId: '',
    messageText: '歡迎 {mention} 加入 **{server}**！你是第 {memberCount} 位成員 🎉',
    width: 1024,
    height: 450,
    background: {
      type: 'gradient',
      color1: '#1e1b4b',
      color2: '#0f172a',
      gradientAngle: 135,
      imageFile: null,
      overlayColor: '#000000',
      overlayOpacity: 0.35,
    },
    frame: {
      style: 'neon',
      color1: '#818cf8',
      color2: '#22d3ee',
      thickness: 8,
      radius: 28,
      inset: 14,
      glowBlur: 22,
      customFrameFile: null,
      overlayCustomFrame: false,
    },
    avatar: {
      enabled: true,
      layout: 'left',
      shape: 'circle',
      size: 210,
      borderWidth: 8,
      borderColor: '#38bdf8',
      shadow: true,
    },
    title: {
      text: 'WELCOME',
      fontSize: 54,
      color: '#38bdf8',
      bold: true,
    },
    subtitle: {
      text: '{user}',
      fontSize: 44,
      color: '#ffffff',
      bold: true,
    },
    footer: {
      text: '歡迎來到 {server}・第 {memberCount} 位成員',
      fontSize: 26,
      color: '#cbd5e1',
      bold: false,
    },
    textShadow: true,
  };
}

export function createDefaultLeaveConfig(): CardConfig {
  return {
    enabled: false,
    channelId: '',
    messageText: '**{user}** 離開了 **{server}**，目前剩餘 {memberCount} 位成員。',
    width: 1024,
    height: 450,
    background: {
      type: 'gradient',
      color1: '#2e1065',
      color2: '#1f2937',
      gradientAngle: 135,
      imageFile: null,
      overlayColor: '#000000',
      overlayOpacity: 0.4,
    },
    frame: {
      style: 'double',
      color1: '#f43f5e',
      color2: '#fb923c',
      thickness: 8,
      radius: 28,
      inset: 16,
      glowBlur: 14,
      customFrameFile: null,
      overlayCustomFrame: false,
    },
    avatar: {
      enabled: true,
      layout: 'left',
      shape: 'circle',
      size: 210,
      borderWidth: 8,
      borderColor: '#fb7185',
      shadow: true,
    },
    title: {
      text: 'GOODBYE',
      fontSize: 54,
      color: '#fda4af',
      bold: true,
    },
    subtitle: {
      text: '{user}',
      fontSize: 44,
      color: '#ffffff',
      bold: true,
    },
    footer: {
      text: '感謝曾參與 {server}・剩餘 {memberCount} 位成員',
      fontSize: 26,
      color: '#cbd5e1',
      bold: false,
    },
    textShadow: true,
  };
}

export function createDefaultGuildConfig(): GuildConfig {
  return {
    welcome: createDefaultWelcomeConfig(),
    leave: createDefaultLeaveConfig(),
  };
}
