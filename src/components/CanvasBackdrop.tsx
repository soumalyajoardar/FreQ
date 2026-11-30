import React, { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { MediaTrack } from '../types';
import { useLowPowerMode } from '../services/powerMode';

// Shared toggle state across NowPlayingModal and LyricalStageView (off until user requests Canvas).
let sharedCanvasEnabled = false;
const canvasListeners = new Set<() => void>();
// Client cache keyed by track ID so Play screen and Dynamic Lyrics always share the exact same resolved video.
const clientCanvasCache = new Map<string, string>();
// Remember current playhead within the deterministic 10s loop so switching screens stays seamless.
const sharedClipPosByUrl = new Map<string, number>();

const CANVAS_TINT_KEY = 'freq_canvas_tint_v1';
let sharedCanvasTint = (() => {
  try {
    const raw = Number(localStorage.getItem(CANVAS_TINT_KEY));
    if (Number.isFinite(raw)) return Math.max(0, Math.min(85, Math.round(raw)));
  } catch {}
  return 30;
})();
const tintListeners = new Set<() => void>();

export function setCanvasTint(pct: number) {
  const clamped = Math.max(0, Math.min(85, Math.round(pct)));
  if (clamped === sharedCanvasTint) return;
  sharedCanvasTint = clamped;
  try {
    localStorage.setItem(CANVAS_TINT_KEY, String(clamped));
  } catch {}
  tintListeners.forEach(fn => fn());
}

export function useCanvasTint(): [number, (pct: number) => void] {
  const tint = useSyncExternalStore(
    fn => {
      tintListeners.add(fn);
      return () => { tintListeners.delete(fn); };
    },
    () => sharedCanvasTint,
    () => 30,
  );
  return [tint, setCanvasTint];
}

export function setCanvasEnabled(next: boolean) {
  if (next === sharedCanvasEnabled) return;
  sharedCanvasEnabled = next;
  canvasListeners.forEach(fn => fn());
}

export function useCanvasEnabled(): [boolean, () => void] {
  const enabled = useSyncExternalStore(
    fn => {
      canvasListeners.add(fn);
      return () => { canvasListeners.delete(fn); };
    },
    () => sharedCanvasEnabled,
    () => false,
  );
  return [enabled, () => setCanvasEnabled(!sharedCanvasEnabled)];
}

/** Fixed, deterministic 10s highlight clip from the middle of the track's video. */
function getMiddleClipWindow(durationSec: number): { start: number; end: number } {
  if (!Number.isFinite(durationSec) || durationSec <= 10.5) {
    return { start: 0, end: Number.isFinite(durationSec) && durationSec > 0 ? durationSec : 10 };
  }
  const start = Math.max(0, Math.min(durationSec - 10.5, durationSec * 0.42));
  return { start, end: start + 10 };
}

export function useTrackCanvas(active: boolean, track: MediaTrack | null | undefined) {
  const lowPower = useLowPowerMode();
  const [canvasOn, toggleCanvas] = useCanvasEnabled();
  const [canvasUrl, setCanvasUrl] = useState<string | null>(null);
  const [canvasLoading, setCanvasLoading] = useState(false);
  const [canvasFailed, setCanvasFailed] = useState(false);
  const [canvasReady, setCanvasReady] = useState(false);

  useEffect(() => {
    // Immediately stop and clear any active background video before extracting the next song.
    setCanvasUrl(null);
    setCanvasReady(false);
    setCanvasFailed(false);

    if (!active || !canvasOn || !track || lowPower) {
      setCanvasLoading(false);
      return;
    }

    let alive = true;
    const memHit = clientCanvasCache.get(track.id);
    if (memHit) {
      setCanvasLoading(false);
      const timer = window.setTimeout(() => {
        if (!alive) return;
        setCanvasUrl(memHit);
      }, 0);
      return () => {
        alive = false;
        window.clearTimeout(timer);
      };
    }

    setCanvasLoading(true);
    // Defer invocation by one tick so React unmounts and aborts the previous video
    // element cleanly before extraction begins for the incoming track.
    const startTimer = window.setTimeout(() => {
      if (!alive) return;
      window.electronAPI?.getCanvasVideo?.({
        videoId: track.id,
        title: track.title,
        artist: track.artist,
      }).then(res => {
        if (!alive) return;
        if (res?.videoUrl) {
          clientCanvasCache.set(track.id, res.videoUrl);
          if (clientCanvasCache.size > 30) {
            const oldest = clientCanvasCache.keys().next().value;
            if (oldest) clientCanvasCache.delete(oldest);
          }
          setCanvasUrl(res.videoUrl);
          setCanvasFailed(false);
        } else {
          setCanvasUrl(null);
          setCanvasFailed(true);
        }
        setCanvasLoading(false);
      }).catch(() => {
        if (!alive) return;
        setCanvasUrl(null);
        setCanvasFailed(true);
        setCanvasLoading(false);
      });
    }, 0);

    return () => {
      alive = false;
      window.clearTimeout(startTimer);
    };
  }, [active, canvasOn, track?.id, lowPower]);

  return {
    canvasOn,
    toggleCanvas,
    canvasUrl,
    canvasLoading,
    canvasFailed,
    canvasReady,
    setCanvasReady,
    setCanvasFailed,
    setCanvasUrl,
    lowPower,
  };
}

interface CanvasBackdropProps {
  url: string | null;
  active: boolean;
  isPlaying: boolean;
  lowPower: boolean;
  ready: boolean;
  filter?: string;
  zIndex?: number;
  onReady: () => void;
  onError: () => void;
}

export const CanvasBackdrop: React.FC<CanvasBackdropProps> = ({
  url,
  active,
  isPlaying,
  lowPower,
  ready,
  filter = 'brightness(0.62) saturate(1.18)',
  zIndex = 2,
  onReady,
  onError,
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const loopRef = useRef<{ start: number; end: number }>({ start: 0, end: 10 });

  // Stop decoder & abort active video buffer immediately on track switch or unmount.
  useEffect(() => {
    const vid = videoRef.current;
    return () => {
      if (vid && url && Number.isFinite(vid.currentTime)) {
        sharedClipPosByUrl.set(url, vid.currentTime);
      }
      if (vid) {
        try {
          vid.pause();
          vid.removeAttribute('src');
          vid.load();
        } catch {}
      }
    };
  }, [url, active]);

  // Pause HW video decoding when playback pauses, panel hides, or app is minimized.
  useEffect(() => {
    const vid = videoRef.current;
    if (!vid || !active || !url || lowPower) return;
    const sync = () => {
      if (isPlaying && !document.hidden) {
        vid.play().catch(() => {});
      } else {
        vid.pause();
      }
    };
    sync();
    document.addEventListener('visibilitychange', sync);
    return () => document.removeEventListener('visibilitychange', sync);
  }, [isPlaying, active, url, lowPower]);

  if (!active || !url || lowPower) return null;

  return (
    <video
      ref={videoRef}
      key={url}
      src={url}
      autoPlay
      loop
      muted
      playsInline
      onLoadedMetadata={e => {
        const vid = e.currentTarget;
        const win = getMiddleClipWindow(vid.duration);
        loopRef.current = win;
        const saved = sharedClipPosByUrl.get(url);
        const target = saved !== undefined && saved >= win.start && saved < win.end ? saved : win.start;
        if (Math.abs(vid.currentTime - target) > 0.25) {
          vid.currentTime = target;
        } else {
          onReady();
        }
      }}
      onSeeked={onReady}
      onTimeUpdate={e => {
        const vid = e.currentTarget;
        const { start, end } = loopRef.current;
        if (Number.isFinite(vid.duration) && vid.duration > 10.5 && (vid.currentTime >= end || vid.currentTime < start - 0.5)) {
          vid.currentTime = start;
          if (isPlaying && !document.hidden && vid.paused) {
            vid.play().catch(() => {});
          }
        }
        sharedClipPosByUrl.set(url, vid.currentTime);
      }}
      onError={() => {
        for (const [k, v] of clientCanvasCache.entries()) {
          if (v === url) clientCanvasCache.delete(k);
        }
        sharedClipPosByUrl.delete(url);
        onError();
      }}
      style={{
        position: 'absolute',
        inset: 0,
        width: '100%',
        height: '100%',
        objectFit: 'cover',
        filter,
        transform: 'scale(1.04)',
        opacity: ready ? 1 : 0,
        transition: 'opacity 0.45s ease',
        zIndex,
        pointerEvents: 'none',
      }}
    />
  );
};
