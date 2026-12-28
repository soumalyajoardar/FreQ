import React, { useRef, useState } from 'react';

interface FlatScrubberProps {
  value: number;
  max: number;
  min?: number;
  step?: number;
  height?: number;
  fillColor?: string;
  ariaLabel?: string;
  disabled?: boolean;
  loopRange?: { start: number; end: number } | null;
  loopPendingStart?: number | null;
  formatTooltip?: (v: number) => string;
  onSeek: (v: number) => void;
  onScrub?: (v: number) => void;
  onScrubStart?: () => void;
  onScrubEnd?: (v: number) => void;
}

export const FlatScrubber: React.FC<FlatScrubberProps> = ({
  value,
  max,
  min = 0,
  step = 0.5,
  height = 4,
  fillColor = 'var(--accent-cyan, #a855f7)',
  ariaLabel = 'Seek',
  disabled = false,
  loopRange = null,
  loopPendingStart = null,
  formatTooltip,
  onSeek,
  onScrub,
  onScrubStart,
  onScrubEnd,
}) => {
  const [isHovered, setIsHovered] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [hoverPct, setHoverPct] = useState<number | null>(null);
  const safeMax = max > min ? max : min + 1;
  const clamped = Math.min(Math.max(value, min), safeMax);
  const pct = safeMax > min ? ((clamped - min) / (safeMax - min)) * 100 : 0;
  const toPct = (v: number) =>
    safeMax > min ? Math.min(100, Math.max(0, ((Math.min(Math.max(v, min), safeMax) - min) / (safeMax - min)) * 100)) : 0;
  const loopStartPct = loopRange ? toPct(loopRange.start) : null;
  const loopEndPct = loopRange ? toPct(loopRange.end) : null;
  const pendingPct = loopPendingStart !== null && loopPendingStart !== undefined ? toPct(loopPendingStart) : null;
  const barRef = useRef<HTMLDivElement>(null);

  const seekFromPointer = (clientX: number) => {
    if (disabled) return;
    const el = barRef.current;
    if (!el || safeMax <= min) return;
    const rect = el.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    const raw = min + ratio * (safeMax - min);
    const v = Math.min(safeMax, Math.max(min, Math.round(raw / step) * step));
    if (onScrubEnd) {
      onScrub?.(v);
      onScrubEnd(v);
    } else {
      onSeek(v);
    }
  };

  const showThumb = !disabled && (isHovered || isDragging);
  const baseHeight = Math.max(height, 5);
  const activeHeight = showThumb ? baseHeight + 2 : baseHeight;
  const customFill = fillColor && fillColor !== 'var(--accent-cyan, #a855f7)';

  const hoverValue = hoverPct !== null ? min + (hoverPct / 100) * (safeMax - min) : null;

  return (
    <div
      ref={barRef}
      className={`fq-scrubber${showThumb ? ' is-active' : ''}`}
      onClick={e => !disabled && seekFromPointer(e.clientX)}
      onMouseEnter={() => !disabled && setIsHovered(true)}
      onMouseMove={e => {
        if (disabled || !formatTooltip || !barRef.current) return;
        const rect = barRef.current.getBoundingClientRect();
        if (rect.width <= 0) return;
        setHoverPct(Math.min(100, Math.max(0, ((e.clientX - rect.left) / rect.width) * 100)));
      }}
      onMouseLeave={() => {
        if (!disabled) setIsHovered(false);
        setHoverPct(null);
      }}
      style={{
        position: 'relative',
        flex: 1,
        height: Math.max(baseHeight, 20),
        display: 'flex',
        alignItems: 'center',
        cursor: disabled ? 'default' : 'pointer',
        opacity: disabled ? 0.8 : 1,
      }}
    >
      {/* Glassified Background Track */}
      <div
        className="fq-scrubber-track"
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          height: activeHeight,
          borderRadius: 999,
        }}
      />
      {/* AB loop section highlight */}
      {loopRange && loopStartPct !== null && loopEndPct !== null && loopEndPct > loopStartPct && (
        <div
          style={{
            position: 'absolute',
            left: `${loopStartPct}%`,
            width: `${loopEndPct - loopStartPct}%`,
            height: activeHeight + 2,
            borderRadius: 999,
            background: 'var(--accent-cyan, #a855f7)',
            opacity: 0.38,
            pointerEvents: 'none',
          }}
        />
      )}
      {/* Liquid Glass Filled Track */}
      <div
        className="fq-scrubber-fill"
        style={{
          position: 'absolute',
          left: 0,
          height: activeHeight,
          width: `${pct}%`,
          borderRadius: 999,
          ...(customFill ? { background: fillColor } : {}),
        }}
      />
      {/* AB loop markers */}
      {loopStartPct !== null && (
        <div style={{ position: 'absolute', top: '50%', transform: 'translateY(-50%)', left: `calc(${loopStartPct}% - 1px)`, width: 2, height: 12, borderRadius: 2, background: '#ffffff', boxShadow: '0 0 6px rgba(0,0,0,0.55)', pointerEvents: 'none' }} />
      )}
      {loopEndPct !== null && (
        <div style={{ position: 'absolute', top: '50%', transform: 'translateY(-50%)', left: `calc(${loopEndPct}% - 1px)`, width: 2, height: 12, borderRadius: 2, background: '#ffffff', boxShadow: '0 0 6px rgba(0,0,0,0.55)', pointerEvents: 'none' }} />
      )}
      {pendingPct !== null && !loopRange && (
        <div style={{ position: 'absolute', top: '50%', transform: 'translateY(-50%)', left: `calc(${pendingPct}% - 1px)`, width: 2, height: 12, borderRadius: 2, background: '#f59e0b', boxShadow: '0 0 6px rgba(245,158,11,0.8)', pointerEvents: 'none' }} />
      )}
      {/* Live hover timestamp tooltip */}
      {formatTooltip && showThumb && hoverPct !== null && hoverValue !== null && (
        <span
          className="fq-scrub-tooltip"
          style={{ left: `clamp(22px, ${hoverPct}%, calc(100% - 22px))` }}
          aria-hidden="true"
        >
          {formatTooltip(hoverValue)}
        </span>
      )}
      {/* Specular Glass Thumb handle */}
      <div
        className="fq-scrubber-thumb"
        style={{
          position: 'absolute',
          left: `clamp(0px, calc(${pct}% - 7px), calc(100% - 14px))`,
          width: 14,
          height: 14,
          borderRadius: '50%',
          transform: showThumb ? 'scale(1)' : 'scale(0)',
          opacity: showThumb ? 1 : 0,
          pointerEvents: 'none',
        }}
      />
      <input
        type="range"
        aria-label={ariaLabel}
        min={min}
        max={safeMax}
        step={step}
        value={clamped}
        onChange={e => (onScrub ?? onSeek)(parseFloat(e.target.value))}
        onMouseDown={() => {
          setIsDragging(true);
          onScrubStart?.();
        }}
        onMouseUp={e => {
          setIsDragging(false);
          onScrubEnd?.(parseFloat((e.target as HTMLInputElement).value));
        }}
        onTouchEnd={e => {
          setIsDragging(false);
          onScrubEnd?.(parseFloat((e.target as HTMLInputElement).value));
        }}
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', opacity: 0, cursor: 'pointer', margin: 0 }}
      />
    </div>
  );
};
