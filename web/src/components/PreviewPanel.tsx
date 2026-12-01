import React, { useEffect, useMemo, useState } from 'react';
import { RefreshCw, Repeat, RotateCcw, Send, Shuffle } from 'lucide-react';
import type { CardConfig, CardType } from '../../../src/shared/types';
import { api } from '../api';

interface PreviewPanelProps {
  type: CardType;
  config: CardConfig;
  serverName: string;
  botConnected: boolean;
  canSendTest: boolean;
  onSendTest: () => Promise<void>;
  onResetDefaults: () => void;
}

export const PreviewPanel: React.FC<PreviewPanelProps> = ({
  type,
  config,
  serverName,
  botConnected,
  canSendTest,
  onSendTest,
  onResetDefaults,
}) => {
  const [sampleUser, setSampleUser] = useState('新加入的冒險者');
  const [sampleCount, setSampleCount] = useState(128);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [rendering, setRendering] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [previewBgOverride, setPreviewBgOverride] = useState<string | null>(null);

  const isMultiImageBg =
    config.background.type === 'image' && config.background.imageMode !== 'fixed';
  const imagePool = config.background.imageFiles;

  // Reset local preview override when user switches focused image, mode, or tab
  useEffect(() => {
    setPreviewBgOverride(null);
  }, [type, config.background.imageMode, config.background.imageFile, imagePool]);

  const activePreviewFile = useMemo(() => {
    if (!isMultiImageBg) return config.background.imageFile;
    if (previewBgOverride && imagePool.includes(previewBgOverride)) {
      return previewBgOverride;
    }
    if (config.background.imageFile && imagePool.includes(config.background.imageFile)) {
      return config.background.imageFile;
    }
    return imagePool[0] ?? config.background.imageFile;
  }, [isMultiImageBg, previewBgOverride, imagePool, config.background.imageFile]);

  const effectivePreviewConfig = useMemo<CardConfig>(() => {
    if (!isMultiImageBg || !activePreviewFile) return config;
    const crop = config.background.imageCrops[activePreviewFile] ?? {
      posX: 50,
      posY: 50,
      scale: 1,
    };
    return {
      ...config,
      background: {
        ...config.background,
        imageFile: activePreviewFile,
        imagePosX: crop.posX,
        imagePosY: crop.posY,
        imageScale: crop.scale,
      },
    };
  }, [config, isMultiImageBg, activePreviewFile]);

  const handleCyclePreviewBg = () => {
    if (imagePool.length <= 1) return;
    const currentIdx = activePreviewFile ? imagePool.indexOf(activePreviewFile) : -1;
    if (config.background.imageMode === 'rotate') {
      const nextIdx = (currentIdx + 1) % imagePool.length;
      setPreviewBgOverride(imagePool[nextIdx]);
    } else {
      const candidates =
        activePreviewFile && imagePool.length >= 2
          ? imagePool.filter((f) => f !== activePreviewFile)
          : imagePool;
      const picked = candidates[Math.floor(Math.random() * candidates.length)] ?? imagePool[0];
      setPreviewBgOverride(picked);
    }
  };

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setRendering(true);
      setError(null);
      try {
        const blob = await api.fetchPreviewBlob(
          effectivePreviewConfig,
          {
            user: sampleUser || '小明',
            username: sampleUser || 'xiaoming',
            server: serverName || '測試伺服器',
            memberCount: sampleCount,
          },
          controller.signal,
        );
        const nextUrl = URL.createObjectURL(blob);
        setPreviewUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return nextUrl;
        });
      } catch (err: unknown) {
        if ((err as Error).name !== 'AbortError') {
          setError('預覽產生失敗，請稍候重試');
        }
      } finally {
        setRendering(false);
      }
    }, 220);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [effectivePreviewConfig, sampleUser, sampleCount, serverName]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const handleTest = async () => {
    setSending(true);
    try {
      await onSendTest();
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="sticky top-20 space-y-4">
      <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5 shadow-xl">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-white">
            即時圖片預覽（{type === 'welcome' ? '歡迎卡片' : '離開卡片'}）
          </h2>
          <div className="flex items-center gap-2">
            {isMultiImageBg && imagePool.length > 1 && (
              <button
                type="button"
                onClick={handleCyclePreviewBg}
                className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium text-emerald-300 transition hover:bg-emerald-500/20"
                title="僅切換即時預覽背景，不會影響目前設定"
              >
                {config.background.imageMode === 'rotate' ? (
                  <>
                    <Repeat className="h-3 w-3" />
                    預覽下一張 (
                    {Math.max(1, (activePreviewFile ? imagePool.indexOf(activePreviewFile) : 0) + 1)}/
                    {imagePool.length})
                  </>
                ) : (
                  <>
                    <Shuffle className="h-3 w-3" />
                    隨機預覽 ({imagePool.length} 張)
                  </>
                )}
              </button>
            )}
            {rendering && (
              <span className="inline-flex items-center gap-1.5 text-xs text-indigo-300">
                <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                渲染中...
              </span>
            )}
          </div>
        </div>

        <div className="relative flex min-h-[210px] items-center justify-center overflow-hidden rounded-xl border border-slate-800 bg-[radial-gradient(#1e293b_1px,transparent_1px)] [background-size:16px_16px] p-3">
          {previewUrl ? (
            <img
              src={previewUrl}
              alt="Card preview"
              className="max-h-[360px] w-full rounded-lg object-contain shadow-lg"
            />
          ) : (
            <span className="text-xs text-slate-500">載入預覽中...</span>
          )}
        </div>

        {error && <p className="mt-2 text-xs text-rose-400">{error}</p>}

        {/* 預覽假資料測試 */}
        <div className="mt-4 grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block text-xs text-slate-400">預覽成員名稱</label>
            <input
              type="text"
              value={sampleUser}
              onChange={(e) => setSampleUser(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white focus:border-indigo-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-slate-400">預覽伺服器人數</label>
            <input
              type="number"
              min={1}
              value={sampleCount}
              onChange={(e) => setSampleCount(Math.max(1, Number(e.target.value) || 1))}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white focus:border-indigo-500 focus:outline-none"
            />
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            disabled={!canSendTest || sending}
            onClick={() => void handleTest()}
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-3.5 py-2.5 text-xs font-semibold text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
            title={
              !botConnected
                ? '請先設定 DISCORD_TOKEN 讓機器人上線'
                : !config.channelId
                  ? '請先選擇發送頻道'
                  : '將目前畫面設定直接發送一張測試圖到該 Discord 頻道'
            }
          >
            <Send className="h-3.5 w-3.5" />
            {sending ? '發送中...' : '發送測試到 Discord 頻道'}
          </button>

          <button
            type="button"
            onClick={onResetDefaults}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800/80 px-3 py-2.5 text-xs font-medium text-slate-300 transition hover:bg-slate-700"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            重設樣式
          </button>
        </div>

        {!botConnected && (
          <p className="mt-3 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
            目前為預覽模式（尚未連線 Discord Bot）。您仍可先設計與儲存樣式，填妥{' '}
            <code>DISCORD_TOKEN</code> 重啟後即可選擇頻道與發送測試。
          </p>
        )}
      </div>
    </div>
  );
};
