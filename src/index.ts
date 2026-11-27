import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { initFonts } from './renderer/fonts.js';
import { ConfigStore } from './storage/configStore.js';
import { AssetStore } from './storage/assetStore.js';
import { WelcomeBot } from './bot/client.js';
import { AuthManager } from './web/auth.js';
import { createWebApp } from './web/server.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function main(): Promise<void> {
  const port = Number(process.env.PORT || 3000);
  const dataDir = path.resolve(process.env.DATA_DIR || './data');
  const discordToken = process.env.DISCORD_TOKEN || '';
  const adminPassword = process.env.ADMIN_PASSWORD || 'changeme';
  const sessionSecret = process.env.SESSION_SECRET || '';

  if (!process.env.ADMIN_PASSWORD || adminPassword === 'changeme') {
    console.warn(
      '[Security] ADMIN_PASSWORD 尚未設定或仍為預設值 "changeme"，正式部署前請務必更換強密碼！',
    );
  }

  const fontChain = initFonts(dataDir);
  console.log(`[Fonts] Initialized font chain: ${fontChain}`);

  const configStore = new ConfigStore(dataDir);
  await configStore.init();

  const assetStore = new AssetStore(dataDir);
  await assetStore.init();

  const bot = new WelcomeBot(discordToken, configStore, assetStore);
  const auth = new AuthManager(adminPassword, sessionSecret);

  const publicDir = path.resolve(__dirname, 'public');
  const app = createWebApp({ configStore, assetStore, bot, auth, publicDir });

  const server = app.listen(port, () => {
    console.log(`[Web] Dashboard listening on http://localhost:${port}`);
  });

  await bot.start();

  const shutdown = async (signal: string) => {
    console.log(`[System] Received ${signal}, shutting down...`);
    server.close();
    await bot.stop();
    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

main().catch((err) => {
  console.error('[Fatal] Unhandled startup error:', err);
  process.exit(1);
});
