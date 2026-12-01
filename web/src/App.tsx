import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  LogOut,
  Save,
  Sparkles,
  UserMinus,
  UserPlus,
  Wifi,
  WifiOff,
} from 'lucide-react';
import {
  createDefaultGuildConfig,
  createDefaultLeaveConfig,
  createDefaultWelcomeConfig,
  type AssetCategory,
  type AssetItem,
  type BotStatus,
  type CardType,
  type GuildConfig,
  type GuildSummary,
} from '../../src/shared/types';
import { api } from './api';
import { LoginView } from './components/LoginView';
import { CardEditor } from './components/CardEditor';
import { PreviewPanel } from './components/PreviewPanel';

export const App: React.FC = () => {
  const [authChecked, setAuthChecked] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);

  const [botStatus, setBotStatus] = useState<BotStatus | null>(null);
  const [guilds, setGuilds] = useState<GuildSummary[]>([]);
  const [selectedGuildId, setSelectedGuildId] = useState<string>('default');
  const [config, setConfig] = useState<GuildConfig>(createDefaultGuildConfig());
  const [activeTab, setActiveTab] = useState<CardType>('welcome');

  const [backgrounds, setBackgrounds] = useState<AssetItem[]>([]);
  const [frames, setFrames] = useState<AssetItem[]>([]);

  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const showToast = useCallback((kind: 'ok' | 'err', text: string) => {
    setToast({ kind, text });
    setTimeout(() => {
      setToast((curr) => (curr?.text === text ? null : curr));
    }, 3500);
  }, []);

  const loadDashboard = useCallback(async () => {
    const [status, guildData, bgItems, frameItems] = await Promise.all([
      api.getBotStatus(),
      api.getGuilds(),
      api.listAssets('backgrounds'),
      api.listAssets('frames'),
    ]);
    setBotStatus(status);
    setGuilds(guildData.guilds);
    setBackgrounds(bgItems);
    setFrames(frameItems);

    const nextGuildId =
      guildData.guilds.length > 0 ? guildData.guilds[0].id : 'default';
    setSelectedGuildId(nextGuildId);
    const loadedCfg = await api.getGuildConfig(nextGuildId);
    setConfig(loadedCfg);
    setDirty(false);
  }, []);

  useEffect(() => {
    void api
      .checkAuth()
      .then((res) => {
        setAuthenticated(res.authenticated);
        if (res.authenticated) {
          return loadDashboard();
        }
      })
      .finally(() => setAuthChecked(true));
  }, [loadDashboard]);

  const handleGuildChange = async (guildId: string) => {
    setSelectedGuildId(guildId);
    try {
      const loaded = await api.getGuildConfig(guildId);
      setConfig(loaded);
      setDirty(false);
    } catch (err: unknown) {
      showToast('err', err instanceof Error ? err.message : '讀取伺服器設定失敗');
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const saved = await api.saveGuildConfig(selectedGuildId, config);
      setConfig(saved);
      setDirty(false);
      showToast('ok', '設定已儲存！新成員加入／離開時會立即套用。');
    } catch (err: unknown) {
      showToast('err', err instanceof Error ? err.message : '儲存失敗');
    } finally {
      setSaving(false);
    }
  };

  const handleUploadAsset = async (category: AssetCategory, file: File) => {
    try {
      const item = await api.uploadAsset(category, file);
      if (category === 'backgrounds') {
        setBackgrounds((prev) => [item, ...prev]);
      } else {
        setFrames((prev) => [item, ...prev]);
      }
      showToast('ok', `已上傳素材：${item.filename}`);
      return item;
    } catch (err: unknown) {
      showToast('err', err instanceof Error ? err.message : '上傳失敗');
      return null;
    }
  };

  const handleDeleteAsset = async (category: AssetCategory, filename: string) => {
    try {
      await api.deleteAsset(category, filename);
      if (category === 'backgrounds') {
        setBackgrounds((prev) => prev.filter((i) => i.filename !== filename));
      } else {
        setFrames((prev) => prev.filter((i) => i.filename !== filename));
      }
      showToast('ok', '已刪除素材檔案');
    } catch (err: unknown) {
      showToast('err', err instanceof Error ? err.message : '刪除失敗');
    }
  };

  const handleSendTest = async () => {
    try {
      await api.sendTest(selectedGuildId, activeTab, config[activeTab]);
      showToast('ok', `已發送${activeTab === 'welcome' ? '歡迎' : '離開'}測試圖片至指定頻道！`);
    } catch (err: unknown) {
      showToast('err', err instanceof Error ? err.message : '測試發送失敗');
    }
  };

  const handleLogout = async () => {
    await api.logout();
    setAuthenticated(false);
  };

  const currentGuild = useMemo(
    () => guilds.find((g) => g.id === selectedGuildId) ?? null,
    [guilds, selectedGuildId],
  );

  if (!authChecked) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950 text-sm text-slate-400">
        載入中...
      </div>
    );
  }

  if (!authenticated) {
    return (
      <LoginView
        onSuccess={() => {
          setAuthenticated(true);
          void loadDashboard();
        }}
      />
    );
  }

  const activeConfig = config[activeTab];

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-slate-950/90 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-500/20 text-indigo-400 ring-1 ring-indigo-500/40">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-sm font-bold text-white sm:text-base">
                  Discord 歡迎／離開圖片設定後台
                </h1>
                <span className="rounded-full border border-indigo-500/30 bg-indigo-500/15 px-2 py-0.5 font-mono text-[10px] font-medium text-indigo-300">
                  v{__APP_VERSION__}
                </span>
              </div>
              <div className="flex items-center gap-2 text-xs">
                {botStatus?.connected ? (
                  <span className="inline-flex items-center gap-1 text-emerald-400">
                    <Wifi className="h-3 w-3" />
                    已連線：{botStatus.botTag}（{botStatus.guildCount} 個伺服器）
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-amber-400">
                    <WifiOff className="h-3 w-3" />
                    預覽模式（Bot 未連線）
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {guilds.length > 0 ? (
              <select
                value={selectedGuildId}
                onChange={(e) => void handleGuildChange(e.target.value)}
                className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-white focus:border-indigo-500 focus:outline-none"
              >
                {guilds.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name} ({g.memberCount} 人)
                  </option>
                ))}
              </select>
            ) : (
              <span className="rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 text-xs text-slate-400">
                預設設定範本 (default)
              </span>
            )}

            <button
              type="button"
              onClick={() => void handleSave()}
              disabled={saving}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold text-white transition ${
                dirty
                  ? 'bg-emerald-600 hover:bg-emerald-500 shadow-lg shadow-emerald-600/20'
                  : 'bg-indigo-600 hover:bg-indigo-500'
              }`}
            >
              <Save className="h-3.5 w-3.5" />
              {saving ? '儲存中...' : dirty ? '儲存變更 *' : '儲存設定'}
            </button>

            <button
              type="button"
              onClick={() => void handleLogout()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-slate-300 transition hover:bg-slate-800"
              title="登出"
            >
              <LogOut className="h-3.5 w-3.5" />
              登出
            </button>
          </div>
        </div>
      </header>

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50">
          <div
            className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-sm shadow-2xl ${
              toast.kind === 'ok'
                ? 'border-emerald-500/40 bg-emerald-950/95 text-emerald-200'
                : 'border-rose-500/40 bg-rose-950/95 text-rose-200'
            }`}
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{toast.text}</span>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {/* Welcome / Leave Tabs */}
        <div className="mb-6 flex gap-2 rounded-2xl border border-slate-800 bg-slate-900/60 p-1.5 sm:inline-flex">
          <button
            type="button"
            onClick={() => setActiveTab('welcome')}
            className={`inline-flex flex-1 items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold transition sm:flex-initial ${
              activeTab === 'welcome'
                ? 'bg-indigo-600 text-white shadow'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <UserPlus className="h-4 w-4" />
            歡迎新成員設定
            <span
              className={`ml-1 rounded-full px-2 py-0.5 text-[10px] ${
                config.welcome.enabled
                  ? 'bg-emerald-500/20 text-emerald-300'
                  : 'bg-slate-800 text-slate-500'
              }`}
            >
              {config.welcome.enabled ? 'ON' : 'OFF'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('leave')}
            className={`inline-flex flex-1 items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold transition sm:flex-initial ${
              activeTab === 'leave'
                ? 'bg-rose-600 text-white shadow'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <UserMinus className="h-4 w-4" />
            成員離開設定
            <span
              className={`ml-1 rounded-full px-2 py-0.5 text-[10px] ${
                config.leave.enabled
                  ? 'bg-emerald-500/20 text-emerald-300'
                  : 'bg-slate-800 text-slate-500'
              }`}
            >
              {config.leave.enabled ? 'ON' : 'OFF'}
            </span>
          </button>
        </div>

        <div className="grid gap-6 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <CardEditor
              type={activeTab}
              config={activeConfig}
              channels={currentGuild?.channels ?? []}
              backgrounds={backgrounds}
              frames={frames}
              onChange={(nextCard) => {
                setConfig((prev) => ({ ...prev, [activeTab]: nextCard }));
                setDirty(true);
              }}
              onUploadAsset={handleUploadAsset}
              onDeleteAsset={handleDeleteAsset}
            />
          </div>

          <div className="lg:col-span-5">
            <PreviewPanel
              type={activeTab}
              config={activeConfig}
              serverName={currentGuild?.name ?? '我的 Discord 伺服器'}
              botConnected={Boolean(botStatus?.connected)}
              canSendTest={Boolean(
                botStatus?.connected &&
                  currentGuild &&
                  activeConfig.channelId,
              )}
              onSendTest={handleSendTest}
              onResetDefaults={() => {
                const fresh =
                  activeTab === 'welcome'
                    ? createDefaultWelcomeConfig()
                    : createDefaultLeaveConfig();
                // Keep user's selected channelId and enabled toggle when resetting style
                fresh.channelId = activeConfig.channelId;
                fresh.enabled = activeConfig.enabled;
                setConfig((prev) => ({ ...prev, [activeTab]: fresh }));
                setDirty(true);
                showToast('ok', '已重設為預設卡片樣式（尚未儲存）');
              }}
            />
          </div>
        </div>
      </main>
    </div>
  );
};
