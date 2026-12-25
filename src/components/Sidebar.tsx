import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Home,
  Library,
  Search,
  Heart,
  Plus,
  Settings,
  Music2,
  BarChart3,
  Radio,
  DownloadCloud,
  Sparkles,
  Users,
  ChevronsLeft,
  ChevronsRight,
  Pencil,
  Trash2,
  Zap,
} from 'lucide-react';
import { AudioMode, UserPlaylist } from '../types';
import freqIcon from '../assets/freq-icon.png';
import { SquareArt } from './SquareArt';
import { PlaylistCover } from './PlaylistCover';
import { triggerHyperMode, useHyperMode, useHyperTransition } from '../services/powerMode';
import {
  BrandBadgeMark,
  LikedBadgeIcon,
  NavIconId,
  SidebarNavIcon,
  useCustomThemeIcons,
} from './ThemeIconSet';

interface SidebarProps {
  currentView: string;
  activeParam?: string | null;
  onNavigate: (view: string, param?: string) => void;
  audioMode: AudioMode;
  onAudioModeChange: (mode: AudioMode) => void;
  playlists: UserPlaylist[];
  likedCount: number;
  onCreatePlaylist: () => void;
  onRenamePlaylist?: (playlistId: string) => void;
  onDeletePlaylist?: (playlistId: string) => void;
  hasUpdate?: boolean;
  onOpenParty?: () => void;
  isInParty?: boolean;
  partyMembersCount?: number;
}

const COLLAPSE_KEY = 'freq_sidebar_collapsed';

const FLAVORS: { id: AudioMode; label: string; short: string; title: string }[] = [
  { id: 'SNR', label: 'SnR', short: 'S', title: 'SnR — slowed with lush reverb' },
  { id: 'NORMAL', label: 'Normal', short: 'N', title: 'Normal — pure 1.0× studio sound' },
  { id: 'NIGHTCORE', label: 'Nightcore', short: 'NC', title: 'Nightcore — 1.2× up-tempo' },
];

const SidebarComponent: React.FC<SidebarProps> = ({
  currentView,
  activeParam,
  onNavigate,
  audioMode,
  onAudioModeChange,
  playlists,
  likedCount,
  onCreatePlaylist,
  onRenamePlaylist,
  onDeletePlaylist,
  hasUpdate,
  onOpenParty,
  isInParty,
  partyMembersCount = 0,
}) => {
  const themeIcons = useCustomThemeIcons();
  const [playlistMenu, setPlaylistMenu] = useState<{ id: string; x: number; y: number } | null>(null);
  useEffect(() => {
    if (!playlistMenu) return;
    const close = () => setPlaylistMenu(null);
    window.addEventListener('mousedown', close);
    window.addEventListener('scroll', close, true);
    return () => {
      window.removeEventListener('mousedown', close);
      window.removeEventListener('scroll', close, true);
    };
  }, [playlistMenu]);

  const hyperMode = useHyperMode();
  const hyperTransition = useHyperTransition();
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(COLLAPSE_KEY) === '1';
    } catch {
      return false;
    }
  });

  const toggleCollapsed = () => {
    setCollapsed(prev => {
      const next = !prev;
      try {
        localStorage.setItem(COLLAPSE_KEY, next ? '1' : '0');
      } catch {}
      return next;
    });
  };

  const navItems = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'search', label: 'Search', icon: Search },
    { id: 'library', label: 'Your Library', icon: Library },
    { id: 'artists', label: 'Artists', icon: Users },
    { id: 'stats', label: 'Insights', icon: BarChart3 },
  ];

  return (
    <aside className={`fq-sidebar${collapsed ? ' is-collapsed' : ''}`}>
      {/* Brand + collapse */}
      <div className="fq-sidebar-brand">
        <button
          onClick={() => onNavigate('home')}
          className="fq-sidebar-mark"
          title="FreQ — Home"
          style={{ display: 'flex', alignItems: 'center', gap: '9px', minWidth: 0 }}
        >
          <BrandBadgeMark icons={themeIcons} fallbackSrc={freqIcon} size={22} />
          <span className="fq-sidebar-wordmark">
            FreQ<em>.</em>
          </span>
        </button>

        <button
          onClick={toggleCollapsed}
          className="fq-sidebar-collapse fq-icon-btn"
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          style={{ width: '26px', height: '26px', borderRadius: '7px' }}
        >
          {collapsed ? <ChevronsRight size={14} /> : <ChevronsLeft size={14} />}
        </button>
      </div>

      {/* Primary navigation */}
      <nav className="fq-nav-group">
        {navItems.map(item => {
          const active =
            currentView === item.id ||
            (item.id === 'artists' && (currentView === 'artist' || currentView === 'artist-local'));
          return (
            <button
              key={item.id}
              onClick={() => onNavigate(item.id)}
              className={`fq-nav${active ? ' is-active' : ''}`}
              title={item.label}
            >
              <SidebarNavIcon navId={item.id as NavIconId} pack={themeIcons?.navPack} size={17} strokeWidth={active ? 2.2 : 1.7} />
              <span className="fq-label">{item.label}</span>
            </button>
          );
        })}

        {onOpenParty && (
          <button
            onClick={onOpenParty}
            className={`fq-nav${currentView === 'party' ? ' is-active' : ''}${isInParty ? ' is-party' : ''}`}
            title={isInParty ? `Listen Together — ${partyMembersCount}/5 listeners` : 'Listen Together'}
          >
            <SidebarNavIcon navId="party" pack={themeIcons?.navPack} size={17} strokeWidth={isInParty ? 2.2 : 1.7} />
            <span className="fq-label">Listen Together</span>
            {isInParty ? (
              <span
                className="fq-count"
                style={{
                  fontSize: '10px',
                  fontWeight: 800,
                  padding: '2px 7px',
                  borderRadius: '999px',
                  backgroundColor: 'var(--accent-cyan)',
                  color: 'var(--accent-ink)',
                }}
              >
                {partyMembersCount}/5
              </span>
            ) : (
              <span
                className="fq-count"
                style={{
                  fontSize: '8.5px',
                  fontWeight: 700,
                  letterSpacing: '0.09em',
                  padding: '2px 5px',
                  borderRadius: '5px',
                  border: '1px solid rgba(var(--accent-rgb), 0.28)',
                  color: 'rgba(var(--accent-rgb), 0.85)',
                }}
              >
                PARTY
              </span>
            )}
          </button>
        )}
      </nav>

      {/* Audio flavor */}
      <div className="fq-sidebar-section">
        <div className="fq-sidebar-section-head">
          <span className="fq-kicker" style={{ fontSize: '9px' }}>
            {hyperMode ? 'Audio flavor · Off' : 'Audio flavor'}
          </span>
          <Sparkles size={11} color="var(--text-muted)" />
        </div>
        <div className="fq-flavor" style={{ opacity: hyperMode ? 0.42 : 1 }}>
          {FLAVORS.map(f => (
            <button
              key={f.id}
              disabled={hyperMode}
              onClick={() => onAudioModeChange(f.id)}
              className={`fq-flavor-btn${audioMode === f.id && !hyperMode ? ' is-active' : ''}`}
              title={hyperMode ? 'Audio flavors disabled in Hyper Mode' : f.title}
              style={{ cursor: hyperMode ? 'not-allowed' : undefined }}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* Collapsed flavor control */}
      <div className="fq-sidebar-flavor-mini" style={{ opacity: hyperMode ? 0.42 : 1 }}>
        {FLAVORS.map(f => (
          <button
            key={f.id}
            disabled={hyperMode}
            onClick={() => onAudioModeChange(f.id)}
            className={audioMode === f.id && !hyperMode ? 'is-active' : ''}
            title={hyperMode ? 'Audio flavors disabled in Hyper Mode' : f.title}
            style={{ cursor: hyperMode ? 'not-allowed' : undefined }}
          >
            {f.short}
          </button>
        ))}
      </div>

      {/* Library */}
      <div className="fq-sidebar-section" style={{ flex: 1, minHeight: 0 }}>
        <div className="fq-sidebar-section-head">
          <span className="fq-kicker" style={{ fontSize: '9px' }}>Your library</span>
          <button
            onClick={onCreatePlaylist}
            title="New playlist"
            className="fq-icon-btn"
            style={{ width: '22px', height: '22px', borderRadius: '6px' }}
          >
            <Plus size={13} />
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '1px', overflowY: 'auto', minHeight: 0 }}>
          <button
            onClick={() => onNavigate('liked')}
            className={`fq-playlist-row${currentView === 'liked' ? ' is-active' : ''}`}
          >
            <span
              style={{
                width: '38px',
                height: '38px',
                borderRadius: '10px',
                background: 'rgba(var(--accent-rgb), 0.14)',
                border: '1px solid rgba(var(--accent-rgb), 0.34)',
                display: 'grid',
                placeItems: 'center',
                flexShrink: 0,
              }}
            >
              <LikedBadgeIcon icon={themeIcons?.likedIcon} size={17} />
            </span>
            <span className="fq-playlist-name">Liked Songs</span>
            <span style={{ fontSize: '10.5px', color: 'var(--text-muted)', fontVariantNumeric: 'tabular-nums' }}>
              {likedCount}
            </span>
          </button>

          {playlists.map(pl => {
            const hasArt = pl.tracks.some(t => !!t.artworkUrl);
            return (
              <button
                key={pl.id}
                onClick={() => onNavigate('playlist', pl.id)}
                onContextMenu={e => {
                  if (!onRenamePlaylist && !onDeletePlaylist) return;
                  e.preventDefault();
                  setPlaylistMenu({ id: pl.id, x: e.clientX, y: e.clientY });
                }}
                className={`fq-playlist-row${
                  currentView === 'playlist' && pl.id === activeParam ? ' is-active' : ''
                }`}
                title={`${pl.title} (right-click for options)`}
              >
                {(pl.coverUrl || pl.artworkUrl || hasArt) ? (
                  <PlaylistCover
                    coverUrl={pl.coverUrl}
                    artworkUrl={pl.artworkUrl}
                    tracks={pl.tracks}
                    title={pl.title}
                    style={{
                      width: '38px',
                      height: '38px',
                      borderRadius: '9px',
                      border: '1px solid var(--line)',
                    }}
                  />
                ) : (
                  <span
                    style={{
                      width: '38px',
                      height: '38px',
                      borderRadius: '9px',
                      background: 'rgba(var(--ink-rgb), 0.045)',
                      border: '1px solid var(--line)',
                      display: 'grid',
                      placeItems: 'center',
                      flexShrink: 0,
                    }}
                  >
                    <Music2 size={16} style={{ opacity: 0.55 }} />
                  </span>
                )}
                <span className="fq-playlist-name">{pl.title}</span>
                <span style={{ fontSize: '10px', color: 'var(--text-muted)', fontVariantNumeric: 'tabular-nums' }}>
                  {pl.tracks.length}
                </span>
              </button>
            );
          })}

          {playlists.length === 0 && (
            <button
              onClick={onCreatePlaylist}
              className="fq-playlist-row"
              style={{ color: 'var(--text-muted)', fontSize: '12px' }}
            >
              <Plus size={13} style={{ flexShrink: 0 }} />
              <span className="fq-playlist-name">Create your first playlist</span>
            </button>
          )}
        </div>
      </div>

      {/* Footer */}
      <div className="fq-sidebar-foot">
        <button
          onClick={triggerHyperMode}
          disabled={hyperTransition !== 'idle'}
          className={`fq-nav fq-hyper-btn${hyperMode ? ' is-hyper' : ''}${hyperTransition !== 'idle' ? ' is-transitioning' : ''}`}
          title={
            hyperTransition === 'entering'
              ? 'Entering Hyper Mode…'
              : hyperTransition === 'exiting'
                ? 'Exiting Hyper Mode…'
                : hyperMode
                  ? 'Exit Hyper Mode'
                  : 'Enter Hyper Mode'
          }
          style={{ height: '34px' }}
        >
          <Zap size={15} fill={hyperMode ? 'currentColor' : 'none'} />
          <span className="fq-label">Hyper Mode</span>
          {!collapsed && (
            <span className="fq-hyper-badge">
              {hyperTransition !== 'idle' ? '···' : hyperMode ? 'ON' : 'OFF'}
            </span>
          )}
        </button>
        <button
          onClick={() => onNavigate('settings')}
          className={`fq-nav${currentView === 'settings' ? ' is-active' : ''}`}
          title="Settings"
          style={{ height: '34px' }}
        >
          <SidebarNavIcon navId="settings" pack={themeIcons?.navPack} size={15} />
          <span className="fq-label">Settings</span>
          {hasUpdate && (
            <span
              title="Update available"
              style={{
                marginLeft: 'auto',
                width: '18px',
                height: '18px',
                borderRadius: '50%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: 'rgba(56, 189, 248, 0.16)',
                border: '1px solid rgba(56, 189, 248, 0.5)',
                animation: 'updateBadgePulse 2s ease-in-out infinite',
                flexShrink: 0,
              }}
            >
              <DownloadCloud size={11} color="#38bdf8" />
            </span>
          )}
        </button>
      </div>
      {playlistMenu && createPortal(
        <div
          onMouseDown={e => e.stopPropagation()}
          style={{
            position: 'fixed',
            top: Math.max(12, Math.min(playlistMenu.y, window.innerHeight - 108)),
            left: Math.min(playlistMenu.x, window.innerWidth - 188),
            width: '180px',
            backgroundColor: 'var(--menu-bg, rgba(12, 12, 17, 0.97))',
            backdropFilter: 'blur(24px) saturate(150%)',
            WebkitBackdropFilter: 'blur(24px) saturate(150%)',
            border: '1px solid var(--line-strong)',
            borderRadius: '12px',
            boxShadow: '0 24px 60px rgba(0, 0, 0, 0.7)',
            padding: '5px',
            display: 'flex',
            flexDirection: 'column',
            gap: '2px',
            zIndex: 99999,
            animation: 'freqPopIn 0.14s cubic-bezier(0.16, 1, 0.3, 1)',
          }}
        >
          {onRenamePlaylist && (
            <button
              onClick={() => {
                const targetId = playlistMenu.id;
                setPlaylistMenu(null);
                onRenamePlaylist(targetId);
              }}
              className="fq-nav"
              style={{ height: '32px', fontSize: '12.5px', padding: '0 10px' }}
            >
              <Pencil size={13} />
              <span style={{ whiteSpace: 'nowrap' }}>Rename playlist</span>
            </button>
          )}
          {onDeletePlaylist && (
            <button
              onClick={() => {
                const targetId = playlistMenu.id;
                setPlaylistMenu(null);
                onDeletePlaylist(targetId);
              }}
              className="fq-nav"
              style={{ height: '32px', fontSize: '12.5px', padding: '0 10px', color: 'var(--danger-text)' }}
            >
              <Trash2 size={13} />
              <span style={{ whiteSpace: 'nowrap' }}>Delete playlist</span>
            </button>
          )}
        </div>,
        document.body,
      )}
    </aside>
  );
};

export const Sidebar = React.memo(SidebarComponent);
