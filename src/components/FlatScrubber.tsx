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
  onSeek,
  onScrub,
  onScrubStart,
  onScrubEnd,
}) => {
  const [isHovered, setIsHovered] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const safeMax = max > min ? max : min + 1;
  const clamped = Math.min(Math.max(value, min), safeMax);
  const pct = safeMax > min ? ((clamped - min) / (safeMax - min)) * 100 : 0;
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

  return (
    <div
      ref={barRef}
      className={`fq-scrubber${showThumb ? ' is-active' : ''}`}
      onClick={e => !disabled && seekFromPointer(e.clientX)}
      onMouseEnter={() => !disabled && setIsHovered(true)}
      onMouseLeave={() => !disabled && setIsHovered(false)}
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
