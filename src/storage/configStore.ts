import fs from 'node:fs/promises';
import path from 'node:path';
import { createDefaultGuildConfig, type GuildConfig } from '../shared/types.js';
import { guildConfigSchema, normalizeGuildConfig } from '../shared/schema.js';

interface ConfigFileShape {
  version: number;
  guilds: Record<string, GuildConfig>;
}

export class ConfigStore {
  private readonly filePath: string;
  private guilds: Record<string, GuildConfig> = {};
  private writeQueue: Promise<void> = Promise.resolve();

  constructor(dataDir: string) {
    this.filePath = path.join(dataDir, 'config.json');
  }

  async init(): Promise<void> {
    await fs.mkdir(path.dirname(this.filePath), { recursive: true });
    try {
      const content = await fs.readFile(this.filePath, 'utf-8');
      const parsed = JSON.parse(content) as Partial<ConfigFileShape>;
      const next: Record<string, GuildConfig> = {};
      if (parsed.guilds && typeof parsed.guilds === 'object') {
        for (const [guildId, rawCfg] of Object.entries(parsed.guilds)) {
          next[guildId] = normalizeGuildConfig(rawCfg);
        }
      }
      this.guilds = next;
    } catch (err: unknown) {
      const code = (err as NodeJS.ErrnoException)?.code;
      if (code !== 'ENOENT') {
        console.warn('[ConfigStore] Failed to parse existing config.json, starting fresh:', err);
      }
      this.guilds = {};
      await this.persist();
    }
  }

  getGuildConfig(guildId: string): GuildConfig {
    const existing = this.guilds[guildId];
    if (!existing) {
      return createDefaultGuildConfig();
    }
    return structuredClone(existing);
  }

  async setGuildConfig(guildId: string, config: GuildConfig): Promise<GuildConfig> {
    const validated = guildConfigSchema.parse(config);
    this.guilds[guildId] = structuredClone(validated);
    await this.enqueuePersist();
    return structuredClone(validated);
  }

  listConfiguredGuildIds(): string[] {
    return Object.keys(this.guilds);
  }

  private enqueuePersist(): Promise<void> {
    this.writeQueue = this.writeQueue.then(() => this.persist());
    return this.writeQueue;
  }

  private async persist(): Promise<void> {
    const payload: ConfigFileShape = {
      version: 1,
      guilds: this.guilds,
    };
    const json = JSON.stringify(payload, null, 2);
    const tmpPath = `${this.filePath}.${process.pid}.${Date.now()}.tmp`;
    await fs.mkdir(path.dirname(this.filePath), { recursive: true });
    await fs.writeFile(tmpPath, json, 'utf-8');
    try {
      await fs.rename(tmpPath, this.filePath);
    } catch {
      await fs.copyFile(tmpPath, this.filePath);
      await fs.unlink(tmpPath).catch(() => undefined);
    }
  }
}
