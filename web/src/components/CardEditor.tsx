import React, { useRef, useState } from 'react';
import {
  Frame,
  Hash,
  Image as ImageIcon,
  MessageSquare,
  Move,
  RotateCcw,
  Trash2,
  Type,
  Upload,
  UserCircle2,
} from 'lucide-react';
import type {
  AssetCategory,
  AssetItem,
  AvatarLayout,
  AvatarShape,
  BackgroundType,
  CardConfig,
  CardType,
  FrameStyle,
  GuildChannelSummary,
  TextAlign,
  TextLineConfig,
} from '../../../src/shared/types';
import { BackgroundCropper } from './BackgroundCropper';

interface CardEditorProps {
  type: CardType;
  config: CardConfig;
  channels: GuildChannelSummary[];
  backgrounds: AssetItem[];
  frames: AssetItem[];
  onChange: (next: CardConfig) => void;
  onUploadAsset: (category: AssetCategory, file: File) => Promise<AssetItem | null>;
  onDeleteAsset: (category: AssetCategory, filename: string) => Promise<void>;
}

const PLACEHOLDERS = [
  { tag: '{user}', label: '顯示名稱' },
  { tag: '{username}', label: '帳號名稱' },
  { tag: '{mention}', label: '提及成員' },
  { tag: '{server}', label: '伺服器名稱' },
  { tag: '{memberCount}', label: '成員人數' },
  { tag: '{date}', label: '今天日期' },
];

const FRAME_STYLES: Array<{ value: FrameStyle; label: string }> = [
  { value: 'none', label: '無外框' },
  { value: 'solid', label: '純色外框' },
  { value: 'gradient', label: '漸層外框' },
  { value: 'double', label: '雙層外框' },
  { value: 'neon', label: '霓虹發光' },
  { value: 'custom', label: '自訂 PNG 外框' },
];

export const CardEditor: React.FC<CardEditorProps> = ({
  type,
  config,
  channels,
  backgrounds,
  frames,
  onChange,
  onUploadAsset,
  onDeleteAsset,
}) => {
  const bgInputRef = useRef<HTMLInputElement>(null);
  const frameInputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState<AssetCategory | null>(null);

  const isWelcome = type === 'welcome';

  const update = (patch: Partial<CardConfig>) => onChange({ ...config, ...patch });
  const updateBg = (patch: Partial<CardConfig['background']>) =>
    onChange({ ...config, background: { ...config.background, ...patch } });
  const updateFrame = (patch: Partial<CardConfig['frame']>) =>
    onChange({ ...config, frame: { ...config.frame, ...patch } });
  const updateAvatar = (patch: Partial<CardConfig['avatar']>) =>
    onChange({ ...config, avatar: { ...config.avatar, ...patch } });
  const updateTextLine = (
    key: 'title' | 'subtitle' | 'footer',
    patch: Partial<TextLineConfig>,
  ) => onChange({ ...config, [key]: { ...config[key], ...patch } });

  const handleFileUpload = async (category: AssetCategory, file?: File) => {
    if (!file) return;
    setUploading(category);
    try {
      const uploaded = await onUploadAsset(category, file);
      if (uploaded) {
        if (category === 'backgrounds') {
          updateBg({
            type: 'image',
            imageFile: uploaded.filename,
            imagePosX: 50,
            imagePosY: 50,
            imageScale: 1,
          });
        } else {
          updateFrame({
            customFrameFile: uploaded.filename,
            style: config.frame.style === 'none' ? 'custom' : config.frame.style,
            overlayCustomFrame: config.frame.style !== 'custom' ? true : config.frame.overlayCustomFrame,
          });
        }
      }
    } finally {
      setUploading(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* 1. 啟用開關與發送頻道 */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
        <div className="mb-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <Hash className="h-5 w-5 text-indigo-400" />
            <div>
              <h2 className="text-base font-semibold text-white">
                {isWelcome ? '歡迎訊息頻道設定' : '離開訊息頻道設定'}
              </h2>
              <p className="text-xs text-slate-400">
                可為加入與離開分別指定不同的 Discord 文字頻道
              </p>
            </div>
          </div>

          <label className="inline-flex cursor-pointer items-center gap-2.5">
            <span className="text-sm font-medium text-slate-300">
              {config.enabled ? '已啟用' : '已停用'}
            </span>
            <input
              type="checkbox"
              checked={config.enabled}
              onChange={(e) => update({ enabled: e.target.checked })}
              className="h-5 w-5 rounded border-slate-600 bg-slate-800 accent-indigo-500"
            />
          </label>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-300">
              發送目標頻道
            </label>
            {channels.length > 0 ? (
              <select
                value={config.channelId}
                onChange={(e) => update({ channelId: e.target.value })}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-indigo-500 focus:outline-none"
              >
                <option value="">-- 請選擇文字頻道 --</option>
                {channels.map((ch) => (
                  <option key={ch.id} value={ch.id}>
                    #{ch.name} {ch.category ? `(${ch.category})` : ''}
                  </option>
                ))}
              </select>
            ) : (
              <input
                type="text"
                value={config.channelId}
                onChange={(e) => update({ channelId: e.target.value.replace(/\D/g, '') })}
                placeholder="輸入頻道 ID（連線 Bot 後可下拉選取）"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
              />
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">
                圖片寬度 ({config.width}px)
              </label>
              <input
                type="range"
                min={600}
                max={1600}
                step={16}
                value={config.width}
                onChange={(e) => update({ width: Number(e.target.value) })}
                className="w-full accent-indigo-500"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">
                圖片高度 ({config.height}px)
              </label>
              <input
                type="range"
                min={250}
                max={900}
                step={10}
                value={config.height}
                onChange={(e) => update({ height: Number(e.target.value) })}
                className="w-full accent-indigo-500"
              />
            </div>
          </div>
        </div>

        <div className="mt-4">
          <label className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-slate-300">
            <MessageSquare className="h-3.5 w-3.5 text-indigo-400" />
            Discord 附帶文字訊息（可留空只發圖片）
          </label>
          <textarea
            rows={2}
            value={config.messageText}
            onChange={(e) => update({ messageText: e.target.value })}
            placeholder="例如：歡迎 {mention} 加入 {server}！"
            className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
          />
          <div className="mt-2 flex flex-wrap gap-1.5">
            {PLACEHOLDERS.map((p) => (
              <button
                key={p.tag}
                type="button"
                onClick={() => update({ messageText: `${config.messageText}${p.tag}` })}
                className="rounded-lg border border-slate-700 bg-slate-800/80 px-2 py-1 text-xs text-slate-300 transition hover:border-indigo-500/60 hover:text-indigo-300"
                title={`插入 ${p.label}`}
              >
                <code>{p.tag}</code> <span className="text-slate-500">{p.label}</span>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* 2. 圖片外框設定 */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
        <div className="mb-4 flex items-center gap-2.5">
          <Frame className="h-5 w-5 text-cyan-400" />
          <div>
            <h2 className="text-base font-semibold text-white">圖片外框設定</h2>
            <p className="text-xs text-slate-400">
              可選擇內建純色／漸層／雙層／霓虹外框，或上傳透明 PNG 自訂外框圖層
            </p>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
          {FRAME_STYLES.map((item) => (
            <button
              key={item.value}
              type="button"
              onClick={() => updateFrame({ style: item.value })}
              className={`rounded-xl border px-2.5 py-2 text-xs font-medium transition ${
                config.frame.style === item.value
                  ? 'border-cyan-400 bg-cyan-500/15 text-cyan-200'
                  : 'border-slate-700 bg-slate-950/60 text-slate-400 hover:border-slate-600 hover:text-slate-200'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs text-slate-300">
              卡片圓角 ({config.frame.radius}px)
            </label>
            <input
              type="range"
              min={0}
              max={80}
              value={config.frame.radius}
              onChange={(e) => updateFrame({ radius: Number(e.target.value) })}
              className="w-full accent-cyan-400"
            />
          </div>

          {config.frame.style !== 'none' && config.frame.style !== 'custom' && (
            <>
              <div>
                <label className="mb-1 block text-xs text-slate-300">
                  外框粗細 ({config.frame.thickness}px)
                </label>
                <input
                  type="range"
                  min={1}
                  max={36}
                  value={config.frame.thickness}
                  onChange={(e) => updateFrame({ thickness: Number(e.target.value) })}
                  className="w-full accent-cyan-400"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs text-slate-300">
                  內縮邊距 ({config.frame.inset}px)
                </label>
                <input
                  type="range"
                  min={0}
                  max={48}
                  value={config.frame.inset}
                  onChange={(e) => updateFrame({ inset: Number(e.target.value) })}
                  className="w-full accent-cyan-400"
                />
              </div>

              <div className="flex items-center gap-3">
                <div className="flex-1">
                  <label className="mb-1 block text-xs text-slate-300">主外框色</label>
                  <input
                    type="color"
                    value={config.frame.color1}
                    onChange={(e) => updateFrame({ color1: e.target.value })}
                    className="h-9 w-full cursor-pointer rounded-lg border border-slate-700 bg-slate-950 p-1"
                  />
                </div>
                {config.frame.style !== 'solid' && (
                  <div className="flex-1">
                    <label className="mb-1 block text-xs text-slate-300">漸層／副色</label>
                    <input
                      type="color"
                      value={config.frame.color2}
                      onChange={(e) => updateFrame({ color2: e.target.value })}
                      className="h-9 w-full cursor-pointer rounded-lg border border-slate-700 bg-slate-950 p-1"
                    />
                  </div>
                )}
              </div>

              {config.frame.style === 'neon' && (
                <div>
                  <label className="mb-1 block text-xs text-slate-300">
                    霓虹發光強度 ({config.frame.glowBlur}px)
                  </label>
                  <input
                    type="range"
                    min={4}
                    max={50}
                    value={config.frame.glowBlur}
                    onChange={(e) => updateFrame({ glowBlur: Number(e.target.value) })}
                    className="w-full accent-cyan-400"
                  />
                </div>
              )}
            </>
          )}
        </div>

        {/* 自訂 PNG 外框上傳與選取 */}
        <div className="mt-4 rounded-xl border border-slate-800 bg-slate-950/60 p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <span className="text-xs font-medium text-slate-200">
                自訂透明 PNG 外框圖層
              </span>
              {config.frame.style !== 'custom' && (
                <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-slate-400">
                  <input
                    type="checkbox"
                    checked={config.frame.overlayCustomFrame}
                    onChange={(e) => updateFrame({ overlayCustomFrame: e.target.checked })}
                    className="accent-cyan-400"
                  />
                  同時疊加於目前外框上
                </label>
              )}
            </div>
            <div>
              <input
                ref={frameInputRef}
                type="file"
                accept="image/png,image/webp"
                className="hidden"
                onChange={(e) => {
                  void handleFileUpload('frames', e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                disabled={uploading === 'frames'}
                onClick={() => frameInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-medium text-cyan-300 transition hover:bg-slate-700"
              >
                <Upload className="h-3.5 w-3.5" />
                {uploading === 'frames' ? '上傳中...' : '上傳 PNG 外框'}
              </button>
            </div>
          </div>

          {frames.length > 0 ? (
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
              <button
                type="button"
                onClick={() => updateFrame({ customFrameFile: null })}
                className={`rounded-lg border px-2 py-2 text-xs ${
                  !config.frame.customFrameFile
                    ? 'border-cyan-400 bg-cyan-500/10 text-cyan-200'
                    : 'border-slate-700 text-slate-400'
                }`}
              >
                不使用圖層
              </button>
              {frames.map((item) => {
                const selected = config.frame.customFrameFile === item.filename;
                return (
                  <div
                    key={item.filename}
                    className={`group relative overflow-hidden rounded-lg border ${
                      selected ? 'border-cyan-400 ring-1 ring-cyan-400/50' : 'border-slate-700'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() =>
                        updateFrame({
                          customFrameFile: item.filename,
                          overlayCustomFrame:
                            config.frame.style !== 'custom' ? true : config.frame.overlayCustomFrame,
                        })
                      }
                      className="block w-full bg-slate-900 p-1"
                    >
                      <img
                        src={item.url}
                        alt={item.filename}
                        className="h-12 w-full object-contain"
                      />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (selected) updateFrame({ customFrameFile: null });
                        void onDeleteAsset('frames', item.filename);
                      }}
                      className="absolute right-1 top-1 rounded bg-slate-950/80 p-1 text-rose-400 opacity-0 transition group-hover:opacity-100"
                      title="刪除外框"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="mt-2 text-xs text-slate-500">
              尚未上傳自訂外框（建議使用與卡片同比例的透明背景 PNG）。
            </p>
          )}
        </div>
      </section>

      {/* 3. 背景設定 */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
        <div className="mb-4 flex items-center gap-2.5">
          <ImageIcon className="h-5 w-5 text-emerald-400" />
          <h2 className="text-base font-semibold text-white">背景樣式設定</h2>
        </div>

        <div className="grid grid-cols-3 gap-2">
          {([
            { value: 'solid', label: '純色背景' },
            { value: 'gradient', label: '漸層背景' },
            { value: 'image', label: '自訂背景圖片' },
          ] as Array<{ value: BackgroundType; label: string }>).map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => updateBg({ type: opt.value })}
              className={`rounded-xl border px-3 py-2 text-xs font-medium transition ${
                config.background.type === opt.value
                  ? 'border-emerald-400 bg-emerald-500/15 text-emerald-200'
                  : 'border-slate-700 bg-slate-950/60 text-slate-400 hover:border-slate-600'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          {config.background.type !== 'image' && (
            <div>
              <label className="mb-1 block text-xs text-slate-300">背景主色</label>
              <input
                type="color"
                value={config.background.color1}
                onChange={(e) => updateBg({ color1: e.target.value })}
                className="h-9 w-full cursor-pointer rounded-lg border border-slate-700 bg-slate-950 p-1"
              />
            </div>
          )}

          {config.background.type === 'gradient' && (
            <>
              <div>
                <label className="mb-1 block text-xs text-slate-300">漸層第二色</label>
                <input
                  type="color"
                  value={config.background.color2}
                  onChange={(e) => updateBg({ color2: e.target.value })}
                  className="h-9 w-full cursor-pointer rounded-lg border border-slate-700 bg-slate-950 p-1"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-300">
                  漸層角度 ({config.background.gradientAngle}°)
                </label>
                <input
                  type="range"
                  min={0}
                  max={360}
                  value={config.background.gradientAngle}
                  onChange={(e) => updateBg({ gradientAngle: Number(e.target.value) })}
                  className="w-full accent-emerald-400"
                />
              </div>
            </>
          )}

          <div>
            <label className="mb-1 block text-xs text-slate-300">
              暗色遮罩濃度 ({Math.round(config.background.overlayOpacity * 100)}%)
            </label>
            <input
              type="range"
              min={0}
              max={0.85}
              step={0.05}
              value={config.background.overlayOpacity}
              onChange={(e) => updateBg({ overlayOpacity: Number(e.target.value) })}
              className="w-full accent-emerald-400"
            />
          </div>
        </div>

        {config.background.type === 'image' && (
          <div className="mt-4 rounded-xl border border-slate-800 bg-slate-950/60 p-3.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-200">背景圖片素材庫</span>
              <div>
                <input
                  ref={bgInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    void handleFileUpload('backgrounds', e.target.files?.[0]);
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  disabled={uploading === 'backgrounds'}
                  onClick={() => bgInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-medium text-emerald-300 transition hover:bg-slate-700"
                >
                  <Upload className="h-3.5 w-3.5" />
                  {uploading === 'backgrounds' ? '上傳中...' : '上傳背景圖'}
                </button>
              </div>
            </div>

            {backgrounds.length > 0 ? (
              <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {backgrounds.map((item) => {
                  const selected = config.background.imageFile === item.filename;
                  return (
                    <div
                      key={item.filename}
                      className={`group relative overflow-hidden rounded-lg border ${
                        selected ? 'border-emerald-400 ring-1 ring-emerald-400/50' : 'border-slate-700'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() =>
                          updateBg({
                            imageFile: item.filename,
                            ...(selected ? {} : { imagePosX: 50, imagePosY: 50, imageScale: 1 }),
                          })
                        }
                        className="block w-full"
                      >
                        <img
                          src={item.url}
                          alt={item.filename}
                          className="h-16 w-full object-cover"
                        />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (selected) updateBg({ imageFile: null });
                          void onDeleteAsset('backgrounds', item.filename);
                        }}
                        className="absolute right-1 top-1 rounded bg-slate-950/80 p-1 text-rose-400 opacity-0 transition group-hover:opacity-100"
                        title="刪除背景"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="mt-2 text-xs text-slate-500">尚未上傳背景圖，請點擊上方按鈕上傳 PNG/JPG/WebP。</p>
            )}

            {(() => {
              const selectedBg = backgrounds.find(
                (item) => item.filename === config.background.imageFile,
              );
              if (!selectedBg) return null;
              return (
                <BackgroundCropper
                  imageUrl={selectedBg.url}
                  cardWidth={config.width}
                  cardHeight={config.height}
                  posX={config.background.imagePosX}
                  posY={config.background.imagePosY}
                  scale={config.background.imageScale}
                  onChange={(patch) => updateBg(patch)}
                />
              );
            })()}
          </div>
        )}
      </section>

      {/* 4. 使用者頭像設定 */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <UserCircle2 className="h-5 w-5 text-violet-400" />
            <h2 className="text-base font-semibold text-white">使用者頭像設定</h2>
          </div>
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-300">
            <input
              type="checkbox"
              checked={config.avatar.enabled}
              onChange={(e) => updateAvatar({ enabled: e.target.checked })}
              className="accent-violet-400"
            />
            顯示頭像
          </label>
        </div>

        {config.avatar.enabled && (
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs text-slate-300">排版位置</label>
                <div className="grid grid-cols-3 gap-1.5">
                  {([
                    { value: 'left', label: '左圖右文' },
                    { value: 'center', label: '上圖下文' },
                    { value: 'right', label: '右圖左文' },
                  ] as Array<{ value: AvatarLayout; label: string }>).map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => updateAvatar({ layout: opt.value })}
                      className={`rounded-lg border py-1.5 text-xs ${
                        config.avatar.layout === opt.value
                          ? 'border-violet-400 bg-violet-500/15 text-violet-200'
                          : 'border-slate-700 text-slate-400'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs text-slate-300">頭像形狀</label>
                <div className="grid grid-cols-2 gap-1.5">
                  {([
                    { value: 'circle', label: '圓形' },
                    { value: 'rounded', label: '圓角方形' },
                  ] as Array<{ value: AvatarShape; label: string }>).map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => updateAvatar({ shape: opt.value })}
                      className={`rounded-lg border py-1.5 text-xs ${
                        config.avatar.shape === opt.value
                          ? 'border-violet-400 bg-violet-500/15 text-violet-200'
                          : 'border-slate-700 text-slate-400'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs text-slate-300">
                  頭像大小 ({config.avatar.size}px)
                </label>
                <input
                  type="range"
                  min={100}
                  max={260}
                  step={5}
                  value={config.avatar.size}
                  onChange={(e) => updateAvatar({ size: Number(e.target.value) })}
                  className="w-full accent-violet-400"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs text-slate-300">
                  頭像邊框粗細 ({config.avatar.borderWidth}px)
                </label>
                <input
                  type="range"
                  min={0}
                  max={20}
                  value={config.avatar.borderWidth}
                  onChange={(e) => updateAvatar({ borderWidth: Number(e.target.value) })}
                  className="w-full accent-violet-400"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs text-slate-300">頭像邊框顏色</label>
                <input
                  type="color"
                  value={config.avatar.borderColor}
                  onChange={(e) => updateAvatar({ borderColor: e.target.value })}
                  className="h-9 w-full cursor-pointer rounded-lg border border-slate-700 bg-slate-950 p-1"
                />
              </div>

              <div className="flex items-end pb-1">
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-300">
                  <input
                    type="checkbox"
                    checked={config.avatar.shadow}
                    onChange={(e) => updateAvatar({ shadow: e.target.checked })}
                    className="accent-violet-400"
                  />
                  頭像立體陰影
                </label>
              </div>
            </div>

            {/* 頭像位置微調 */}
            <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3.5">
              <div className="mb-2.5 flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-violet-300">
                  <Move className="h-3.5 w-3.5" />
                  頭像位置微調
                </span>
                <button
                  type="button"
                  disabled={config.avatar.offsetX === 0 && config.avatar.offsetY === 0}
                  onClick={() => updateAvatar({ offsetX: 0, offsetY: 0 })}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] text-slate-300 transition hover:border-violet-400/60 hover:text-violet-200 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <RotateCcw className="h-3 w-3" />
                  重設位置
                </button>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 flex items-center justify-between text-xs text-slate-400">
                    <span>水平偏移 X</span>
                    <span className="font-mono text-[11px] text-slate-300">
                      {config.avatar.offsetX > 0 ? `+${config.avatar.offsetX}` : config.avatar.offsetX}px
                    </span>
                  </label>
                  <input
                    type="range"
                    min={-Math.min(600, Math.round(config.width / 2))}
                    max={Math.min(600, Math.round(config.width / 2))}
                    step={2}
                    value={config.avatar.offsetX}
                    onChange={(e) => updateAvatar({ offsetX: Number(e.target.value) })}
                    className="w-full accent-violet-400"
                  />
                </div>
                <div>
                  <label className="mb-1 flex items-center justify-between text-xs text-slate-400">
                    <span>垂直偏移 Y</span>
                    <span className="font-mono text-[11px] text-slate-300">
                      {config.avatar.offsetY > 0 ? `+${config.avatar.offsetY}` : config.avatar.offsetY}px
                    </span>
                  </label>
                  <input
                    type="range"
                    min={-Math.min(400, Math.round(config.height / 2))}
                    max={Math.min(400, Math.round(config.height / 2))}
                    step={2}
                    value={config.avatar.offsetY}
                    onChange={(e) => updateAvatar({ offsetY: Number(e.target.value) })}
                    className="w-full accent-violet-400"
                  />
                </div>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* 5. 圖片文字設定 */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Type className="h-5 w-5 text-amber-400" />
            <div>
              <h2 className="text-base font-semibold text-white">圖片歡迎／離開文字</h2>
              <p className="text-xs text-slate-400">
                支援變數：<code className="text-amber-300">{'{user}'}</code>、
                <code className="text-amber-300">{'{username}'}</code>、
                <code className="text-amber-300">{'{server}'}</code>、
                <code className="text-amber-300">{'{memberCount}'}</code>、
                <code className="text-amber-300">{'{date}'}</code>
              </p>
            </div>
          </div>
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-300">
            <input
              type="checkbox"
              checked={config.textShadow}
              onChange={(e) => update({ textShadow: e.target.checked })}
              className="accent-amber-400"
            />
            文字陰影
          </label>
        </div>

        {/* 文字整體位置微調 */}
        <div className="mb-4 rounded-xl border border-slate-800 bg-slate-950/60 p-3.5">
          <div className="mb-2.5 flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-300">
              <Move className="h-3.5 w-3.5" />
              文字區塊整體位置微調
            </span>
            <button
              type="button"
              disabled={config.textOffsetX === 0 && config.textOffsetY === 0}
              onClick={() => update({ textOffsetX: 0, textOffsetY: 0 })}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] text-slate-300 transition hover:border-amber-400/60 hover:text-amber-200 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <RotateCcw className="h-3 w-3" />
              重設整體位置
            </button>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 flex items-center justify-between text-xs text-slate-400">
                <span>整體水平偏移 X</span>
                <span className="font-mono text-[11px] text-slate-300">
                  {config.textOffsetX > 0 ? `+${config.textOffsetX}` : config.textOffsetX}px
                </span>
              </label>
              <input
                type="range"
                min={-Math.min(600, Math.round(config.width / 2))}
                max={Math.min(600, Math.round(config.width / 2))}
                step={2}
                value={config.textOffsetX}
                onChange={(e) => update({ textOffsetX: Number(e.target.value) })}
                className="w-full accent-amber-400"
              />
            </div>
            <div>
              <label className="mb-1 flex items-center justify-between text-xs text-slate-400">
                <span>整體垂直偏移 Y</span>
                <span className="font-mono text-[11px] text-slate-300">
                  {config.textOffsetY > 0 ? `+${config.textOffsetY}` : config.textOffsetY}px
                </span>
              </label>
              <input
                type="range"
                min={-Math.min(400, Math.round(config.height / 2))}
                max={Math.min(400, Math.round(config.height / 2))}
                step={2}
                value={config.textOffsetY}
                onChange={(e) => update({ textOffsetY: Number(e.target.value) })}
                className="w-full accent-amber-400"
              />
            </div>
          </div>
        </div>

        <div className="space-y-4">
          {([
            { key: 'title', label: '主標題文字' },
            { key: 'subtitle', label: '副標題文字（例如成員名稱）' },
            { key: 'footer', label: '底部說明文字' },
          ] as const).map(({ key, label }) => {
            const line = config[key];
            const hasLinePosChange =
              line.offsetX !== 0 || line.offsetY !== 0 || line.align !== 'auto';
            return (
              <div
                key={key}
                className="rounded-xl border border-slate-800 bg-slate-950/60 p-3.5"
              >
                <div className="mb-2 flex items-center justify-between">
                  <label className="text-xs font-medium text-slate-200">{label}</label>
                  <div className="flex items-center gap-3">
                    {hasLinePosChange && (
                      <button
                        type="button"
                        onClick={() =>
                          updateTextLine(key, { offsetX: 0, offsetY: 0, align: 'auto' })
                        }
                        className="inline-flex items-center gap-1 text-[11px] text-amber-300 hover:text-amber-200"
                        title="重設此行位置與對齊"
                      >
                        <RotateCcw className="h-3 w-3" />
                        重設位置
                      </button>
                    )}
                    <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-slate-400">
                      <input
                        type="checkbox"
                        checked={line.bold}
                        onChange={(e) => updateTextLine(key, { bold: e.target.checked })}
                        className="accent-amber-400"
                      />
                      粗體
                    </label>
                  </div>
                </div>

                <input
                  type="text"
                  value={line.text}
                  onChange={(e) => updateTextLine(key, { text: e.target.value })}
                  className="mb-3 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white focus:border-amber-400 focus:outline-none"
                />

                <div className="grid gap-3 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-xs text-slate-400">
                      字體大小 ({line.fontSize}px)
                    </label>
                    <input
                      type="range"
                      min={14}
                      max={96}
                      value={line.fontSize}
                      onChange={(e) =>
                        updateTextLine(key, { fontSize: Number(e.target.value) })
                      }
                      className="w-full accent-amber-400"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-slate-400">文字顏色</label>
                    <input
                      type="color"
                      value={line.color}
                      onChange={(e) => updateTextLine(key, { color: e.target.value })}
                      className="h-8 w-full cursor-pointer rounded-lg border border-slate-700 bg-slate-900 p-1"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-slate-400">對齊方式</label>
                    <div className="grid grid-cols-4 gap-1">
                      {([
                        { value: 'auto', label: '自動' },
                        { value: 'left', label: '靠左' },
                        { value: 'center', label: '置中' },
                        { value: 'right', label: '靠右' },
                      ] as Array<{ value: TextAlign; label: string }>).map((opt) => (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => updateTextLine(key, { align: opt.value })}
                          className={`rounded-md border py-1 text-[11px] transition ${
                            line.align === opt.value
                              ? 'border-amber-400 bg-amber-500/15 text-amber-200'
                              : 'border-slate-700 text-slate-400 hover:border-slate-600'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-3 border-t border-slate-800/80 pt-2.5">
                  <div>
                    <label className="mb-1 flex items-center justify-between text-[11px] text-slate-400">
                      <span>單行水平偏移 X</span>
                      <span className="font-mono text-slate-300">
                        {line.offsetX > 0 ? `+${line.offsetX}` : line.offsetX}px
                      </span>
                    </label>
                    <input
                      type="range"
                      min={-Math.min(600, Math.round(config.width / 2))}
                      max={Math.min(600, Math.round(config.width / 2))}
                      step={2}
                      value={line.offsetX}
                      onChange={(e) => updateTextLine(key, { offsetX: Number(e.target.value) })}
                      className="w-full accent-amber-400"
                    />
                  </div>
                  <div>
                    <label className="mb-1 flex items-center justify-between text-[11px] text-slate-400">
                      <span>單行垂直偏移 Y</span>
                      <span className="font-mono text-slate-300">
                        {line.offsetY > 0 ? `+${line.offsetY}` : line.offsetY}px
                      </span>
                    </label>
                    <input
                      type="range"
                      min={-Math.min(400, Math.round(config.height / 2))}
                      max={Math.min(400, Math.round(config.height / 2))}
                      step={2}
                      value={line.offsetY}
                      onChange={(e) => updateTextLine(key, { offsetY: Number(e.target.value) })}
                      className="w-full accent-amber-400"
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
