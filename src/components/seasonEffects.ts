// What each seasonal effect looks like: its particle layers and colours.
// Kept separate from the renderer so the art can be tuned without touching the engine.
import type { EffectId } from '../services/seasons';
import type { SpriteKind } from '../services/seasonSprites';

export type SeasonalEffectId = EffectId | 'sakura' | 'doomsday' | 'flowers';

export type Motion = 'fall' | 'rise' | 'float' | 'fly';

export interface KindSpec {
  kind: SpriteKind;
  weight: number;
  /** Logical px, min..max. Rendered at a few discrete sizes so sprites stay sharp. */
  size: [number, number];
  /** Max rotation speed in rad/s (0 = never rotates). */
  spin?: number;
  /** Cycle through the layer colours (true) or use the first only (false). */
  multicolor?: boolean;
}

export interface Layer {
  motion: Motion;
  kinds: KindSpec[];
  /** Particles ~ viewport area / divisor, clamped to [min, max]. */
  divisor: number;
  min: number;
  max: number;
  speed: [number, number];
  sway: number;
  alpha: [number, number];
  /** Lifetime in seconds for 'float' particles. */
  life?: [number, number];
  /** Fade in and out over the lifetime (twinkling). */
  twinkle?: boolean;
  /** Wing flap / confetti flutter: squashes the sprite on one axis. */
  flutter?: boolean;
}

export interface EffectDef {
  layers: Layer[];
  /** Canvas resolution multiplier. Only lowered for effects made of large soft shapes. */
  renderScale?: number;
  colors: (light: boolean) => string[][]; // one palette per layer
}

const CONFETTI = ['#f43f5e', '#f59e0b', '#22c55e', '#38bdf8', '#a78bfa', '#facc15', '#fb7185'];

export const EFFECTS: Record<SeasonalEffectId, EffectDef> = {
  snow: {
    layers: [
      {
        motion: 'fall',
        kinds: [
          { kind: 'dot', weight: 0.78, size: [4, 10], multicolor: true },
          { kind: 'crystal', weight: 0.22, size: [7, 13], spin: 0.9, multicolor: true },
        ],
        divisor: 22000, min: 42, max: 92,
        speed: [22, 64], sway: 16, alpha: [0.35, 0.9],
      },
    ],
    colors: light => [light ? ['#93c5fd', '#60a5fa', '#bfdbfe'] : ['#ffffff', '#ffffff', '#ffffff', '#bae6fd']],
  },

  confetti: {
    layers: [
      {
        motion: 'fall',
        kinds: [{ kind: 'confetti', weight: 1, size: [8, 14], spin: 5, multicolor: true }],
        divisor: 17000, min: 50, max: 100,
        speed: [70, 160], sway: 34, alpha: [0.75, 1], flutter: true,
      },
    ],
    colors: () => [CONFETTI],
  },

  hearts: {
    layers: [
      {
        motion: 'rise',
        kinds: [{ kind: 'heart', weight: 1, size: [14, 32], spin: 0.4, multicolor: true }],
        divisor: 40000, min: 18, max: 34,
        speed: [30, 72], sway: 22, alpha: [0.5, 0.92],
      },
    ],
    colors: () => [['#f472b6', '#ec4899', '#fb7185', '#c084fc', '#a855f7', '#f9a8d4']],
  },

  lanterns: {
    layers: [
      {
        motion: 'rise',
        kinds: [{ kind: 'lantern', weight: 1, size: [30, 52], spin: 0.12 }],
        divisor: 90000, min: 8, max: 15,
        speed: [18, 38], sway: 12, alpha: [0.8, 1],
      },
      {
        motion: 'float',
        kinds: [{ kind: 'star4', weight: 1, size: [6, 12] }],
        divisor: 50000, min: 14, max: 26,
        speed: [3, 9], sway: 0, alpha: [0.25, 0.9], life: [2.5, 5], twinkle: true,
      },
    ],
    colors: () => [['#e11d48', '#dc2626', '#be123c'], ['#fcd34d']],
  },

  powder: {
    renderScale: 0.5,
    layers: [
      {
        motion: 'float',
        kinds: [{ kind: 'powder', weight: 1, size: [110, 230], multicolor: true }],
        divisor: 60000, min: 12, max: 22,
        speed: [6, 16], sway: 0, alpha: [0.3, 0.52], life: [7, 12], twinkle: true,
      },
    ],
    colors: () => [['#ff2d95', '#ffd400', '#00c2ff', '#3ddc84', '#ff7a1a', '#a855f7']],
  },

  stars: {
    layers: [
      {
        motion: 'float',
        kinds: [
          { kind: 'star4', weight: 0.88, size: [8, 20], multicolor: true },
          { kind: 'crescent', weight: 0.12, size: [26, 44] },
        ],
        divisor: 26000, min: 28, max: 56,
        speed: [3, 8], sway: 0, alpha: [0.3, 0.95], life: [2.5, 5.5], twinkle: true,
      },
    ],
    colors: light => [light ? ['#d97706', '#b45309', '#f59e0b'] : ['#fde68a', '#fbbf24', '#ffffff']],
  },

  leaves: {
    layers: [
      {
        motion: 'fall',
        kinds: [{ kind: 'leaf', weight: 1, size: [14, 28], spin: 1.5, multicolor: true }],
        divisor: 45000, min: 18, max: 34,
        speed: [28, 72], sway: 30, alpha: [0.65, 0.95], flutter: true,
      },
    ],
    colors: () => [['#22c55e', '#16a34a', '#65a30d', '#84cc16', '#15803d']],
  },

  notes: {
    layers: [
      {
        motion: 'rise',
        kinds: [
          { kind: 'note', weight: 0.6, size: [18, 34], spin: 0.4, multicolor: true },
          { kind: 'note2', weight: 0.4, size: [20, 38], spin: 0.4, multicolor: true },
        ],
        divisor: 42000, min: 16, max: 30,
        speed: [28, 66], sway: 26, alpha: [0.55, 0.95],
      },
    ],
    colors: () => [['#a78bfa', '#60a5fa', '#f472b6', '#34d399', '#fbbf24']],
  },

  bats: {
    layers: [
      {
        motion: 'fly',
        kinds: [{ kind: 'bat', weight: 1, size: [30, 50] }],
        divisor: 150000, min: 5, max: 8,
        speed: [70, 140], sway: 26, alpha: [0.85, 1], flutter: true,
      },
      {
        motion: 'rise',
        kinds: [{ kind: 'ember', weight: 1, size: [6, 14], multicolor: true }],
        divisor: 40000, min: 20, max: 36,
        speed: [20, 52], sway: 14, alpha: [0.4, 0.9], twinkle: true,
      },
    ],
    colors: light => [[light ? '#2a1445' : '#3b1d63'], ['#fb923c', '#f97316', '#fdba74']],
  },

  sparks: {
    renderScale: 0.75,
    layers: [
      {
        motion: 'rise',
        kinds: [{ kind: 'spark', weight: 1, size: [12, 30], multicolor: true }],
        divisor: 26000, min: 30, max: 58,
        speed: [14, 42], sway: 14, alpha: [0.4, 1], twinkle: true,
      },
    ],
    colors: light => [light ? ['#f59e0b', '#ea580c', '#d97706'] : ['#ffd36b', '#ffb703', '#ff9f1c', '#fff3b0']],
  },

  sakura: {
    layers: [
      {
        motion: 'fall',
        kinds: [{ kind: 'sakuraPetal', weight: 1, size: [11, 19], spin: 1.15, multicolor: true }],
        divisor: 26000, min: 22, max: 44,
        speed: [18, 42], sway: 34, alpha: [0.55, 0.9], flutter: true,
      },
      {
        motion: 'fall',
        kinds: [{ kind: 'sakuraFlower', weight: 1, size: [18, 28], spin: 0.75, multicolor: true }],
        divisor: 48000, min: 10, max: 20,
        speed: [12, 28], sway: 24, alpha: [0.68, 0.94],
      },
    ],
    colors: light =>
      light
        ? [
            ['#f472b6', '#fb7185', '#f9a8d4', '#fda4af', '#ec4899'],
            ['#f472b6', '#fda4af', '#f9a8d4', '#fb7185'],
          ]
        : [
            ['#fbcfe8', '#f9a8d4', '#fda4af', '#f472b6'],
            ['#fbcfe8', '#f9a8d4', '#fda4af'],
          ],
  },

  doomsday: {
    layers: [
      {
        motion: 'fall',
        kinds: [{ kind: 'dot', weight: 1, size: [3, 8], multicolor: true }],
        divisor: 34000, min: 18, max: 38,
        speed: [14, 34], sway: 28, alpha: [0.22, 0.52],
      },
      {
        motion: 'rise',
        kinds: [
          { kind: 'ember', weight: 0.8, size: [6, 14], multicolor: true },
          { kind: 'spark', weight: 0.2, size: [10, 20], multicolor: true },
        ],
        divisor: 30000, min: 22, max: 46,
        speed: [24, 62], sway: 18, alpha: [0.45, 0.96], twinkle: true,
      },
    ],
    colors: () => [
      ['#524644', '#786662', '#3f3533'],
      ['#ff5e36', '#ef4444', '#fb923c', '#f59e0b'],
    ],
  },

  flowers: {
    layers: [
      {
        motion: 'fall',
        kinds: [
          { kind: 'bloom', weight: 0.65, size: [14, 24], spin: 0.85, multicolor: true },
          { kind: 'sakuraPetal', weight: 0.35, size: [10, 18], spin: 1.1, multicolor: true },
        ],
        divisor: 30000, min: 16, max: 34,
        speed: [14, 34], sway: 28, alpha: [0.65, 0.95], flutter: true,
      },
      {
        motion: 'fall',
        kinds: [{ kind: 'leaf', weight: 1, size: [12, 20], spin: 0.9, multicolor: true }],
        divisor: 62000, min: 6, max: 14,
        speed: [18, 38], sway: 32, alpha: [0.45, 0.78],
      },
    ],
    colors: light =>
      light
        ? [
            ['#f43f5e', '#fb7185', '#facc15', '#c084fc', '#f472b6'],
            ['#22c55e', '#16a34a', '#86efac'],
          ]
        : [
            ['#fb7185', '#f472b6', '#fde047', '#d8b4fe', '#fda4af'],
            ['#4ade80', '#22c55e', '#86efac'],
          ],
  },
};
