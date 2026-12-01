import React, { useMemo, useRef, useState } from 'react';
import { Move, RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';

interface BackgroundCropperProps {
  imageUrl: string;
  cardWidth: number;
  cardHeight: number;
  posX: number;
  posY: number;
  scale: number;
  onChange: (patch: { imagePosX?: number; imagePosY?: number; imageScale?: number }) => void;
}

const clamp = (val: number, min: number, max: number) => Math.min(max, Math.max(min, val));

export const BackgroundCropper: React.FC<BackgroundCropperProps> = ({
  imageUrl,
  cardWidth,
  cardHeight,
  posX,
  posY,
  scale,
  onChange,
}) => {
  const boxRef = useRef<HTMLDivElement>(null);
  const [naturalSize, setNaturalSize] = useState<{ w: number; h: number } | null>(null);
  const [dragging, setDragging] = useState(false);
  const dragStateRef = useRef<{
    startX: number;
    startY: number;
    startPosX: number;
    startPosY: number;
  } | null>(null);

  const metrics = useMemo(() => {
    const targetRatio = cardWidth / cardHeight;
    const imgRatio = naturalSize ? naturalSize.w / naturalSize.h : targetRatio;
    const clampedScale = Math.max(1, scale);
    const baseWPct = imgRatio > targetRatio ? (imgRatio / targetRatio) * 100 : 100;
    const baseHPct = imgRatio > targetRatio ? 100 : (targetRatio / imgRatio) * 100;
    const drawWPct = baseWPct * clampedScale;
    const drawHPct = baseHPct * clampedScale;
    const maxOffsetXPct = Math.max(0, drawWPct - 100);
    const maxOffsetYPct = Math.max(0, drawHPct - 100);
    const leftPct = -(maxOffsetXPct * (clamp(posX, 0, 100) / 100));
    const topPct = -(maxOffsetYPct * (clamp(posY, 0, 100) / 100));
    return { drawWPct, drawHPct, maxOffsetXPct, maxOffsetYPct, leftPct, topPct };
  }, [cardWidth, cardHeight, naturalSize, posX, posY, scale]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    dragStateRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      startPosX: posX,
      startPosY: posY,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStateRef.current || !boxRef.current) return;
    const rect = boxRef.current.getBoundingClientRect();
    const dx = e.clientX - dragStateRef.current.startX;
    const dy = e.clientY - dragStateRef.current.startY;

    const maxOffsetXPx = rect.width * (metrics.maxOffsetXPct / 100);
    const maxOffsetYPx = rect.height * (metrics.maxOffsetYPct / 100);

    const nextPosX =
      maxOffsetXPx > 0.5
        ? clamp(
            Math.round(dragStateRef.current.startPosX - (dx / maxOffsetXPx) * 100),
            0,
            100,
          )
        : dragStateRef.current.startPosX;
    const nextPosY =
      maxOffsetYPx > 0.5
        ? clamp(
            Math.round(dragStateRef.current.startPosY - (dy / maxOffsetYPx) * 100),
            0,
            100,
          )
        : dragStateRef.current.startPosY;

    if (nextPosX !== posX || nextPosY !== posY) {
      onChange({ imagePosX: nextPosX, imagePosY: nextPosY });
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setDragging(false);
    dragStateRef.current = null;
  };

  const isDefault = posX === 50 && posY === 50 && Math.abs(scale - 1) < 0.001;
  const canPanX = metrics.maxOffsetXPct > 0.5;
  const canPanY = metrics.maxOffsetYPct > 0.5;

  return (
    <div className="mt-4 rounded-xl border border-slate-800 bg-slate-900/70 p-3.5">
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-medium text-emerald-300">
          <Move className="h-3.5 w-3.5" />
          <span>背景位置與裁切調整（可直接拖曳預覽圖）</span>
        </div>
        <button
          type="button"
          disabled={isDefault}
          onClick={() => onChange({ imagePosX: 50, imagePosY: 50, imageScale: 1 })}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-[11px] text-slate-300 transition hover:border-emerald-500/60 hover:text-emerald-200 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <RotateCcw className="h-3 w-3" />
          重設裁切
        </button>
      </div>

      {/* 互動裁切框（比例與實際卡片一致） */}
      <div
        ref={boxRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        style={{ aspectRatio: `${cardWidth} / ${cardHeight}` }}
        className={`relative mx-auto w-full max-w-[440px] select-none overflow-hidden rounded-lg border border-emerald-500/40 bg-slate-950 touch-none ${
          dragging ? 'cursor-grabbing ring-2 ring-emerald-400/50' : 'cursor-grab'
        }`}
      >
        <img
          src={imageUrl}
          alt="背景裁切預覽"
          draggable={false}
          onLoad={(e) => {
            const img = e.currentTarget;
            if (img.naturalWidth > 0 && img.naturalHeight > 0) {
              setNaturalSize({ w: img.naturalWidth, h: img.naturalHeight });
            }
          }}
          style={{
            position: 'absolute',
            width: `${metrics.drawWPct}%`,
            height: `${metrics.drawHPct}%`,
            left: `${metrics.leftPct}%`,
            top: `${metrics.topPct}%`,
            maxWidth: 'none',
          }}
          className="pointer-events-none select-none"
        />

        {/* 三分線輔助格線 */}
        <div className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3 opacity-35">
          <div className="border-b border-r border-white/40" />
          <div className="border-b border-r border-white/40" />
          <div className="border-b border-white/40" />
          <div className="border-b border-r border-white/40" />
          <div className="border-b border-r border-white/40" />
          <div className="border-b border-white/40" />
          <div className="border-r border-white/40" />
          <div className="border-r border-white/40" />
          <div />
        </div>
      </div>

      {!canPanX && !canPanY && (
        <p className="mt-2 text-center text-[11px] text-slate-400">
          提示：提高下方「縮放裁切」倍率後，即可在水平與垂直方向自由移動裁切範圍。
        </p>
      )}

      {/* 精細滑桿控制 */}
      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        <div>
          <label className="mb-1 flex items-center justify-between text-xs text-slate-300">
            <span>縮放裁切</span>
            <span className="font-mono text-[11px] text-emerald-300">
              {Math.round(scale * 100)}%
            </span>
          </label>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() =>
                onChange({ imageScale: Number(clamp(scale - 0.1, 1, 3).toFixed(2)) })
              }
              className="rounded border border-slate-700 bg-slate-950 p-1 text-slate-300 hover:border-slate-500"
              title="縮小"
            >
              <ZoomOut className="h-3 w-3" />
            </button>
            <input
              type="range"
              min={1}
              max={3}
              step={0.05}
              value={scale}
              onChange={(e) => onChange({ imageScale: Number(e.target.value) })}
              className="w-full accent-emerald-400"
            />
            <button
              type="button"
              onClick={() =>
                onChange({ imageScale: Number(clamp(scale + 0.1, 1, 3).toFixed(2)) })
              }
              className="rounded border border-slate-700 bg-slate-950 p-1 text-slate-300 hover:border-slate-500"
              title="放大"
            >
              <ZoomIn className="h-3 w-3" />
            </button>
          </div>
        </div>

        <div>
          <label className="mb-1 flex items-center justify-between text-xs text-slate-300">
            <span>水平位置 X</span>
            <span className="font-mono text-[11px] text-slate-400">{Math.round(posX)}%</span>
          </label>
          <input
            type="range"
            min={0}
            max={100}
            step={1}
            value={posX}
            disabled={!canPanX}
            onChange={(e) => onChange({ imagePosX: Number(e.target.value) })}
            className="w-full accent-emerald-400 disabled:opacity-40"
          />
        </div>

        <div>
          <label className="mb-1 flex items-center justify-between text-xs text-slate-300">
            <span>垂直位置 Y</span>
            <span className="font-mono text-[11px] text-slate-400">{Math.round(posY)}%</span>
          </label>
          <input
            type="range"
            min={0}
            max={100}
            step={1}
            value={posY}
            disabled={!canPanY}
            onChange={(e) => onChange({ imagePosY: Number(e.target.value) })}
            className="w-full accent-emerald-400 disabled:opacity-40"
          />
        </div>
      </div>
    </div>
  );
};
