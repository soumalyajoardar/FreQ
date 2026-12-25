// Pre-rendered particle art for the seasonal effects.
//
// Each sprite is drawn ONCE into a tiny canvas and then blitted with drawImage
// every frame. That is far cheaper than rebuilding paths and colour strings for
// every particle on every frame, which is what keeps the effects light.
// Art is authored in a 100x100 box and scaled to the requested size.

export type SpriteKind =
  | 'dot'
  | 'crystal'
  | 'confetti'
  | 'heart'
  | 'lantern'
  | 'powder'
  | 'crescent'
  | 'star4'
  | 'leaf'
  | 'note'
  | 'note2'
  | 'bat'
  | 'spark'
  | 'ember'
  | 'sakuraPetal'
  | 'sakuraFlower'
  | 'bloom';

const cache = new Map<string, HTMLCanvasElement>();

export function clearSpriteCache() {
  cache.clear();
}

/** A square sprite `size` logical px wide, rendered at `dpr` for crisp edges. */
export function getSprite(kind: SpriteKind, color: string, size: number, dpr: number): HTMLCanvasElement {
  const px = Math.max(2, Math.round(size * dpr));
  const key = `${kind}|${color}|${px}`;
  const hit = cache.get(key);
  if (hit) return hit;

  const canvas = document.createElement('canvas');
  canvas.width = px;
  canvas.height = px;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.scale(px / 100, px / 100);
    DRAW[kind](ctx, color);
  }
  if (cache.size > 300) cache.delete(cache.keys().next().value as string);
  cache.set(key, canvas);
  return canvas;
}

/** Soft circle: opaque core fading to nothing. Colour must be #rrggbb. */
function softDot(ctx: CanvasRenderingContext2D, hex: string, core: number) {
  const { r, g, b } = rgb(hex);
  const grad = ctx.createRadialGradient(50, 50, 0, 50, 50, 50);
  grad.addColorStop(0, `rgba(${r},${g},${b},1)`);
  grad.addColorStop(core, `rgba(${r},${g},${b},0.85)`);
  grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 100, 100);
}

function rgb(color: string) {
  const s = color.trim();
  if (s.startsWith('#')) {
    const h = s.slice(1);
    const full = h.length <= 4 ? h.slice(0, 3).split('').map(c => c + c).join('') : h.slice(0, 6);
    const n = parseInt(full, 16);
    if (!Number.isNaN(n)) return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
  }
  const m = s.match(/^rgba?\(\s*([0-9.]+)[,\s]+([0-9.]+)[,\s]+([0-9.]+)/i);
  if (m) {
    return {
      r: Math.min(255, Math.max(0, Math.round(Number(m[1])))),
      g: Math.min(255, Math.max(0, Math.round(Number(m[2])))),
      b: Math.min(255, Math.max(0, Math.round(Number(m[3])))),
    };
  }
  return { r: 244, g: 114, b: 182 };
}

type Draw = (ctx: CanvasRenderingContext2D, color: string) => void;

const DRAW: Record<SpriteKind, Draw> = {
  // Soft round snowflake / bokeh dot
  dot(ctx, c) {
    softDot(ctx, c, 0.62);
  },

  // Six-point snow crystal (three crossing strokes)
  crystal(ctx, c) {
    ctx.translate(50, 50);
    ctx.strokeStyle = c;
    ctx.lineCap = 'round';
    ctx.lineWidth = 9;
    for (let i = 0; i < 3; i += 1) {
      const a = (i * Math.PI) / 3;
      ctx.beginPath();
      ctx.moveTo(-Math.cos(a) * 44, -Math.sin(a) * 44);
      ctx.lineTo(Math.cos(a) * 44, Math.sin(a) * 44);
      ctx.stroke();
    }
  },

  confetti(ctx, c) {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.roundRect(16, 32, 68, 36, 6);
    ctx.fill();
  },

  heart(ctx, c) {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.moveTo(50, 90);
    ctx.bezierCurveTo(6, 58, 4, 24, 28, 14);
    ctx.bezierCurveTo(41, 9, 50, 19, 50, 29);
    ctx.bezierCurveTo(50, 19, 59, 9, 72, 14);
    ctx.bezierCurveTo(96, 24, 94, 58, 50, 90);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.38)';
    ctx.beginPath();
    ctx.ellipse(31, 32, 8, 5, -0.6, 0, Math.PI * 2);
    ctx.fill();
  },

  // Red paper lantern with gold caps and a tassel
  lantern(ctx, c) {
    const halo = ctx.createRadialGradient(50, 50, 8, 50, 50, 50);
    halo.addColorStop(0, 'rgba(255,200,80,0.35)');
    halo.addColorStop(1, 'rgba(255,200,80,0)');
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, 100, 100);
    const body = ctx.createRadialGradient(46, 42, 4, 50, 48, 34);
    body.addColorStop(0, '#ff7a6b');
    body.addColorStop(1, c);
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.roundRect(22, 20, 56, 50, 24);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,214,120,0.55)';
    ctx.lineWidth = 2;
    for (const x of [38, 62]) {
      ctx.beginPath();
      ctx.moveTo(x, 22);
      ctx.quadraticCurveTo(x + (x < 50 ? -5 : 5), 45, x, 68);
      ctx.stroke();
    }
    ctx.fillStyle = '#f6c453';
    ctx.fillRect(36, 13, 28, 8);
    ctx.fillRect(36, 69, 28, 8);
    ctx.strokeStyle = '#f6c453';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(50, 77);
    ctx.lineTo(50, 94);
    ctx.stroke();
    ctx.fillStyle = '#f6c453';
    ctx.beginPath();
    ctx.arc(50, 94, 3.5, 0, Math.PI * 2);
    ctx.fill();
  },

  // Holi colour powder: a big soft cloud
  powder(ctx, c) {
    const { r, g, b } = rgb(c);
    const grad = ctx.createRadialGradient(50, 50, 0, 50, 50, 50);
    grad.addColorStop(0, `rgba(${r},${g},${b},0.9)`);
    grad.addColorStop(0.5, `rgba(${r},${g},${b},0.45)`);
    grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 100, 100);
  },

  crescent(ctx, c) {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.arc(50, 50, 40, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.beginPath();
    ctx.arc(66, 42, 34, 0, Math.PI * 2);
    ctx.fill();
  },

  // Four-point sparkle
  star4(ctx, c) {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.moveTo(50, 2);
    ctx.quadraticCurveTo(54, 46, 98, 50);
    ctx.quadraticCurveTo(54, 54, 50, 98);
    ctx.quadraticCurveTo(46, 54, 2, 50);
    ctx.quadraticCurveTo(46, 46, 50, 2);
    ctx.fill();
  },

  leaf(ctx, c) {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.moveTo(50, 4);
    ctx.bezierCurveTo(92, 34, 82, 84, 50, 96);
    ctx.bezierCurveTo(18, 84, 8, 34, 50, 4);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.28)';
    ctx.lineWidth = 3.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(50, 14);
    ctx.lineTo(50, 92);
    ctx.stroke();
  },

  // Single eighth note
  note(ctx, c) {
    ctx.fillStyle = c;
    ctx.strokeStyle = c;
    ctx.beginPath();
    ctx.ellipse(36, 78, 18, 13, -0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(48, 12, 7, 66);
    ctx.lineWidth = 9;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(53, 14);
    ctx.bezierCurveTo(82, 22, 90, 44, 72, 64);
    ctx.stroke();
  },

  // Beamed pair of notes
  note2(ctx, c) {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.ellipse(26, 80, 15, 11, -0.35, 0, Math.PI * 2);
    ctx.ellipse(68, 70, 15, 11, -0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(36, 22, 6, 58);
    ctx.fillRect(78, 12, 6, 58);
    ctx.beginPath();
    ctx.moveTo(36, 22);
    ctx.lineTo(84, 10);
    ctx.lineTo(84, 26);
    ctx.lineTo(36, 38);
    ctx.fill();
  },

  bat(ctx, c) {
    ctx.fillStyle = c;
    ctx.strokeStyle = 'rgba(251,146,60,0.9)';
    ctx.lineWidth = 3;
    ctx.lineJoin = 'round';
    const wing = (m: number) => {
      ctx.beginPath();
      ctx.moveTo(50 + m * 5, 46);
      ctx.bezierCurveTo(50 + m * 18, 24, 50 + m * 40, 26, 50 + m * 48, 40);
      ctx.bezierCurveTo(50 + m * 40, 42, 50 + m * 36, 50, 50 + m * 32, 58);
      ctx.bezierCurveTo(50 + m * 26, 50, 50 + m * 18, 54, 50 + m * 6, 66);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    };
    wing(-1);
    wing(1);
    ctx.beginPath();
    ctx.ellipse(50, 56, 8, 14, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(50, 38, 7.5, 0, Math.PI * 2);
    ctx.moveTo(43, 34);
    ctx.lineTo(41, 24);
    ctx.lineTo(48, 31);
    ctx.moveTo(57, 34);
    ctx.lineTo(59, 24);
    ctx.lineTo(52, 31);
    ctx.fill();
  },

  // Diwali glow: hot core with a golden halo and a tiny cross sparkle
  spark(ctx, c) {
    softDot(ctx, c, 0.2);
    ctx.fillStyle = 'rgba(255,255,235,0.95)';
    ctx.beginPath();
    ctx.moveTo(50, 28);
    ctx.quadraticCurveTo(52, 48, 72, 50);
    ctx.quadraticCurveTo(52, 52, 50, 72);
    ctx.quadraticCurveTo(48, 52, 28, 50);
    ctx.quadraticCurveTo(48, 48, 50, 28);
    ctx.fill();
  },

  ember(ctx, c) {
    softDot(ctx, c, 0.3);
  },

  // Notched sakura petal with soft blush core-to-tip wash
  sakuraPetal(ctx, c) {
    const grad = ctx.createRadialGradient(50, 78, 4, 50, 44, 48);
    grad.addColorStop(0, '#fff2f7');
    grad.addColorStop(0.55, c);
    grad.addColorStop(1, '#db2777');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(50, 92);
    ctx.bezierCurveTo(18, 72, 16, 28, 38, 10);
    ctx.lineTo(50, 22);
    ctx.lineTo(62, 10);
    ctx.bezierCurveTo(84, 28, 82, 72, 50, 92);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(50, 84);
    ctx.quadraticCurveTo(49, 54, 50, 26);
    ctx.stroke();
  },

  // Five-petal cherry blossom with deep berry center and golden stamens
  sakuraFlower(ctx, c) {
    ctx.translate(50, 50);
    for (let i = 0; i < 5; i += 1) {
      ctx.save();
      ctx.rotate((i * Math.PI * 2) / 5);
      const grad = ctx.createLinearGradient(0, -4, 0, -46);
      grad.addColorStop(0, '#ffe4ef');
      grad.addColorStop(0.45, c);
      grad.addColorStop(1, '#f472b6');
      ctx.fillStyle = grad;
      ctx.strokeStyle = 'rgba(190, 24, 93, 0.35)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(0, -4);
      ctx.bezierCurveTo(-18, -14, -20, -34, -8, -44);
      ctx.lineTo(0, -37);
      ctx.lineTo(8, -44);
      ctx.bezierCurveTo(20, -34, 18, -14, 0, -4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    ctx.fillStyle = '#9d174d';
    ctx.beginPath();
    ctx.arc(0, 0, 7.5, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 7; i += 1) {
      const a = (i * Math.PI * 2) / 7;
      ctx.strokeStyle = 'rgba(255, 241, 246, 0.85)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 3, Math.sin(a) * 3);
      ctx.lineTo(Math.cos(a) * 11.5, Math.sin(a) * 11.5);
      ctx.stroke();
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(Math.cos(a) * 12, Math.sin(a) * 12, 2.1, 0, Math.PI * 2);
      ctx.fill();
    }
  },

  // Six-petal garden blossom that accepts any tint cleanly
  bloom(ctx, c) {
    ctx.translate(50, 50);
    for (let i = 0; i < 6; i += 1) {
      ctx.save();
      ctx.rotate((i * Math.PI * 2) / 6);
      ctx.fillStyle = c;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(0, -25, 11.5, 19, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(0, 0, 9.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#d97706';
    ctx.beginPath();
    ctx.arc(0, 0, 4.2, 0, Math.PI * 2);
    ctx.fill();
  },
};
