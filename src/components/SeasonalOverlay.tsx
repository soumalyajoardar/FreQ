import React, { useEffect, useRef, useState } from 'react';
import {
  CHERRY_BLOSSOM_DARK_THEME_ID,
  CHERRY_BLOSSOM_THEME_ID,
  CustomTheme,
  DOOMSDAY_THEME_ID,
  MODE_EVENT,
  SEASONAL_EVENT,
  THEME_EVENT,
  getActiveCustomTheme,
  getSeasonalEnabled,
  getThemeId,
  resolveColorMode,
} from '../services/theme';
import { useBatterySaver, useHyperMode, useLowPowerMode } from '../services/powerMode';
import {
  SEASON_GREET_EVENT,
  SEASON_PREVIEW_EVENT,
  SEASON_PREVIEW_KEY,
  SeasonEvent,
  getActiveSeason,
  getSeasonPreview,
} from '../services/seasons';
import { getSprite, clearSpriteCache } from '../services/seasonSprites';
import { EFFECTS, KindSpec, Layer, SeasonalEffectId } from './seasonEffects';
import { ChristmasDecor } from './ChristmasDecor';
import { SakuraDecor } from './SakuraDecor';

interface Particle {
  layer: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Base speed (px/s); velocity is re-derived from this on every respawn. */
  speed: number;
  size: number;
  alpha: number;
  phase: number;
  freq: number;
  rot: number;
  vrot: number;
  tilt: number;
  sprite: HTMLCanvasElement;
  life: number;
  lifeSpan: number;
  dir: number;
  baseY: number;
  amp: number;
}

const FRAME_MS = 33; // ~30 fps: slow ambient motion looks the same, at half the cost
const DOCK_ZONE = 110; // keep the player bar and lyrics area clean
const SIZE_STEPS = 4; // particles use a few discrete sizes so cached sprites stay sharp

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

function pickKind(kinds: KindSpec[]): KindSpec {
  let total = 0;
  for (const k of kinds) total += k.weight;
  let r = Math.random() * total;
  for (const k of kinds) {
    r -= k.weight;
    if (r <= 0) return k;
  }
  return kinds[0];
}

/** The season that is active today (or simulated in Dev Mode). Re-checked on preview changes, midnight, and focus. */
function useActiveSeason(): { season: SeasonEvent | null; preview: string | null } {
  const [season, setSeason] = useState<SeasonEvent | null>(() => getActiveSeason());
  const [preview, setPreview] = useState<string | null>(() => getSeasonPreview());
  useEffect(() => {
    let timer = 0;
    const refresh = () => {
      const next = getActiveSeason();
      const nextPreview = getSeasonPreview();
      setSeason(prev => (prev?.id === next?.id ? prev : next));
      setPreview(prev => (prev === nextPreview ? prev : nextPreview));
    };
    const onStorage = (e: StorageEvent) => {
      if (!e.key || e.key === SEASON_PREVIEW_KEY) refresh();
    };
    const schedule = () => {
      const now = new Date();
      const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 2);
      timer = window.setTimeout(() => {
        refresh();
        schedule();
      }, Math.max(1000, midnight.getTime() - now.getTime()));
    };
    schedule();
    window.addEventListener('focus', refresh);
    window.addEventListener(SEASON_PREVIEW_EVENT, refresh);
    window.addEventListener('storage', onStorage);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('focus', refresh);
      window.removeEventListener(SEASON_PREVIEW_EVENT, refresh);
      window.removeEventListener('storage', onStorage);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, []);
  return { season, preview };
}

const GREETED_KEY = 'freq_season_greeted';

/** True the first time an event is seen in a given year (so the greeting shows once, not on every launch). */
function shouldGreet(id: string): boolean {
  const key = `${id}:${new Date().getFullYear()}`;
  try {
    const seen: string[] = JSON.parse(localStorage.getItem(GREETED_KEY) || '[]');
    if (seen.includes(key)) return false;
    localStorage.setItem(GREETED_KEY, JSON.stringify([...seen, key].slice(-30)));
  } catch {}
  return true;
}

interface SeasonalOverlayProps {
  /** Called once per event per year with a short greeting (shown as a toast). */
  onGreet?: (message: string) => void;
}

function detectIsLightSurface(): boolean {
  try {
    const mode = document.documentElement.getAttribute('data-mode');
    if (mode === 'custom') {
      return document.documentElement.getAttribute('data-custom-appearance') === 'light';
    }
    if (mode === 'light') return true;
  } catch {}
  return resolveColorMode() === 'light';
}

export const SeasonalOverlay: React.FC<SeasonalOverlayProps> = React.memo(({ onGreet }) => {
  const { season, preview } = useActiveSeason();
  const [themeId, setThemeId] = useState<string>(() => getThemeId());
  const [customTheme, setCustomTheme] = useState<CustomTheme | null>(() => getActiveCustomTheme());
  const [enabled, setEnabled] = useState<boolean>(() => getSeasonalEnabled());
  const [isLight, setIsLight] = useState<boolean>(() => detectIsLightSurface());
  const [reducedMotion, setReducedMotion] = useState<boolean>(() => {
    try {
      return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    } catch {
      return false;
    }
  });
  const hyperMode = useHyperMode();
  const lowPower = useLowPowerMode();
  const batterySaver = useBatterySaver();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const greetRef = useRef(onGreet);
  greetRef.current = onGreet;

  useEffect(() => {
    const onToggle = () => setEnabled(getSeasonalEnabled());
    const onMode = () => setIsLight(detectIsLightSurface());
    const onTheme = () => {
      setThemeId(getThemeId());
      setCustomTheme(getActiveCustomTheme());
      setIsLight(detectIsLightSurface());
    };
    window.addEventListener(SEASONAL_EVENT, onToggle);
    window.addEventListener(MODE_EVENT, onMode);
    window.addEventListener(THEME_EVENT, onTheme);
    let mq: MediaQueryList | null = null;
    const onMotion = () => mq && setReducedMotion(mq.matches);
    try {
      mq = window.matchMedia('(prefers-reduced-motion: reduce)');
      mq.addEventListener('change', onMotion);
    } catch {}
    return () => {
      window.removeEventListener(SEASONAL_EVENT, onToggle);
      window.removeEventListener(MODE_EVENT, onMode);
      window.removeEventListener(THEME_EVENT, onTheme);
      try {
        mq?.removeEventListener('change', onMotion);
      } catch {}
    };
  }, []);

  const previewActive = !!preview && preview !== 'off';
  const customEffects =
    customTheme?.effects ??
    (themeId === CHERRY_BLOSSOM_THEME_ID || themeId === CHERRY_BLOSSOM_DARK_THEME_ID
      ? { preset: 'sakura' as const }
      : themeId === DOOMSDAY_THEME_ID
        ? { preset: 'stars' as const }
        : undefined);
  const customDecor =
    customTheme?.decor ??
    (themeId === CHERRY_BLOSSOM_THEME_ID || themeId === CHERRY_BLOSSOM_DARK_THEME_ID
      ? { type: 'sakura' as const }
      : undefined);
  const hasCustomEffect = !!customEffects?.preset && customEffects.preset !== 'none';
  const hasCustomDecor = !!customDecor?.type && customDecor.type !== 'none';
  const themeOverlayActive = (hasCustomEffect || hasCustomDecor) && preview !== 'off' && !previewActive;

  const activeOverlay = themeOverlayActive
    ? {
        id: customTheme?.slug || 'custom',
        name: customTheme?.name || 'Custom Theme',
        effect: hasCustomEffect ? (customEffects!.preset as SeasonalEffectId) : undefined,
        decor: hasCustomDecor ? customDecor : undefined,
        customColors: customEffects?.colors,
        density: customEffects?.density ?? 1,
        speed: customEffects?.speed ?? 1,
      }
    : season
      ? {
          id: season.id,
          name: season.name,
          effect: season.effect as SeasonalEffectId,
          decor: season.decor,
          customColors: undefined,
          density: 1,
          speed: 1,
        }
      : null;

  const showing = !!activeOverlay && (enabled || themeOverlayActive || previewActive) && !hyperMode && !lowPower;
  const particlesOn = showing && !!activeOverlay?.effect && !reducedMotion && !batterySaver;
  const effect = activeOverlay?.effect;
  const customColorsKey = activeOverlay?.customColors?.join('|') ?? '';
  const densityMul = activeOverlay?.density ?? 1;
  const speedMul = activeOverlay?.speed ?? 1;

  // One friendly toast per holiday per year (skipped for custom theme overlays & dev previews).
  useEffect(() => {
    if (!season || !enabled || preview || themeOverlayActive) return;
    if (!shouldGreet(season.id)) return;
    const t = window.setTimeout(() => greetRef.current?.(season.greeting), 1500);
    return () => window.clearTimeout(t);
  }, [season?.id, enabled, preview, themeOverlayActive]);

  // Allow Developer mode to explicitly test a greeting toast on demand.
  useEffect(() => {
    const onPreviewGreet = (e: Event) => {
      const message = (e as CustomEvent<string>).detail;
      if (typeof message === 'string' && message) greetRef.current?.(message);
    };
    window.addEventListener(SEASON_GREET_EVENT, onPreviewGreet);
    return () => window.removeEventListener(SEASON_GREET_EVENT, onPreviewGreet);
  }, []);

  // ---- Particle engine ------------------------------------------------------
  useEffect(() => {
    if (!particlesOn || !effect) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    const def = EFFECTS[effect];
    const palettes = activeOverlay?.customColors?.length
      ? [activeOverlay.customColors]
      : def.colors(isLight);
    let W = window.innerWidth;
    let H = window.innerHeight;
    let dpr = 1;
    let parts: Particle[] = [];
    let raf = 0;
    let running = false;
    let lastDraw = 0;
    let elapsed = 0;
    let resizeTimer = 0;
    let timer = 0;
    // Big soft blobs (Holi clouds, Diwali glows) look identical at lower resolution.
    const renderScale = def.renderScale ?? 1;

    const spawn = (li: number, initial: boolean): Particle => {
      const layer = def.layers[li];
      const spec = pickKind(layer.kinds);
      const step = Math.floor(Math.random() * SIZE_STEPS);
      const t = step / (SIZE_STEPS - 1);
      const size = lerp(spec.size[0], spec.size[1], t);
      const palette = palettes[li] || palettes[0];
      const color = spec.multicolor ? palette[Math.floor(Math.random() * palette.length)] : palette[0];
      const sprite = getSprite(spec.kind, color, size, dpr);
      // Bigger particles read as nearer: faster and more opaque.
      const depth = t;
      const speed = lerp(layer.speed[0], layer.speed[1], 0.15 + 0.85 * depth) * rand(0.9, 1.1) * speedMul;
      const spinning = (spec.spin ?? 0) >= 0.9;
      const p: Particle = {
        layer: li,
        x: rand(0, W),
        y: 0,
        vx: (Math.random() - 0.5) * 14,
        vy: speed,
        speed,
        size,
        alpha: lerp(layer.alpha[0], layer.alpha[1], 0.3 + 0.7 * depth) * rand(0.85, 1),
        phase: rand(0, Math.PI * 2),
        freq: rand(0.7, 1.6),
        rot: spinning ? rand(0, Math.PI * 2) : 0,
        vrot: spinning ? (Math.random() < 0.5 ? -1 : 1) * rand(0.3, 1) * (spec.spin as number) : 0,
        tilt: !spinning && spec.spin ? spec.spin : 0,
        sprite,
        life: 0,
        lifeSpan: layer.life ? rand(layer.life[0], layer.life[1]) : 1,
        dir: 1,
        baseY: 0,
        amp: 0,
      };
      place(p, layer, initial);
      return p;
    };

    // Sets a particle's start position / velocity for its layer's motion.
    const place = (p: Particle, layer: Layer, initial: boolean) => {
      switch (layer.motion) {
        case 'fall':
          p.x = rand(0, W);
          p.y = initial ? rand(0, H) : -p.size - rand(0, 30);
          p.vy = p.speed;
          break;
        case 'rise':
          p.x = rand(0, W);
          p.y = initial ? rand(0, H) : H + p.size + rand(0, 30);
          p.vy = -p.speed;
          break;
        case 'float': {
          p.x = rand(0, W);
          p.y = rand(0, H);
          const a = rand(0, Math.PI * 2);
          const sp = p.speed;
          p.vx = Math.cos(a) * sp;
          p.vy = Math.sin(a) * sp;
          p.life = initial ? Math.random() : 0;
          p.lifeSpan = layer.life ? rand(layer.life[0], layer.life[1]) : 6;
          break;
        }
        case 'fly':
          p.dir = Math.random() < 0.5 ? -1 : 1;
          p.x = initial ? rand(0, W) : p.dir > 0 ? -p.size : W + p.size;
          p.baseY = rand(H * 0.08, H * 0.7);
          p.amp = rand(10, 40);
          p.vx = p.speed * p.dir;
          break;
      }
    };

    const targetCount = (layer: Layer) => {
      const scaledMin = Math.max(2, Math.round(layer.min * densityMul));
      const scaledMax = Math.max(scaledMin, Math.round(layer.max * densityMul));
      return Math.min(scaledMax, Math.max(scaledMin, Math.floor(((W * H) / layer.divisor) * densityMul)));
    };

    const fill = () => {
      def.layers.forEach((layer, li) => {
        const target = targetCount(layer);
        const mine = parts.filter(p => p.layer === li);
        if (mine.length < target) {
          for (let i = mine.length; i < target; i += 1) parts.push(spawn(li, true));
        } else if (mine.length > target) {
          let drop = mine.length - target;
          parts = parts.filter(p => (p.layer === li && drop > 0 ? (drop--, false) : true));
        }
      });
    };

    const resize = () => {
      W = window.innerWidth;
      H = window.innerHeight;
      const nextDpr = Math.min(window.devicePixelRatio || 1, 1.25) * renderScale;
      const dprChanged = nextDpr !== dpr;
      dpr = nextDpr;
      canvas.width = Math.floor(W * dpr);
      canvas.height = Math.floor(H * dpr);
      canvas.style.width = `${W}px`;
      canvas.style.height = `${H}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (dprChanged) {
        clearSpriteCache();
        parts = [];
      }
      fill();
    };
    const onResize = () => {
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(resize, 120);
    };

    const frame = (now: number) => {
      raf = 0;
      if (!running) return;
      const dt = Math.min(0.1, (now - lastDraw) / 1000);
      lastDraw = now;
      elapsed += dt;
      ctx.clearRect(0, 0, W, H);

      for (let i = 0; i < parts.length; i += 1) {
        const p = parts[i];
        const layer = def.layers[p.layer];
        let a = p.alpha;

        switch (layer.motion) {
          case 'fall':
          case 'rise': {
            p.y += p.vy * dt;
            p.x += (p.vx + Math.sin(elapsed * p.freq + p.phase) * layer.sway) * dt;
            if (layer.motion === 'fall' ? p.y > H + p.size : p.y < -p.size) {
              place(p, layer, false);
              continue;
            }
            if (p.x < -p.size) p.x = W + p.size;
            else if (p.x > W + p.size) p.x = -p.size;
            if (layer.motion === 'rise') a *= Math.min(1, Math.max(0, p.y / (H * 0.18)));
            if (layer.twinkle) a *= 0.55 + 0.45 * Math.sin(elapsed * p.freq * 2.2 + p.phase);
            break;
          }
          case 'float': {
            p.life += dt / p.lifeSpan;
            if (p.life >= 1) {
              place(p, layer, false);
              continue;
            }
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            a *= Math.sin(Math.PI * p.life);
            break;
          }
          case 'fly': {
            p.x += p.vx * dt;
            p.y = p.baseY + Math.sin(elapsed * p.freq + p.phase) * p.amp;
            if (p.dir > 0 ? p.x > W + p.size : p.x < -p.size) {
              place(p, layer, false);
              continue;
            }
            break;
          }
        }

        // Keep the player bar / lyrics zone clean.
        if (p.y > H - DOCK_ZONE) a *= Math.max(0.18, (H - p.y) / DOCK_ZONE);
        if (a < 0.02) continue;

        const s = p.size;
        ctx.globalAlpha = a > 1 ? 1 : a;
        if (p.vrot) p.rot += p.vrot * dt;
        const rot = p.vrot ? p.rot : p.tilt ? Math.sin(elapsed * p.freq + p.phase) * p.tilt : 0;
        const flip = p.dir < 0 ? -1 : 1;
        if (rot === 0 && !layer.flutter && flip === 1) {
          ctx.drawImage(p.sprite, p.x - s / 2, p.y - s / 2, s, s);
        } else {
          const c = Math.cos(rot);
          const sn = Math.sin(rot);
          let sy = 1;
          if (layer.flutter) {
            const f = Math.abs(Math.cos(elapsed * p.freq * (layer.motion === 'fly' ? 5 : 3) + p.phase));
            sy = layer.motion === 'fly' ? 0.55 + 0.45 * f : 0.25 + 0.75 * f;
          }
          ctx.setTransform(dpr * c * flip, dpr * sn * flip, -dpr * sn * sy, dpr * c * sy, dpr * p.x, dpr * p.y);
          ctx.drawImage(p.sprite, -s / 2, -s / 2, s, s);
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        }
      }
      ctx.globalAlpha = 1;
      // Wake the main thread ~30 times a second, not 60. The timer lands us just before
      // every second vsync, so the cadence stays even.
      timer = window.setTimeout(() => {
        raf = requestAnimationFrame(frame);
      }, FRAME_MS - 9);
    };

    const start = () => {
      if (running || document.hidden) return;
      running = true;
      lastDraw = performance.now();
      raf = requestAnimationFrame(frame);
    };
    const stop = () => {
      running = false;
      if (raf) cancelAnimationFrame(raf);
      window.clearTimeout(timer);
      raf = 0;
    };
    // When the window is hidden the loop stops completely (no idle wake-ups).
    const onVisibility = () => (document.hidden ? stop() : start());

    resize();
    window.addEventListener('resize', onResize);
    document.addEventListener('visibilitychange', onVisibility);
    start();

    return () => {
      stop();
      window.clearTimeout(resizeTimer);
      window.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', onVisibility);
      clearSpriteCache();
    };
  }, [particlesOn, effect, isLight, customColorsKey, densityMul, speedMul]);

  if (!showing || !activeOverlay) return null;

  return (
    <>
      {(activeOverlay.decor === 'christmas' || (typeof activeOverlay.decor === 'object' && activeOverlay.decor)) && (
        <div className="fq-season-props" data-season={activeOverlay.id} aria-hidden="true">
          <style>{`
            .fq-season-props { position: fixed; inset: 0; pointer-events: none; z-index: 0; overflow: hidden; opacity: 0.12; }
          `}</style>
          {activeOverlay.decor === 'christmas' && <ChristmasDecor isLight={isLight} />}
          {typeof activeOverlay.decor === 'object' && activeOverlay.decor && (
            <SakuraDecor isLight={isLight} decor={activeOverlay.decor} />
          )}
        </div>
      )}
      {particlesOn && (
        <div className="fq-season-layer" data-season={activeOverlay.id} aria-hidden="true">
          <style>{`
            .fq-season-layer { position: fixed; inset: 0; pointer-events: none; z-index: 42; overflow: hidden; }
          `}</style>
          <canvas ref={canvasRef} style={{ display: 'block', width: '100%', height: '100%' }} />
        </div>
      )}
    </>
  );
});
