import React from 'react';
import { Sun, Moon, Laptop2, Snowflake, Volume2, HardDrive, ShieldCheck, DownloadCloud, RefreshCw, FileUp, FileDown, Copy, Globe2, Keyboard, Check, Palette, Sparkles, AlertTriangle, Terminal, Code2, RotateCcw, Lock, Unlock, Key, Monitor, Bell, Activity, Trash2, Wand2, Pencil, Download } from 'lucide-react';
import { ThemeStudioPanel, triggerThemeDownload } from '../components/ThemeStudioPanel';
import { GoogleSyncCard } from '../components/GoogleSyncCard';
import type { DesktopHotkeyAction } from '../../electron/preload';
import { AudioMode, UserPlaylist, DuplicateGroup } from '../types';
import { REGIONS, regionDef } from '../services/regions';
import { libraryStore, SHORTCUT_ACTIONS, prettyShortcut, ShortcutAction } from '../services/libraryStore';
import { audioEngine } from '../services/audioEngine';
import { useHyperMode } from '../services/powerMode';
import {
  THEME_PRESETS,
  applyTheme,
  getThemeId,
  getThemePreset,
  getColorMode,
  setColorMode,
  resolveColorMode,
  listCustomThemes,
  parseCustomThemeFile,
  upsertCustomTheme,
  deleteCustomTheme,
  STARTER_THEME_JSON,
  THEME_EVENT,
  MODE_EVENT,
  SEASONAL_EVENT,
  getSeasonalEnabled,
  setSeasonalEnabled,
  type ColorMode,
  type CustomTheme,
} from '../services/theme';
import {
  SEASON_EVENTS,
  SEASON_PREVIEW_EVENT,
  getActiveSeason,
  getSeasonPreview,
  getSeasonStatusLine,
  previewSeasonGreeting,
  setSeasonPreview,
} from '../services/seasons';
import {
  SOURCE_DEFS,
  SOURCE_SIM_EVENT,
  SOURCE_SIM_MODES,
  checkSourceHealth,
  formatCheckedAt,
  getSourceSimulations,
  resetSourceSimulations,
  setSourceSimulation,
  type SourceHealthRow,
  type SourceId,
  type SourceSimMap,
  type SourceSimMode,
} from '../services/sourceHealth';
import freqIcon from '../assets/freq-icon.png';
import { FlatScrubber } from '../components/FlatScrubber';
import { QUALITY_PRESET_EVENT } from '../components/PlayerBar';

// Unlocking is scoped to the running session, not persisted in localStorage.
const DEV_PASSKEY = '2580';
const DEV_SESSION_KEY = 'freq_dev_unlocked';

const FESTIVAL_LABELS: Record<string, string> = {
  christmas: '❄️ Snow + snowmen',
  newyear: '🎉 Confetti',
  lunarnewyear: '🏮 Lanterns',
  valentines: '💜 Hearts',
  eid: '🌙 Stars',
  holi: '🎨 Powder clouds',
  earthday: '🍃 Leaves',
  worldmusicday: '🎶 Notes',
  diwali: '🪔 Golden sparks',
  halloween: '🎃 Bats + embers',
};

const DESKTOP_HOTKEY_ROWS: { id: DesktopHotkeyAction; label: string; desc: string }[] = [
  { id: 'playPause', label: 'Play / Pause', desc: 'Works while FreQ is in the tray or another app is focused.' },
  { id: 'next', label: 'Next track', desc: 'Skip forward from anywhere.' },
  { id: 'prev', label: 'Previous track', desc: 'Skip back from anywhere.' },
  { id: 'miniPlayer', label: 'Toggle mini player', desc: 'Shrink FreQ into the floating player.' },
];

/** KeyboardEvent → Electron accelerator key, or null for unsupported keys. */
function acceleratorKey(e: KeyboardEvent): string | null {
  const code = e.code;
  if (/^Key[A-Z]$/.test(code)) return code.slice(3);
  if (/^Digit[0-9]$/.test(code)) return code.slice(5);
  if (/^F([1-9]|1[0-9]|2[0-4])$/.test(code)) return code;
  const map: Record<string, string> = {
    Space: 'Space',
    ArrowLeft: 'Left',
    ArrowRight: 'Right',
    ArrowUp: 'Up',
    ArrowDown: 'Down',
    MediaPlayPause: 'MediaPlayPause',
    MediaTrackNext: 'MediaNextTrack',
    MediaTrackPrevious: 'MediaPreviousTrack',
    MediaStop: 'MediaStop',
    Tab: 'Tab',
    Enter: 'Return',
    Backspace: 'Backspace',
    Delete: 'Delete',
    Insert: 'Insert',
    Home: 'Home',
    End: 'End',
    PageUp: 'PageUp',
    PageDown: 'PageDown',
    Minus: '-',
    Equal: '=',
    BracketLeft: '[',
    BracketRight: ']',
    Backslash: '\\',
    Semicolon: ';',
    Quote: "'",
    Comma: ',',
    Period: '.',
    Slash: '/',
    Backquote: '`',
  };
  return map[code] || null;
}

function prettyAccelerator(accelerator: string): string {
  if (!accelerator) return 'Not set';
  return accelerator
    .replace(/CommandOrControl|CmdOrCtrl/g, 'Ctrl')
    .replace(/Control/g, 'Ctrl')
    .split('+')
    .join(' + ');
}

const formatCacheBytes = (bytes: number): string => {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['KB', 'MB', 'GB'];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${value >= 10 ? Math.round(value) : value.toFixed(1)} ${units[unit]}`;
};

const FlavorSlider: React.FC<{
  label: string;
  valueLabel: string;
  min: number;
  max: number;
  step: number;
  value: number;
  onChange: (v: number) => void;
  minLabel?: string;
  maxLabel?: string;
}> = ({ label, valueLabel, min, max, step, value, onChange, minLabel, maxLabel }) => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: '7px' }}>
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
      <span style={{ fontSize: '12px', fontWeight: 550, color: 'var(--text-secondary)' }}>{label}</span>
      <span style={{ fontSize: '11.5px', fontWeight: 700, color: 'var(--text-primary)', fontVariantNumeric: 'tabular-nums' }}>
        {valueLabel}
      </span>
    </div>
    <FlatScrubber
      value={value}
      min={min}
      max={max}
      step={step}
      height={4}
      ariaLabel={label}
      onSeek={onChange}
    />
    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '10px', letterSpacing: '0.06em', textTransform: 'uppercase', color: 'var(--text-muted)' }}>
      <span>{minLabel ?? `${min.toFixed(2)}x`}</span>
      <span>{maxLabel ?? `${max.toFixed(2)}x`}</span>
    </div>
  </div>
);

interface SettingsViewProps {
  audioMode: AudioMode;
  onAudioModeChange: (mode: AudioMode) => void;
  likedCount: number;
  playlistCount: number;
  historyCount: number;
  onClearHistory: () => void;
  hasUpdate?: boolean;
  updateInfo?: any;
  updateChecking?: boolean;
  updateError?: string | null;
  updateIgnored?: boolean;
  updateDownloading?: boolean;
  updateProgress?: number;
  updateReady?: boolean;
  onDownloadUpdate?: () => void;
  onInstallUpdate?: () => void;
  onIgnoreUpdate?: () => void;
  onCheckUpdate?: () => void;
  duplicates?: DuplicateGroup[];
  onCleanDuplicates?: () => void;
  onExportJSON?: () => void;
  onExportM3U?: () => void;
  onImportFile?: (f: File) => void;
  region?: string;
  onRegionChange?: (code: string) => void;
  privateMode?: boolean;
  onTogglePrivate?: () => void;
  onOpenWhatsNew?: () => void;
  // Desktop integration (tray, notifications, global hotkeys, mini player, Discord RPC)
  closeToTray?: boolean;
  minimizeToTray?: boolean;
  trackNotifications?: boolean;
  hotkeysEnabled?: boolean;
  discordRpcEnabled?: boolean;
  desktopHotkeys?: Record<DesktopHotkeyAction, string>;
  onToggleDesktopPref?: (key: 'closeToTray' | 'minimizeToTray' | 'trackNotifications' | 'hotkeysEnabled' | 'discordRpcEnabled') => void;
  onChangeDesktopHotkey?: (action: DesktopHotkeyAction, accelerator: string) => void;
  onResetDesktopHotkeys?: () => void;
}

const SettingsViewComponent: React.FC<SettingsViewProps> = ({
  audioMode,
  onAudioModeChange,
  likedCount,
  playlistCount,
  historyCount,
  onClearHistory,
  hasUpdate,
  updateInfo,
  updateChecking,
  updateError,
  updateIgnored,
  updateDownloading,
  updateProgress,
  updateReady,
  onDownloadUpdate,
  onInstallUpdate,
  onIgnoreUpdate,
  onCheckUpdate,
  duplicates = [],
  onCleanDuplicates,
  onExportJSON,
  onExportM3U,
  onImportFile,
  region = 'IN',
  onRegionChange,
  privateMode = false,
  onTogglePrivate,
  onOpenWhatsNew,
  closeToTray = true,
  minimizeToTray = false,
  trackNotifications = true,
  hotkeysEnabled = true,
  discordRpcEnabled = true,
  desktopHotkeys,
  onToggleDesktopPref,
  onChangeDesktopHotkey,
  onResetDesktopHotkeys,
}) => {
  const [devUnlocked, setDevUnlocked] = React.useState<boolean>(() => {
    try {
      return sessionStorage.getItem(DEV_SESSION_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [passKeyInput, setPassKeyInput] = React.useState('');
  const [passKeyError, setPassKeyError] = React.useState<string | null>(null);
  const [devNotice, setDevNotice] = React.useState<string | null>(null);

  const handleUnlockDev = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (passKeyInput.trim() === DEV_PASSKEY) {
      setDevUnlocked(true);
      setPassKeyError(null);
      setPassKeyInput('');
      setDevNotice(null);
      try {
        sessionStorage.setItem(DEV_SESSION_KEY, '1');
      } catch {}
    } else {
      setPassKeyError('Incorrect pass key. Access denied.');
    }
  };

  const [seasonPreviewId, setSeasonPreviewId] = React.useState<string | null>(() => getSeasonPreview());
  const [greetOnPreviewSwitch, setGreetOnPreviewSwitch] = React.useState(true);
  const [sourceSim, setSourceSim] = React.useState<SourceSimMap>(() => getSourceSimulations());

  const handleLockDev = () => {
    setDevUnlocked(false);
    setPassKeyInput('');
    setPassKeyError(null);
    setDevNotice(null);
    resetSourceSimulations();
    setSeasonPreview(null);
    setSourceSim(getSourceSimulations());
    setSeasonPreviewId(null);
    try {
      sessionStorage.removeItem(DEV_SESSION_KEY);
    } catch {}
  };

  const hyperMode = useHyperMode();
  const [snrRate, setSnrRate] = React.useState(() => audioEngine.getSnrRate());
  const [snrReverb, setSnrReverb] = React.useState(() => audioEngine.getSnrReverb());
  const [nightcoreRate, setNightcoreRate] = React.useState(() => audioEngine.getNightcoreRate());
  const [bassBoost, setBassBoost] = React.useState(() => audioEngine.getBassBoost());
  const [stereoWidth, setStereoWidth] = React.useState(() => audioEngine.getStereoWidth());
  const [hdClarity, setHdClarity] = React.useState(() => audioEngine.getHdClarity());
  const [shortcuts, setShortcuts] = React.useState(() => libraryStore.getShortcuts());
  const [recording, setRecording] = React.useState<ShortcutAction | null>(null);
  const [recordingHotkey, setRecordingHotkey] = React.useState<DesktopHotkeyAction | null>(null);
  const [hotkeyNotice, setHotkeyNotice] = React.useState<string | null>(null);
  const [themeId, setThemeId] = React.useState(() => getThemeId());
  const [customThemes, setCustomThemes] = React.useState<CustomTheme[]>(() => listCustomThemes());
  const [themeNotice, setThemeNotice] = React.useState<{ kind: 'success' | 'error'; text: string } | null>(null);
  const [pendingDeleteThemeId, setPendingDeleteThemeId] = React.useState<string | null>(null);
  const [studioOpen, setStudioOpen] = React.useState(false);
  const [editingTheme, setEditingTheme] = React.useState<CustomTheme | null>(null);
  const themeFileInputRef = React.useRef<HTMLInputElement | null>(null);
  const [colorMode, setColorModeState] = React.useState<ColorMode>(() => getColorMode());
  const [resolvedMode, setResolvedMode] = React.useState<'dark' | 'light'>(() => resolveColorMode());
  const [seasonalOn, setSeasonalOn] = React.useState<boolean>(() => getSeasonalEnabled());
  const isCustomTheme = themeId.startsWith('custom:');
  const activeCustomTheme = isCustomTheme ? customThemes.find(t => t.id === themeId) || null : null;
  const pickMode = (m: ColorMode) => {
    if (getThemeId().startsWith('custom:')) return;
    setColorMode(m);
    setColorModeState(m);
    setResolvedMode(resolveColorMode(m));
  };
  const toggleSeasonal = () => {
    const next = !seasonalOn;
    setSeasonalEnabled(next);
    setSeasonalOn(next);
  };
  // "Active now: Christmas, until Dec 30" / "Simulating in Developer mode: Holi"
  const activeSeasonNow = React.useMemo(() => getActiveSeason(), [seasonPreviewId]);
  const seasonLine = React.useMemo(() => getSeasonStatusLine(), [seasonPreviewId]);

  React.useEffect(() => {
    const onMode = () => {
      setColorModeState(getColorMode());
      setResolvedMode(resolveColorMode());
    };
    const onTheme = () => {
      setThemeId(getThemeId());
      setCustomThemes(listCustomThemes());
    };
    const onSeasonal = () => setSeasonalOn(getSeasonalEnabled());
    const onSeasonPreview = () => setSeasonPreviewId(getSeasonPreview());
    const onSourceSim = () => setSourceSim(getSourceSimulations());
    window.addEventListener(MODE_EVENT, onMode);
    window.addEventListener(THEME_EVENT, onTheme);
    window.addEventListener(SEASONAL_EVENT, onSeasonal);
    window.addEventListener(SEASON_PREVIEW_EVENT, onSeasonPreview);
    window.addEventListener(SOURCE_SIM_EVENT, onSourceSim);
    return () => {
      window.removeEventListener(MODE_EVENT, onMode);
      window.removeEventListener(THEME_EVENT, onTheme);
      window.removeEventListener(SEASONAL_EVENT, onSeasonal);
      window.removeEventListener(SEASON_PREVIEW_EVENT, onSeasonPreview);
      window.removeEventListener(SOURCE_SIM_EVENT, onSourceSim);
    };
  }, []);
  const [cacheInfo, setCacheInfo] = React.useState<{ files: number; bytes: number } | null>(null);
  const [cacheClearing, setCacheClearing] = React.useState(false);
  const [sourceRows, setSourceRows] = React.useState<SourceHealthRow[] | null>(null);
  const [healthChecking, setHealthChecking] = React.useState(false);
  const [ytDlpUpdating, setYtDlpUpdating] = React.useState(false);
  const ytDlpStatus = sourceRows?.find(r => r.id === 'ytdlp')?.ytDlp ?? null;
  const hasSimulatedSource = SOURCE_DEFS.some(d => sourceSim[d.id] !== 'real');

  const refreshSourceHealth = React.useCallback(async () => {
    setHealthChecking(true);
    try {
      setSourceRows(await checkSourceHealth());
    } catch {
      setSourceRows(null);
    }
    setHealthChecking(false);
  }, []);

  React.useEffect(() => {
    if (devUnlocked) void refreshSourceHealth();
  }, [devUnlocked, refreshSourceHealth]);

  const [discordStatus, setDiscordStatus] = React.useState<{ isConnected: boolean; isEnabled: boolean } | null>(null);

  React.useEffect(() => {
    const api = window.electronAPI;
    if (!api?.getDiscordStatus) {
      setDiscordStatus(null);
      return;
    }
    let alive = true;
    const poll = () => {
      api.getDiscordStatus()
        .then(st => {
          if (alive) setDiscordStatus({ isConnected: !!st.isConnected, isEnabled: !!st.isEnabled });
        })
        .catch(() => {
          if (alive) setDiscordStatus(null);
        });
    };
    poll();
    const timer = discordRpcEnabled ? window.setTimeout(poll, 1200) : 0;
    return () => {
      alive = false;
      if (timer) window.clearTimeout(timer);
    };
  }, [discordRpcEnabled]);

  const handleSetSourceSim = (id: SourceId, mode: SourceSimMode) => {
    setSourceSim(setSourceSimulation(id, mode));
    void refreshSourceHealth();
  };

  const handleResetSourceSims = () => {
    setSourceSim(resetSourceSimulations());
    void refreshSourceHealth();
  };

  const handlePickSeasonSim = (id: string | null) => {
    setSeasonPreview(id);
    setSeasonPreviewId(id);
    if (id && id !== 'off' && greetOnPreviewSwitch) {
      previewSeasonGreeting(id);
    }
  };

  const handleUpdateYtDlp = async () => {
    const api = window.electronAPI;
    if (!api?.checkYtDlpUpdate || ytDlpUpdating) return;
    setYtDlpUpdating(true);
    try {
      await api.checkYtDlpUpdate();
    } catch {}
    setYtDlpUpdating(false);
    await refreshSourceHealth();
  };

  const pickTheme = (id: string) => {
    setPendingDeleteThemeId(null);
    setThemeNotice(null);
    applyTheme(id);
    setThemeId(getThemeId());
    setCustomThemes(listCustomThemes());
  };

  const handleStudioSave = (saved: CustomTheme) => {
    const { replaced } = upsertCustomTheme(saved);
    setCustomThemes(listCustomThemes());
    applyTheme(saved.id);
    setThemeId(saved.id);
    setStudioOpen(false);
    setEditingTheme(null);
    setThemeNotice({
      kind: 'success',
      text: `${replaced ? 'Updated' : 'Created'} “${saved.name}” and applied it across FreQ.`,
    });
  };

  const handleThemeFile = async (file: File | null | undefined) => {
    if (!file) return;
    setPendingDeleteThemeId(null);
    try {
      if (file.size > 1_000_000) {
        throw new Error('Theme file is too large (max 260 KB).');
      }
      const text = await file.text();
      const parsed = parseCustomThemeFile(text);
      const { replaced } = upsertCustomTheme(parsed);
      setCustomThemes(listCustomThemes());
      applyTheme(parsed.id);
      setThemeId(parsed.id);
      setThemeNotice({
        kind: 'success',
        text: `${replaced ? 'Replaced' : 'Imported'} “${parsed.name}” and applied it across FreQ.`,
      });
    } catch (err) {
      setThemeNotice({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Could not import that theme file.',
      });
    } finally {
      if (themeFileInputRef.current) themeFileInputRef.current.value = '';
    }
  };

  const copyStarterTheme = async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(STARTER_THEME_JSON);
      } else {
        const area = document.createElement('textarea');
        area.value = STARTER_THEME_JSON;
        area.setAttribute('readonly', '');
        area.style.position = 'fixed';
        area.style.opacity = '0';
        document.body.appendChild(area);
        area.select();
        const ok = document.execCommand('copy');
        document.body.removeChild(area);
        if (!ok) throw new Error('copy failed');
      }
      setThemeNotice({
        kind: 'success',
        text: 'Starter JSON copied. Paste it into Claude and describe the palette, mood and typography you want.',
      });
    } catch {
      setThemeNotice({
        kind: 'error',
        text: 'Could not copy automatically. Copy the starter format from docs/CUSTOM-THEMES.md instead.',
      });
    }
  };

  const confirmDeleteTheme = (theme: CustomTheme) => {
    const wasActive = themeId === theme.id;
    deleteCustomTheme(theme.id);
    setCustomThemes(listCustomThemes());
    setPendingDeleteThemeId(null);
    if (wasActive) {
      const fallbackId = getThemeId();
      applyTheme(fallbackId);
      setThemeId(fallbackId);
      setThemeNotice({
        kind: 'success',
        text: `Deleted “${theme.name}”. Reverted to the ${getThemePreset(fallbackId).name} accent theme.`,
      });
    } else {
      setThemeNotice({ kind: 'success', text: `Deleted “${theme.name}”.` });
    }
  };

  // Installer files left behind by the updater. FreQ sweeps them on startup;
  // this row reports the result and lets the user reclaim space immediately.
  const refreshCacheInfo = () => {
    const api = window.electronAPI;
    if (!api?.getUpdateCacheInfo) {
      setCacheInfo(null);
      return;
    }
    api.getUpdateCacheInfo().then(setCacheInfo).catch(() => setCacheInfo(null));
  };

  React.useEffect(() => {
    refreshCacheInfo();
  }, []);

  const handleClearCache = async () => {
    const api = window.electronAPI;
    if (!api?.clearUpdateCache) return;
    setCacheClearing(true);
    try {
      await api.clearUpdateCache();
    } catch {
      // A locked file simply gets retried on the next launch.
    }
    setCacheClearing(false);
    refreshCacheInfo();
  };

  // The HD 3D / QHD 4D chip lives in the player bar and rewrites both sliders,
  // so keep these controls in sync while Settings stays open.
  React.useEffect(() => {
    const sync = () => {
      setHdClarity(audioEngine.getHdClarity());
      setStereoWidth(audioEngine.getStereoWidth());
    };
    window.addEventListener(QUALITY_PRESET_EVENT, sync);
    return () => window.removeEventListener(QUALITY_PRESET_EVENT, sync);
  }, []);

  // Key capture for remapping (capture phase beats the global handler).
  React.useEffect(() => {
    if (!recording) return;
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.code === 'Escape') {
        setRecording(null);
        return;
      }
      libraryStore.setShortcut(recording, { code: e.code, ctrl: !!(e.ctrlKey || e.metaKey) });
      setShortcuts(libraryStore.getShortcuts());
      setRecording(null);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [recording]);

  // Capture a system-wide hotkey. Global accelerators need a real modifier,
  // otherwise Windows would swallow ordinary typing everywhere.
  React.useEffect(() => {
    if (!recordingHotkey) return;
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.code === 'Escape') {
        setRecordingHotkey(null);
        setHotkeyNotice(null);
        return;
      }
      const key = acceleratorKey(e);
      if (!key) return;
      const mods: string[] = [];
      if (e.ctrlKey || e.metaKey) mods.push('CommandOrControl');
      if (e.altKey) mods.push('Alt');
      if (e.shiftKey) mods.push('Shift');
      if (mods.length === 0) {
        setHotkeyNotice('Hold Ctrl, Alt or Shift as well.');
        return;
      }
      onChangeDesktopHotkey?.(recordingHotkey, [...mods, key].join('+'));
      setHotkeyNotice(null);
      setRecordingHotkey(null);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [recordingHotkey, onChangeDesktopHotkey]);

  const renderDesktopToggle = (
    title: string,
    desc: string,
    value: boolean,
    onClick?: () => void,
  ) => (
    <button
      type="button"
      className="fq-set-row"
      onClick={onClick}
      title={desc}
      style={{ textAlign: 'left', cursor: onClick ? 'pointer' : 'default' }}
    >
      <span style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '2px' }}>
        <span style={{ fontSize: '12.5px', fontWeight: 600, color: 'var(--text-primary)' }}>{title}</span>
        <span style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>{desc}</span>
      </span>
      <span className="fq-switch" style={{ background: value ? 'var(--accent-cyan)' : 'rgba(var(--ink-rgb), 0.14)' }}>
        <i style={{ left: value ? '19px' : '2px', background: value ? 'var(--accent-ink)' : '#fff' }} />
      </span>
    </button>
  );

  return (
    <div className="fq-view view-enter" style={{ display: 'flex', flexDirection: 'column', gap: '26px', paddingTop: '18px' }}>
      <header className="fq-page-head" style={{ paddingBottom: 0 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
          <span className="fq-kicker">Preferences</span>
          <h1 className="fq-h1">Settings</h1>
        </div>
      </header>

      <div className="fq-settings">
        {/* Update */}
        <section className={`fq-set-section${hasUpdate ? ' is-alert' : ''}`}>
          <div className="fq-set-head">
            <span className="fq-set-icon" style={hasUpdate ? { color: 'var(--danger-text)', borderColor: 'rgba(248,113,113,0.3)', background: 'rgba(248,113,113,0.1)' } : undefined}>
              {hasUpdate ? <DownloadCloud size={16} /> : <RefreshCw size={16} />}
            </span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <h2 className="fq-set-title">Software update</h2>
              <p
                title={updateError || undefined}
                className="fq-set-desc"
                style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
              >
                {hasUpdate
                  ? updateReady
                    ? `Version ${updateInfo?.version || 'unknown'} is ready to install.`
                    : `Version ${updateInfo?.version || 'unknown'} is available.`
                  : updateChecking
                    ? 'Checking GitHub releases…'
                    : updateError
                      ? 'Could not check for updates. Try again.'
                      : updateIgnored
                        ? 'Update skipped. Check again whenever you like.'
                        : 'FreQ is up to date.'}
              </p>
            </div>

            {!hasUpdate && (
              <div style={{ display: 'flex', gap: '8px' }}>
                {onOpenWhatsNew && (
                  <button className="fq-btn" onClick={onOpenWhatsNew} title="View release notes and what's new">
                    <Sparkles size={13} color="var(--accent-cyan)" /> What's new
                  </button>
                )}
                <button className="fq-btn" onClick={onCheckUpdate} disabled={updateChecking}>
                  <RefreshCw size={13} style={{ animation: updateChecking ? 'freqSpin 0.9s linear infinite' : 'none' }} />
                  {updateChecking ? 'Checking…' : 'Check'}
                </button>
              </div>
            )}

            {hasUpdate && !updateDownloading && !updateReady && (
              <div style={{ display: 'flex', gap: '8px' }}>
                <button className="fq-btn fq-btn-ghost" onClick={onIgnoreUpdate}>Ignore</button>
                <button className="fq-btn fq-btn-primary" onClick={onDownloadUpdate}>Download</button>
              </div>
            )}

            {hasUpdate && updateDownloading && !updateReady && (
              <span className="fq-chip" style={{ color: 'var(--text-primary)' }}>
                {updateProgress ? `${Math.round(updateProgress)}%` : 'Downloading…'}
              </span>
            )}

            {hasUpdate && updateReady && (
              <button className="fq-btn fq-btn-primary" onClick={onInstallUpdate}>
                <Check size={13} />
                Restart & install
              </button>
            )}
          </div>

          {hasUpdate && updateDownloading && (
            <div style={{ height: '3px', borderRadius: '2px', background: 'rgba(var(--ink-rgb), 0.08)', overflow: 'hidden' }}>
              <div style={{ height: '100%', width: `${updateProgress || 0}%`, background: 'var(--accent-cyan)', transition: 'width 0.25s ease' }} />
            </div>
          )}

          {/* Installer cache — swept automatically once an update is applied. */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '12px',
              paddingTop: '12px',
              borderTop: '1px solid var(--line)',
            }}
          >
            <div style={{ display: 'flex', flexDirection: 'column', gap: '3px', minWidth: 0 }}>
              <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-primary)' }}>
                Downloaded installers
              </span>
              <span style={{ fontSize: '11px', color: 'var(--text-muted)', lineHeight: 1.45 }}>
                {cacheInfo === null
                  ? 'Checking…'
                  : cacheInfo.files > 0
                    ? `${formatCacheBytes(cacheInfo.bytes)} left over — removed automatically after an update finishes.`
                    : 'Nothing left behind. FreQ deletes installers once they are applied.'}
              </span>
            </div>
            <button
              className="fq-btn"
              onClick={handleClearCache}
              disabled={cacheClearing || !cacheInfo || cacheInfo.files === 0}
              style={{ flexShrink: 0 }}
            >
              {cacheClearing ? 'Clearing…' : 'Clear'}
            </button>
          </div>
        </section>

        {/* Audio flavors */}
        <section className="fq-set-section">
          <div className="fq-set-head">
            <span className="fq-set-icon"><Volume2 size={16} /></span>
            <div style={{ flex: 1 }}>
              <h2 className="fq-set-title">Audio engine</h2>
              <p className="fq-set-desc">
                {hyperMode
                  ? 'DSP effects and flavour processing are bypassed while Hyper Mode is active.'
                  : 'Tune each flavour. Switch between SnR, Normal and Nightcore from the rail or player.'}
              </p>
            </div>
            <span className="fq-chip fq-chip-accent">{hyperMode ? 'HYPER · BYPASSED' : audioMode}</span>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
              gap: '20px 36px',
              opacity: hyperMode ? 0.42 : 1,
              pointerEvents: hyperMode ? 'none' : undefined,
            }}
          >
            <FlavorSlider
              label="Bass booster (sub & punch)"
              valueLabel={bassBoost <= 0 ? 'Off' : '+' + Math.round(bassBoost * 24) + ' dB'}
              min={0}
              max={1}
              step={0.04}
              minLabel="Off"
              maxLabel="+24 dB"
              value={bassBoost}
              onChange={v => {
                setBassBoost(v);
                audioEngine.setBassBoost(v);
                libraryStore.setBassBoost(v);
              }}
            />
            <FlavorSlider
              label="HD definition & clarity"
              valueLabel={hdClarity <= 0 ? 'Off' : Math.round(hdClarity * 100) + '%'}
              min={0}
              max={1}
              step={0.05}
              minLabel="Off"
              maxLabel="Ultra HD"
              value={hdClarity}
              onChange={v => {
                setHdClarity(v);
                audioEngine.setHdClarity(v);
                libraryStore.setHdClarity(v);
              }}
            />
            <FlavorSlider
              label="3D stereo spatializer"
              valueLabel={stereoWidth <= 0 ? 'Off' : Math.round(stereoWidth * 100) + '%'}
              min={0}
              max={1}
              step={0.05}
              minLabel="Normal"
              maxLabel="Ultra-wide"
              value={stereoWidth}
              onChange={v => {
                setStereoWidth(v);
                audioEngine.setStereoWidth(v);
                libraryStore.setStereoWidth(v);
              }}
            />
            <FlavorSlider
              label="SnR tempo"
              valueLabel={snrRate.toFixed(2) + 'x'}
              min={0.5}
              max={1.0}
              step={0.05}
              minLabel="0.50x"
              maxLabel="1.00x"
              value={snrRate}
              onChange={v => {
                setSnrRate(v);
                audioEngine.setSnrRate(v);
                libraryStore.setSnrRate(v);
              }}
            />
            <FlavorSlider
              label="SnR reverb"
              valueLabel={Math.round(snrReverb * 100) + '%'}
              min={0}
              max={1}
              step={0.1}
              minLabel="Dry"
              maxLabel="Lush"
              value={snrReverb}
              onChange={v => {
                setSnrReverb(v);
                audioEngine.setSnrReverb(v);
                libraryStore.setSnrReverb(v);
              }}
            />
            <FlavorSlider
              label="Nightcore speed"
              valueLabel={nightcoreRate.toFixed(1) + 'x'}
              min={1.0}
              max={1.5}
              step={0.1}
              minLabel="1.0x"
              maxLabel="1.5x"
              value={nightcoreRate}
              onChange={v => {
                setNightcoreRate(v);
                audioEngine.setNightcoreRate(v);
                libraryStore.setNightcoreRate(v);
              }}
            />
          </div>

          <p className="fq-set-desc">
            Bass booster, HD definition and 3D spatialisation apply across every flavour with a zero-distortion limiter.
          </p>
        </section>

        {/* Appearance */}
        <section className="fq-set-section">
          <div className="fq-set-head">
            <span className="fq-set-icon"><Sun size={16} /></span>
            <div style={{ flex: 1 }}>
              <h2 className="fq-set-title">Appearance</h2>
              <p className="fq-set-desc">Dark, light, or follow your device. Every accent colour below works in both.</p>
            </div>
            <span className="fq-chip fq-chip-accent">
              {isCustomTheme
                ? `Custom · ${activeCustomTheme?.appearance === 'light' ? 'Light' : 'Dark'}`
                : colorMode === 'auto' ? `Auto · ${resolvedMode === 'light' ? 'Light' : 'Dark'}` : colorMode === 'light' ? 'Light' : 'Dark'}
            </span>
          </div>
          <div className="fq-mode-seg" role="radiogroup" aria-label="Colour mode">
            {([
              { id: 'dark', label: 'Dark', Icon: Moon },
              { id: 'light', label: 'Light', Icon: Sun },
              { id: 'auto', label: 'Auto (device)', Icon: Laptop2 },
            ] as const).map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={colorMode === id}
                disabled={isCustomTheme}
                title={isCustomTheme ? 'Switch to a built-in accent theme to unlock Dark / Light / Auto' : undefined}
                className={`fq-mode-btn${colorMode === id ? ' is-active' : ''}`}
                onClick={() => pickMode(id)}
              >
                <Icon size={15} /> {label}
              </button>
            ))}
          </div>
          {isCustomTheme && (
            <p className="fq-mode-note">
              The custom theme “{activeCustomTheme?.name || getThemePreset(themeId).name}” defines its own dark or light appearance. Pick a built-in accent theme below to unlock Dark / Light / Auto.
            </p>
          )}

          <div style={{ marginTop: '14px', paddingTop: '14px', borderTop: '1px solid var(--line)', display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <button
              type="button"
              className="fq-set-row"
              onClick={toggleSeasonal}
              role="switch"
              aria-checked={seasonalOn}
              style={{ textAlign: 'left', cursor: 'pointer' }}
            >
              <span style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <Snowflake size={15} color={seasonalOn ? 'var(--accent-cyan)' : 'var(--text-muted)'} />
                <span style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '2px' }}>
                  <span style={{ fontSize: '12.5px', fontWeight: 600, color: 'var(--text-primary)' }}>Seasonal effects</span>
                  {seasonLine && (
                    <span style={{ fontSize: '11.5px', fontWeight: 600, color: seasonalOn ? 'var(--accent-cyan)' : 'var(--text-muted)' }}>{seasonLine}</span>
                  )}
                </span>
              </span>
              <span className="fq-switch" style={{ background: seasonalOn ? 'var(--accent-cyan)' : 'rgba(var(--ink-rgb), 0.14)' }}>
                <i style={{ left: seasonalOn ? '19px' : '2px', background: seasonalOn ? 'var(--accent-ink)' : '#fff' }} />
              </span>
            </button>
          </div>
        </section>

        {/* Accent theme */}
        <section className="fq-set-section">
          <div className="fq-set-head">
            <span className="fq-set-icon"><Palette size={16} /></span>
            <div style={{ flex: 1 }}>
              <h2 className="fq-set-title">Accent theme</h2>
              <p className="fq-set-desc">Pick the signal colour that tints controls, highlights and lyrics — calibrated for both dark and light.</p>
            </div>
            <span className="fq-chip fq-chip-accent">{activeCustomTheme?.name || getThemePreset(themeId).name}</span>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px' }}>
            {THEME_PRESETS.map(t => {
              const active = t.id === themeId;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => pickTheme(t.id)}
                  title={t.name}
                  aria-label={`${t.name} accent`}
                  aria-pressed={active}
                  style={{
                    width: '38px',
                    height: '38px',
                    borderRadius: '50%',
                    background: t.accent,
                    border: t.id === 'white'
                      ? '2px solid rgba(var(--ink-rgb), 0.22)'
                      : active
                        ? '2px solid transparent'
                        : '2px solid rgba(var(--ink-rgb), 0.14)',
                    boxShadow: active
                      ? `0 0 0 2px var(--surface-primary), 0 0 0 4.5px rgba(${t.rgb}, 0.92), 0 6px 18px rgba(${t.rgb}, 0.42)`
                      : '0 2px 6px rgba(0, 0, 0, 0.12)',
                    display: 'grid',
                    placeItems: 'center',
                    cursor: 'pointer',
                    transition: 'transform var(--transition-fast), box-shadow var(--transition-fast), border-color var(--transition-fast)',
                    transform: active ? 'scale(1.08)' : 'none',
                  }}
                >
                  {active && <Check size={16} strokeWidth={3} color={t.ink} />}
                </button>
              );
            })}
          </div>
        </section>

        {/* Custom themes */}
        <section className="fq-set-section">
          <div className="fq-set-head">
            <span className="fq-set-icon"><Sparkles size={16} /></span>
            <div style={{ flex: 1 }}>
              <h2 className="fq-set-title">Custom themes</h2>
              <p className="fq-set-desc">Upload a theme file or customize colors, flowers, particles, fonts, icons and brand badges right inside FreQ.</p>
            </div>
            <span className="fq-chip fq-chip-accent">{customThemes.length} themes</span>
          </div>

          <div className="fq-custom-theme-toolbar">
            <input
              ref={themeFileInputRef}
              type="file"
              accept=".json,application/json"
              hidden
              onChange={e => {
                const file = e.target.files?.[0];
                void handleThemeFile(file);
              }}
            />
            <button
              type="button"
              className="fq-btn fq-btn-primary"
              onClick={() => {
                setEditingTheme(null);
                setStudioOpen(true);
                setThemeNotice(null);
              }}
            >
              <Wand2 size={14} /> Create / customize
            </button>
            <button
              type="button"
              className="fq-btn fq-btn-ghost"
              onClick={() => themeFileInputRef.current?.click()}
            >
              <FileUp size={14} /> Import theme file
            </button>
            <button
              type="button"
              className="fq-btn fq-btn-ghost"
              onClick={() => void copyStarterTheme()}
            >
              <Copy size={14} /> Copy starter JSON
            </button>
            <span className="fq-custom-theme-hint" style={{ marginLeft: 'auto' }}>Format: freq-theme v1 / v2</span>
          </div>

          <p className="fq-custom-theme-hint" style={{ margin: 0 }}>
            Build a custom theme in <strong style={{ color: 'var(--text-secondary)' }}>Theme Studio</strong> or import any <code>.freq-theme.json</code> file. Themes support colors, flowers, particles, fonts, icons and custom badges.
          </p>

          {studioOpen && (
            <ThemeStudioPanel
              key={editingTheme?.id || 'new-theme'}
              initialTheme={editingTheme}
              onSave={handleStudioSave}
              onClose={() => {
                setStudioOpen(false);
                setEditingTheme(null);
              }}
            />
          )}

          {themeNotice && (
            <div
              className={`fq-custom-theme-notice is-${themeNotice.kind}`}
              role={themeNotice.kind === 'error' ? 'alert' : 'status'}
            >
              {themeNotice.kind === 'error'
                ? <AlertTriangle size={14} style={{ flexShrink: 0, marginTop: 1 }} />
                : <Check size={14} style={{ flexShrink: 0, marginTop: 1 }} />}
              <span>{themeNotice.text}</span>
            </div>
          )}

          {customThemes.length === 0 ? (
            <div className="fq-custom-theme-empty">
              No custom themes yet. Copy the starter JSON, ask Claude to design a theme in that format, save it as a <code>.json</code> file and import it above. Imported themes stay on this device and work alongside the built-in accent themes.
            </div>
          ) : (
            <div className="fq-custom-theme-grid">
              {customThemes.map(theme => {
                const active = theme.id === themeId;
                const confirming = pendingDeleteThemeId === theme.id;
                const palette = theme.colors;
                return (
                  <div key={theme.id} className={`fq-custom-theme-card${active ? ' is-active' : ''}`}>
                    <button
                      type="button"
                      className="fq-custom-theme-pick"
                      onClick={() => pickTheme(theme.id)}
                      aria-pressed={active}
                      title={`Apply ${theme.name}`}
                    >
                      <span
                        className="fq-custom-theme-preview"
                        style={{ background: palette.background }}
                        aria-hidden="true"
                      >
                        <span
                          className="fq-custom-theme-preview-surface"
                          style={{
                            background: palette.surface,
                            borderColor: palette.line || 'rgba(127, 127, 127, 0.25)',
                          }}
                        >
                          <span className="fq-custom-theme-preview-line" style={{ background: palette.text }} />
                          <span className="fq-custom-theme-preview-line is-short" style={{ background: palette.textSecondary || palette.text }} />
                        </span>
                        <span
                          className="fq-custom-theme-preview-accent"
                          style={{ background: palette.accent, borderColor: palette.background }}
                        />
                      </span>
                      <span className="fq-custom-theme-info">
                        <span className="fq-custom-theme-name">
                          {theme.name}
                          {active && <Check size={13} strokeWidth={3} color="var(--accent-cyan)" />}
                        </span>
                        <span className="fq-custom-theme-meta">
                          {theme.appearance === 'light' ? 'Light' : 'Dark'}
                          {theme.author ? ` · ${theme.author}` : ''}
                          {active ? ' · Active' : ''}
                        </span>
                        {theme.description && (
                          <span className="fq-custom-theme-desc">{theme.description}</span>
                        )}
                      </span>
                    </button>
                    {confirming ? (
                      <div className="fq-custom-theme-confirm" role="group" aria-label={`Delete ${theme.name}`}>
                        <button
                          type="button"
                          className="fq-custom-theme-confirm-btn is-danger"
                          onClick={() => confirmDeleteTheme(theme)}
                        >
                          Delete
                        </button>
                        <button
                          type="button"
                          className="fq-custom-theme-confirm-btn"
                          onClick={() => setPendingDeleteThemeId(null)}
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <div className="fq-custom-theme-actions">
                        <button
                          type="button"
                          className="fq-custom-theme-icon-btn"
                          onClick={() => {
                            setPendingDeleteThemeId(null);
                            setEditingTheme(theme);
                            setStudioOpen(true);
                            setThemeNotice(null);
                          }}
                          aria-label={`Customize ${theme.name}`}
                          title={`Customize ${theme.name}`}
                        >
                          <Pencil size={13} />
                        </button>
                        <button
                          type="button"
                          className="fq-custom-theme-icon-btn"
                          onClick={() => triggerThemeDownload(theme, theme.slug)}
                          aria-label={`Export ${theme.name}`}
                          title={`Export ${theme.name} JSON`}
                        >
                          <Download size={13} />
                        </button>
                        <button
                          type="button"
                          className="fq-custom-theme-icon-btn is-danger"
                          onClick={() => setPendingDeleteThemeId(theme.id)}
                          aria-label={`Delete ${theme.name}`}
                          title={`Delete ${theme.name}`}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Region */}
        <section className="fq-set-section">
          <div className="fq-set-head">
            <span className="fq-set-icon"><Globe2 size={16} /></span>
            <div style={{ flex: 1 }}>
              <h2 className="fq-set-title">Listening region</h2>
              <p className="fq-set-desc">
                Home suggestions follow your country — currently <strong style={{ color: 'var(--text-primary)', fontWeight: 600 }}>{regionDef(region).name}</strong>.
              </p>
            </div>
            <select className="fq-select" value={region} onChange={e => onRegionChange?.(e.target.value)} aria-label="Listening region">
              {REGIONS.map(r => (
                <option key={r.code} value={r.code}>{r.name}</option>
              ))}
            </select>
          </div>
        </section>

        {/* Google Account & Drive Sync */}
        <GoogleSyncCard />

        {/* Data & privacy */}
        <section className="fq-set-section">
          <div className="fq-set-head">
            <span className="fq-set-icon"><HardDrive size={16} /></span>
            <div style={{ flex: 1 }}>
              <h2 className="fq-set-title">Data & privacy</h2>
              <p className="fq-set-desc">Everything lives on this machine in freq_library.json.</p>
            </div>
            <ShieldCheck size={15} color="var(--accent-cyan)" />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '12px' }}>
            {[
              { value: likedCount, label: 'Liked songs' },
              { value: playlistCount, label: 'Playlists' },
              { value: historyCount, label: 'History entries' },
            ].map(s => (
              <div key={s.label} style={{ padding: '12px 16px', borderRadius: '12px', border: '1px solid var(--line)', background: 'rgba(var(--ink-rgb), 0.02)' }}>
                <div className="fq-stat-value" style={{ fontSize: '26px' }}>{s.value}</div>
                <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '4px' }}>{s.label}</div>
              </div>
            ))}
          </div>

          <button
            className="fq-set-row"
            onClick={onTogglePrivate}
            title="Pause history, stats and Discord track presence"
            style={{ textAlign: 'left' }}
          >
            <span style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '2px' }}>
              <span style={{ fontSize: '12.5px', fontWeight: 600, color: 'var(--text-primary)' }}>Private listening</span>
              <span style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>No history, no stats, Discord shows browsing</span>
            </span>
            <span className="fq-switch" style={{ background: privateMode ? 'var(--accent-cyan)' : 'rgba(var(--ink-rgb), 0.14)' }}>
              <i style={{ left: privateMode ? '19px' : '2px', background: privateMode ? 'var(--accent-ink)' : '#fff' }} />
            </span>
          </button>

          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button className="fq-btn" onClick={onExportJSON} title="Download your library as JSON">
              <FileDown size={13} /> Export JSON
            </button>
            <button className="fq-btn" onClick={onExportM3U} title="Download your library as M3U">
              <FileDown size={13} /> Export M3U
            </button>
            <label className="fq-btn" title="Import a FreQ JSON or M3U file" style={{ cursor: 'pointer' }}>
              <FileUp size={13} /> Import
              <input
                type="file"
                accept=".json,.m3u,.m3u8,application/json,audio/x-mpegurl"
                style={{ display: 'none' }}
                onChange={e => {
                  const f = e.target.files?.[0];
                  if (f) onImportFile?.(f);
                  e.target.value = '';
                }}
              />
            </label>
          </div>

          <div className="fq-set-row">
            <span style={{ display: 'flex', alignItems: 'center', gap: '9px', minWidth: 0 }}>
              <Copy size={14} color="var(--text-muted)" />
              <span style={{ fontSize: '12.5px', color: 'var(--text-primary)', fontWeight: 550 }}>
                {duplicates.length === 0
                  ? 'No duplicate songs found'
                  : `${duplicates.length} duplicated song${duplicates.length === 1 ? '' : 's'}`}
              </span>
            </span>
            {duplicates.length > 0 && (
              <button className="fq-btn" onClick={onCleanDuplicates}>Remove duplicates</button>
            )}
          </div>

          {duplicates.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '3px', maxHeight: '150px', overflowY: 'auto', padding: '0 4px' }}>
              {duplicates.slice(0, 10).map(d => (
                <span key={d.key} className="fq-tsub">
                  {d.title} — {d.artist} <span style={{ color: 'var(--text-muted)' }}>× {d.copies}</span>
                </span>
              ))}
            </div>
          )}

          <button
            onClick={onClearHistory}
            className="fq-btn"
            style={{ alignSelf: 'flex-start', color: 'var(--danger-text)', borderColor: 'rgba(248,113,113,0.26)', background: 'rgba(248,113,113,0.07)' }}
          >
            Clear listening & search history
          </button>
        </section>

        {/* Shortcuts */}
        <section className="fq-set-section">
          <div className="fq-set-head">
            <span className="fq-set-icon"><Monitor size={16} /></span>
            <div style={{ flex: 1 }}>
              <h2 className="fq-set-title">Desktop integration</h2>
              <p className="fq-set-desc">Live in the tray, control playback from the taskbar, and keep FreQ close while you work.</p>
            </div>
            <button
              className="fq-btn fq-btn-ghost"
              onClick={onResetDesktopHotkeys}
              title="Restore the default global hotkeys"
            >
              Reset hotkeys
            </button>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '8px' }}>
            {renderDesktopToggle(
              'Keep playing in the tray',
              'Closing the window hides it instead of quitting.',
              closeToTray,
              () => onToggleDesktopPref?.('closeToTray'),
            )}
            {renderDesktopToggle(
              'Minimize to tray',
              'Minimizing removes it from the taskbar; the tray icon brings it back.',
              minimizeToTray,
              () => onToggleDesktopPref?.('minimizeToTray'),
            )}
            {renderDesktopToggle(
              'Track-change notifications',
              'Show a Windows toast when the next song starts while FreQ is in the background.',
              trackNotifications,
              () => onToggleDesktopPref?.('trackNotifications'),
            )}
            {renderDesktopToggle(
              'Global hotkeys',
              'Control playback and the mini player from any app.',
              hotkeysEnabled,
              () => onToggleDesktopPref?.('hotkeysEnabled'),
            )}
          </div>

          <button
            type="button"
            className="fq-set-row"
            onClick={() => onToggleDesktopPref?.('discordRpcEnabled')}
            role="switch"
            aria-checked={discordRpcEnabled}
            title="Show or hide FreQ activity and party invites on your Discord profile"
            style={{ textAlign: 'left', cursor: 'pointer' }}
          >
            <span style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '3px', minWidth: 0 }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '12.5px', fontWeight: 600, color: 'var(--text-primary)' }}>Discord Rich Presence</span>
                <span
                  className={`fq-chip${discordRpcEnabled && discordStatus?.isConnected ? ' fq-chip-accent' : ''}`}
                  style={{ fontSize: '10px', height: '21px', padding: '0 8px' }}
                >
                  {!window.electronAPI?.getDiscordStatus
                    ? 'Desktop app only'
                    : !discordRpcEnabled
                      ? 'Off'
                      : discordStatus?.isConnected
                        ? 'Connected'
                        : 'Waiting for Discord'}
                </span>
              </span>
              <span style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
                Show the current track, playback progress, and Listen Together join invites on your Discord profile.
              </span>
            </span>
            <span className="fq-switch" style={{ background: discordRpcEnabled ? 'var(--accent-cyan)' : 'rgba(var(--ink-rgb), 0.14)' }}>
              <i style={{ left: discordRpcEnabled ? '19px' : '2px', background: discordRpcEnabled ? 'var(--accent-ink)' : '#fff' }} />
            </span>
          </button>

          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
            <span style={{ fontSize: '11.5px', color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
              <Bell size={12} />
              Ctrl+K opens the command palette.
            </span>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '8px' }}>
            {DESKTOP_HOTKEY_ROWS.map(row => {
              const active = recordingHotkey === row.id;
              return (
                <div key={row.id} className="fq-set-row" style={{ padding: '9px 12px', gap: '12px' }}>
                  <span style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '2px', minWidth: 0 }}>
                    <span style={{ fontSize: '12.5px', fontWeight: 600, color: 'var(--text-primary)' }}>{row.label}</span>
                    <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>{row.desc}</span>
                  </span>
                  <button
                    type="button"
                    className={`fq-btn fq-btn-ghost fq-hotkey-btn${active ? ' is-recording' : ''}`}
                    onClick={() => {
                      setHotkeyNotice(null);
                      setRecordingHotkey(active ? null : row.id);
                    }}
                    disabled={!hotkeysEnabled}
                    title={hotkeysEnabled ? 'Click, then press a modifier + key' : 'Enable global hotkeys first'}
                  >
                    {active ? 'Press keys…' : prettyAccelerator(desktopHotkeys?.[row.id] || '')}
                  </button>
                </div>
              );
            })}
          </div>
          <p style={{ fontSize: '11px', color: hotkeyNotice ? 'var(--accent-cyan)' : 'var(--text-muted)', margin: 0 }}>
            {hotkeyNotice || 'Click a binding, then hold Ctrl, Alt or Shift and press a key. Esc cancels.'}
          </p>
        </section>

        <section className="fq-set-section">
          <div className="fq-set-head">
            <span className="fq-set-icon"><Keyboard size={16} /></span>
            <div style={{ flex: 1 }}>
              <h2 className="fq-set-title">Keyboard shortcuts</h2>
              <p className="fq-set-desc">Click a binding, then press any key combo. Esc closes dialogs.</p>
            </div>
            <button
              className="fq-btn fq-btn-ghost"
              onClick={() => {
                libraryStore.resetShortcuts();
                setShortcuts(libraryStore.getShortcuts());
              }}
            >
              Reset
            </button>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '8px' }}>
            {SHORTCUT_ACTIONS.map(a => {
              const active = recording === a.id;
              return (
                <div key={a.id} className="fq-set-row" style={{ padding: '9px 12px' }}>
                  <span style={{ fontSize: '12.5px', fontWeight: 520, color: 'var(--text-secondary)' }}>{a.label}</span>
                  <button
                    className={`fq-kbd${active ? ' is-recording' : ''}`}
                    onClick={() => setRecording(active ? null : a.id)}
                  >
                    {active ? 'Press a key…' : prettyShortcut(shortcuts[a.id])}
                  </button>
                </div>
              );
            })}
          </div>
        </section>

        {/* Developer Mode */}
        {!devUnlocked ? (
          <section className="fq-set-section">
            <div className="fq-set-head">
              <span className="fq-set-icon" style={{ color: 'var(--text-muted)' }}>
                <Lock size={16} />
              </span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <h2 className="fq-set-title">Developer mode</h2>
                  <span className="fq-chip" style={{ fontSize: '10px', color: 'var(--text-muted)' }}>
                    Locked
                  </span>
                </div>
                <p className="fq-set-desc">Protected panel. Enter pass key to unlock developer tools and diagnostics.</p>
              </div>
            </div>

            <div
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                gap: '11px',
                padding: '11px 14px',
                borderRadius: '9px',
                background: 'rgba(239, 68, 68, 0.08)',
                border: '1px solid rgba(239, 68, 68, 0.25)',
                color: 'var(--danger-text)',
                fontSize: '12px',
                lineHeight: 1.55,
              }}
            >
              <AlertTriangle size={17} style={{ flexShrink: 0, marginTop: '2px', color: '#ef4444' }} />
              <div>
                <strong style={{ color: 'var(--text-strong)', display: 'block', marginBottom: '2px' }}>
                  Warning: Use only if you are a developer!
                </strong>
                This section is restricted to developers. Modifying developer options or inspecting internal states can cause unexpected behavior, break audio playback, or crash the application if used unknowingly.
              </div>
            </div>

            <form onSubmit={handleUnlockDev} style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '4px' }}>
              <div style={{ display: 'flex', gap: '8px', alignItems: 'center', maxWidth: '320px' }}>
                <div style={{ position: 'relative', flex: 1 }}>
                  <span style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }}>
                    <Key size={13} />
                  </span>
                  <input
                    type="password"
                    value={passKeyInput}
                    onChange={e => {
                      setPassKeyInput(e.target.value);
                      if (passKeyError) setPassKeyError(null);
                    }}
                    placeholder="Enter pass key…"
                    maxLength={12}
                    style={{
                      width: '100%',
                      padding: '8px 10px 8px 30px',
                      borderRadius: '8px',
                      border: passKeyError ? '1px solid #ef4444' : '1px solid var(--line-strong)',
                      background: 'rgba(var(--ink-rgb), 0.05)',
                      color: 'var(--text-strong)',
                      fontSize: '12.5px',
                      outline: 'none',
                      letterSpacing: '0.1em',
                    }}
                  />
                </div>
                <button type="submit" className="fq-btn fq-btn-primary" style={{ padding: '8px 14px', fontSize: '12px' }}>
                  <Unlock size={12} /> Unlock
                </button>
              </div>
              {passKeyError && (
                <span style={{ fontSize: '11.5px', color: '#ef4444', fontWeight: 550 }}>
                  {passKeyError}
                </span>
              )}
            </form>
          </section>
        ) : (
          <section
            className="fq-set-section"
            style={{ borderColor: 'rgba(239, 68, 68, 0.35)', background: 'rgba(239, 68, 68, 0.03)' }}
          >
            <div className="fq-set-head">
              <span
                className="fq-set-icon"
                style={{ color: '#ef4444', borderColor: 'rgba(239, 68, 68, 0.4)', background: 'rgba(239, 68, 68, 0.12)' }}
              >
                <Code2 size={16} />
              </span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <h2 className="fq-set-title">Developer mode</h2>
                  <span className="fq-chip" style={{ color: '#ef4444', borderColor: 'rgba(239,68,68,0.4)', background: 'rgba(239,68,68,0.1)' }}>
                    Unlocked
                  </span>
                </div>
                <p className="fq-set-desc">Authorized session active. Internal inspection tools, DevTools debugger &amp; diagnostics.</p>
              </div>
              <button
                className="fq-btn fq-btn-ghost"
                onClick={handleLockDev}
                title="Lock Developer Mode"
                style={{ fontSize: '11.5px', padding: '5px 10px' }}
              >
                <Lock size={12} /> Lock
              </button>
            </div>

            {/* Explicit Developer Warning Banner */}
            <div
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                gap: '11px',
                padding: '11px 14px',
                borderRadius: '9px',
                background: 'rgba(239, 68, 68, 0.09)',
                border: '1px solid rgba(239, 68, 68, 0.28)',
                color: 'var(--danger-text)',
                fontSize: '12px',
                lineHeight: 1.55,
              }}
            >
              <AlertTriangle size={17} style={{ flexShrink: 0, marginTop: '2px', color: '#ef4444' }} />
              <div>
                <strong style={{ color: 'var(--text-strong)', display: 'block', marginBottom: '2px' }}>
                  Warning: Use only if you are a developer!
                </strong>
                This section is intended solely for developers and debugging. Modifying developer options or inspecting internal states can cause unexpected behavior, break audio playback, or crash the app if used unknowingly.
              </div>
            </div>

            {/* Dev Mode Controls */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', marginTop: '4px' }}>
              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                <span className="fq-chip">Electron {window.electronAPI ? 'Desktop Shell' : 'Browser Web'}</span>
                <span className="fq-chip">Output Sink: {audioEngine.getOutputDeviceId() || 'default'}</span>
                <span className="fq-chip">Stereo Multiplier: {(1.0 + Math.pow(audioEngine.getStereoWidth(), 0.8) * 1.6).toFixed(2)}x</span>
                <span className="fq-chip">Storage Keys: {localStorage.length}</span>
              </div>

              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                <button
                  className="fq-btn"
                  onClick={async () => {
                    if (!window.electronAPI?.openDevTools) {
                      setDevNotice('DevTools are only available in the desktop shell.');
                      return;
                    }
                    const opened = await window.electronAPI.openDevTools().catch(() => false);
                    setDevNotice(opened ? 'DevTools opened.' : 'Could not open DevTools.');
                  }}
                  title="Open Chrome DevTools inspector"
                >
                  <Terminal size={13} /> Open DevTools
                </button>

                <button
                  className="fq-btn"
                  onClick={async () => {
                    const dump = {
                      build: typeof __BUILD_ID__ !== 'undefined' ? __BUILD_ID__ : 'dev',
                      localStorageKeys: Object.keys(localStorage),
                      audioOutput: audioEngine.getOutputDeviceId(),
                      stereoWidth: audioEngine.getStereoWidth(),
                      hdClarity: audioEngine.getHdClarity(),
                      bassBoost: audioEngine.getBassBoost(),
                      appVersion: typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '2.7.1',
                      sourceSimulations: sourceSim,
                      seasonPreview: seasonPreviewId,
                      timestamp: new Date().toISOString(),
                    };
                    console.log('[FreQ Dev Diagnostic Dump]', dump);
                    try {
                      await navigator.clipboard?.writeText?.(JSON.stringify(dump, null, 2));
                      setDevNotice('Diagnostics logged to the console and copied to the clipboard.');
                    } catch {
                      setDevNotice('Diagnostics logged to the console.');
                    }
                  }}
                  title="Copy diagnostics to clipboard and log to console"
                >
                  <Copy size={13} /> Dump Diagnostics
                </button>

                {onOpenWhatsNew && (
                  <button
                    className="fq-btn"
                    onClick={onOpenWhatsNew}
                    title="Force show the What's New changelog dialog"
                  >
                    <Sparkles size={13} /> Test What's New Dialog
                  </button>
                )}

                <button
                  className="fq-btn"
                  onClick={() => window.location.reload()}
                  title="Reload application window (unsaved view state is lost)"
                  style={{ color: 'var(--danger-text)' }}
                >
                  <RotateCcw size={13} /> Reload Window
                </button>
              </div>

              {devNotice && (
                <span style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>{devNotice}</span>
              )}

              {/* Sources health & outage simulator */}
              <div style={{ borderTop: '1px solid var(--line)', paddingTop: '14px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                  <Activity size={15} color="var(--accent-cyan)" />
                  <div style={{ flex: 1, minWidth: '180px' }}>
                    <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-strong)' }}>Sources health &amp; outage simulator</div>
                    <div style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
                      Live status of catalog, fallback mirrors, and yt-dlp, plus session overrides to test failover.
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                    {hasSimulatedSource && (
                      <button
                        type="button"
                        className="fq-btn fq-btn-ghost"
                        onClick={handleResetSourceSims}
                        title="Restore all sources to live mode"
                        style={{ fontSize: '11.5px' }}
                      >
                        <RotateCcw size={12} /> Reset all
                      </button>
                    )}
                    <button
                      type="button"
                      className="fq-btn"
                      onClick={() => void refreshSourceHealth()}
                      disabled={healthChecking}
                      title="Re-check all sources"
                    >
                      <RefreshCw size={13} style={{ animation: healthChecking ? 'freqSpin 0.9s linear infinite' : 'none' }} />
                      {healthChecking ? 'Checking…' : 'Refresh'}
                    </button>
                  </div>
                </div>

                <div style={{ border: '1px solid var(--line)', borderRadius: '10px', background: 'rgba(var(--ink-rgb), 0.02)', padding: '2px 12px' }}>
                  {SOURCE_DEFS.map((def, idx) => {
                    const row = sourceRows?.find(r => r.id === def.id);
                    const sim = sourceSim[def.id];
                    const dotColor = !row
                      ? 'var(--text-muted)'
                      : row.status === 'ok'
                        ? '#22c55e'
                        : row.status === 'degraded'
                          ? '#f59e0b'
                          : row.status === 'down'
                            ? '#ef4444'
                            : 'var(--text-muted)';
                    const rowDetail = row
                      ? `${row.detail}${row.latencyMs != null ? ` · ${row.latencyMs} ms` : ''}`
                      : healthChecking
                        ? 'Checking…'
                        : def.desc;
                    return (
                      <div
                        key={def.id}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          flexWrap: 'wrap',
                          gap: '10px',
                          padding: '10px 0',
                          borderBottom: idx < SOURCE_DEFS.length - 1 ? '1px solid var(--line)' : 'none',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flex: 1, minWidth: '210px' }}>
                          <span
                            aria-hidden="true"
                            style={{ width: '8px', height: '8px', borderRadius: '50%', background: dotColor, flexShrink: 0, boxShadow: `0 0 8px ${dotColor}` }}
                          />
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', minWidth: 0 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                              <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-primary)' }}>{def.label}</span>
                              {sim !== 'real' && (
                                <span
                                  className="fq-chip"
                                  style={{
                                    fontSize: '9.5px',
                                    padding: '1px 6px',
                                    color: sim === 'down' ? 'var(--danger-text)' : 'var(--warm-text)',
                                    borderColor: sim === 'down' ? 'rgba(239, 68, 68, 0.42)' : 'rgba(245, 158, 11, 0.45)',
                                    background: sim === 'down' ? 'rgba(239, 68, 68, 0.1)' : 'rgba(245, 158, 11, 0.12)',
                                  }}
                                >
                                  Simulated {sim}
                                </span>
                              )}
                            </div>
                            <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>{rowDetail}</span>
                          </div>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
                          {def.id === 'ytdlp' && ytDlpStatus?.updateAvailable && sim === 'real' && (
                            <button
                              type="button"
                              className="fq-btn fq-btn-primary"
                              onClick={() => void handleUpdateYtDlp()}
                              disabled={ytDlpUpdating}
                              title={ytDlpStatus.latestVersion ? `yt-dlp ${ytDlpStatus.latestVersion} is available` : 'Update yt-dlp'}
                              style={{ fontSize: '11px', padding: '5px 10px' }}
                            >
                              {ytDlpUpdating ? 'Updating…' : 'Update yt-dlp'}
                            </button>
                          )}

                          <div
                            role="radiogroup"
                            aria-label={`${def.label} simulation`}
                            style={{
                              display: 'inline-flex',
                              padding: '2px',
                              borderRadius: '8px',
                              border: '1px solid var(--line)',
                              background: 'rgba(var(--ink-rgb), 0.03)',
                              gap: '2px',
                            }}
                          >
                            {SOURCE_SIM_MODES.map(m => {
                              const active = sim === m.id;
                              const activeColor = m.id === 'down'
                                ? 'var(--danger-text)'
                                : m.id === 'degraded'
                                  ? 'var(--warm-text)'
                                  : 'var(--accent-cyan)';
                              const activeBg = m.id === 'down'
                                ? 'rgba(239, 68, 68, 0.14)'
                                : m.id === 'degraded'
                                  ? 'rgba(245, 158, 11, 0.16)'
                                  : 'var(--accent-soft)';
                              return (
                                <button
                                  key={m.id}
                                  type="button"
                                  role="radio"
                                  aria-checked={active}
                                  onClick={() => handleSetSourceSim(def.id, m.id)}
                                  style={{
                                    border: 'none',
                                    borderRadius: '6px',
                                    padding: '4px 9px',
                                    fontSize: '11px',
                                    fontWeight: active ? 650 : 500,
                                    cursor: 'pointer',
                                    color: active ? activeColor : 'var(--text-muted)',
                                    background: active ? activeBg : 'transparent',
                                    transition: 'background var(--transition-fast), color var(--transition-fast)',
                                  }}
                                >
                                  {m.label}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', fontSize: '10.5px', color: 'var(--text-muted)' }}>
                  <span>
                    {sourceRows
                      ? `Checked ${formatCheckedAt(sourceRows[0].checkedAt)}${ytDlpStatus?.lastUpdatedAt ? ` · yt-dlp auto-updated ${formatCheckedAt(ytDlpStatus.lastUpdatedAt)}` : ''}`
                      : 'Session-scoped checks for developer verification.'}
                  </span>
                  {hasSimulatedSource && (
                    <span style={{ color: 'var(--danger-text)', fontWeight: 550 }}>
                      Outage simulation affects live search and playback fallback until reset or Lock.
                    </span>
                  )}
                </div>
              </div>

              {/* Festival decorations simulator */}
              <div style={{ borderTop: '1px solid var(--line)', paddingTop: '14px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                  <Snowflake size={15} color="var(--accent-cyan)" />
                  <div style={{ flex: 1, minWidth: '180px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                      <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-strong)' }}>Festival decorations simulator</span>
                      <span className={`fq-chip${seasonPreviewId ? ' fq-chip-accent' : ''}`} style={{ fontSize: '10.5px' }}>
                        {hyperMode
                          ? 'Paused in Hyper Mode'
                          : seasonPreviewId === 'off'
                            ? 'Simulated: Off'
                            : seasonPreviewId
                              ? `Simulating: ${activeSeasonNow?.name ?? seasonPreviewId}`
                              : activeSeasonNow
                                ? `Real date: ${activeSeasonNow.name}`
                                : 'Auto: No festival today'}
                      </span>
                    </div>
                    <div style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
                      Preview any seasonal overlay, corner snowmen, and festival greeting toast regardless of calendar date.
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="fq-btn"
                      onClick={() => setGreetOnPreviewSwitch(v => !v)}
                      title="Show each festival's toast greeting automatically when switching"
                      style={{
                        fontSize: '11.5px',
                        borderColor: greetOnPreviewSwitch ? 'rgba(var(--accent-rgb), 0.45)' : undefined,
                        background: greetOnPreviewSwitch ? 'var(--accent-soft)' : undefined,
                      }}
                    >
                      <Bell size={12} color={greetOnPreviewSwitch ? 'var(--accent-cyan)' : undefined} />
                      Toast on switch: {greetOnPreviewSwitch ? 'On' : 'Off'}
                    </button>
                    <button
                      type="button"
                      className="fq-btn"
                      onClick={() => previewSeasonGreeting(activeSeasonNow?.id)}
                      disabled={!activeSeasonNow}
                      title="Trigger the active festival greeting toast"
                      style={{ fontSize: '11.5px' }}
                    >
                      <Sparkles size={12} color="var(--accent-cyan)" /> Preview greeting
                    </button>
                    {seasonPreviewId !== null && (
                      <button
                        type="button"
                        className="fq-btn fq-btn-ghost"
                        onClick={() => handlePickSeasonSim(null)}
                        title="Return to the calendar schedule"
                        style={{ fontSize: '11.5px' }}
                      >
                        <RotateCcw size={12} /> Auto date
                      </button>
                    )}
                  </div>
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '7px' }}>
                  <button
                    type="button"
                    className="fq-btn"
                    onClick={() => handlePickSeasonSim(null)}
                    aria-pressed={seasonPreviewId === null}
                    style={{
                      fontSize: '11.5px',
                      borderColor: seasonPreviewId === null ? 'rgba(var(--accent-rgb), 0.55)' : undefined,
                      background: seasonPreviewId === null ? 'var(--accent-soft)' : undefined,
                      color: seasonPreviewId === null ? 'var(--text-strong)' : undefined,
                    }}
                  >
                    Auto (real date)
                  </button>
                  <button
                    type="button"
                    className="fq-btn"
                    onClick={() => handlePickSeasonSim('off')}
                    aria-pressed={seasonPreviewId === 'off'}
                    style={{
                      fontSize: '11.5px',
                      borderColor: seasonPreviewId === 'off' ? 'rgba(239, 68, 68, 0.5)' : undefined,
                      background: seasonPreviewId === 'off' ? 'rgba(239, 68, 68, 0.12)' : undefined,
                      color: seasonPreviewId === 'off' ? 'var(--danger-text)' : undefined,
                    }}
                  >
                    Force off
                  </button>
                  {SEASON_EVENTS.map(ev => {
                    const selected = seasonPreviewId === ev.id;
                    return (
                      <button
                        key={ev.id}
                        type="button"
                        className="fq-btn"
                        onClick={() => handlePickSeasonSim(ev.id)}
                        aria-pressed={selected}
                        title={`${ev.name} (${FESTIVAL_LABELS[ev.id] || ev.effect})`}
                        style={{
                          fontSize: '11.5px',
                          borderColor: selected ? 'rgba(var(--accent-rgb), 0.55)' : undefined,
                          background: selected ? 'var(--accent-soft)' : undefined,
                          color: selected ? 'var(--text-strong)' : undefined,
                        }}
                      >
                        <span>{ev.name}</span>
                        <span style={{ fontSize: '10.5px', color: 'var(--text-muted)' }}>
                          {FESTIVAL_LABELS[ev.id] || ev.effect}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {!seasonalOn && seasonPreviewId === null && (
                  <p style={{ fontSize: '10.5px', color: 'var(--text-muted)' }}>
                    Note: Seasonal effects are switched off in Appearance; selecting any festival above still renders a live preview.
                  </p>
                )}
              </div>
            </div>
          </section>
        )}

        {/* About */}
        <section className="fq-set-section">
          <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
            <img
              src={freqIcon}
              alt="FreQ"
              style={{
                width: '56px',
                height: '56px',
                borderRadius: '15px',
                objectFit: 'cover',
                flexShrink: 0,
                border: '1px solid var(--line-strong)',
                boxShadow: '0 8px 24px rgba(0, 0, 0, 0.5)',
              }}
            />
            <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
              <h2 className="fq-set-title" style={{ fontFamily: 'var(--font-serif)', fontSize: '22px', fontWeight: 400 }}>
                FreQ Desktop
              </h2>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <span className="fq-chip fq-chip-accent">{typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '2.7.1'} (Stable)</span>
                {onOpenWhatsNew && (
                  <button
                    className="fq-btn fq-btn-ghost"
                    onClick={onOpenWhatsNew}
                    style={{ fontSize: '11px', padding: '3px 8px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                    title="View changelog catalog"
                  >
                    <Sparkles size={11} color="var(--accent-cyan)" />
                    <span>Changelog</span>
                  </button>
                )}
                <span style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
                  Made by GRESSEY &amp; OPENCODE. All rights reserved.
                </span>
              </div>
            </div>
          </div>

          <p style={{ fontSize: '12.5px', lineHeight: 1.65, color: 'var(--text-secondary)' }}>
            FreQ is free software licensed under GPL v3.0. A music app that simply respects you: no ads, no
            subscriptions, no accounts, no tracking. Your library never leaves your device.
          </p>
        </section>
      </div>
    </div>
  );
};

export const SettingsView = React.memo(SettingsViewComponent);
