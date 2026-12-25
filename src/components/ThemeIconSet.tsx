import React, { useEffect, useState } from 'react';
import {
  Activity,
  BarChart3,
  Bookmark,
  Cherry,
  Circle,
  Compass,
  Disc3,
  Flame,
  Flower,
  Flower2,
  Gem,
  Heart,
  Home,
  Library,
  LucideIcon,
  Moon,
  Music2,
  Radio,
  Search,
  Settings,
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

const BADGE_ICON_MAP: Record<Exclude<CustomBrandBadge, 'freq' | 'custom'>, LucideIcon> = {
  flower: Flower2,
  cherry: Cherry,
  heart: Heart,
  star: Star,
  flame: Flame,
  sparkles: Sparkles,
  gem: Gem,
};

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
    const Icon = BADGE_ICON_MAP[badge] ?? Flower2;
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
