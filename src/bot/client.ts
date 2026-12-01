import {
  AttachmentBuilder,
  ChannelType,
  Client,
  GatewayIntentBits,
  PermissionFlagsBits,
  type GuildMember,
  type PartialGuildMember,
} from 'discord.js';
import type {
  BotStatus,
  CardConfig,
  CardType,
  GuildChannelSummary,
  GuildSummary,
} from '../shared/types.js';
import type { ConfigStore } from '../storage/configStore.js';
import type { AssetStore } from '../storage/assetStore.js';
import { renderCard } from '../renderer/cardRenderer.js';
import { resolveCardBackgroundForSend } from '../renderer/backgroundSelector.js';
import { renderTemplate } from '../renderer/template.js';

export interface BotService {
  getStatus(): BotStatus;
  listGuilds(): GuildSummary[];
  sendTestCard(guildId: string, type: CardType, overrideConfig?: CardConfig): Promise<void>;
}

export class WelcomeBot implements BotService {
  private readonly client: Client;
  private readonly token: string;
  private readonly configStore: ConfigStore;
  private readonly assetStore: AssetStore;
  private connected = false;
  private lastError: string | null = null;
  private readonly lastRandomBg = new Map<string, string>();

  constructor(token: string, configStore: ConfigStore, assetStore: AssetStore) {
    this.token = token.trim();
    this.configStore = configStore;
    this.assetStore = assetStore;
    this.client = new Client({
      intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMembers],
    });
    this.bindEvents();
  }

  private bindEvents(): void {
    this.client.once('ready', () => {
      this.connected = true;
      this.lastError = null;
      console.log(
        `[Bot] Logged in as ${this.client.user?.tag} (${this.client.guilds.cache.size} guilds)`,
      );
    });

    this.client.on('error', (err) => {
      this.lastError = err.message;
      console.error('[Bot] Client error:', err);
    });

    this.client.on('guildMemberAdd', (member) => {
      void this.handleMemberEvent('welcome', member);
    });

    this.client.on('guildMemberRemove', (member) => {
      void this.handleMemberEvent('leave', member);
    });
  }

  async start(): Promise<void> {
    if (!this.token) {
      console.warn(
        '[Bot] DISCORD_TOKEN 未設定，目前以「網頁預覽模式」啟動。設定 DISCORD_TOKEN 後重啟即可連線至 Discord。',
      );
      return;
    }
    try {
      await this.client.login(this.token);
    } catch (err: unknown) {
      this.connected = false;
      this.lastError = err instanceof Error ? err.message : String(err);
      console.error('[Bot] Failed to login to Discord:', this.lastError);
    }
  }

  async stop(): Promise<void> {
    this.connected = false;
    await this.client.destroy();
  }

  getStatus(): BotStatus {
    if (!this.token) {
      return {
        connected: false,
        mode: 'preview',
        botTag: null,
        botAvatarUrl: null,
        guildCount: 0,
        error: null,
      };
    }
    return {
      connected: this.connected && this.client.isReady(),
      mode: 'live',
      botTag: this.client.user?.tag ?? null,
      botAvatarUrl: this.client.user?.displayAvatarURL({ extension: 'png', size: 128 }) ?? null,
      guildCount: this.client.guilds.cache.size,
      error: this.lastError,
    };
  }

  listGuilds(): GuildSummary[] {
    if (!this.client.isReady()) return [];
    const meId = this.client.user?.id;
    const summaries: GuildSummary[] = [];

    for (const guild of this.client.guilds.cache.values()) {
      const me = meId ? guild.members.cache.get(meId) : undefined;
      const channels: GuildChannelSummary[] = [];

      const sortedChannels = [...guild.channels.cache.values()].sort(
        (a, b) => ('rawPosition' in a ? a.rawPosition : 0) - ('rawPosition' in b ? b.rawPosition : 0),
      );

      for (const ch of sortedChannels) {
        if (
          ch.type !== ChannelType.GuildText &&
          ch.type !== ChannelType.GuildAnnouncement
        ) {
          continue;
        }
        if (me) {
          const perms = ch.permissionsFor(me);
          if (
            perms &&
            (!perms.has(PermissionFlagsBits.ViewChannel) ||
              !perms.has(PermissionFlagsBits.SendMessages))
          ) {
            continue;
          }
        }
        channels.push({
          id: ch.id,
          name: ch.name,
          category: ch.parent?.name ?? null,
        });
      }

      summaries.push({
        id: guild.id,
        name: guild.name,
        iconUrl: guild.iconURL({ extension: 'png', size: 128 }),
        memberCount: guild.memberCount,
        channels,
      });
    }

    summaries.sort((a, b) => a.name.localeCompare(b.name));
    return summaries;
  }

  private async handleMemberEvent(
    type: CardType,
    member: GuildMember | PartialGuildMember,
  ): Promise<void> {
    try {
      const guild = member.guild;
      const guildConfig = this.configStore.getGuildConfig(guild.id);
      const cardConfig = guildConfig[type];

      if (!cardConfig.enabled || !cardConfig.channelId) {
        return;
      }

      const channel = await guild.channels.fetch(cardConfig.channelId).catch(() => null);
      if (!channel || !channel.isTextBased() || !('send' in channel)) {
        console.warn(`[Bot] Channel ${cardConfig.channelId} not found or not text-based in guild ${guild.id}`);
        return;
      }

      const displayName =
        'displayName' in member && member.displayName
          ? member.displayName
          : member.user?.globalName ?? member.user?.username ?? '成員';
      const username = member.user?.username ?? displayName;
      const avatarUrl = member.user?.displayAvatarURL({ extension: 'png', size: 256 }) ?? null;

      const memberCtx = {
        user: displayName,
        username,
        userId: member.id,
        server: guild.name,
        memberCount: guild.memberCount,
        avatarUrl,
      };

      const effectiveConfig = await resolveCardBackgroundForSend(cardConfig, {
        guildId: guild.id,
        type,
        configStore: this.configStore,
        assetStore: this.assetStore,
        lastRandomMap: this.lastRandomBg,
      });

      const pngBuffer = await renderCard(effectiveConfig, memberCtx, this.assetStore);
      const attachment = new AttachmentBuilder(pngBuffer, {
        name: `${type}-card.png`,
      });
      const content = renderTemplate(cardConfig.messageText, memberCtx, {
        allowMention: true,
      }).trim();

      await channel.send({
        content: content || undefined,
        files: [attachment],
      });
    } catch (err) {
      console.error(`[Bot] Failed to send ${type} card for guild ${member.guild.id}:`, err);
    }
  }

  async sendTestCard(
    guildId: string,
    type: CardType,
    overrideConfig?: CardConfig,
  ): Promise<void> {
    if (!this.client.isReady()) {
      throw new Error('機器人尚未連線至 Discord，無法發送測試訊息');
    }

    const guild = this.client.guilds.cache.get(guildId);
    if (!guild) {
      throw new Error('找不到指定的 Discord 伺服器');
    }

    const cardConfig = overrideConfig ?? this.configStore.getGuildConfig(guildId)[type];
    if (!cardConfig.channelId) {
      throw new Error('請先選擇要發送的目標頻道');
    }

    const channel = await guild.channels.fetch(cardConfig.channelId).catch(() => null);
    if (!channel || !channel.isTextBased() || !('send' in channel)) {
      throw new Error('找不到目標文字頻道，或機器人沒有檢視該頻道的權限');
    }

    const botUser = this.client.user;
    const memberCtx = {
      user: botUser?.displayName || botUser?.username || '測試成員',
      username: botUser?.username || 'test_member',
      userId: botUser?.id,
      server: guild.name,
      memberCount: guild.memberCount,
      avatarUrl: botUser?.displayAvatarURL({ extension: 'png', size: 256 }) ?? null,
    };

    const effectiveConfig = await resolveCardBackgroundForSend(cardConfig, {
      guildId,
      type,
      configStore: this.configStore,
      assetStore: this.assetStore,
      lastRandomMap: this.lastRandomBg,
    });

    const pngBuffer = await renderCard(effectiveConfig, memberCtx, this.assetStore);
    const attachment = new AttachmentBuilder(pngBuffer, {
      name: `${type}-test.png`,
    });
    const content = renderTemplate(cardConfig.messageText, memberCtx, {
      allowMention: true,
    }).trim();

    await channel.send({
      content: content || undefined,
      files: [attachment],
    });
  }
}
