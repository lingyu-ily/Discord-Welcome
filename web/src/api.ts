import type {
  AssetCategory,
  AssetItem,
  BotStatus,
  CardConfig,
  CardType,
  GuildConfig,
  GuildSummary,
} from '../../src/shared/types';

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    credentials: 'include',
    ...init,
    headers: {
      ...(init?.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
      ...init?.headers,
    },
  });

  if (!res.ok) {
    let message = `請求失敗 (${res.status})`;
    try {
      const errData = (await res.json()) as { error?: string };
      if (errData.error) message = errData.error;
    } catch {
      // ignore non-json error
    }
    throw new Error(message);
  }

  return (await res.json()) as T;
}

export const api = {
  async checkAuth(): Promise<{ authenticated: boolean }> {
    return requestJson('/api/auth/me');
  },

  async login(password: string): Promise<{ authenticated: boolean }> {
    return requestJson('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ password }),
    });
  },

  async logout(): Promise<void> {
    await requestJson('/api/auth/logout', { method: 'POST' });
  },

  async getBotStatus(): Promise<BotStatus> {
    return requestJson('/api/bot/status');
  },

  async getGuilds(): Promise<{ guilds: GuildSummary[]; configuredGuildIds: string[] }> {
    return requestJson('/api/guilds');
  },

  async getGuildConfig(guildId: string): Promise<GuildConfig> {
    return requestJson(`/api/guilds/${encodeURIComponent(guildId)}/config`);
  },

  async saveGuildConfig(guildId: string, config: GuildConfig): Promise<GuildConfig> {
    return requestJson(`/api/guilds/${encodeURIComponent(guildId)}/config`, {
      method: 'PUT',
      body: JSON.stringify(config),
    });
  },

  async fetchPreviewBlob(
    config: CardConfig,
    sample: { user: string; username: string; server: string; memberCount: number },
    signal?: AbortSignal,
  ): Promise<Blob> {
    const res = await fetch('/api/preview', {
      method: 'POST',
      credentials: 'include',
      signal,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ config, sample }),
    });
    if (!res.ok) {
      throw new Error('無法產生卡片預覽');
    }
    return await res.blob();
  },

  async sendTest(guildId: string, type: CardType, config: CardConfig): Promise<void> {
    await requestJson(`/api/guilds/${encodeURIComponent(guildId)}/test/${type}`, {
      method: 'POST',
      body: JSON.stringify({ config }),
    });
  },

  async listAssets(category: AssetCategory): Promise<AssetItem[]> {
    const data = await requestJson<{ items: AssetItem[] }>(`/api/assets/${category}`);
    return data.items;
  },

  async uploadAsset(category: AssetCategory, file: File): Promise<AssetItem> {
    const form = new FormData();
    form.append('file', file);
    return requestJson(`/api/assets/${category}`, {
      method: 'POST',
      body: form,
    });
  },

  async deleteAsset(category: AssetCategory, filename: string): Promise<void> {
    await requestJson(`/api/assets/${category}/${encodeURIComponent(filename)}`, {
      method: 'DELETE',
    });
  },
};
