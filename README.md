# Discord 歡迎／離開圖片機器人 (Discord-Welcome)

一套內建 **網頁設定後台** 與 **即時圖片渲染引擎** 的 Discord 機器人，支援成員加入（Welcome）與離開（Leave）圖片卡片通知，打包為單一 Docker 容器並整合 GitHub Actions 自動發佈至 GitHub Container Registry (`ghcr.io`)。

## 主要功能

- **歡迎與離開分開設定**：可分別開關，並各自指定不同的 Discord 文字頻道與卡片樣式。
- **多種外框與客製化視覺**：
  - 內建外框樣式：無外框、純色、漸層、雙層、霓虹發光（粗細、顏色、圓角、內距、光暈強度皆可調）。
  - 支援上傳 **自訂透明 PNG 外框圖層** 與 **自訂背景圖片**（或純色／漸層背景＋暗色遮罩）。
- **使用者頭像與自訂文字**：
  - 自動擷取成員 Discord 頭像，支援圓形／圓角方形、左圖右文／上圖下文排版、頭像邊框與陰影。
  - 主標題、副標題、底部說明與 Discord 附帶訊息皆可自由編輯，並支援動態變數。
  - Docker 映像內建 `fonts-noto-cjk`，完整支援繁體中文與英數顯示。
- **即時預覽網頁後台**：
  - 使用環境變數 `ADMIN_PASSWORD` 簡易登入，免設定 OAuth2。
  - 修改任何參數即時透過後端 Canvas 渲染所見即所得的 PNG 預覽圖，並可一鍵發送測試訊息到指定 Discord 頻道。

## 支援的文字模板變數

| 變數 | 說明 |
| --- | --- |
| `{user}` | 成員在伺服器的顯示名稱 |
| `{username}` | 成員的 Discord 帳號名稱 |
| `{mention}` | 提及該成員（`<@ID>`，用於 Discord 附帶文字訊息） |
| `{server}` | Discord 伺服器名稱 |
| `{memberCount}` | 目前伺服器總成員數 |
| `{date}` | 當天日期（`YYYY-MM-DD`） |

---

## 1. Discord Bot 建立與權限設定

1. 前往 [Discord Developer Portal](https://discord.com/developers/applications) 建立新的 Application。
2. 進入左側 **Bot** 分頁：
   - 點擊 **Reset Token** 複製 `DISCORD_TOKEN`。
   - **重要**：向下捲動至 **Privileged Gateway Intents**，開啟 **`SERVER MEMBERS INTENT`** 並儲存變更（否則機器人收不到成員加入／離開事件）。
3. 進入 **OAuth2 → URL Generator**：
   - Scopes 勾選 `bot`。
   - Bot Permissions 勾選 `View Channels`、`Send Messages`、`Attach Files`。
   - 複製產生的邀請連結，將機器人邀請進你的 Discord 伺服器。

---

## 2. 使用 GitHub Desktop 發佈私人倉庫與自動建置 Docker

1. 開啟 **GitHub Desktop** → `File` → `Add local repository`，選擇此專案資料夾。
2. 點擊 **Publish repository**，勾選 **`Keep this code private`** 建立私人倉庫並推送。
3. 推送到 `main` 分支後，GitHub Actions（`.github/workflows/docker-publish.yml`）會自動執行：
   - TypeScript 型別檢查、單元測試與前後端建置。
   - 建置 Docker 容器並自動推送到私人 `ghcr.io/<你的帳號>/discord-welcome:latest`。

---

## 3. 使用 Docker Compose 部署

複製環境變數範本並填入資料：

```bash
cp .env.example .env
```

編輯 `.env`：

```env
DISCORD_TOKEN=你的機器人Token
ADMIN_PASSWORD=設定一個強密碼
SESSION_SECRET=隨機長字串
PORT=3000
```

### 方式 A：本機建置並啟動

```bash
docker compose up -d --build
```

### 方式 B：從 GitHub 私人倉庫拉取 GHCR 映像

1. 於 GitHub 建立具 `read:packages` 權限的 Personal Access Token (classic)。
2. 在部署主機登入 GHCR：

```bash
echo "<你的-GHCR-TOKEN>" | docker login ghcr.io -u <你的-GITHUB-帳號> --password-stdin
```

3. 編輯 `docker-compose.yml`，註解 `build: .` 並取消註解 `image: ghcr.io/<你的-github-帳號>/discord-welcome:latest`，接著啟動：

```bash
docker compose pull && docker compose up -d
```

啟動後開啟瀏覽器前往 `http://localhost:3000` 即可登入設定後台。所有設定與上傳的圖片皆保存於掛載的 `./data` 目錄中。

---

## 4. 使用 Calagopus（或 Pterodactyl / Pelican）Egg 部署

專案根目錄已提供相容 `PTDL_v2` 格式的 [egg-discord-welcome.json](./egg-discord-welcome.json)：

1. 於 Calagopus 後台進入 **Admin → Nests → 選擇 Nest → Eggs → Import**，上傳 `egg-discord-welcome.json`（或透過 **Admin → Egg Repositories** 直接匯入此 Git 儲存庫）。
2. 建立伺服器並分配一個 Port（會自動對應至網頁後台的 `PORT`）。
3. 於 **Startup / Variables** 填入環境變數：
   - `DISCORD_TOKEN`：Discord 機器人 Token（留空可先以網頁預覽模式啟動）。
   - `ADMIN_PASSWORD`：網頁後台登入密碼（請務必更換預設值）。
   - `SESSION_SECRET`：Session 簽章密鑰（選填）。
   - 若儲存庫為私人倉庫，請填入 `USERNAME`（GitHub 帳號）與 `ACCESS_TOKEN`（具 `contents:read` 權限的 Personal Access Token）。
   - `DOWNLOAD_CJK_FONT`：預設為 `1`，安裝時會自動下載 Noto Sans CJK TC 繁體中文字體至 `data/fonts/`。
   - `AUTO_UPDATE`：設為 `1` 可在每次啟動時自動 `git pull` 並重新建置。
4. 啟動伺服器後，即可透過 Calagopus 分配的 IP 與 Port 開啟網頁設定後台。

---

## 本機開發指令

```bash
npm install
npm run dev        # 同時啟動後端 API/Bot (3000) 與 Vite 前端開發伺服器 (5173)
npm run typecheck  # TypeScript 型別檢查
npm test           # 執行 Vitest 單元與 API 測試
npm run build      # 建置正式版後端與前端靜態檔
npm start          # 啟動正式版伺服器
```
