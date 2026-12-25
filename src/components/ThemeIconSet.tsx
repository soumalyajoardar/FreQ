import React, { useEffect, useState } from 'react';
import {
  Activity,
  BarChart3,
  Bookmark,
  Box,
  Boxes,
  Cherry,
  Circle,
  Compass,
  Disc,
  Disc3,
  Flame,
  Flower,
  Flower2,
  Gem,
  Hammer,
  Heart,
  Hexagon,
  Home,
  Library,
  LucideIcon,
  Moon,
  Music2,
  Pickaxe,
  Radio,
  Search,
  Settings,
  Shield,
  Sparkles,
  Star,
  Users,
  Zap,
} from 'lucide-react';
import {
  CustomBrandBadge,
  CustomLikedIcon,
  CustomNavIconPack,
  CustomThemeIcons,
  THEME_EVENT,
  getActiveCustomTheme,
} from '../services/theme';

export type NavIconId = 'home' | 'search' | 'library' | 'artists' | 'stats' | 'party' | 'settings';

const NAV_PACK_MAP: Record<CustomNavIconPack, Record<NavIconId, LucideIcon>> = {
  default: {
    home: Home,
    search: Search,
    library: Library,
    artists: Users,
    stats: BarChart3,
    party: Radio,
    settings: Settings,
  },
  floral: {
    home: Flower2,
    search: Search,
    library: Bookmark,
    artists: Cherry,
    stats: Sparkles,
    party: Flower,
    settings: Settings,
  },
  celestial: {
    home: Moon,
    search: Compass,
    library: Library,
    artists: Sparkles,
    stats: Star,
    party: Radio,
    settings: Settings,
  },
  minimal: {
    home: Circle,
    search: Search,
    library: Bookmark,
    artists: Disc3,
    stats: Activity,
    party: Radio,
    settings: Settings,
  },
  hazard: {
    home: Flame,
    search: Search,
    library: Disc3,
    artists: Activity,
    stats: Zap,
    party: Flame,
    settings: Settings,
  },
  armor: {
    home: Shield,
    search: Compass,
    library: Boxes,
    artists: Hexagon,
    stats: Zap,
    party: Radio,
    settings: Settings,
  },
  minecraft: {
    home: Box,
    search: Compass,
    library: Boxes,
    artists: Pickaxe,
    stats: Gem,
    party: Disc,
    settings: Hammer,
  },
};

const LIKED_ICON_MAP: Record<CustomLikedIcon, LucideIcon> = {
  heart: Heart,
  flower: Flower2,
  cherry: Cherry,
  star: Star,
  flame: Flame,
  music: Music2,
  sparkles: Sparkles,
  gem: Gem,
};

const BADGE_ICON_MAP: Record<Exclude<CustomBrandBadge, 'freq' | 'custom' | 'creeper' | 'doom'>, LucideIcon> = {
  flower: Flower2,
  cherry: Cherry,
  heart: Heart,
  star: Star,
  flame: Flame,
  sparkles: Sparkles,
  gem: Gem,
};

const CreeperPixelBadge: React.FC<{ size: number }> = ({ size }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 16 16"
    shapeRendering="crispEdges"
    style={{ borderRadius: '3px', flexShrink: 0, boxShadow: 'inset 1px 1px 0 rgba(255,255,255,0.28), inset -1px -1px 0 rgba(0,0,0,0.45)' }}
    aria-hidden="true"
  >
    <rect width="16" height="16" fill="#4dbd3f" />
    <rect x="0" y="0" width="4" height="4" fill="#63d455" />
    <rect x="12" y="0" width="4" height="4" fill="#3a9c2e" />
    <rect x="0" y="12" width="4" height="4" fill="#3a9c2e" />
    <rect x="3" y="4" width="3" height="3" fill="#0d160c" />
    <rect x="10" y="4" width="3" height="3" fill="#0d160c" />
    <rect x="6" y="7" width="4" height="3" fill="#0d160c" />
    <rect x="4" y="9" width="8" height="3" fill="#0d160c" />
    <rect x="4" y="12" width="2" height="2" fill="#0d160c" />
    <rect x="10" y="12" width="2" height="2" fill="#0d160c" />
  </svg>
);

const DoomMaskBadge: React.FC<{ size: number }> = ({ size }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    style={{ flexShrink: 0 }}
    aria-hidden="true"
  >
    <rect x="1" y="1" width="22" height="22" rx="5" fill="#13221a" stroke="#22c55e" strokeWidth="1.4" />
    <path
      d="M6.5 8.5L12 5L17.5 8.5V15.2L12 19.2L6.5 15.2V8.5Z"
      fill="#1e293b"
      stroke="#cbd5e1"
      strokeWidth="1.2"
    />
    <path d="M8.3 10.6H11V12L8.3 11.4V10.6Z" fill="#4ade80" />
    <path d="M15.7 10.6H13V12L15.7 11.4V10.6Z" fill="#4ade80" />
    <path d="M10.2 14.8H13.8" stroke="#94a3b8" strokeWidth="1.3" strokeLinecap="round" />
  </svg>
);

const RASTER_DATA_URL_RE = /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i;

export function isSafeRasterDataUrl(url?: string): url is string {
  return !!url && url.length <= 96_000 && RASTER_DATA_URL_RE.test(url.trim());
}

export function useCustomThemeIcons(): CustomThemeIcons | undefined {
  const [icons, setIcons] = useState<CustomThemeIcons | undefined>(() => getActiveCustomTheme()?.icons);

  useEffect(() => {
    const sync = () => setIcons(getActiveCustomTheme()?.icons);
    window.addEventListener(THEME_EVENT, sync);
    return () => window.removeEventListener(THEME_EVENT, sync);
  }, []);

  return icons;
}

export const SidebarNavIcon: React.FC<{
  navId: NavIconId;
  pack?: CustomNavIconPack;
  size?: number;
  strokeWidth?: number;
  style?: React.CSSProperties;
}> = ({ navId, pack = 'default', size = 17, strokeWidth, style }) => {
  const table = NAV_PACK_MAP[pack] ?? NAV_PACK_MAP.default;
  const Icon = table[navId] ?? Home;
  return <Icon size={size} strokeWidth={strokeWidth} style={style} />;
};

export const LikedBadgeIcon: React.FC<{
  icon?: CustomLikedIcon;
  size?: number;
}> = ({ icon = 'heart', size = 17 }) => {
  const Icon = LIKED_ICON_MAP[icon] ?? Heart;
  return (
    <Icon
      size={size}
      color="var(--icon-accent, var(--accent-cyan))"
      fill="var(--icon-accent, var(--accent-cyan))"
    />
  );
};

export const BrandBadgeMark: React.FC<{
  icons?: CustomThemeIcons;
  fallbackSrc: string;
  size?: number;
}> = ({ icons, fallbackSrc, size = 22 }) => {
  const badge = icons?.brandBadge ?? 'freq';
  if (badge === 'creeper') return <CreeperPixelBadge size={size} />;
  if (badge === 'doom') return <DoomMaskBadge size={size} />;
  if (badge === 'custom' && isSafeRasterDataUrl(icons?.customBrandImage)) {
    return (
      <img
        src={icons.customBrandImage}
        alt=""
        style={{
          width: `${size}px`,
          height: `${size}px`,
          borderRadius: '7px',
          objectFit: 'cover',
          flexShrink: 0,
          boxShadow: '0 2px 10px rgba(0, 0, 0, 0.25)',
        }}
      />
    );
  }
  if (badge !== 'freq' && badge !== 'custom') {
    const Icon = BADGE_ICON_MAP[badge as keyof typeof BADGE_ICON_MAP] ?? Flower2;
    return (
      <span
        style={{
          width: `${size}px`,
          height: `${size}px`,
          borderRadius: '7px',
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
          background: 'linear-gradient(135deg, var(--icon-accent, var(--accent-cyan)), var(--accent-violet))',
          color: 'var(--accent-ink)',
          boxShadow: '0 2px 10px rgba(var(--accent-rgb), 0.35)',
        }}
      >
        <Icon size={Math.round(size * 0.6)} strokeWidth={2.2} />
      </span>
    );
  }
  return (
    <img
      src={fallbackSrc}
      alt=""
      style={{
        width: `${size}px`,
        height: `${size}px`,
        borderRadius: '7px',
        objectFit: 'cover',
        flexShrink: 0,
        boxShadow: '0 2px 10px rgba(0, 0, 0, 0.35)',
      }}
    />
  );
};
