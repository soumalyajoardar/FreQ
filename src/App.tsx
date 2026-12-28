import React, { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import { TitleBar } from './components/TitleBar';
import { GlobalSearch } from './components/GlobalSearch';
import { Sidebar } from './components/Sidebar';
import { PlayerBar } from './components/PlayerBar';
import type { DesktopPrefs, DesktopPrefsPatch, DesktopHotkeyAction } from '../electron/preload';
import {
  BarChart3,
  Heart,
  Home,
  Laptop2,
  Library,
  Maximize2,
  Moon,
  Pause,
  Play,
  Radio,
  Repeat,
  Search,
  Settings,
  Shuffle,
  SkipBack,
  SkipForward,
  Snowflake,
  Sparkles,
  Sun,
  RefreshCw,
  Users,
  WifiOff,
  Zap,
} from 'lucide-react';
import { SeasonalOverlay } from './components/SeasonalOverlay';
import { getSeasonalEnabled, setSeasonalEnabled, setColorMode } from './services/theme';

import { HomeView } from './views/HomeView';

const SearchView = lazy(() => import('./views/SearchView').then(m => ({ default: m.SearchView })));
const LibraryView = lazy(() => import('./views/LibraryView').then(m => ({ default: m.LibraryView })));
const StatsView = lazy(() => import('./views/StatsView').then(m => ({ default: m.StatsView })));
const PlaylistDetailView = lazy(() => import('./views/PlaylistDetailView').then(m => ({ default: m.PlaylistDetailView })));
const ArtistDetailView = lazy(() => import('./views/ArtistDetailView').then(m => ({ default: m.ArtistDetailView })));
const AlbumDetailView = lazy(() => import('./views/AlbumDetailView').then(m => ({ default: m.AlbumDetailView })));
const SettingsView = lazy(() => import('./views/SettingsView').then(m => ({ default: m.SettingsView })));
const PartyView = lazy(() => import('./views/PartyView').then(m => ({ default: m.PartyView })));
const ArtistsView = lazy(() => import('./views/ArtistsView').then(m => ({ default: m.ArtistsView })));
const ArtistLocalView = lazy(() => import('./views/ArtistLocalView').then(m => ({ default: m.ArtistLocalView })));

const NowPlayingModal = lazy(() => import('./components/NowPlayingModal').then(m => ({ default: m.NowPlayingModal })));
const QueueDrawer = lazy(() => import('./components/QueueDrawer').then(m => ({ default: m.QueueDrawer })));
const AddToPlaylistModal = lazy(() => import('./components/AddToPlaylistModal').then(m => ({ default: m.AddToPlaylistModal })));
const TrackContextMenu = lazy(() => import('./components/TrackContextMenu').then(m => ({ default: m.TrackContextMenu })));
const MiniPlayer = lazy(() => import('./components/MiniPlayer').then(m => ({ default: m.MiniPlayer })));
const CommandPalette = lazy(() => import('./components/CommandPalette').then(m => ({ default: m.CommandPalette })));
const WhatsNewModal = lazy(() => import('./components/WhatsNewModal').then(m => ({ default: m.WhatsNewModal })));
const HomeLyricsRail = lazy(() => import('./components/HomeLyricsRail').then(m => ({ default: m.HomeLyricsRail })));

import { AudioMode, DuplicateGroup, MediaTrack, RepeatMode, SmartMix, UserPlaylist } from './types';
import { audioEngine } from './services/audioEngine';
import { playbackPosition } from './services/playbackPosition';
import { initPowerMode, triggerHyperMode, useHyperMode } from './services/powerMode';
import { HyperModeOverlay } from './components/HyperModeOverlay';
import { SplashIntro } from './components/SplashIntro';
import { partyService, PartyMember, PartyPrivacy } from './services/partyService';
import { DownloadedTrack, FollowedArtist, libraryStore, LibraryStore, PlayStatEntry } from './services/libraryStore';
import { formatBytes, probeAudioDurationSeconds, toFileUrl, withLocalFile } from './services/downloads';
import { AutoplayEngine, AutoplayRadioMode } from './services/autoplayEngine';
import { computePlaylistNextIndex } from './services/playlistPlayback';
import { ytMusicService } from './services/ytmusic';
import { jioSaavnService } from './services/jiosaavn';
import { buildArtistCatalog, getGlobalArtist, rememberGlobalArtist, searchGlobalArtists } from './services/artists';
import { CONTINUATION_LIMIT } from './services/continuationQueue';
import { alternateUploadScore, artistKeysOf, isAlternateUploadMatch, isDurationCompatible, isUnrequestedVariation, primaryArtistKey, verifiedAudioFallbackId } from './services/vibeMatch';
import { regionFromLocale } from './services/regions';
import { playbackManager } from './services/playbackManager';
import { fetchLyrics } from './services/lyrics';
import { isPlayableSource, sourceUrlOf } from './services/playbackSource';
import { clampQueueIndex, cycleRepeatMode } from './services/playbackQueueLogic';
import type { PaletteCommand } from './components/CommandPalette';
import { ConfirmDialog, CreatePlaylistDialog, ToastItem, ToastStack } from './components/FreqDialogs';
import { useExitTransition } from './components/useExitTransition';
import { ChangelogEntry, CHANGELOG, getPendingReleaseNotes, markVersionSeen, setJustUpdatedFlag } from './data/changelog';

import { downloadBlob, renderShareCard } from './services/shareCard';
import { shuffle } from './utils/shuffle';

const APP_VERSION = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '2.7.1';

// Renderer-side mirror of the main-process defaults. The authoritative copy is
// persisted by the main process in freq_desktop_prefs.json.
const DEFAULT_DESKTOP_PREFS: DesktopPrefs = {
  closeToTray: true,
  minimizeToTray: false,
  trackNotifications: true,
  hotkeysEnabled: true,
  discordRpcEnabled: true,
  hotkeys: {
    playPause: 'CommandOrControl+Alt+Space',
    next: 'CommandOrControl+Alt+Right',
    prev: 'CommandOrControl+Alt+Left',
    miniPlayer: 'CommandOrControl+Alt+Shift+M',
  },
};

export const App: React.FC = () => {
  // Updater State
  const [updateAvailable, setUpdateAvailable] = useState<boolean>(false);
  const [updateIgnored, setUpdateIgnored] = useState<boolean>(false);
  const [updateInfo, setUpdateInfo] = useState<any>(null);
  const [updateChecking, setUpdateChecking] = useState<boolean>(false);
  const [updateError, setUpdateError] = useState<string | null>(null);
  const [updateDownloading, setUpdateDownloading] = useState<boolean>(false);
  const [updateProgress, setUpdateProgress] = useState<number>(0);
  const [updateReady, setUpdateReady] = useState<boolean>(false);
  // Only toast once per version per app session (the main process also
  // throttles the native notification to once per version / 24h).
  const notifiedUpdateRef = useRef<string | null>(null);

  // Auto-Updater Hook (GitHub Releases via electron-updater)
  useEffect(() => {
    if (!window.electronAPI?.onUpdaterEvent) return;

    const cleanup = window.electronAPI.onUpdaterEvent((data: any) => {
      switch (data?.type) {
        case 'checking-for-update':
          setUpdateChecking(true);
          setUpdateError(null);
          break;
        case 'update-available': {
          setUpdateChecking(false);
          setUpdateError(null);
          setUpdateIgnored(false);
          setUpdateInfo(data.info);
          setUpdateAvailable(true);
          const version = data.info?.version || 'latest';
          if (notifiedUpdateRef.current !== version) {
            notifiedUpdateRef.current = version;
            pushToast(`Update available — FreQ v${version}`, 'update', () => setCurrentView('settings'));
          }
          break;
        }
        case 'update-not-available':
          setUpdateChecking(false);
          setUpdateAvailable(false);
          break;
        case 'download-progress':
          setUpdateDownloading(true);
          setUpdateProgress(data.progress || 0);
          break;
        case 'update-downloaded':
          setUpdateDownloading(false);
          setUpdateProgress(100);
          setUpdateReady(true);
          break;
        case 'error':
          setUpdateChecking(false);
          setUpdateDownloading(false);
          setUpdateError(data.error || 'Update check failed');
          break;
      }
    });

    // Defer update check until after initial paint & discovery rails settle.
    const updateTimer = window.setTimeout(() => {
      setUpdateChecking(true);
      window.electronAPI?.checkForUpdates().catch(err => {
        setUpdateChecking(false);
        setUpdateError(String(err));
      });
    }, 4500);

    return () => {
      window.clearTimeout(updateTimer);
      cleanup();
    };
  }, []);

  // "What's new" — shown once per version, and only after a real update: the
  // stored last-seen version has to differ from the build that is running.
  const [whatsNewEntries, setWhatsNewEntries] = useState<ChangelogEntry[]>([]);
  const [isWhatsNewOpen, setIsWhatsNewOpen] = useState<boolean>(false);
  const whatsNewTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const pending = getPendingReleaseNotes(APP_VERSION);
    if (pending.length === 0) return;
    // Let the shell settle before interrupting with a dialog.
    whatsNewTimerRef.current = window.setTimeout(() => {
      whatsNewTimerRef.current = null;
      setWhatsNewEntries(pending);
      setIsWhatsNewOpen(true);
    }, 1400);
    return () => {
      if (whatsNewTimerRef.current !== null) {
        window.clearTimeout(whatsNewTimerRef.current);
        whatsNewTimerRef.current = null;
      }
    };
  }, []);

  const closeWhatsNew = () => {
    setIsWhatsNewOpen(false);
    markVersionSeen(APP_VERSION);
  };

  const handleOpenWhatsNew = () => {
    setWhatsNewEntries(CHANGELOG);
    setIsWhatsNewOpen(true);
  };

  const updateVisible = updateAvailable && !updateIgnored;

  const handleCheckForUpdates = () => {
    if (!window.electronAPI?.checkForUpdates) return;
    setUpdateIgnored(false);
    setUpdateError(null);
    setUpdateChecking(true);
    window.electronAPI.checkForUpdates().catch(err => {
      setUpdateChecking(false);
      setUpdateError(String(err));
    });
  };

  const handleDownloadUpdate = () => {
    if (!window.electronAPI?.downloadUpdate) return;
    setUpdateError(null);
    window.electronAPI.downloadUpdate().catch(err => {
      setUpdateDownloading(false);
      setUpdateError(String(err));
    });
  };

  const handleInstallUpdate = () => {
    if (!window.electronAPI?.installUpdate) return;
    setJustUpdatedFlag();
    window.electronAPI.installUpdate().catch(err => {
      setUpdateError(String(err));
    });
  };

  // Navigation State
  const hyperMode = useHyperMode();
  const [currentView, setCurrentView] = useState<string>('home');
  const [activeParam, setActiveParam] = useState<string | undefined>(undefined);

  // Clicking the native "update available" toast focuses FreQ and opens the
  // Settings update card.
  useEffect(() => {
    const unsubscribe = window.electronAPI?.onNavigateToView?.(view => {
      setCurrentView(view);
      setActiveParam(undefined);
    });
    return () => unsubscribe?.();
  }, []);

  // Playback State
  const [currentTrack, setCurrentTrack] = useState<MediaTrack | null>(null);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [duration, setDuration] = useState<number>(0);
  const [volume, setVolume] = useState<number>(0.85);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [audioMode, setAudioMode] = useState<AudioMode>(() => libraryStore.getAudioMode());
  // Atmos-style directional staging
  const [spatialEnabled, setSpatialEnabled] = useState<boolean>(() => libraryStore.getSpatialEnabled());
  const [spatialAngle, setSpatialAngle] = useState<number>(() => libraryStore.getSpatialAngle());
  const [spatialIntensity, setSpatialIntensity] = useState<number>(() => libraryStore.getSpatialIntensity());
  const [isShuffle, setIsShuffle] = useState<boolean>(false);
  const [repeatMode, setRepeatMode] = useState<RepeatMode>('OFF');
  const [loopRange, setLoopRange] = useState<{ start: number; end: number } | null>(null);
  const [loopPendingStart, setLoopPendingStart] = useState<number | null>(null);
  const [queue, setQueue] = useState<MediaTrack[]>([]);
  const [queueIndex, setQueueIndex] = useState<number>(0);
  const [isTrackLoading, setIsTrackLoading] = useState<boolean>(false);

  // Sleep timer: countdown stop, or stop at end of current track.
  type SleepMode = 'off' | 'timer' | 'end';
  const [sleepMode, setSleepMode] = useState<SleepMode>('off');
  const [sleepRemaining, setSleepRemaining] = useState<number>(0);
  const sleepRef = useRef<{ mode: SleepMode }>({ mode: 'off' });
  const sleepEndsAtRef = useRef<number | null>(null);
  useEffect(() => { sleepRef.current.mode = sleepMode; }, [sleepMode]);

  const [discoveryLoading, setDiscoveryLoading] = useState<boolean>(false);

  // Mini-player pin: window stays above all others.
  const [alwaysOnTop, setAlwaysOnTop] = useState<boolean>(() => {
    try {
      return localStorage.getItem('freq_always_on_top') === '1';
    } catch {
      return false;
    }
  });

  // A pinned window is a small floating player. It must never be topmost while
  // maximized — that covers the whole desktop and makes Alt+Tab appear to do
  // nothing (the pinned window stays painted over every app).
  const [isWindowMaximized, setIsWindowMaximized] = useState<boolean>(false);
  const pinActive = alwaysOnTop && !isWindowMaximized;

  const handleToggleAlwaysOnTop = () => {
    const next = !pinActive;
    setAlwaysOnTop(next);
    try {
      localStorage.setItem('freq_always_on_top', next ? '1' : '0');
    } catch {
      // Ignored.
    }
    const api = window.electronAPI;
    if (!api) return;
    if (next && isWindowMaximized) {
      // Pinning implies a floating window, so restore down first and pin once
      // the window has actually left the maximized state.
      api.maximizeWindow()
        .then(isMax => {
          setIsWindowMaximized(isMax);
          api.setAlwaysOnTop(true).catch(() => {});
        })
        .catch(() => {});
      return;
    }
    api.setAlwaysOnTop(next).catch(() => {});
  };

  // Apply the persisted pin on launch (after the window exists).
  useEffect(() => {
    const api = window.electronAPI;
    if (!api) return;
    api.isWindowMaximized().then(isMax => {
      setIsWindowMaximized(isMax);
      // The app launches maximized, so main clears any stale topmost flag; only
      // re-apply the pin if we are actually windowed.
      if (alwaysOnTop && !isMax) api.setAlwaysOnTop(true).catch(() => {});
    }).catch(() => {});
    const unsubscribe = api.onWindowMaximizedChange(setIsWindowMaximized);
    return unsubscribe;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Modal / Drawer Toggles
  const [isNowPlayingOpen, setIsNowPlayingOpen] = useState<boolean>(false);
  const [nowPlayingOpaque, setNowPlayingOpaque] = useState<boolean>(false);
  const [isInParty, setIsInParty] = useState<boolean>(() => partyService.isInParty());
  const [isPartyHost, setIsPartyHost] = useState<boolean>(() => partyService.getIsHost());
  const [partyMembers, setPartyMembers] = useState<PartyMember[]>(() => partyService.getMembers());
  const [partyMembersCount, setPartyMembersCount] = useState<number>(() => partyService.getMembers().length);
  const [partyPrivacy, setPartyPrivacy] = useState<PartyPrivacy>(() => partyService.getPrivacy());
  const [isQueueOpen, setIsQueueOpen] = useState<boolean>(false);
  // Desktop integration (tray / taskbar / mini player / command palette)
  const [isMiniMode, setIsMiniMode] = useState<boolean>(false);
  const [isPaletteOpen, setIsPaletteOpen] = useState<boolean>(false);
  const [desktopPrefs, setDesktopPrefs] = useState<DesktopPrefs>(DEFAULT_DESKTOP_PREFS);
  const [contextMenu, setContextMenu] = useState<{ x: number, y: number, track: MediaTrack } | null>(null);
  const [isAddToPlaylistOpen, setIsAddToPlaylistOpen] = useState<boolean>(false);
  const [trackForPlaylist, setTrackForPlaylist] = useState<MediaTrack | null>(null);
  const [isHomeLyricsOpen, setIsHomeLyricsOpen] = useState<boolean>(false);

  const { visible: nowPlayingMounted } = useExitTransition(isNowPlayingOpen, 260);
  const { visible: queueMounted } = useExitTransition(isQueueOpen, 260);
  const { visible: addToPlaylistMounted } = useExitTransition(isAddToPlaylistOpen, 260);
  const { visible: homeLyricsMounted } = useExitTransition(isHomeLyricsOpen && currentView === 'home' && !isNowPlayingOpen, 260);
  const { visible: whatsNewMounted } = useExitTransition(isWhatsNewOpen && whatsNewEntries.length > 0, 260);

  // Unmount occluded workspace behind fullscreen NowPlayingModal once its entrance settles.
  useEffect(() => {
    if (!isNowPlayingOpen) {
      setNowPlayingOpaque(false);
      return;
    }
    if (hyperMode) {
      setNowPlayingOpaque(true);
      return;
    }
    const timer = window.setTimeout(() => setNowPlayingOpaque(true), 320);
    return () => window.clearTimeout(timer);
  }, [isNowPlayingOpen, hyperMode]);
  const [confirmClearHistory, setConfirmClearHistory] = useState<boolean>(false);
  const [isCreatePlaylistOpen, setIsCreatePlaylistOpen] = useState<boolean>(false);
  const [renamePlaylistId, setRenamePlaylistId] = useState<string | null>(null);
  const [pendingDeletePlaylistId, setPendingDeletePlaylistId] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  // Connectivity: drives the "No internet" banner. Native bridges (Android)
  // can report the real network state; otherwise navigator events are used.
  const [isOnline, setIsOnline] = useState<boolean>(() => (typeof navigator === 'undefined' ? true : navigator.onLine));
  useEffect(() => {
    let cancelled = false;
    const applyOnline = (v: boolean) => { if (!cancelled) setIsOnline(v); };
    const onOn = () => applyOnline(true);
    const onOff = () => applyOnline(false);
    window.addEventListener('online', onOn);
    window.addEventListener('offline', onOff);
    const api: any = (window as any).electronAPI;
    api?.getNetworkStatus?.().then((s: any) => { if (s) applyOnline(!!s.online); }).catch(() => {});
    const offNet = api?.onNetworkChange?.(applyOnline);
    return () => {
      cancelled = true;
      window.removeEventListener('online', onOn);
      window.removeEventListener('offline', onOff);
      offNet?.();
    };
  }, []);
  const handleRetryNetwork = async () => {
    const api: any = (window as any).electronAPI;
    try {
      if (api?.getNetworkStatus) {
        const s = await api.getNetworkStatus();
        setIsOnline(!!s?.online);
        return;
      }
    } catch {}
    setIsOnline(navigator.onLine);
  };

  const pushToast = (message: string, kind: ToastItem['kind'] = 'success', onClick?: () => void) => {
    const id = Date.now() + Math.random();
    setToasts(prev => [...prev.slice(-2), { id, message, kind, onClick }]);
    // Update notices stay up longer so they can be read and clicked.
    const ttl = kind === 'update' ? 8000 : 3200;
    setTimeout(() => setToasts(prev => prev.filter(t => t.id !== id)), ttl);
  };

  // --- Desktop integration state ---
  useEffect(() => {
    const api = window.electronAPI;
    if (!api?.getDesktopPrefs) return;
    api.getDesktopPrefs()
      .then(prefs => setDesktopPrefs(prefs))
      .catch(() => {});
  }, []);

  const patchDesktopPrefs = (patch: DesktopPrefsPatch) => {
    const api = window.electronAPI;
    if (!api?.setDesktopPrefs) {
      setDesktopPrefs(prev => ({ ...prev, ...patch, hotkeys: { ...prev.hotkeys, ...(patch.hotkeys || {}) } }));
      return;
    }
    api.setDesktopPrefs(patch)
      .then(res => {
        setDesktopPrefs(res.prefs);
        if (res.conflicts.length > 0) {
          pushToast(`Hotkey already used by another app: ${res.conflicts.join(', ')}`, 'info');
        }
      })
      .catch(() => pushToast('Could not update desktop settings', 'info'));
  };

  const enterMiniPlayer = () => {
    setIsMiniMode(true);
    window.electronAPI?.setMiniMode?.(true)
      .then(r => setIsMiniMode(r.mini))
      .catch(() => setIsMiniMode(false));
  };

  const exitMiniPlayer = () => {
    setIsMiniMode(false);
    window.electronAPI?.setMiniMode?.(false)
      .then(r => setIsMiniMode(r.mini))
      .catch(() => {});
  };

  // Local Library State
  const [likedTracks, setLikedTracks] = useState<MediaTrack[]>(libraryStore.getLikedTracks());
  const [userPlaylists, setUserPlaylists] = useState<UserPlaylist[]>(libraryStore.getUserPlaylists());
  const [recentlyPlayed, setRecentlyPlayed] = useState<MediaTrack[]>(libraryStore.getRecentlyPlayed());
  const [searchHistory, setSearchHistory] = useState<string[]>(libraryStore.getSearchHistory());
  const [playStats, setPlayStats] = useState<PlayStatEntry[]>(libraryStore.getPlayStats());
  const [downloads, setDownloads] = useState<DownloadedTrack[]>(libraryStore.getDownloaded());
  const [followedArtists, setFollowedArtists] = useState<FollowedArtist[]>(libraryStore.getFollowedArtists());
  // Artists are derived entirely from the local library and ranked by real listening.
  const libraryArtists = useMemo(
    () =>
      buildArtistCatalog({
        likedTracks,
        recentlyPlayed,
        playlistTracks: userPlaylists.flatMap(p => p.tracks),
        downloadedTracks: downloads.map(d => d.track),
        playStats,
      }),
    [likedTracks, recentlyPlayed, userPlaylists, downloads, playStats],
  );
  // Listening region (auto-detected from the OS locale, editable in Settings).
  const [region, setRegion] = useState<string>(libraryStore.getRegion());
  const [privateMode, setPrivateMode] = useState<boolean>(libraryStore.isPrivateMode());
  const regionAutoPickedRef = useRef(false);
  // Active download progress by track id (menu shows the % live).
  const [dlProgress, setDlProgress] = useState<Record<string, number>>({});
  const [confirmCleanDup, setConfirmCleanDup] = useState<boolean>(false);

  // Subscribe to library store changes
  useEffect(() => {
    const sync = () => {
      setLikedTracks(libraryStore.getLikedTracks());
      setUserPlaylists(libraryStore.getUserPlaylists());
      setRecentlyPlayed(libraryStore.getRecentlyPlayed());
      setSearchHistory(libraryStore.getSearchHistory());
      setPlayStats(libraryStore.getPlayStats());
      setDownloads(libraryStore.getDownloaded());
      setFollowedArtists(libraryStore.getFollowedArtists());
      setRegion(libraryStore.getRegion());
      setPrivateMode(libraryStore.isPrivateMode());
      // First load only: silently pick a region from the OS locale instead of
      // blocking the app with a country modal on every launch.
      if (!regionAutoPickedRef.current) {
        regionAutoPickedRef.current = true;
        if (!libraryStore.isRegionPicked()) {
          const detected = regionFromLocale(navigator.language || 'en-IN');
          setTimeout(() => libraryStore.setRegion(detected), 0);
        }
      }
      // Keep the live DSP in sync with persisted flavor settings.
      audioEngine.setSnrRate(libraryStore.getSnrRate());
      audioEngine.setSnrReverb(libraryStore.getSnrReverb());
      audioEngine.setNightcoreRate(libraryStore.getNightcoreRate());
      audioEngine.setBassBoost(libraryStore.getBassBoost());
      audioEngine.setStereoWidth(libraryStore.getStereoWidth());
      audioEngine.setHdClarity(libraryStore.getHdClarity());
      audioEngine.setSpatial(
        libraryStore.getSpatialEnabled(),
        libraryStore.getSpatialAngle(),
        libraryStore.getSpatialIntensity(),
      );
      audioEngine.setEqGains(libraryStore.getEqGains());
      audioEngine.setBalance(libraryStore.getBalance());
      audioEngine.setAutoLevel(libraryStore.getAutoLevel());
      audioEngine.setTrackTrims(libraryStore.getTrackTrims());
      const storedMode = libraryStore.getAudioMode();
      setAudioMode(storedMode);
      audioEngine.setAudioMode(storedMode);
    };
    const unsub = libraryStore.subscribe(sync);
    // The store loads asynchronously at startup. If it finished before this
    // effect subscribed, its notify was missed and the UI would stay empty
    // until the next change — sync once now so the library always appears.
    sync();
    return unsub;
  }, []);

  // The library store loads asynchronously. Mirror persisted spatial settings
  // into React state once it settles so the Settings UI and the audio engine
  // never disagree after a restart.
  useEffect(() => {
    const syncSpatial = () => {
      setSpatialEnabled(libraryStore.getSpatialEnabled());
      setSpatialAngle(libraryStore.getSpatialAngle());
      setSpatialIntensity(libraryStore.getSpatialIntensity());
    };
    syncSpatial();
    return libraryStore.subscribe(syncSpatial);
  }, []);

  // Refs to avoid stale closures in audio callbacks (parity with Android token guards)
  const queueRef = useRef<MediaTrack[]>([]);
  const queueIndexRef = useRef<number>(0);
  // Playback load token: only the latest tapped track may start audio
  // (stale resolutions never overwrite the new selection).
  const loadTokenRef = useRef<number>(0);
  // Consecutive media-element failures per track. A track that errors
  // repeatedly (bad stream) is removed instead of looping forever.
  const failRef = useRef<{ id: string | null; count: number }>({ id: null, count: 0 });
  // Consecutive resolve failures across tracks. Caps auto-skip so a
  // stretch of dead uploads can't spin the queue forever.
  const resolveFailRef = useRef<number>(0);
  const errorRetryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const clearErrorRetryTimer = () => {
    if (errorRetryTimerRef.current !== null) {
      clearTimeout(errorRetryTimerRef.current);
      errorRetryTimerRef.current = null;
    }
  };
  const loadingRef = useRef<boolean>(false);
  const isTransitioningRef = useRef<boolean>(false);
  const repeatModeRef = useRef<RepeatMode>('OFF');
  const shuffleRef = useRef<boolean>(false);
  const currentTrackRef = useRef<MediaTrack | null>(null);
  useEffect(() => { queueRef.current = queue; }, [queue]);
  useEffect(() => { queueIndexRef.current = queueIndex; }, [queueIndex]);
  useEffect(() => { repeatModeRef.current = repeatMode; }, [repeatMode]);
  const loopRangeRef = useRef<{ start: number; end: number } | null>(null);
  const loopPendingStartRef = useRef<number | null>(null);
  useEffect(() => { loopRangeRef.current = loopRange; }, [loopRange]);
  useEffect(() => { loopPendingStartRef.current = loopPendingStart; }, [loopPendingStart]);
  const clearLoopSection = () => {
    loopRangeRef.current = null;
    loopPendingStartRef.current = null;
    setLoopRange(null);
    setLoopPendingStart(null);
    audioEngine.clearLoopRange();
  };
  // A section loop seeks locally on a timer, which would fight Listen
  // Together sync, so joining a party always clears any loop first.
  useEffect(() => {
    if (isInParty) clearLoopSection();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isInParty]);
  // Live position mirror for session persistence & child sync without root React re-renders.
  const positionRef = useRef<number>(0);
  const durationRef = useRef<number>(0);
  const lastPrefetchSecRef = useRef<number>(-1);
  useEffect(() => { durationRef.current = duration; }, [duration]);
  const setLivePosition = (pos: number) => {
    positionRef.current = pos;
    playbackPosition.set(pos);
  };
  const isPlayingRef = useRef<boolean>(false);
  useEffect(() => { isPlayingRef.current = isPlaying; }, [isPlaying]);
  // True once the current media element holds a loaded source. Restored
  // sessions set a track without loading it — first play loads instead.
  const sourceLoadedRef = useRef<boolean>(false);
  // Saved position of a restored session, consumed by the first play.
  const pendingPositionRef = useRef<number>(0);
  // Background preload for a restored session: starts buffering the track
  // before Play is pressed so first playback is instant (primary or fallback).
  type RestoredPreloadOutcome = {
    ok: boolean;
    activeTrack: MediaTrack | null;
    fallbackKind: 'unavailable' | 'alternate' | null;
    startAtSec: number;
  };
  type RestoredPreloadEntry = {
    token: number;
    trackId: string;
    startAtSec: number;
    settled: boolean;
    result: RestoredPreloadOutcome | null;
    waitingForPlay: boolean;
    promise: Promise<RestoredPreloadOutcome>;
  };
  const restoredPreloadRef = useRef<RestoredPreloadEntry | null>(null);
  const lastPersistAtRef = useRef<number>(0);
  // Endless autoplay state + exact listened-so-far history for 1-click playlist saving.
  const AUTOPLAY_REFILL_THRESHOLD = 6;
  const AUTOPLAY_QUEUE_MAX = 250;
  const AUTOPLAY_LISTENED_MAX = 500;
  const isAutoplaySessionRef = useRef<boolean>(false);
  const autoplayListenedRef = useRef<MediaTrack[]>([]);
  const autoplaySeedTitleRef = useRef<string>('');
  const autoplayInflightRef = useRef<Promise<MediaTrack[]> | null>(null);
  const [autoplayListenedCount, setAutoplayListenedCount] = useState<number>(0);
  // Playlist-only wrap/random-remaining completion state (never set for albums).
  const isPlaylistRunRef = useRef<boolean>(false);
  const playlistPlayedIdsRef = useRef<Set<string>>(new Set());
  const playlistStartedAtLastRef = useRef<boolean>(false);

  const AUTOPLAY_MODE_STORAGE_KEY = 'freq_autoplay_radio_mode_v1';
  const readSavedAutoplayMode = (): AutoplayRadioMode => {
    try {
      const saved = localStorage.getItem(AUTOPLAY_MODE_STORAGE_KEY);
      if (saved === 'all' || saved === 'familiar' || saved === 'discover' || saved === 'popular' || saved === 'deep_cuts') {
        return saved;
      }
    } catch {}
    return 'all';
  };
  const [autoplayRadioMode, setAutoplayRadioMode] = useState<AutoplayRadioMode>(readSavedAutoplayMode);
  const autoplayRadioModeRef = useRef<AutoplayRadioMode>(autoplayRadioMode);
  useEffect(() => { autoplayRadioModeRef.current = autoplayRadioMode; }, [autoplayRadioMode]);
  const sessionSkippedIdsRef = useRef<Set<string>>(new Set());
  const sessionSkippedArtistsRef = useRef<Record<string, number>>({});
  const consecutiveEarlySkipsRef = useRef<number>(0);
  const lastCompletedAutoplayTrackRef = useRef<MediaTrack | null>(null);
  const recentAutoplayArtistsRef = useRef<string[]>([]);
  const dynamicPivotTimerRef = useRef<number | null>(null);
  const autoplayGenRef = useRef<number>(0);
  const clearDynamicPivotTimer = () => {
    if (dynamicPivotTimerRef.current !== null) {
      window.clearTimeout(dynamicPivotTimerRef.current);
      dynamicPivotTimerRef.current = null;
    }
  };
  const resetAutoplaySessionSignals = () => {
    clearDynamicPivotTimer();
    sessionSkippedIdsRef.current = new Set();
    sessionSkippedArtistsRef.current = {};
    consecutiveEarlySkipsRef.current = 0;
    lastCompletedAutoplayTrackRef.current = null;
    recentAutoplayArtistsRef.current = [];
  };
  useEffect(() => () => clearDynamicPivotTimer(), []);

  const recordAutoplayListened = (track: MediaTrack) => {
    if (!isAutoplaySessionRef.current || !track?.id || track.unavailable) return;
    if (partyService.isInParty() && !partyService.getIsHost()) return;
    const primary = primaryArtistKey(track);
    if (primary && recentAutoplayArtistsRef.current[recentAutoplayArtistsRef.current.length - 1] !== primary) {
      recentAutoplayArtistsRef.current = [...recentAutoplayArtistsRef.current, primary].slice(-4);
    }
    if (autoplayListenedRef.current.some(t => t.id === track.id)) return;
    autoplayListenedRef.current = [...autoplayListenedRef.current, track].slice(-AUTOPLAY_LISTENED_MAX);
    setAutoplayListenedCount(autoplayListenedRef.current.length);
  };

  const handleChangeAutoplayRadioMode = (mode: AutoplayRadioMode) => {
    if (mode === autoplayRadioModeRef.current) return;
    autoplayRadioModeRef.current = mode;
    setAutoplayRadioMode(mode);
    try { localStorage.setItem(AUTOPLAY_MODE_STORAGE_KEY, mode); } catch {}
    const label =
      mode === 'all' ? 'All' :
      mode === 'familiar' ? 'Familiar' :
      mode === 'discover' ? 'Discover' :
      mode === 'popular' ? 'Popular' : 'Deep cuts';
    pushToast(`Autoplay: ${label}`, 'info');
    if (isAutoplaySessionRef.current && currentTrackRef.current) {
      void refillAutoplayQueue(currentTrackRef.current, loadTokenRef.current, true, { replaceTail: true });
    }
  };

  const handleSaveAutoplayPlaylist = () => {
    const tracks = [...autoplayListenedRef.current];
    if (tracks.length === 0) {
      pushToast('Play a song in autoplay first', 'info');
      return;
    }
    const rawBase = (autoplaySeedTitleRef.current || tracks[0].title || 'Mix').trim();
    const base = rawBase.length > 42 ? rawBase.slice(0, 42).trim() : rawBase;
    const saved = libraryStore.saveTracksAsPlaylist(`Autoplay: ${base}`, tracks);
    if (!saved) {
      pushToast('Nothing to save yet', 'info');
      return;
    }
    pushToast(`Saved “${saved.playlist.title}” (${saved.count} ${saved.count === 1 ? 'song' : 'songs'})`, 'success');
  };

  const refillAutoplayQueue = async (
    seedTrack: MediaTrack,
    myToken: number,
    force = false,
    opts?: { replaceTail?: boolean; skipAnchor?: boolean },
  ): Promise<MediaTrack[]> => {
    if (!seedTrack?.id) return [];
    if (!force && !isAutoplaySessionRef.current) return [];
    const replaceTail = !!opts?.replaceTail;
    if (!replaceTail && autoplayInflightRef.current) return autoplayInflightRef.current;

    const myGen = ++autoplayGenRef.current;
    let job: Promise<MediaTrack[]> | null = null;
    job = (async (): Promise<MediaTrack[]> => {
      try {
        const curQueue = queueRef.current;
        const curIdx = queueIndexRef.current;
        const playedAndCurrentIds = replaceTail
          ? curQueue.slice(0, Math.max(0, curIdx + 1)).map(t => t.id)
          : curQueue.map(t => t.id);
        const existingIds = new Set<string>([
          ...playedAndCurrentIds,
          seedTrack.id,
          ...sessionSkippedIdsRef.current,
        ]);
        const anchorTrack = opts?.skipAnchor
          ? null
          : lastCompletedAutoplayTrackRef.current && lastCompletedAutoplayTrackRef.current.id !== seedTrack.id
            ? lastCompletedAutoplayTrackRef.current
            : null;
        const tailSeed = !replaceTail && curQueue.length > 1 ? curQueue[curQueue.length - 1] : null;
        const secondarySeeds: MediaTrack[] = [];
        if (tailSeed && tailSeed.id !== seedTrack.id) secondarySeeds.push(tailSeed);
        if (!opts?.skipAnchor) {
          for (const t of [...autoplayListenedRef.current].reverse()) {
            if (t?.id && t.id !== seedTrack.id && !secondarySeeds.some(s => s.id === t.id)) {
              secondarySeeds.push(t);
              if (secondarySeeds.length >= 2) break;
            }
          }
        }
        const batch = await AutoplayEngine.fetchEndlessAutoplayBatch({
          seedTrack,
          anchorTrack,
          secondarySeeds,
          existingIds,
          likedTracks: libraryStore.getLikedTracks(),
          recentlyPlayed: libraryStore.getRecentlyPlayed(),
          userPlaylists: libraryStore.getUserPlaylists(),
          feedback: libraryStore.getFeedback(),
          playStats: libraryStore.getPlayStats(),
          region: libraryStore.getRegion(),
          limit: CONTINUATION_LIMIT,
          radioMode: autoplayRadioModeRef.current,
          recentArtists: recentAutoplayArtistsRef.current,
          sessionSkippedTrackIds: sessionSkippedIdsRef.current,
          sessionSkippedArtists: sessionSkippedArtistsRef.current,
          allowRecycle: true,
          recyclePool: [...autoplayListenedRef.current, ...curQueue],
        });
        if (myGen !== autoplayGenRef.current) return [];
        if (batch.length > 0 && (force || myToken === loadTokenRef.current)) {
          let added: MediaTrack[] = [];
          setQueue(prev => {
            if (replaceTail) {
              const idx = Math.min(Math.max(0, queueIndexRef.current), Math.max(0, prev.length - 1));
              const head = prev.slice(0, idx + 1);
              const headIds = new Set(head.map(t => t.id));
              added = batch.filter(r => r.id && !headIds.has(r.id));
              return added.length > 0 ? [...head, ...added] : prev;
            }
            const ids = new Set(prev.map(t => t.id));
            added = batch.filter(r => r.id && !ids.has(r.id));
            if (added.length === 0) return prev;
            const merged = [...prev, ...added];
            if (merged.length <= AUTOPLAY_QUEUE_MAX) return merged;
            const drop = Math.max(0, merged.length - AUTOPLAY_QUEUE_MAX);
            const safeDrop = Math.min(drop, Math.max(0, queueIndexRef.current - 20));
            if (safeDrop > 0) setQueueIndex(qi => Math.max(0, qi - safeDrop));
            return merged.slice(safeDrop);
          });
          return added.length > 0 ? added : batch;
        }
        return [];
      } catch (e) {
        console.warn('Autoplay continuation failed:', e);
        return [];
      } finally {
        if (job && autoplayInflightRef.current === job) autoplayInflightRef.current = null;
      }
    })();

    autoplayInflightRef.current = job;
    return job;
  };
  useEffect(() => { shuffleRef.current = isShuffle; }, [isShuffle]);
  useEffect(() => { currentTrackRef.current = currentTrack; }, [currentTrack]);
  const partyPlaybackDesiredRef = useRef<boolean>(true);
  const partyTrackSyncRef = useRef<{
    trackId: string;
    hostPos: number;
    hostTimestamp: number;
    isPlaying: boolean;
    hostLatencySec?: number;
  } | null>(null);
  // Last "current -> next" boundary this guest already pre-resolved from a
  // host hint, so repeated timeline ticks don't re-resolve the same stream.
  const partyNextPreloadKeyRef = useRef<string | null>(null);
  // Audible alignment: shift this device's target by the difference between
  // its own output latency and the host's (so both speakers sound together).
  const partyLatencyComp = (hostLatencySec?: number) => {
    const guest = audioEngine.getOutputLatencySec();
    const host = typeof hostLatencySec === 'number' && Number.isFinite(hostLatencySec) ? hostLatencySec : 0;
    return Math.max(-0.15, Math.min(0.3, guest - host));
  };

  // Tracks confirmed dead in this session (5 min TTL) so fallback search
  // never re-attempts the same dead upload across candidates.
  const deadTrackIdsRef = useRef<Map<string, number>>(new Map());
  const isTrackMarkedDead = (id: string): boolean => {
    const exp = deadTrackIdsRef.current.get(id);
    if (!exp) return false;
    if (exp > Date.now()) return true;
    deadTrackIdsRef.current.delete(id);
    return false;
  };
  const markDeadInSession = (id: string) => {
    if (!id) return;
    deadTrackIdsRef.current.set(id, Date.now() + 5 * 60 * 1000);
    if (deadTrackIdsRef.current.size > 150) {
      const oldest = deadTrackIdsRef.current.keys().next().value;
      if (oldest) deadTrackIdsRef.current.delete(oldest);
    }
  };

  // Listened-minutes bookkeeping: mark = position at last bank. Banking
  // is idempotent (mark advances), so pause/skip/end can all bank safely.
  const listenMarkRef = useRef<{ id: string | null; atSec: number }>({ id: null, atSec: 0 });
  // Track that just reached its natural end; prevents the follow-up play from
  // also booking it as an early skip.
  const lastCompletedTrackIdRef = useRef<string | null>(null);
  const bankListenedMs = () => {
    const t = currentTrackRef.current;
    const mark = listenMarkRef.current;
    if (!t || mark.id !== t.id) return;
    const ms = (positionRef.current - mark.atSec) * 1000;
    if (ms > 2000) libraryStore.recordListenMs(t.id, ms);
    mark.atSec = positionRef.current;
  };

  // Writes the resumable session snapshot (Android PlaybackPersistence
  // parity). Ref-only so mount-once listeners can call it safely.
  const persistSessionNow = () => {
    bankListenedMs();
    const track = currentTrackRef.current;
    const q = queueRef.current;
    if (!track || q.length === 0) return;
    playbackManager.saveSession({
      queue: q,
      queueIndex: queueIndexRef.current,
      trackId: track.id,
      positionMs: Math.round(positionRef.current * 1000),
      shuffle: shuffleRef.current,
      repeatMode: repeatModeRef.current,
    });
  };

  // Setup Audio Engine Event Handlers — subscribe once with cleanup (fixes listener leak)
  useEffect(() => {
    initPowerMode();
    partyService.setPositionGetter(() => audioEngine.getCurrentTime());
    partyService.setOutputLatencyGetter(() => audioEngine.getOutputLatencySec());
    // Host announces its queue-next to guests in the last 30s (see
    // PartyService.getNextTrackHint) so they can warm the stream URL in
    // parallel instead of resolving it after the track change lands.
    partyService.setNextTrackGetter(() => {
      if (repeatModeRef.current === 'ONE') return null;
      const next = queueRef.current[queueIndexRef.current + 1];
      if (!next || next.id === currentTrackRef.current?.id) return null;
      return next;
    });

    const offPlay = audioEngine.onPlay(() => {
      isTransitioningRef.current = false;
      setIsPlaying(true);
      if (partyService.isInParty() && partyService.getIsHost()) {
        partyService.broadcastPlayState(true, audioEngine.getCurrentTime());
      }
      // A track that starts rendering is healthy — reset its failure count.
      const id = currentTrackRef.current?.id;
      if (id) failRef.current = { id, count: 0 };
    });
    const offPause = audioEngine.onPause(() => {
      setIsPlaying(false);
      persistSessionNow();
      if (partyService.isInParty() && partyService.getIsHost()) {
        partyService.broadcastPlayState(false, audioEngine.getCurrentTime());
      }
    });
    const offTime = audioEngine.onTimeUpdate((pos, dur) => {
      partyService.updateLocalPlaybackStatus(pos, isPlayingRef.current, currentTrackRef.current);
      // Keep duration accurate even when the app is in the background (e.g. user in a game or Discord),
      // so Discord presence and party sync always show the exact real track length.
      if (typeof dur === 'number' && Number.isFinite(dur) && dur > 0) {
        setDuration(prevDur => {
          if (Math.abs(prevDur - dur) >= 1) {
            if (currentTrackRef.current && Math.abs((currentTrackRef.current.durationSeconds || 0) - dur) >= 1) {
              currentTrackRef.current.durationSeconds = Math.round(dur);
            }
            return dur;
          }
          return prevDur;
        });
      }
      // Keep the timeline live in every state, including unfocused, without re-rendering <App />.
      setLivePosition(pos);
      if (currentTrackRef.current && queueRef.current.length > 0 && Date.now() - lastPersistAtRef.current >= 10_000) {
        lastPersistAtRef.current = Date.now();
        persistSessionNow();
      }
      const effDur = (typeof dur === 'number' && Number.isFinite(dur) && dur > 0) ? dur : durationRef.current;
      if (queueRef.current.length > 0 && effDur > 0 && Math.abs(pos - lastPrefetchSecRef.current) >= 1) {
        lastPrefetchSecRef.current = pos;
        playbackManager.maybePrefetchNext(
          currentTrackRef.current,
          queueRef.current[queueIndexRef.current + 1],
          effDur,
          pos,
        );
      }
    });

    const offEnd = audioEngine.onTrackEnd(() => {
      handleTrackEndRef.current();
    });

    const offErr = audioEngine.onError((msg) => {
      console.error('Playback stream error:', msg);
      // While handlePlayTrack is actively resolving/loading, its inline try/catch
      // owns retries, cache invalidation, and alternate fallback so timers never race.
      if (loadingRef.current) return;

      const curTrack = currentTrackRef.current;
      const badId = curTrack?.id || null;
      const fallbackBadId = verifiedAudioFallbackId(curTrack);
      if (badId && failRef.current.id === badId) {
        failRef.current.count += 1;
      } else {
        failRef.current = { id: badId, count: 1 };
      }
      if (badId) {
        // Evict cached URL on every failure so retries fetch a fresh stream.
        const badIds = fallbackBadId ? [badId, fallbackBadId] : [badId];
        for (const id of badIds) {
          playbackManager.invalidateCachedSource(id);
          jioSaavnService.invalidateTrackId(id);
          if (window.electronAPI?.invalidateStreamUrl) {
            window.electronAPI.invalidateStreamUrl(id).catch(() => {});
          }
        }
      }
      clearErrorRetryTimer();
      if (badId && failRef.current.count < 3) {
        if (failRef.current.count === 2) {
          // Second direct stream failure on this ID: fall back to an alternate upload.
          markDeadInSession(badId);
          if (fallbackBadId) markDeadInSession(fallbackBadId);
        }
        pushToast(
          failRef.current.count === 2
            ? `Finding alternate stream… (${failRef.current.count}/3)`
            : `Stream broken. Retrying... (${failRef.current.count}/3)`,
          'info',
        );
        const expectedId = badId;
        errorRetryTimerRef.current = setTimeout(() => {
          errorRetryTimerRef.current = null;
          const tr = currentTrackRef.current;
          const q = queueRef.current.length ? queueRef.current : queue;
          if (tr && tr.id === expectedId && !loadingRef.current) {
            handlePlayTrackRef.current(tr, q, true);
          }
        }, 900);
        return;
      } else if (badId && failRef.current.count >= 3) {
        failRef.current = { id: null, count: 0 };
        pushToast('Skipping unplayable track', 'danger');
        setQueue(prev => {
          const idx = prev.findIndex(t => t.id === badId);
          if (idx === -1) return prev;
          const next = prev.filter((_, i) => i !== idx);
          setQueueIndex(cur => {
            if (idx < cur) return Math.max(0, cur - 1);
            if (idx === cur) return Math.min(cur, Math.max(next.length - 1, 0));
            return cur;
          });
          return next;
        });
        errorRetryTimerRef.current = setTimeout(() => {
          errorRetryTimerRef.current = null;
          handleNextRef.current();
        }, 300);
        return;
      }
      handleNextRef.current();
      });

    audioEngine.setMediaSessionActionHandlers({
      onPlay: () => handlePlayPauseRef.current(),
      onPause: () => handlePlayPauseRef.current(),
      onPrev: () => handlePrevRef.current(),
      onNext: () => handleNextRef.current(),
      onSeek: (pos) => handleSeekRef.current(pos),
    });
    return () => { clearErrorRetryTimer(); offPlay(); offPause(); offTime(); offEnd(); offErr(); };
  }, []);

  // Session restore (Android PlaybackPersistence parity): one-shot on
  // mount, restored paused. The restored track starts loading/buffering in
  // the background immediately so the first Play tap starts instantly.
  useEffect(() => {
    const snap = playbackManager.loadSession();
    if (!snap || snap.queue.length === 0) return;
    const idx = clampQueueIndex(snap.queueIndex, snap.queue.length);
    const track = snap.queue[idx] || null;
    setQueue(snap.queue);
    setQueueIndex(idx);
    setCurrentTrack(track);
    const posSec = snap.positionMs / 1000;
    pendingPositionRef.current = posSec;
    setLivePosition(posSec);
    if (track) setDuration(track.durationSeconds || 0);
    setIsShuffle(snap.shuffle);
    setRepeatMode(snap.repeatMode);
    sourceLoadedRef.current = false;

    if (!track?.id || (track.unavailable && !hasSearchableTrackMeta(track))) return;

    // Start loading/buffering without starting playback or touching history.
    const token = ++loadTokenRef.current;
    const entry: RestoredPreloadEntry = {
      token,
      trackId: track.id,
      startAtSec: posSec,
      settled: false,
      result: null,
      waitingForPlay: false,
      promise: Promise.resolve({ ok: false, activeTrack: track, fallbackKind: null, startAtSec: posSec }),
    };
    restoredPreloadRef.current = entry;
    entry.promise = preloadRestoredTrack(track, posSec, token)
      .then(result => {
        if (restoredPreloadRef.current !== entry) return result;
        entry.settled = true;
        entry.result = result;
        if (result.ok && result.activeTrack) {
          entry.trackId = result.activeTrack.id;
          sourceLoadedRef.current = true;
          pendingPositionRef.current = 0;
        }
        return result;
      })
      .catch(() => {
        const result: RestoredPreloadOutcome = {
          ok: false,
          activeTrack: track,
          fallbackKind: null,
          startAtSec: entry.startAtSec,
        };
        if (restoredPreloadRef.current === entry) {
          entry.settled = true;
          entry.result = result;
        }
        return result;
      });

    return () => {
      if (restoredPreloadRef.current === entry) {
        restoredPreloadRef.current = null;
        entry.token = -1;
        ++loadTokenRef.current;
        audioEngine.cancelPreload();
      }
    };
  }, []);

  // Immediate session persist when queue/track/playback mode changes.
  useEffect(() => {
    if (!currentTrack || queue.length === 0) return;
    const now = Date.now();
    if (now - lastPersistAtRef.current < 10_000) return;
    lastPersistAtRef.current = now;
    persistSessionNow();
  }, [currentTrack, queue, queueIndex, isShuffle, repeatMode]);

  // Global Keyboard Shortcuts (remappable in Settings; Esc closes dialogs)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Command palette wins even while an input has focus.
      if (!e.repeat && (e.ctrlKey || e.metaKey) && e.code === 'KeyK') {
        e.preventDefault();
        setIsPaletteOpen(v => !v);
        return;
      }

      const activeTag = (document.activeElement?.tagName || '').toLowerCase();
      if (activeTag === 'input' || activeTag === 'textarea') return;

      const bindings = libraryStore.getShortcuts();
      const match = (code: string, ctrl: boolean) =>
        code === e.code && ctrl === !!(e.ctrlKey || e.metaKey);

      if (match(bindings.playPause.code, bindings.playPause.ctrl)) {
        e.preventDefault();
        handlePlayPause();
      } else if (match(bindings.next.code, bindings.next.ctrl)) {
        e.preventDefault();
        handleNext();
      } else if (match(bindings.prev.code, bindings.prev.ctrl)) {
        e.preventDefault();
        handlePrev();
      } else if (match(bindings.seekForward.code, bindings.seekForward.ctrl)) {
        e.preventDefault();
        handleSeek(positionRef.current + 5);
      } else if (match(bindings.seekBack.code, bindings.seekBack.ctrl)) {
        e.preventDefault();
        handleSeek(positionRef.current - 5);
      } else if (!e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && e.code === 'KeyL') {
        handleToggleLoopSection();
      } else if (match(bindings.mute.code, bindings.mute.ctrl)) {
        handleToggleMute();
      } else if (e.code === 'Escape') {
        if (isPaletteOpen) setIsPaletteOpen(false);
        else if (isCreatePlaylistOpen) setIsCreatePlaylistOpen(false);
        else if (renamePlaylistId) setRenamePlaylistId(null);
        else if (pendingDeletePlaylistId) setPendingDeletePlaylistId(null);
        else if (isNowPlayingOpen) setIsNowPlayingOpen(false);
        else if (isQueueOpen) setIsQueueOpen(false);
        else if (isAddToPlaylistOpen) setIsAddToPlaylistOpen(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isPlaying, isNowPlayingOpen, isQueueOpen, isAddToPlaylistOpen, isMuted, volume, isPaletteOpen, isCreatePlaylistOpen, renamePlaylistId, pendingDeletePlaylistId]);

  const buildDiscordPartyPayload = () => {
    const code = partyService.getPartyCode();
    if (!partyService.isInParty() || !code) return undefined;
    const members = partyService.getMembers();
    const hostMember = members.find(m => m.isHost);
    return {
      code,
      size: members.length || 1,
      max: 5,
      isHost: partyService.getIsHost(),
      privacy: partyService.getPrivacy(),
      hostName: hostMember?.name || partyService.getHostName(),
      listeners: members.filter(m => !m.isHost).map(m => m.name),
    };
  };

  // Synchronize Discord Rich Presence with current playback state.
  // No track → browsing presence (handled main-side). Any real
  // interaction pokes the 5-minute AFK clock (throttled).
  const pausedRpcTimerRef = useRef<number | null>(null);
  useEffect(() => {
    const api = window.electronAPI;
    if (!api) return;

    const clearPausedTimer = () => {
      if (pausedRpcTimerRef.current !== null) {
        window.clearTimeout(pausedRpcTimerRef.current);
        pausedRpcTimerRef.current = null;
      }
    };

    if (!desktopPrefs.discordRpcEnabled) {
      clearPausedTimer();
      return clearPausedTimer;
    }

    // Fresh engine position keeps Discord's timeline aligned with the audio
    // that is actually audible (React state can lag by up to a clock tick).
    const sendPresence = (playing: boolean) => {
      if (!currentTrack || privateMode) return;
      // Prefer the engine clock (authoritative); fall back to React state for
      // a restored-but-not-yet-loaded session.
      const enginePos = audioEngine.getCurrentTime();
      const reportedPos = enginePos > 0 ? enginePos : positionRef.current;
      const exactDuration = duration > 0 ? Math.round(duration) : (currentTrack.durationSeconds || 194);
      api.updateDiscordPresence({
        track: {
          id: currentTrack.id,
          title: currentTrack.title,
          artist: currentTrack.artist,
          album: currentTrack.album,
          artworkUrl: currentTrack.artworkUrl,
          durationSeconds: exactDuration,
        },
        isPlaying: playing,
        position: reportedPos,
        audioMode,
        party: buildDiscordPartyPayload(),
      });
    };

    // Private mode / stopped: always browsing presence, never the track.
    if (!currentTrack || privateMode) {
      clearPausedTimer();
      api.updateDiscordPresence({
        track: null,
        isPlaying: false,
        position: 0,
        audioMode,
        party: !privateMode ? buildDiscordPartyPayload() : undefined,
      });
      return clearPausedTimer;
    }

    if (isPlaying) {
      clearPausedTimer();
      sendPresence(true);
      return clearPausedTimer;
    }

    // During auto-advance the engine briefly pauses the old source before the
    // next one starts. Never publish "Paused" for that transient: the next
    // track's play event sends the accurate state.
    if (isTrackLoading || isTransitioningRef.current) {
      clearPausedTimer();
      return clearPausedTimer;
    }

    // A real pause (or repeat-off stop). Debounce briefly so a track boundary
    // can't flash "Paused", then report the exact frozen position.
    clearPausedTimer();
    pausedRpcTimerRef.current = window.setTimeout(() => {
      pausedRpcTimerRef.current = null;
      sendPresence(false);
    }, 600);

    return clearPausedTimer;
  }, [currentTrack, isPlaying, duration, audioMode, privateMode, isTrackLoading, isInParty, isPartyHost, partyMembers, partyMembersCount, partyPrivacy, desktopPrefs.discordRpcEnabled]);

  useEffect(() => {
    if (!window.electronAPI?.pokeDiscordPresence || !desktopPrefs.discordRpcEnabled) return;
    let lastPoke = 0;
    const poke = () => {
      const now = Date.now();
      if (now - lastPoke < 5000) return;
      lastPoke = now;
      window.electronAPI?.pokeDiscordPresence().catch(() => {});
    };
    window.addEventListener('pointerdown', poke);
    window.addEventListener('keydown', poke);
    return () => {
      window.removeEventListener('pointerdown', poke);
      window.removeEventListener('keydown', poke);
    };
  }, [desktopPrefs.discordRpcEnabled]);

  const hasSearchableTrackMeta = (track: MediaTrack): boolean => {
    const title = (track?.title || '').trim();
    if (!title) return false;
    if (/^song unavailable$/i.test(title) || /^unknown title$/i.test(title)) return false;
    if (/^\[?(deleted|private|unavailable)\b/i.test(title)) return false;
    return true;
  };

  // Alternate-upload fallback: when a track's upload is dead or unavailable
  // (removed/region-locked/bot-checked), find the same song on YouTube/JioSaavn
  // and resolve a playable stream cleanly.
  const resolveAlternateUpload = async (
    seed: MediaTrack,
    token: number,
  ): Promise<{ track: MediaTrack; url: string } | null> => {
    if (!window.electronAPI) return null;
    try {
      const cleanSeedTitle = seed.title
        .replace(/[\(\[].*?[\)\]]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim() || seed.title.trim();
      const artistHint = seed.artist && !/^(unknown artist|unavailable on youtube|soundcloud)$/i.test(seed.artist.trim())
        ? seed.artist.split(',')[0].trim()
        : '';
      const query = `${cleanSeedTitle} ${artistHint}`.trim();
      const titleOnly = cleanSeedTitle;

      const [ytPrimary, catalogHits, saavnHits] = await Promise.all([
        ytMusicService.searchYouTube(`${query} official audio`, false).catch(() => [] as MediaTrack[]),
        ytMusicService.searchCatalog(query).catch(() => [] as MediaTrack[]),
        jioSaavnService.search(query, 10).catch(() => [] as MediaTrack[]),
      ]);

      const collectMatches = (batches: MediaTrack[][]) => {
        const all = batches.flat().filter(c => c && c.id && !c.unavailable && c.id !== seed.id && !isTrackMarkedDead(c.id));
        const seenIds = new Set<string>([seed.id]);
        const strict: MediaTrack[] = [];

        for (const cand of all) {
          if (seenIds.has(cand.id)) continue;
          seenIds.add(cand.id);
          // Audio-only verification: music videos, skits/noisy clips, remixes,
          // covers, other artists' same-named songs and mismatched lengths are
          // all rejected before a candidate can become the hidden fallback.
          if (isUnrequestedVariation(seed, cand)) continue;
          if (!isDurationCompatible(seed.durationSeconds, cand.durationSeconds)) continue;
          if (!isAlternateUploadMatch(seed, cand)) continue;
          strict.push(cand);
        }
        return strict
          .map((track, index) => ({ track, index, score: alternateUploadScore(seed, track) }))
          .sort((a, b) => b.score - a.score || a.index - b.index)
          .map(entry => entry.track);
      };

      let strictCandidates = collectMatches([saavnHits, catalogHits, ytPrimary]);
      if (strictCandidates.length === 0 && query !== titleOnly) {
        const ytTitleOnly = await ytMusicService.searchYouTube(titleOnly, false).catch(() => [] as MediaTrack[]);
        strictCandidates = collectMatches([saavnHits, catalogHits, ytTitleOnly]);
      }

      const orderedCandidates = strictCandidates.slice(0, 6);
      const attemptedIds = new Set<string>();
      for (const c of orderedCandidates) {
        if (token !== loadTokenRef.current) return null;
        if (attemptedIds.has(c.id) || isTrackMarkedDead(c.id)) continue;
        attemptedIds.add(c.id);
        try {
          const src = await playbackManager.resolveSource(c);
          if (isPlayableSource(src)) {
            const url = sourceUrlOf(src);
            if (url) return { track: c, url };
          }
          markDeadInSession(c.id);
        } catch {
          markDeadInSession(c.id);
          // try next upload candidate
        }
      }
    } catch (err) {
      console.warn('Alternate upload search failed:', err);
    }
    return null;
  };

  // Restored-session background preload: resolve and buffer the restored
  // track (primary source first, then alternate uploads) without starting
  // playback. Mirrors handlePlayTrack's fallback order so the first Play tap
  // starts the right song immediately, including the duration/variation checks.
  const preloadRestoredTrack = async (
    seedTrack: MediaTrack,
    requestedStartAtSec: number,
    token: number,
  ): Promise<RestoredPreloadOutcome> => {
    const startAtSec = requestedStartAtSec;
    let track = seedTrack;
    const failOutcome = (): RestoredPreloadOutcome => ({
      ok: false,
      activeTrack: track,
      fallbackKind: null,
      startAtSec,
    });

    try {
      track = await withLocalFile(track);
    } catch {}
    if (token !== loadTokenRef.current) return failOutcome();
    if (track.audioFallbackId && !track.audioFallbackVerified) {
      track = { ...track, audioFallbackId: undefined, audioFallbackVerified: undefined };
    }

    const hasResolvableId =
      /^[A-Za-z0-9_-]{11}$/.test(track.id) ||
      track.id.startsWith('saavn:') ||
      !!track.mediaUri;
    const storedFallbackId = verifiedAudioFallbackId(track);
    const skipDirect =
      !hasResolvableId ||
      isTrackMarkedDead(track.id) ||
      (!!storedFallbackId && isTrackMarkedDead(storedFallbackId));

    const invalidateIds = async (ids: string[]) => {
      for (const id of ids) {
        if (!id) continue;
        playbackManager.invalidateCachedSource(id);
        jioSaavnService.invalidateTrackId(id);
        if (window.electronAPI?.invalidateStreamUrl) {
          await window.electronAPI.invalidateStreamUrl(id).catch(() => {});
        }
      }
    };

    if (!skipDirect) {
      for (let attempt = 0; attempt < 2; attempt += 1) {
        if (token !== loadTokenRef.current) return failOutcome();
        try {
          const resolved = await playbackManager.resolveAudioSource(track);
          const url = isPlayableSource(resolved) ? sourceUrlOf(resolved) : null;
          if (!url) throw new Error(`No playable source for ${track.id}`);
          if (token !== loadTokenRef.current) return failOutcome();
          await audioEngine.preload(url, track, startAtSec);
          if (token !== loadTokenRef.current) return failOutcome();
          if (track.unavailable) {
            libraryStore.markTrackUnavailable(track.id, false);
          }
          setQueue(prev => prev.map(t => (t.id === seedTrack.id ? track : t)));
          setCurrentTrack(prev => (prev && prev.id === seedTrack.id ? track : prev));
          return { ok: true, activeTrack: track, fallbackKind: null, startAtSec };
        } catch {
          if (token !== loadTokenRef.current) return failOutcome();
          const ids = [track.id];
          const curFallbackId = verifiedAudioFallbackId(track);
          if (curFallbackId) ids.push(curFallbackId);
          await invalidateIds(ids);
          // A persisted hidden alternate id may itself be the wrong upload
          // (for example a loop). Drop it after the first failure so the retry
          // and alternate search find a fresh, duration-matched upload.
          if (curFallbackId && attempt === 0 && !track.mediaUri) {
            markDeadInSession(curFallbackId);
            track = { ...track, audioFallbackId: undefined, audioFallbackVerified: undefined };
          }
        }
      }
    }
    if (token !== loadTokenRef.current) return failOutcome();
    if (hasResolvableId && navigator.onLine !== false) {
      markDeadInSession(track.id);
      const deadFallbackId = verifiedAudioFallbackId(track);
      if (deadFallbackId) markDeadInSession(deadFallbackId);
    }

    if (hasSearchableTrackMeta(track)) {
      for (let altAttempt = 0; altAttempt < 2; altAttempt += 1) {
        if (token !== loadTokenRef.current) return failOutcome();
        const alt = await resolveAlternateUpload(track, token);
        if (!alt || token !== loadTokenRef.current) break;
        const displayTrack: MediaTrack = {
          ...track,
          id: seedTrack.id,
          audioFallbackId: alt.track.id,
          audioFallbackVerified: true,
          unavailable: undefined,
          unavailableReason: undefined,
        };
        try {
          await audioEngine.preload(alt.url, displayTrack, startAtSec);
          if (token !== loadTokenRef.current) return failOutcome();
          setQueue(prev => prev.map(t => (t.id === seedTrack.id ? displayTrack : t)));
          setCurrentTrack(prev => (prev && prev.id === seedTrack.id ? displayTrack : prev));
          libraryStore.healPlaylistTrack(seedTrack.id, alt.track);
          if (track.unavailable) {
            libraryStore.markTrackUnavailable(seedTrack.id, false);
          }
          return {
            ok: true,
            activeTrack: displayTrack,
            fallbackKind: track.unavailable ? 'unavailable' : 'alternate',
            startAtSec,
          };
        } catch {
          if (token !== loadTokenRef.current) return failOutcome();
          await invalidateIds([alt.track.id]);
          markDeadInSession(alt.track.id);
        }
      }
    }
    return failOutcome();
  };

  const pickRandomIndex = (q: MediaTrack[], exclude: number): number => {
    if (q.length <= 1) return 0;
    let idx = Math.floor(Math.random() * q.length);
    if (idx === exclude) idx = (idx + 1) % q.length;
    return idx;
  };

  const handlePlayTrack = async (
    track: MediaTrack,
    playlist?: MediaTrack[],
    isExplicit?: boolean,
    startAtSec: number = 0,
    fromPartySync: boolean = false,
    playOpts?: { keepAutoplay?: boolean; startAutoplayRadio?: boolean; playlistMode?: boolean; keepPlaylistRun?: boolean },
  ) => {
    if (!track?.id) return;

    if (track.unavailable && !hasSearchableTrackMeta(track)) {
      const nextPlayable = playlist?.find(t => !t.unavailable || hasSearchableTrackMeta(t));
      if (nextPlayable && playlist && playlist.length > 1) {
        pushToast(`“${track.title}” is unavailable — skipping`, 'info');
        handlePlayTrack(nextPlayable, playlist.filter(t => !t.unavailable || hasSearchableTrackMeta(t)), isExplicit, 0, fromPartySync, playOpts);
      } else {
        pushToast('Song unavailable', 'danger');
      }
      return;
    }

    // Party guard: non-host guest cannot play or switch tracks on their own unless they leave the party
    if (partyService.isInParty() && !partyService.getIsHost() && !fromPartySync) {
      pushToast('Only the host can choose songs in a party. Leave the party to play your own music.', 'info');
      return;
    }
    clearDynamicPivotTimer();
    let skippedArtistKeysForTail: Set<string> | null = null;
    let shouldPivotTailAfterLoad = false;
    // Behavioral feedback + YT Music Dynamic Queue skip reaction.
    const outgoing = currentTrackRef.current;
    if (
      outgoing &&
      outgoing.id !== track.id &&
      !fromPartySync &&
      !partyService.isInParty() &&
      sourceLoadedRef.current &&
      lastCompletedTrackIdRef.current !== outgoing.id
    ) {
      const listened = positionRef.current;
      const total = durationRef.current > 0 ? durationRef.current : outgoing.durationSeconds || 0;
      const ratio = total > 0 ? listened / total : 0;
      if (total > 0 && listened > 2) {
        libraryStore.recordTrackSkip(outgoing, ratio);
      }
      if (isAutoplaySessionRef.current && playOpts?.keepAutoplay) {
        if (total > 0 && listened > 0.5 && ratio < 0.35) {
          sessionSkippedIdsRef.current.add(outgoing.id);
          const keys = artistKeysOf(outgoing);
          if (keys.length > 0) {
            skippedArtistKeysForTail = new Set(keys);
            for (const k of keys) {
              sessionSkippedArtistsRef.current[k] = (sessionSkippedArtistsRef.current[k] || 0) + 1;
            }
          }
          consecutiveEarlySkipsRef.current += 1;
          if (consecutiveEarlySkipsRef.current >= 2) {
            shouldPivotTailAfterLoad = true;
          }
        } else if (total > 0 && ratio >= 0.7) {
          consecutiveEarlySkipsRef.current = 0;
          lastCompletedAutoplayTrackRef.current = outgoing;
        }
      }
    }
    lastCompletedTrackIdRef.current = null;
    clearErrorRetryTimer();
    loadingRef.current = true;
    setIsTrackLoading(true);
    isTransitioningRef.current = true;
    // A restored-session preload belongs to the previous selection: cancel
    // and invalidate it before awaiting anything else.
    restoredPreloadRef.current = null;
    const token = ++loadTokenRef.current;
    audioEngine.cancelPreload();
    clearLoopSection();
    // Offline first: attach the downloaded file when present and intact.
    track = await withLocalFile(track);
    if (token !== loadTokenRef.current) return;
    // Legacy saved fallbacks were not audio-verified (they could point at a
    // music video with skits/noise). Drop them and resolve cleanly instead.
    if (track.audioFallbackId && !track.audioFallbackVerified) {
      track = { ...track, audioFallbackId: undefined, audioFallbackVerified: undefined };
    }
    // New selection: the next-track prefetch belongs to the old boundary.
    playbackManager.resetPrefetch();
    // Stop current audio immediately and reset the timeline; the new
    // track starts only after its stream resolves.
    audioEngine.pause();
    clearErrorRetryTimer();
    loadingRef.current = true;
    setIsTrackLoading(true);
    lastPrefetchSecRef.current = -1;
    sourceLoadedRef.current = false;
    setLivePosition(0);
    setDuration(0);
    setCurrentTrack(track);
    const originalTrackId = track.id;
    if (!track.unavailable) libraryStore.recordPlayed(track);
    const keepAutoplay = !!playOpts?.keepAutoplay;
    const startAutoplayRadio = !!playOpts?.startAutoplayRadio;
    const resolvedExplicit = isExplicit ?? (playlist ? playlist.length > 1 : false);
    if (fromPartySync) {
      isAutoplaySessionRef.current = false;
      autoplayListenedRef.current = [];
      setAutoplayListenedCount(0);
      resetAutoplaySessionSignals();
    } else if (startAutoplayRadio) {
      isAutoplaySessionRef.current = true;
      autoplaySeedTitleRef.current = track.title || '';
      autoplayListenedRef.current = [];
      setAutoplayListenedCount(0);
      resetAutoplaySessionSignals();
    } else if (!keepAutoplay) {
      resetAutoplaySessionSignals();
      if (!resolvedExplicit) {
        isAutoplaySessionRef.current = true;
        autoplaySeedTitleRef.current = track.title || '';
        autoplayListenedRef.current = [];
        setAutoplayListenedCount(0);
      } else {
        isAutoplaySessionRef.current = false;
        autoplayListenedRef.current = [];
        setAutoplayListenedCount(0);
      }
    }
    recordAutoplayListened(track);
    // Warm dynamic lyrics immediately in the background so opening Lyrics is instant.
    void fetchLyrics(track.id, track.title, track.artist, track.album, track.durationSeconds).catch(() => {});

    const cleanPlaylist = playlist ? playlist.filter(t => !t.unavailable || hasSearchableTrackMeta(t)) : [];
    let newQueue = cleanPlaylist.length > 0 ? [...cleanPlaylist] : [track];
    let newIndex = newQueue.findIndex(t => t.id === track.id);
    if (newIndex === -1) {
      newQueue = [track, ...newQueue];
      newIndex = 0;
    }

    // Immediate YT Music-style artist suppression inside the unplayed tail.
    if (keepAutoplay && skippedArtistKeysForTail && skippedArtistKeysForTail.size > 0 && newIndex + 1 < newQueue.length) {
      const head = newQueue.slice(0, newIndex + 1);
      const tail = newQueue.slice(newIndex + 1);
      const stay: MediaTrack[] = [];
      const pushed: MediaTrack[] = [];
      for (const item of tail) {
        if (artistKeysOf(item).some(k => skippedArtistKeysForTail!.has(k))) pushed.push(item);
        else stay.push(item);
      }
      if (pushed.length > 0) newQueue = [...head, ...stay, ...pushed];
    }

    const playlistMode = !!playOpts?.playlistMode;
    const keepPlaylistRun = !!playOpts?.keepPlaylistRun;
    if (fromPartySync || (!playlistMode && !keepPlaylistRun)) {
      isPlaylistRunRef.current = false;
      playlistPlayedIdsRef.current.clear();
      playlistStartedAtLastRef.current = false;
    } else if (playlistMode && !keepPlaylistRun) {
      isPlaylistRunRef.current = newQueue.length > 1;
      playlistPlayedIdsRef.current = new Set([track.id]);
      playlistStartedAtLastRef.current = newQueue.length > 1 && newIndex === newQueue.length - 1;
    } else if (keepPlaylistRun && isPlaylistRunRef.current) {
      playlistPlayedIdsRef.current.add(track.id);
    }

    setQueue(newQueue);
    setQueueIndex(newIndex);

    // Resolve audio through the ordered source chain (local → yt-dlp
    // bridge → cloud → JioSaavn), falling back to alternate uploads if dead
    // or if the loaded media element rejects the resolved stream URL.
    try {
      let activeTrack = track;
      let startedPlayback = false;
      let lastError: unknown = null;
      const hasResolvableId =
        /^[A-Za-z0-9_-]{11}$/.test(track.id) ||
        track.id.startsWith('saavn:') ||
        !!track.mediaUri;
      const fallbackId = verifiedAudioFallbackId(track);
      const skipDirect =
        !hasResolvableId ||
        isTrackMarkedDead(track.id) ||
        (!!fallbackId && isTrackMarkedDead(fallbackId));

      const invalidateCandidate = async (candidateId: string) => {
        const ids = new Set<string>([candidateId]);
        if (candidateId === track.id && fallbackId) ids.add(fallbackId);
        for (const id of ids) {
          if (!id) continue;
          playbackManager.invalidateCachedSource(id);
          jioSaavnService.invalidateTrackId(id);
          if (window.electronAPI?.invalidateStreamUrl) {
            await window.electronAPI.invalidateStreamUrl(id).catch(() => {});
          }
        }
      };

      const attemptDirectStart = async (): Promise<boolean> => {
        for (let attempt = 0; attempt < 2; attempt += 1) {
          if (token !== loadTokenRef.current) return false;
          const resolved = await playbackManager.resolveAudioSource(track);
          const resolvedUrl = isPlayableSource(resolved) ? sourceUrlOf(resolved) : null;
          if (token !== loadTokenRef.current) return false;
          if (!resolvedUrl) {
            lastError = new Error(`No playable source for ${track.id}`);
            continue;
          }
          try {
            await audioEngine.loadAndPlay(resolvedUrl, track, startAtSec);
            if (token !== loadTokenRef.current) return false;
            if (track.unavailable) {
              libraryStore.markTrackUnavailable(track.id, false);
            }
            activeTrack = track;
            return true;
          } catch (err) {
            lastError = err;
            if (token !== loadTokenRef.current) return false;
            await invalidateCandidate(track.id);
            // A persisted hidden alternate id may itself be the wrong upload
            // (for example a loop). Drop it after the first failure so the
            // retry and alternate search find a fresh, duration-matched upload.
            if (fallbackId && attempt === 0 && !track.mediaUri && track.audioFallbackId) {
              markDeadInSession(fallbackId);
              track = { ...track, audioFallbackId: undefined, audioFallbackVerified: undefined };
              setQueue(prev => prev.map(t => (t.id === originalTrackId ? track : t)));
              setCurrentTrack(prev => (prev && prev.id === originalTrackId ? track : prev));
            }
          }
        }
        return false;
      };

      if (!skipDirect) {
        startedPlayback = await attemptDirectStart();
      }

      if (!startedPlayback && token === loadTokenRef.current) {
        if (hasResolvableId && navigator.onLine !== false) {
          markDeadInSession(track.id);
          if (fallbackId) markDeadInSession(fallbackId);
        }
        if (hasSearchableTrackMeta(track)) {
          for (let altAttempt = 0; altAttempt < 2; altAttempt += 1) {
            if (token !== loadTokenRef.current) break;
            const alt = await resolveAlternateUpload(track, token);
            if (!alt || token !== loadTokenRef.current) break;
            try {
              // Display identity stays the searched track; the alternate
              // upload contributes audio only (and a hidden fallback id).
              const displayTrack: MediaTrack = {
                ...track,
                id: originalTrackId,
                audioFallbackId: alt.track.id,
                audioFallbackVerified: true,
                unavailable: undefined,
                unavailableReason: undefined,
              };
              await audioEngine.loadAndPlay(alt.url, displayTrack, startAtSec);
              if (token !== loadTokenRef.current) break;
              activeTrack = displayTrack;
              setQueue(prev => prev.map(t => (t.id === originalTrackId ? displayTrack : t)));
              setCurrentTrack(prev => (prev && prev.id === originalTrackId ? displayTrack : prev));
              libraryStore.healPlaylistTrack(originalTrackId, alt.track);
              if (track.unavailable) {
                libraryStore.markTrackUnavailable(originalTrackId, false);
              }
              pushToast(
                track.unavailable ? `Fetched “${track.title}” from YouTube` : `Playing alternate upload of “${track.title}”`,
                'info',
              );
              startedPlayback = true;
              break;
            } catch (altPlayErr) {
              lastError = altPlayErr;
              if (token !== loadTokenRef.current) break;
              await invalidateCandidate(alt.track.id);
              markDeadInSession(alt.track.id);
            }
          }
        }
      }

      // A newer tap superseded this load — never start stale audio or mark errors.
      if (token !== loadTokenRef.current) return;
      if (!startedPlayback) {
        throw lastError ?? new Error(`Song unavailable: ${track.title}`);
      }
      // Party sync catch-up: Compensate for source resolution & audio buffering time on guest
      if (partyService.isInParty() && !partyService.getIsHost()) {
        if (!partyPlaybackDesiredRef.current) {
          audioEngine.pause();
          setIsPlaying(false);
        } else if (partyTrackSyncRef.current && partyTrackSyncRef.current.trackId === activeTrack.id) {
          const sync = partyTrackSyncRef.current;
          const expectedHostPos =
            partyService.projectHostPosition(sync.hostPos, sync.hostTimestamp, sync.isPlaying) +
            (sync.isPlaying ? partyLatencyComp(sync.hostLatencySec) : 0);
          const diff = expectedHostPos - audioEngine.getCurrentTime();
          // Speaker groups align tightly; normal Listen Together allows a
          // couple of seconds of looseness and never trims tempo.
          const tight = partyService.isSpeakerMode();
          if (Math.abs(diff) > (tight ? 0.4 : 2.5)) {
            audioEngine.seek(expectedHostPos);
            setLivePosition(expectedHostPos);
            audioEngine.setSyncRateMultiplier(1.0);
          } else {
            audioEngine.syncDrift(expectedHostPos, false, tight);
          }
        }

      }
      sourceLoadedRef.current = true;
      libraryStore.recordTrackStart(activeTrack);
      listenMarkRef.current = { id: activeTrack.id, atSec: startAtSec };
      if (startAtSec > 0 && !partyService.isInParty()) {
        setLivePosition(startAtSec);
      }
      if (token !== loadTokenRef.current) {
        audioEngine.pause();
        return;
      }
      resolveFailRef.current = 0;

      // Broadcast to Listen Together party if we are the Host
      if (partyService.getIsHost() && partyService.isInParty()) {
        partyService.broadcastTrackChange(activeTrack, startAtSec, true);
      }

      if (token === loadTokenRef.current) {
        loadingRef.current = false;
        setIsTrackLoading(false);
      }
      if (isAutoplaySessionRef.current) {
        const upcomingCount = Math.max(0, newQueue.length - 1 - newIndex);
        if (shouldPivotTailAfterLoad) {
          // Debounced Dynamic Queue pivot: after 2 consecutive early skips,
          // rebuild the unplayed queue tail around the song the user lands on.
          clearDynamicPivotTimer();
          dynamicPivotTimerRef.current = window.setTimeout(() => {
            dynamicPivotTimerRef.current = null;
            if (token === loadTokenRef.current && isAutoplaySessionRef.current) {
              consecutiveEarlySkipsRef.current = 0;
              void refillAutoplayQueue(activeTrack, token, true, { replaceTail: true, skipAnchor: true });
            }
          }, 1800);
        } else if (upcomingCount <= AUTOPLAY_REFILL_THRESHOLD) {
          void refillAutoplayQueue(activeTrack, token);
        }
      }
    } catch (err: any) {
      console.error('Audio playback failed for track:', track.title, err);
      if (token !== loadTokenRef.current) return;
      loadingRef.current = false;
      setIsTrackLoading(false);
      // Only mark unavailable in playlists if online and extraction+alternate failed.
      if (navigator.onLine !== false) {
        libraryStore.markTrackUnavailable(track.id, true, 'Song unavailable');
      }
      const q = queueRef.current.length ? queueRef.current : queue;
      if (q.length > 1 && resolveFailRef.current < 2) {
        // Move on to the next track instead of stranding the bar dead.
        resolveFailRef.current += 1;
        pushToast(`Song unavailable: “${track.title}” — skipping`, 'danger');
        setTimeout(() => {
          if (token === loadTokenRef.current) handleNextRef.current();
        }, 400);
      } else {
        pushToast(`Song unavailable: “${track.title}”`, 'danger');
      }
    }
  };

  // Consume a successfully preloaded restored-session track on the first Play
  // tap: start playback immediately at the saved position, record history, and
  // broadcast to a party if hosting.
  const startRestoredPreloadPlayback = async (entry: RestoredPreloadEntry) => {
    const result = entry.result;
    const activeTrack = result?.activeTrack;
    if (!result?.ok || !activeTrack) return;
    if (restoredPreloadRef.current !== entry) return;
    restoredPreloadRef.current = null;

    const token = entry.token;
    const startAtSec = entry.startAtSec;
    pendingPositionRef.current = 0;
    clearErrorRetryTimer();
    loadingRef.current = true;
    setIsTrackLoading(true);
    isTransitioningRef.current = true;
    lastPrefetchSecRef.current = -1;

    sourceLoadedRef.current = true;
    if (!activeTrack.unavailable) libraryStore.recordPlayed(activeTrack);
    libraryStore.recordTrackStart(activeTrack);
    listenMarkRef.current = { id: activeTrack.id, atSec: startAtSec };
    setCurrentTrack(activeTrack);
    if (startAtSec > 0 && !partyService.isInParty()) {
      setLivePosition(startAtSec);
    }
    if (result.fallbackKind) {
      pushToast(
        result.fallbackKind === 'unavailable'
          ? `Fetched “${activeTrack.title}” from YouTube`
          : `Playing alternate upload of “${activeTrack.title}”`,
        'info',
      );
    }
    if (partyService.getIsHost() && partyService.isInParty()) {
      partyService.broadcastTrackChange(activeTrack, startAtSec, true);
    }

    try {
      if (startAtSec > 0 && Math.abs(audioEngine.getCurrentTime() - startAtSec) > 0.6) {
        audioEngine.seek(startAtSec);
      }
      await audioEngine.play();
      if (token !== loadTokenRef.current) return;
      loadingRef.current = false;
      setIsTrackLoading(false);
      resolveFailRef.current = 0;
    } catch (err) {
      if (token !== loadTokenRef.current) return;
      console.error('Restored playback failed:', err);
      audioEngine.cancelPreload();
      loadingRef.current = false;
      setIsTrackLoading(false);
      sourceLoadedRef.current = false;
      pushToast('Playback failed. Reloading the song.', 'danger');
      const q = queueRef.current.length ? queueRef.current : queue;
      void handlePlayTrackRef.current(activeTrack, q, true, startAtSec);
    }
  };

  const handlePlayPause = () => {
    if (partyService.isInParty() && !partyService.getIsHost()) {
      pushToast('Playback is controlled by the party host. Leave the party to control playback.', 'info');
      return;
    }
    if (!currentTrack || loadingRef.current) return;

    const restored = restoredPreloadRef.current;
    if (restored) {
      if (restored.settled) {
        if (restored.result?.ok && restored.result.activeTrack) {
          void startRestoredPreloadPlayback(restored);
          return;
        }
        // Preload failed at startup: run the full resolve + alternate path.
        restoredPreloadRef.current = null;
        const q = queueRef.current.length ? queueRef.current : queue;
        const seed = restored.result?.activeTrack || currentTrackRef.current || currentTrack;
        const at = restored.startAtSec;
        pendingPositionRef.current = 0;
        void handlePlayTrack(seed, q, true, at);
        return;
      }
      if (!restored.waitingForPlay) {
        restored.waitingForPlay = true;
        const entry = restored;
        void entry.promise.then(result => {
          if (restoredPreloadRef.current !== entry) return;
          if (result.ok && result.activeTrack) {
            void startRestoredPreloadPlayback(entry);
          } else {
            restoredPreloadRef.current = null;
            const q = queueRef.current.length ? queueRef.current : queue;
            const seed = result.activeTrack || currentTrackRef.current || currentTrack;
            const at = entry.startAtSec;
            pendingPositionRef.current = 0;
            void handlePlayTrack(seed, q, true, at);
          }
        });
      }
      return;
    }

    if (!sourceLoadedRef.current) {
      // Restored session: a track is set but no media was ever loaded —
      // load it now, resuming at the saved position.
      const q = queueRef.current.length ? queueRef.current : queue;
      const at = pendingPositionRef.current;
      pendingPositionRef.current = 0;
      handlePlayTrack(currentTrack, q, true, at);
      return;
    }
    if (isPlaying) {
      audioEngine.pause();
      if (partyService.getIsHost() && partyService.isInParty()) {
        partyService.broadcastPlayState(false, positionRef.current);
      }
    } else {
      audioEngine.play().then(() => {
        if (partyService.getIsHost() && partyService.isInParty()) {
          partyService.broadcastPlayState(true, positionRef.current);
        }
      }).catch((e: any) => {
        console.error('Play toggle failed:', e);
        pushToast('Playback failed — trying next track', 'danger');
        handleNextRef.current();
      });
    }
  };

  const handleStop = () => {
    if (partyService.isInParty() && !partyService.getIsHost()) {
      pushToast('Only the host can stop party playback.', 'info');
      return;
    }
    if (!currentTrack) return;
    bankListenedMs();
    // Cross: stop audio, cancel any pending load, reset and close the bar.
    clearErrorRetryTimer();
    ++loadTokenRef.current;
    restoredPreloadRef.current = null;
    pendingPositionRef.current = 0;
    loadingRef.current = false;
    isTransitioningRef.current = false;
    sourceLoadedRef.current = false;
    setIsTrackLoading(false);
    audioEngine.cancelPreload();
    clearLoopSection();
    audioEngine.pause();
    audioEngine.seek(0);
    setLivePosition(0);
    setDuration(0);
    setCurrentTrack(null);
  };

  const handlePrev = () => {
    if (partyService.isInParty() && !partyService.getIsHost()) {
      pushToast('Only the host can skip tracks in a party.', 'info');
      return;
    }
    const q = queueRef.current.length ? queueRef.current : queue;
    const qi = queueRef.current.length ? queueIndexRef.current : queueIndex;
    if (positionRef.current > 3) {
      handleSeek(0);
      return;
    }
    if (q.length === 0) return;
    bankListenedMs();
    const prevIndex = qi > 0 ? qi - 1 : q.length - 1;
    setQueueIndex(prevIndex);
    handlePlayTrack(q[prevIndex], q, true, 0, false, { keepAutoplay: isAutoplaySessionRef.current, keepPlaylistRun: isPlaylistRunRef.current });
  };

  const handleNext = () => {
    if (partyService.isInParty() && !partyService.getIsHost()) {
      pushToast('Only the host can skip tracks in a party.', 'info');
      return;
    }
    const q = queueRef.current.length ? queueRef.current : queue;
    const qi = queueRef.current.length ? queueIndexRef.current : queueIndex;
    if (q.length === 0) return;
    bankListenedMs();
    const shuffleOn = shuffleRef.current || isShuffle;
    if (!shuffleOn && isPlaylistRunRef.current && repeatModeRef.current === 'OFF') {
      const playlistNext = computePlaylistNextIndex(
        q,
        qi,
        playlistPlayedIdsRef.current,
        playlistStartedAtLastRef.current,
      );
      if (playlistNext >= 0 && q[playlistNext]) {
        setQueueIndex(playlistNext);
        handlePlayTrack(q[playlistNext], q, true, 0, false, { keepAutoplay: false, keepPlaylistRun: true });
        return;
      }
      if (q[0]) {
        playlistPlayedIdsRef.current = new Set([q[0].id]);
        playlistStartedAtLastRef.current = false;
        setQueueIndex(0);
        handlePlayTrack(q[0], q, true, 0, false, { keepAutoplay: false, keepPlaylistRun: true });
        return;
      }
    }
    if (!shuffleOn && qi + 1 >= q.length && isAutoplaySessionRef.current && currentTrackRef.current) {
      const seed = currentTrackRef.current;
      const myToken = loadTokenRef.current;
      void refillAutoplayQueue(seed, myToken, true).then(added => {
        if (myToken !== loadTokenRef.current) return;
        const nextTrack = added[0] ?? q[0];
        if (nextTrack) {
          const baseQ = queueRef.current.length ? queueRef.current : q;
          const mergedQ = baseQ.some(t => t.id === nextTrack.id)
            ? baseQ
            : [...baseQ, ...added.filter(a => !baseQ.some(b => b.id === a.id))];
          const idx = Math.max(0, mergedQ.findIndex(t => t.id === nextTrack.id));
          setQueue(mergedQ);
          setQueueIndex(idx);
          void handlePlayTrack(nextTrack, mergedQ, true, 0, false, { keepAutoplay: true });
        }
      });
      return;
    }
    const nextIndex = shuffleOn
      ? pickRandomIndex(q, qi)
      : (qi + 1 < q.length ? qi + 1 : 0);
    setQueueIndex(nextIndex);
    handlePlayTrack(q[nextIndex], q, true, 0, false, { keepAutoplay: isAutoplaySessionRef.current, keepPlaylistRun: isPlaylistRunRef.current });
  };

  const handleSetSleep = (v: number | null | 'end') => {
    if (v === null) {
      sleepRef.current.mode = 'off';
      sleepEndsAtRef.current = null;
      setSleepMode('off');
      setSleepRemaining(0);
      pushToast('Sleep timer off', 'info');
    } else if (v === 'end') {
      sleepEndsAtRef.current = null;
      sleepRef.current.mode = 'end';
      setSleepMode('end');
      pushToast('Will stop at end of track', 'info');
    } else {
      sleepEndsAtRef.current = Date.now() + v * 60000;
      sleepRef.current.mode = 'timer';
      setSleepMode('timer');
      setSleepRemaining(v * 60);
      pushToast(`Sleep in ${v} min`, 'info');
    }
  };

  const handleTrackEnd = () => {
    bankListenedMs();
    const endedTrack = currentTrackRef.current;
    if (endedTrack?.id) {
      lastCompletedTrackIdRef.current = endedTrack.id;
      libraryStore.recordTrackComplete(endedTrack);
      if (isAutoplaySessionRef.current) {
        consecutiveEarlySkipsRef.current = 0;
        lastCompletedAutoplayTrackRef.current = endedTrack;
      }
    }
    if (partyService.isInParty() && !partyService.getIsHost()) {
      // In party, guest must wait for the host's TRACK_CHANGE broadcast!
      isTransitioningRef.current = false;
      audioEngine.pause();
      setIsPlaying(false);
      return;
    }
    if (sleepRef.current.mode === 'end') {
      sleepRef.current.mode = 'off';
      setSleepMode('off');
      audioEngine.pause();
      pushToast('Sleep timer ended', 'info');
      return;
    };
    const q = queueRef.current;
    const qi = queueIndexRef.current;
    const rm = repeatModeRef.current;
    const shuffleOn = shuffleRef.current;
    if (rm === 'ONE' && currentTrackRef.current) {
      handleSeekRef.current(0);
      audioEngine.play();
      return;
    }
    if (shuffleOn && q.length > 1) {
      const nextIndex = pickRandomIndex(q, qi);
      setQueueIndex(nextIndex);
      handlePlayTrack(q[nextIndex], q, true, 0, false, { keepAutoplay: isAutoplaySessionRef.current, keepPlaylistRun: isPlaylistRunRef.current });
      return;
    }
    if (rm === 'OFF' && isPlaylistRunRef.current) {
      const playlistNext = computePlaylistNextIndex(
        q,
        qi,
        playlistPlayedIdsRef.current,
        playlistStartedAtLastRef.current,
      );
      if (playlistNext >= 0 && q[playlistNext]) {
        setQueueIndex(playlistNext);
        handlePlayTrack(q[playlistNext], q, true, 0, false, { keepAutoplay: false, keepPlaylistRun: true });
      } else {
        isTransitioningRef.current = false;
        audioEngine.pause();
      }
      return;
    }
    const isLast = qi >= q.length - 1;
    if (isLast) {
      if (rm === 'ALL') {
        if (isPlaylistRunRef.current) {
          playlistPlayedIdsRef.current = new Set(q[0]?.id ? [q[0].id] : []);
          playlistStartedAtLastRef.current = false;
        }
        setQueueIndex(0);
        if (q[0]) handlePlayTrack(q[0], q, true, 0, false, { keepAutoplay: isAutoplaySessionRef.current, keepPlaylistRun: isPlaylistRunRef.current });
      } else if (isAutoplaySessionRef.current && currentTrackRef.current) {
        const seed = currentTrackRef.current;
        const myToken = loadTokenRef.current;
        void refillAutoplayQueue(seed, myToken, true).then(added => {
          if (myToken !== loadTokenRef.current) return;
          const nextTrack = added[0];
          if (nextTrack) {
            const baseQ = queueRef.current.length ? queueRef.current : q;
            const mergedQ = baseQ.some(t => t.id === nextTrack.id)
              ? baseQ
              : [...baseQ, ...added.filter(a => !baseQ.some(b => b.id === a.id))];
            const idx = Math.max(0, mergedQ.findIndex(t => t.id === nextTrack.id));
            setQueue(mergedQ);
            setQueueIndex(idx);
            void handlePlayTrack(nextTrack, mergedQ, true, 0, false, { keepAutoplay: true });
          } else {
            isTransitioningRef.current = false;
            audioEngine.pause();
          }
        });
      } else {
        // OFF: stop at end (parity with Android repeat Off)
        isTransitioningRef.current = false;
        audioEngine.pause();
      }
    } else {
      const nextIndex = qi + 1;
      setQueueIndex(nextIndex);
      if (q[nextIndex]) handlePlayTrack(q[nextIndex], q, true, 0, false, { keepAutoplay: isAutoplaySessionRef.current });
    }
  };

  const handleSeek = (sec: number) => {
    if (partyService.isInParty() && !partyService.getIsHost()) {
      pushToast('Only the host can seek in a party.', 'info');
      return;
    }
    const restored = restoredPreloadRef.current;
    if (restored) {
      restored.startAtSec = sec;
      pendingPositionRef.current = sec;
    }
    const activeLoop = loopRangeRef.current;
    if (activeLoop && (sec < activeLoop.start || sec >= activeLoop.end)) {
      clearLoopSection();
    }
    audioEngine.seek(sec);
    setLivePosition(sec);
    if (partyService.getIsHost() && partyService.isInParty()) {
      partyService.broadcastSeek(sec);
    }
    if (window.electronAPI && currentTrack && !privateMode) {
      window.electronAPI.updateDiscordPresence({
        track: {
          id: currentTrack.id,
          title: currentTrack.title,
          artist: currentTrack.artist,
          album: currentTrack.album,
          artworkUrl: currentTrack.artworkUrl,
          durationSeconds: (duration > 0 && Number.isFinite(duration)) ? Math.round(duration) : (currentTrack.durationSeconds || 194),
        },
        isPlaying,
        position: sec,
        audioMode,
        party: buildDiscordPartyPayload(),
      });
    }
  };

  const handleVolumeChange = (vol: number) => {
    setVolume(vol);
    setIsMuted(false);
    audioEngine.setVolume(vol);
  };

  const handleToggleMute = () => {
    if (isMuted) {
      setIsMuted(false);
      audioEngine.setVolume(volume);
    } else {
      setIsMuted(true);
      audioEngine.setVolume(0);
    }
  };

  const handleAudioModeChange = (mode: AudioMode) => {
    // Tapping the active flavor turns flavors OFF (base playback, where
    // the bass booster lives). There is no Normal button.
    const next = mode === audioMode ? 'NORMAL' : mode;
    if (next !== 'SNR' && next !== 'NIGHTCORE' && next !== 'NORMAL') return;
    setAudioMode(next);
    audioEngine.setAudioMode(next);
    libraryStore.setAudioMode(next);
  };

  const handleSpatialChange = (patch: { enabled?: boolean; angle?: number; intensity?: number }) => {
    const next = {
      enabled: patch.enabled ?? spatialEnabled,
      angle: patch.angle ?? spatialAngle,
      intensity: patch.intensity ?? spatialIntensity,
    };
    setSpatialEnabled(next.enabled);
    setSpatialAngle(next.angle);
    setSpatialIntensity(next.intensity);
    audioEngine.setSpatial(next.enabled, next.angle, next.intensity);
    libraryStore.setSpatial(next.enabled, next.angle, next.intensity);
  };

  const handleToggleShuffle = () => {
    setIsShuffle(!isShuffle);
  };

  const fmtLoopTime = (sec: number) => {
    const s = Math.max(0, Math.floor(sec || 0));
    return `${Math.floor(s / 60)}:${`${s % 60}`.padStart(2, '0')}`;
  };

  // AB section looper: first tap marks the start at the playhead, second tap
  // marks the end and loops between them, third tap clears it. Seeking
  // outside the section, changing track, stopping, or joining a party
  // clears it as well.
  const handleToggleLoopSection = () => {
    if (!currentTrackRef.current) {
      pushToast('Play a song first, then set a loop section.', 'info');
      return;
    }
    if (partyService.isInParty()) {
      pushToast('Loop section is unavailable in Listen Together.', 'info');
      return;
    }
    if (loopRangeRef.current) {
      clearLoopSection();
      pushToast('Loop off', 'info');
      return;
    }
    const now = Math.max(0, Number.isFinite(positionRef.current) ? positionRef.current : audioEngine.getCurrentTime());
    const dur = durationRef.current > 0 ? durationRef.current : (currentTrackRef.current?.durationSeconds || 0);
    const pending = loopPendingStartRef.current;
    if (pending === null) {
      loopPendingStartRef.current = now;
      setLoopPendingStart(now);
      pushToast(`Loop start set at ${fmtLoopTime(now)}. Tap again further along to set the end`, 'info');
      return;
    }
    if (now > pending + 0.25) {
      const range = { start: pending, end: dur > 0 ? Math.min(now, dur) : now };
      loopRangeRef.current = range;
      loopPendingStartRef.current = null;
      setLoopRange(range);
      setLoopPendingStart(null);
      audioEngine.setLoopRange(range);
      if (Math.abs(audioEngine.getCurrentTime() - range.start) > 0.05) {
        audioEngine.seek(range.start);
        setLivePosition(range.start);
      }
      pushToast(`Looping ${fmtLoopTime(range.start)} to ${fmtLoopTime(range.end)}`, 'info');
    } else {
      loopPendingStartRef.current = now;
      setLoopPendingStart(now);
      pushToast(`Loop start moved to ${fmtLoopTime(now)}. Tap again further along to set the end`, 'info');
    }
  };

  const handleToggleRepeat = () => {
    setRepeatMode(cycleRepeatMode(repeatMode));
  };

  const handleToggleLike = (track?: MediaTrack) => {
    const target = track || currentTrack;
    if (!target) return;
    const nowLiked = libraryStore.toggleLike(target);
    pushToast(nowLiked ? `Liked “${target.title}”` : `Removed “${target.title}” from Liked`, 'success');
  };

  const handleMoveQueueTrack = (fromIndex: number, toIndex: number) => {
    if (partyService.isInParty() && !partyService.getIsHost()) {
      pushToast('Queue is managed by the party host.', 'info');
      return;
    }
    if (fromIndex === toIndex) return;
    setQueue(prev => {
      if (fromIndex < 0 || fromIndex >= prev.length || toIndex < 0 || toIndex >= prev.length) return prev;
      const next = [...prev];
      const [moved] = next.splice(fromIndex, 1);
      next.splice(toIndex, 0, moved);
      const curId = prev[queueIndexRef.current]?.id;
      const newCur = curId ? next.findIndex(t => t.id === curId) : toIndex;
      setQueueIndex(newCur === -1 ? toIndex : newCur);
      return next;
    });
  };

  const handlePlayNextInQueue = (index: number) => {
    if (partyService.isInParty() && !partyService.getIsHost()) {
      pushToast('Queue is managed by the party host.', 'info');
      return;
    }
    // Parity with Android planPlayNext: dedup later occurrence, insert after current
    setQueue(prev => {
      const cur = queueIndexRef.current;
      const item = prev[index];
      if (!item || index === cur) return prev;
      const next = prev.filter((_, i) => i !== index);
      const adjustedCur = index < cur ? cur - 1 : cur;
      const insertPos = Math.min(adjustedCur + 1, next.length);
      next.splice(insertPos, 0, item);
      setQueueIndex(adjustedCur);
      return next;
    });
    pushToast('Will play next', 'info');
  };

  // Smart Mixes: auto-built from taste (Replay = most played, Liked = reshuffled).
  const smartMixes: SmartMix[] = useMemo(() => {
    const mixes: SmartMix[] = [];
    const top = playStats.slice(0, 25);
    if (top.length >= 5) {
      mixes.push({
        id: 'mix-replay',
        title: 'Replay Mix',
        description: `${top.length} most-played songs`,
        tracks: top.map(s => s.track),
      });
    }
    if (likedTracks.length >= 5) {
      const shuffled = shuffle(likedTracks);
      mixes.push({
        id: 'mix-liked',
        title: 'Liked Shuffle',
        description: `${likedTracks.length} liked songs, reshuffled`,
        tracks: shuffled,
      });
    }
    return mixes;
  }, [playStats, likedTracks]);

  const handlePlayMix = (mix: SmartMix) => {
    if (partyService.isInParty() && !partyService.getIsHost()) {
      pushToast('Only the host can choose songs in a party.', 'info');
      return;
    }
    if (mix.tracks.length === 0) return;
    handlePlayTrack(mix.tracks[0], mix.tracks, true);
  };

  // Discovery Mix: fresh songs matched to taste and outside the library.
  const handlePlayDiscoveryMix = async () => {
    if (partyService.isInParty() && !partyService.getIsHost()) {
      pushToast('Only the host can choose songs in a party.', 'info');
      return;
    }
    if (discoveryLoading) return;
    const hasTasteSeed =
      playStats.length > 0 || likedTracks.length > 0 || recentlyPlayed.length > 0;
    if (!hasTasteSeed) {
      pushToast('Play or like a few songs to unlock Discovery Mix', 'info');
      return;
    }
    setDiscoveryLoading(true);
    try {
      const tracks = await AutoplayEngine.buildDiscoveryMix({
        likedTracks: libraryStore.getLikedTracks(),
        recentlyPlayed: libraryStore.getRecentlyPlayed(),
        userPlaylists: libraryStore.getUserPlaylists(),
        playStats: libraryStore.getPlayStats(),
        feedback: libraryStore.getFeedback(),
        region: libraryStore.getRegion(),
        limit: 25,
      });
      if (tracks.length === 0) {
        pushToast('No discovery tracks found', 'danger');
        return;
      }
      handlePlayTrack(tracks[0], tracks, true);
    } catch {
      pushToast('Discovery Mix failed', 'danger');
    } finally {
      setDiscoveryLoading(false);
    }
  };

  // Start radio: a fresh, diverse queue in the style of any chosen song.
  const handleStartRadio = async (seed: MediaTrack) => {
    if (partyService.isInParty() && !partyService.getIsHost()) {
      pushToast('Only the host can choose songs in a party.', 'info');
      return;
    }
    if (!seed?.id) return;
    try {
      const tracks = await AutoplayEngine.buildRadioQueue(
        seed,
        libraryStore.getLikedTracks(),
        libraryStore.getRecentlyPlayed(),
        libraryStore.getUserPlaylists(),
        {
          region: libraryStore.getRegion(),
          feedback: libraryStore.getFeedback(),
          playStats: libraryStore.getPlayStats(),
          limit: 25,
        },
      );
      if (tracks.length === 0) {
        // Could not build a radio: fall back to normal single-track autoplay.
        await handlePlayTrack(seed);
        return;
      }
      pushToast(`Radio started from “${seed.title}”`, 'info');
      await handlePlayTrack(seed, [seed, ...tracks.filter(t => t.id && t.id !== seed.id)], true, 0, false, { keepAutoplay: true, startAutoplayRadio: true });
    } catch {
      pushToast('Could not start radio', 'danger');
    }
  };

  // Download progress listener (main process streams yt-dlp % here).
  useEffect(() => {
    if (!window.electronAPI?.onDownloadProgress) return;
    return window.electronAPI.onDownloadProgress(({ videoId, pct }) => {
      setDlProgress(prev => ({ ...prev, [videoId]: pct }));
    });
  }, []);

  const handleDownloadTrack = async (track: MediaTrack) => {
    if (!track?.id) return;
    if (!window.electronAPI?.downloadTrack) {
      pushToast('Downloads need the desktop app', 'danger');
      return;
    }
    if (dlProgress[track.id] != null || libraryStore.isDownloaded(track.id)) {
      pushToast('Already downloaded', 'info');
      return;
    }
    setDlProgress(prev => ({ ...prev, [track.id]: 0 }));
    try {
      const res = await window.electronAPI.downloadTrack(track.id);
      libraryStore.recordDownloaded(track, res.path, res.sizeBytes);
      pushToast(`Downloaded “${track.title}” (${formatBytes(res.sizeBytes)})`, 'success');
    } catch {
      pushToast(`Download failed`, 'danger');
    } finally {
      setDlProgress(prev => {
        const next = { ...prev };
        delete next[track.id];
        return next;
      });
    }
  };

  const handleRemoveDownload = async (trackId: string) => {
    const filePath = libraryStore.removeDownloaded(trackId);
    if (filePath && window.electronAPI?.deleteDownloadedFile) {
      try {
        await window.electronAPI.deleteDownloadedFile(filePath);
      } catch {
        // Record already dropped; file may be gone.
      }
    }
    pushToast('Download removed', 'info');
  };

  // Import MP3/audio files from disk so they play offline in the player.
  // Files are copied into the downloads folder and registered like
  // downloads, so the normal local-file playback path handles them.
  const handleImportLocalAudio = async () => {
    const api = window.electronAPI;
    if (!api?.pickLocalAudio) {
      pushToast('Importing local files needs the desktop app', 'danger');
      return;
    }
    let picked: Array<{ path: string; sizeBytes: number; originalName: string; title?: string; artist?: string; durationMs?: number }>;
    try {
      picked = await api.pickLocalAudio();
    } catch {
      pushToast('Could not import files', 'danger');
      return;
    }
    if (!picked?.length) return;
    let added = 0;
    for (const f of picked) {
      const mediaUri = toFileUrl(f.path);
      const durationSeconds = f.durationMs ? Math.round(f.durationMs / 1000) : Math.round(await probeAudioDurationSeconds(mediaUri));
      const baseName = (f.originalName || 'Local audio').replace(/\.[^.]+$/, '').trim() || 'Local audio';
      const track: MediaTrack = {
        id: `local_${Math.random().toString(36).slice(2, 10)}`,
        title: f.title?.trim() || baseName,
        artist: f.artist?.trim() || 'Local file',
        album: '',
        durationSeconds,
        artworkUrl: null,
        mediaUri,
        provider: 'local',
      };
      libraryStore.recordDownloaded(track, f.path, f.sizeBytes);
      added++;
    }
    if (added > 0) {
      pushToast(`Imported ${added} local ${added === 1 ? 'file' : 'files'}`, 'success');
    }
  };

  // Smart Playlists: rule-based virtual lists (computed only when viewing Library).
  const smartPlaylists: SmartMix[] = useMemo(() => {
    if (currentView !== 'library') return [];
    const out: SmartMix[] = [];
    const byCount = [...playStats].sort((a, b) => b.count - a.count);
    if (byCount.length >= 5) {
      out.push({
        id: 'sp-rotation',
        title: 'Heavy Rotation',
        description: `${Math.min(byCount.length, 25)} most-played tracks`,
        tracks: byCount.slice(0, 25).map(s => s.track),
      });
    }
    const playedIds = new Set(playStats.map(s => s.track.id));
    const gems = likedTracks.filter(t => !playedIds.has(t.id)).slice(0, 25);
    if (gems.length >= 3) {
      out.push({
        id: 'sp-gems',
        title: 'Unplayed Gems',
        description: `${gems.length} liked but never played`,
        tracks: gems,
      });
    }
    const pool = new Map<string, MediaTrack>();
    for (const t of [...likedTracks, ...userPlaylists.flatMap(p => p.tracks)]) {
      if (!pool.has(t.id)) pool.set(t.id, t);
    }
    const marathon = [...pool.values()].filter(t => (t.durationSeconds || 0) >= 360).slice(0, 25);
    if (marathon.length >= 3) {
      out.push({
        id: 'sp-marathon',
        title: 'Marathon',
        description: `${marathon.length} songs over 6 minutes`,
        tracks: marathon,
      });
    }
    return out;
  }, [currentView, playStats, likedTracks, userPlaylists]);

  // Duplicate groups across liked + playlists (computed only in Settings cleanup).
  const duplicateGroups: DuplicateGroup[] = useMemo(() => {
    if (currentView !== 'settings') return [];
    const counts = new Map<string, { title: string; artist: string; copies: number }>();
    const all = [...likedTracks, ...userPlaylists.flatMap(p => p.tracks)];
    for (const t of all) {
      const key = LibraryStore.duplicateKey(t);
      const cur = counts.get(key);
      if (cur) cur.copies += 1;
      else counts.set(key, { title: t.title, artist: t.artist, copies: 1 });
    }
    return [...counts.entries()]
      .filter(([, v]) => v.copies > 1)
      .map(([key, v]) => ({ key, ...v }))
      .sort((a, b) => b.copies - a.copies)
      .slice(0, 50);
  }, [currentView, likedTracks, userPlaylists]);

  const downloadTextFile = (name: string, text: string, mime: string) => {
    const blob = new Blob([text], { type: `${mime};charset=utf-8` });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  };

  const handleExportJSON = () => {
    downloadTextFile('freq-library.json', libraryStore.exportLibraryJSON(), 'application/json');
    pushToast('Library exported (JSON)', 'success');
  };

  const handleExportM3U = () => {
    downloadTextFile('freq-library.m3u', libraryStore.exportLibraryM3U(), 'audio/x-mpegurl');
    pushToast('Library exported (M3U)', 'success');
  };

  const handleImportFile = async (file: File) => {
    try {
      const text = await file.text();
      if (/^\s*#EXTM3U/i.test(text) || text.includes('#EXTINF')) {
        const tracks = LibraryStore.parseM3UTracks(text);
        if (tracks.length === 0) {
          pushToast('No YouTube tracks found in M3U', 'danger');
          return;
        }
        const base = file.name.replace(/\.[^.]+$/, '') || 'Imported Playlist';
        const res = libraryStore.importM3UTracks(base, tracks);
        pushToast(`Imported ${res.tracks} tracks into “${res.playlist}”`, 'success');
      } else {
        const res = libraryStore.importLibraryJSON(text);
        pushToast(`Imported ${res.tracks} tracks in ${res.playlists} playlists${res.skipped > 0 ? ` (${res.skipped} skipped)` : ''}`, 'success');
      }
    } catch {
      pushToast('Import failed — unreadable file', 'danger');
    }
  };

  // Region pick (Settings): persists, marks picked, Home refetches.
  const handleRegionPick = (code: string) => {
    libraryStore.setRegion(code);
    setRegion(code);
  };

  // Share card: render + save PNG for the current track.
  const handleShareTrack = async () => {
    const t = currentTrackRef.current;
    if (!t) return;
    try {
      const blob = await renderShareCard(t);
      downloadBlob(blob, `freq-${t.id}.png`);
      pushToast('Share card saved', 'success');
    } catch {
      pushToast('Share card failed', 'danger');
    }
  };

  // Playlist link import: scrape Spotify / YouTube Music / SoundCloud into a titled playlist keeping its artwork.
  const handleImportPlaylistLink = async (
    url: string,
    customTitle?: string,
  ): Promise<{ title: string; count: number } | null> => {
    const scraped = await ytMusicService.importPlaylistLink(url);
    if (!scraped || scraped.tracks.length === 0) return null;
    const finalTitle = customTitle?.trim() || scraped.title;
    const created = libraryStore.createPlaylist(finalTitle, '', scraped.thumbnailUrl);
    const added = libraryStore.addTracksToPlaylist(created.id, scraped.tracks);
    const unavailNote = scraped.unavailableCount > 0 ? ` (${scraped.unavailableCount} unavailable)` : '';
    pushToast(`Saved ${added} songs to “${created.title}”${unavailNote}`, 'success');
    handleNavigate('playlist', created.id);
    return { title: created.title, count: added };
  };

  // 1s ticker: sleep countdown. Ref-only, mount once.
  useEffect(() => {
    const id = setInterval(() => {
      if (sleepRef.current.mode === 'timer' && sleepEndsAtRef.current) {
        const left = Math.ceil((sleepEndsAtRef.current - Date.now()) / 1000);
        if (left <= 0) {
          sleepRef.current.mode = 'off';
          sleepEndsAtRef.current = null;
          setSleepMode('off');
          setSleepRemaining(0);
          audioEngine.pause();
        } else {
          setSleepRemaining(left);
        }
      }
    }, 1000);
    return () => clearInterval(id);
  }, []);

  const handlePlayNextTrack = (track: MediaTrack) => {
    if (!track?.id) return;
    setQueue(prev => {
      if (prev.length === 0) {
        setQueueIndex(0);
        handlePlayTrack(track, [track], true);
        return [track];
      }
      const cur = Math.min(queueIndexRef.current, prev.length - 1);
      const without = prev.filter(t => t.id !== track.id || t.id === prev[cur]?.id);
      // Remove later duplicate then insert right after current
      const filtered = without.filter((t, i) => i === cur || t.id !== track.id);
      const insertPos = Math.min(cur + 1, filtered.length);
      filtered.splice(insertPos, 0, track);
      return filtered;
    });
    pushToast(`Queued “${track.title}” next`, 'info');
  };

  // Latest-handler refs for audio callbacks registered once
  const handleTrackEndRef = useRef(handleTrackEnd);
  const handleNextRef = useRef(handleNext);
  const handlePlayTrackRef = useRef(handlePlayTrack);
  const handlePrevRef = useRef(handlePrev);
  const handlePlayPauseRef = useRef(handlePlayPause);
  const handleSeekRef = useRef(handleSeek);
  useEffect(() => {
    handleTrackEndRef.current = handleTrackEnd;
    handleNextRef.current = handleNext;
    handlePlayTrackRef.current = handlePlayTrack;
    handlePrevRef.current = handlePrev;
    handlePlayPauseRef.current = handlePlayPause;
    handleSeekRef.current = handleSeek;
  });

  // --- Desktop integration: tray / thumbar / hotkeys / mini player ---
  useEffect(() => {
    const api = window.electronAPI;
    if (!api) return;

    const offMini = api.onMiniModeChange?.(mini => setIsMiniMode(mini));
    const offMedia = api.onGlobalMediaCommand?.(action => {
      if (action === 'playPause') handlePlayPauseRef.current();
      else if (action === 'next') handleNextRef.current();
      else if (action === 'prev') handlePrevRef.current();
    });
    const offPalette = api.onOpenCommandPalette?.(() => setIsPaletteOpen(true));
    const offLaunch = api.onLaunchAction?.(action => {
      if (action.type === 'view' && action.view) {
        setCurrentView(action.view);
        setActiveParam(undefined);
      } else if (action.type === 'palette') {
        setIsPaletteOpen(true);
      } else if (action.type === 'mini') {
        setIsMiniMode(true);
      } else if (action.type === 'play' && action.id) {
        void handlePlayTrackRef.current({
          id: action.id,
          title: action.title || 'Loading…',
          artist: action.artist || 'FreQ',
          album: '',
          durationSeconds: 0,
          artworkUrl: null,
        });
      }
    });

    return () => {
      offMini?.();
      offMedia?.();
      offPalette?.();
      offLaunch?.();
    };
  }, []);

  // Mini mode hides every full-window overlay.
  useEffect(() => {
    if (!isMiniMode) return;
    setIsNowPlayingOpen(false);
    setIsQueueOpen(false);
    setIsPaletteOpen(false);
    setContextMenu(null);
  }, [isMiniMode]);

  // Mirror playback into the tray tooltip and taskbar thumbnail buttons.
  useEffect(() => {
    window.electronAPI?.updateDesktopPlayback?.({
      hasTrack: !!currentTrack,
      title: currentTrack?.title || '',
      artist: currentTrack?.artist || '',
      isPlaying,
    });
  }, [currentTrack?.id, currentTrack?.title, currentTrack?.artist, isPlaying]);

  // Jump list: last tracks, newest first (debounced off startup critical path).
  useEffect(() => {
    const timer = window.setTimeout(() => {
      window.electronAPI?.updateJumpList?.(
        recentlyPlayed.slice(0, 8).map(t => ({ id: t.id, title: t.title, artist: t.artist })),
      );
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [recentlyPlayed]);

  // Track-change toast, only when the app is in the background.
  const lastNotifiedTrackRef = useRef<string | null>(null);
  useEffect(() => {
    if (!currentTrack?.id) return;
    if (lastNotifiedTrackRef.current === currentTrack.id) return;
    lastNotifiedTrackRef.current = currentTrack.id;
    if (!desktopPrefs.trackNotifications) return;
    if (document.hasFocus()) return;
    window.electronAPI?.showTrackNotification?.({
      title: currentTrack.title,
      artist: currentTrack.artist,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentTrack?.id, desktopPrefs.trackNotifications]);

  // Listen Together Party Sync Listener (Guests mirror Host playback & timeline in real-time)
  useEffect(() => {
    const unsubSync = partyService.onSyncEvent(ev => {
      if (ev.type === 'hostChanged') {
        partyNextPreloadKeyRef.current = null;
        if (ev.member?.id === partyService.getMyMemberId()) {
          audioEngine.setSyncRateMultiplier(1.0);
          partyTrackSyncRef.current = null;
          partyService.updateLocalPlaybackStatus(
            audioEngine.getCurrentTime(),
            isPlayingRef.current,
            currentTrackRef.current,
          );
          pushToast('You are now the party host', 'success');
        } else {
          if (ev.previousHostId === partyService.getMyMemberId()) {
            partyPlaybackDesiredRef.current = isPlayingRef.current;
            partyTrackSyncRef.current = currentTrackRef.current
              ? {
                  trackId: currentTrackRef.current.id,
                  hostPos: audioEngine.getCurrentTime(),
                  hostTimestamp: Date.now(),
                  isPlaying: isPlayingRef.current,
                  hostLatencySec: 0,
                }
              : null;
          }
          if (ev.member) {
            pushToast(`${ev.member.name} is now the party host`, 'info');
          }
        }
        return;
      }

      if (ev.type === 'memberJoined') {
        if (ev.member) {
          pushToast(`${ev.member.name} joined the party`, 'success');
        }
        return;
      }

      if (ev.type === 'memberLeft') {
        if (ev.member) {
          pushToast(`${ev.member.name} left the party.`, 'info');
        }
        return;
      }


      if (ev.type === 'speakerChannel') {
        audioEngine.setSpeakerChannel(ev.speakerChannel === 'left' || ev.speakerChannel === 'right' ? ev.speakerChannel : null);
        return;
      }

      if (ev.type === 'speakerSync' && ev.speakerSync) {
        // The host must never react to its own scheduled sync.
        if (partyService.getIsHost()) return;
        const sync = ev.speakerSync;
        partyPlaybackDesiredRef.current = sync.isPlaying;
        const latencyComp = partyLatencyComp(sync.hostLatencySec);
        if (!sync.isPlaying) {
          const projectedPos = sync.startPositionSec;
          audioEngine.pause();
          audioEngine.setSyncRateMultiplier(1.0);
          setIsPlaying(false);
          audioEngine.seek(projectedPos);
          setLivePosition(projectedPos);
          return;
        }
        // Scheduled instant converted from the host clock to this device's clock.
        const localStartAtMs = partyService.hostTimeToLocalMs(sync.startAtMs);
        const projectedAt = (localNowMs: number, includeLatency: boolean) => {
          const elapsed = Math.max(0, (localNowMs - localStartAtMs) / 1000);
          return sync.startPositionSec + Math.min(elapsed, 6) + (includeLatency ? latencyComp : 0);
        };
        const trackNow = currentTrackRef.current;
        const start = async () => {
          const targetNow = projectedAt(Date.now(), true);
          // Already playing the right track and close: just trim gently.
          if (trackNow && trackNow.id === currentTrackRef.current?.id && isPlayingRef.current) {
            const drift = targetNow - audioEngine.getCurrentTime();
            if (Math.abs(drift) <= 0.45) {
              audioEngine.syncDrift(targetNow, false, true);
              setLivePosition(audioEngine.getCurrentTime());
              return;
            }
          }
          const t = currentTrackRef.current;
          if (t) {
            try {
              await playbackManager.resolveAudioSource(t);
            } catch {}
          }
          if (!partyService.isInParty() || partyService.getIsHost()) return;
          const waitMs = localStartAtMs - Date.now();
          if (waitMs > 20) {
            audioEngine.pause();
            setIsPlaying(false);
            await new Promise(r => setTimeout(r, waitMs));
          }
          if (!partyService.isInParty() || partyService.getIsHost()) return;
          const startPos = projectedAt(Date.now(), true);
          audioEngine.seek(startPos);
          audioEngine.setSyncRateMultiplier(1.0);
          audioEngine.play().catch(() => {});
        };
        void start();
        return;
      }

      // Host broadcasts, so ignore playback sync events aimed at guests
      if (partyService.getIsHost()) return;

      // Guest: warm the announced next track's stream in the background so
      // the boundary switch is instant instead of a ~5s yt-dlp resolve that
      // starts the song seconds late. Deduped per track boundary; a failed
      // warm-up clears the key so the next timeline tick may retry.
      const preloadPartyNext = (next: MediaTrack | null | undefined) => {
        if (!next?.id || next.id === currentTrackRef.current?.id) return;
        const key = `${currentTrackRef.current?.id || 'none'}->${next.id}`;
        if (partyNextPreloadKeyRef.current === key) return;
        partyNextPreloadKeyRef.current = key;
        playbackManager.resolveSource(next).catch(() => {
          if (partyNextPreloadKeyRef.current === key) partyNextPreloadKeyRef.current = null;
        });
      };

      switch (ev.type) {
        case 'track': {
          if (!ev.track) return;
          preloadPartyNext(ev.nextTrack);
          const now = Date.now();
          const evTs = ev.timestamp || now;
          const isPlaying = ev.isPlaying ?? true;
          partyPlaybackDesiredRef.current = isPlaying;
          const hostPosNow =
            partyService.projectHostPosition(ev.position || 0, evTs, isPlaying) +
            (isPlaying ? partyLatencyComp(ev.hostLatencySec) : 0);

          partyTrackSyncRef.current = {
            trackId: ev.track.id,
            hostPos: ev.position || 0,
            hostTimestamp: evTs,
            isPlaying,
            hostLatencySec: ev.hostLatencySec,
          };

          const current = currentTrackRef.current;
          if (!current || current.id !== ev.track.id) {
            // Pass fromPartySync = true so party guests are allowed to load the host's selected track
            handlePlayTrackRef.current(ev.track, [ev.track], true, hostPosNow, true);
          } else {
            if (ev.position !== undefined) {
              audioEngine.syncDrift(hostPosNow, false, partyService.isSpeakerMode());
              setLivePosition(audioEngine.getCurrentTime());
            }
            if (isPlaying && !isPlayingRef.current) {
              audioEngine.play().catch(() => {});
            } else if (!isPlaying && isPlayingRef.current) {
              audioEngine.pause();
              audioEngine.setSyncRateMultiplier(1.0);
              setIsPlaying(false);
            }
          }
          break;
        }

        case 'playState': {
          if (ev.isPlaying !== undefined) {
            partyPlaybackDesiredRef.current = ev.isPlaying;
            if (!ev.isPlaying) {
              // Host paused: freeze guest audio immediately
              audioEngine.pause();
              audioEngine.setSyncRateMultiplier(1.0);
              setIsPlaying(false);
              if (ev.position !== undefined) {
                audioEngine.seek(ev.position);
                setLivePosition(ev.position);
              }
            } else {
              // Host resumed: aim at the host's clock-projected position plus
              // output-latency compensation so both sound together. Speaker
              // groups align tightly; normal Listen Together tolerates a couple
              // of seconds and never touches playback tempo.
              const tight = partyService.isSpeakerMode();
              const targetPos =
                partyService.projectHostPosition(ev.position || 0, ev.timestamp || Date.now(), true) +
                partyLatencyComp(ev.hostLatencySec);
              if (Math.abs(audioEngine.getCurrentTime() - targetPos) > (tight ? 0.08 : 2.5)) {
                audioEngine.seek(targetPos);
                setLivePosition(targetPos);
              }
              audioEngine.setSyncRateMultiplier(1.0);
              if (!isPlayingRef.current) {
                audioEngine.play().catch(() => {});
              } else {
                audioEngine.syncDrift(targetPos, false, tight);
              }
            }
          }
          break;
        }

        case 'seek': {
          if (ev.position !== undefined) {
            const targetPos =
              partyService.projectHostPosition(ev.position, ev.timestamp || Date.now(), !!ev.isPlaying) +
              (ev.isPlaying ? partyLatencyComp(ev.hostLatencySec) : 0);
            audioEngine.seek(targetPos);
            setLivePosition(targetPos);
            audioEngine.setSyncRateMultiplier(1.0);
          }
          if (ev.isPlaying !== undefined) {
            partyPlaybackDesiredRef.current = ev.isPlaying;
            if (ev.isPlaying && !isPlayingRef.current) {
              audioEngine.play().catch(() => {});
            } else if (!ev.isPlaying) {
              audioEngine.pause();
              setIsPlaying(false);
            }
          }
          break;
        }

        case 'timelineSync': {
          preloadPartyNext(ev.nextTrack);
          const now = Date.now();
          const evTs = ev.timestamp || now;
          const isPlaying = ev.isPlaying ?? isPlayingRef.current;
          const targetHostPos =
            partyService.projectHostPosition(ev.position || 0, evTs, isPlaying) +
            (isPlaying ? partyLatencyComp(ev.hostLatencySec) : 0);

          // Update loading target ref in case guest is currently resolving or buffering
          if (partyTrackSyncRef.current) {
            partyTrackSyncRef.current.hostPos = ev.position || 0;
            partyTrackSyncRef.current.hostTimestamp = evTs;
            partyTrackSyncRef.current.isPlaying = isPlaying;
            partyTrackSyncRef.current.hostLatencySec = ev.hostLatencySec;
          }

          if (isPlayingRef.current && isPlaying && !loadingRef.current) {
            // Speaker group locks tightly but artifact-free; normal Listen
            // Together stays loose (about 2.5 s tolerance, no tempo changes).
            audioEngine.syncDrift(targetHostPos, false, partyService.isSpeakerMode());
            setLivePosition(audioEngine.getCurrentTime());
          }

          if (ev.isPlaying !== undefined) {
            partyPlaybackDesiredRef.current = ev.isPlaying;
            if (ev.isPlaying && !isPlayingRef.current && !loadingRef.current) {
              const tight = partyService.isSpeakerMode();
              const diff = targetHostPos - audioEngine.getCurrentTime();
              if (Math.abs(diff) > (tight ? 0.2 : 2.5)) {
                audioEngine.seek(targetHostPos);
                setLivePosition(targetHostPos);
              } else if (tight) {
                audioEngine.syncDrift(targetHostPos, false, true);
              }
              audioEngine.play().catch(() => {});
            } else if (!ev.isPlaying && isPlayingRef.current) {
              audioEngine.pause();
              audioEngine.setSyncRateMultiplier(1.0);
              setIsPlaying(false);
            }
          }
          break;
        }

        case 'kicked': {
          pushToast(ev.reason || 'You have been removed from the party.', 'danger');
          break;
        }

        case 'hostEnded': {
          pushToast(ev.reason || 'The host ended the party.', 'info');
          break;
        }
      }
    });

    const unsubParty = partyService.subscribe(() => {
      setIsInParty(partyService.isInParty());
      setIsPartyHost(partyService.getIsHost());
      const nextMembers = partyService.getMembers();
      setPartyMembers(nextMembers);
      setPartyMembersCount(nextMembers.length);
      setPartyPrivacy(partyService.getPrivacy());
      audioEngine.setSpeakerChannel(partyService.getMySpeakerChannel());
      if (!partyService.isSpeakerMode() && audioEngine.getSyncRateMultiplier() !== 1.0) {
        audioEngine.setSyncRateMultiplier(1.0);
      }
    });

    return () => {
      unsubSync();
      unsubParty();
    };
  }, []);

  // Join a party straight from Discord Rich Presence. The main process only
  // sends this for public parties (they carry a join secret); private rooms
  // remain code-only.
  useEffect(() => {
    const unsubscribe = window.electronAPI?.onDiscordJoinParty?.(rawCode => {
      const code = (rawCode || '').replace(/\D/g, '');
      if (code.length !== 4) return;

      if (partyService.isInParty() && partyService.getPartyCode() === code) {
        pushToast(`You're already in party #${code}.`, 'info');
        return;
      }

      handleNavigate('party');
      pushToast(`Joining party #${code} from Discord...`, 'info');
      (async () => {
        try {
          await partyService.joinParty(code);
          pushToast(`Joined party #${code} from Discord`, 'success');
        } catch (err: any) {
          pushToast(err?.message || 'Could not join the Discord party.', 'danger');
        }
      })();
    });

    return () => {
      unsubscribe?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleNavigate = (view: string, param?: string) => {
    setCurrentView(view);
    setActiveParam(param);
  };

  // Turn an artist *name* (from song credits, search, or player) into a Spotify-style
  // artist page, falling back seamlessly to your local library artist if offline.
  const openArtistByName = async (rawName: string) => {
    const primary = (rawName || '').split(/,|\bfeat\.?\b|\bft\.?\b/i)[0]?.trim() || (rawName || '').trim();
    if (!primary || primary.toLowerCase() === 'unknown artist') return;
    const found = await searchGlobalArtists(primary).catch(() => []);
    const best = found[0];
    if (best) {
      rememberGlobalArtist(best);
      handleNavigate('artist', best.id);
      return;
    }
    const localKey = primary.toLowerCase();
    const localMatch = libraryArtists.find(a => a.key === localKey);
    if (localMatch) {
      handleNavigate('artist-local', localMatch.key);
      return;
    }
    pushToast(`Couldn't find an artist page for ${primary}`, 'info');
  };

  const handleToggleFollowArtist = (artist: {
    id: string;
    name: string;
    artworkUrl?: string | null;
    verified?: boolean;
    handle?: string | null;
  }) => {
    const nowFollowing = libraryStore.toggleFollowArtist(artist);
    pushToast(nowFollowing ? `Following ${artist.name}` : `Unfollowed ${artist.name}`, 'info');
  };

  // Shared Up Next queue edits (parity with Android planQueueRemove)
  const handleQueueSelect = (idx: number) => {
    const q = queueRef.current.length ? queueRef.current : queue;
    if (!q[idx]) return;
    setQueueIndex(idx);
    handlePlayTrack(q[idx], q, true, 0, false, { keepAutoplay: isAutoplaySessionRef.current, keepPlaylistRun: isPlaylistRunRef.current });
  };

  const handleQueueRemove = (idx: number) => {
    setQueue(prev => {
      if (idx < 0 || idx >= prev.length) return prev;
      const next = prev.filter((_, i) => i !== idx);
      if (next.length === 0) {
        setQueueIndex(0);
        return next;
      }
      setQueueIndex(cur => {
        if (idx < cur) return Math.max(0, cur - 1);
        if (idx === cur) return Math.min(cur, next.length - 1);
        return cur;
      });
      return next;
    });
  };

  const handleQueueClear = () => {
    // Parity with Android shouldClearUpNext: keep current, drop Up Next
    setQueue(prev => {
      if (prev.length === 0) return prev;
      const cur = queueIndexRef.current;
      if (cur >= prev.length - 1) return prev;
      const current = prev[cur] || currentTrackRef.current;
      setQueueIndex(0);
      pushToast('Up Next cleared', 'info');
      return current ? [current] : [];
    });
  };

  // --- Command palette: actions + searchable local library ---
  const paletteTracks = useMemo<MediaTrack[]>(() => {
    const seen = new Set<string>();
    const out: MediaTrack[] = [];
    const sources: MediaTrack[] = [
      ...(currentTrack ? [currentTrack] : []),
      ...recentlyPlayed,
      ...likedTracks,
      ...userPlaylists.flatMap(p => p.tracks),
    ];
    for (const track of sources) {
      if (!track?.id || seen.has(track.id)) continue;
      seen.add(track.id);
      out.push(track);
    }
    return out;
  }, [currentTrack, recentlyPlayed, likedTracks, userPlaylists]);

  const paletteCommands: PaletteCommand[] = isPaletteOpen
    ? [
        { id: 'nav-home', label: 'Go to Home', hint: 'Navigation', keywords: 'start dashboard', icon: <Home size={15} />, run: () => handleNavigate('home') },
        { id: 'nav-search', label: 'Search music', hint: 'Navigation', keywords: 'find songs youtube', icon: <Search size={15} />, run: () => handleNavigate('search') },
        { id: 'nav-library', label: 'Open Your Library', hint: 'Navigation', keywords: 'playlists liked downloads', icon: <Library size={15} />, run: () => handleNavigate('library') },
        { id: 'nav-artists', label: 'Open Artists', hint: 'Navigation', keywords: 'artists singers bands people', icon: <Users size={15} />, run: () => handleNavigate('artists') },
        { id: 'nav-stats', label: 'Open Insights', hint: 'Navigation', keywords: 'stats history minutes', icon: <BarChart3 size={15} />, run: () => handleNavigate('stats') },
        { id: 'nav-party', label: 'Open Listen Together', hint: 'Party', keywords: 'party room sync friends', icon: <Radio size={15} />, run: () => handleNavigate('party') },
        { id: 'nav-settings', label: 'Open Settings', hint: 'Navigation', keywords: 'preferences desktop hotkeys tray', icon: <Settings size={15} />, run: () => handleNavigate('settings') },
        { id: 'transport-toggle', label: isPlaying ? 'Pause playback' : 'Play', hint: 'Playback', keywords: 'play pause space', icon: isPlaying ? <Pause size={15} /> : <Play size={15} />, run: handlePlayPause },
        { id: 'transport-next', label: 'Next track', hint: 'Playback', keywords: 'skip forward', icon: <SkipForward size={15} />, run: handleNext },
        { id: 'transport-prev', label: 'Previous track', hint: 'Playback', keywords: 'skip back', icon: <SkipBack size={15} />, run: handlePrev },
        { id: 'toggle-shuffle', label: isShuffle ? 'Turn shuffle off' : 'Turn shuffle on', hint: 'Playback', keywords: 'random', icon: <Shuffle size={15} />, run: handleToggleShuffle },
        { id: 'toggle-repeat', label: `Repeat: ${repeatMode.toLowerCase()}`, hint: 'Playback', keywords: 'loop cycle', icon: <Repeat size={15} />, run: handleToggleRepeat },
        { id: 'toggle-loop-section', label: loopRange ? `Clear loop section (${fmtLoopTime(loopRange.start)} to ${fmtLoopTime(loopRange.end)})` : loopPendingStart !== null ? `Set loop end (start ${fmtLoopTime(loopPendingStart)})` : 'Loop section: set start', hint: 'Playback', keywords: 'loop section ab repeat part practice', icon: <Repeat size={15} />, run: handleToggleLoopSection },
        ...(currentTrack
          ? [{
              id: 'like-current',
              label: libraryStore.isLiked(currentTrack.id) ? 'Remove current track from Liked Songs' : 'Like current track',
              hint: 'Library',
              keywords: 'heart favourite favorite',
              icon: <Heart size={15} />,
              run: () => handleToggleLike(),
            }]
          : []),
        { id: 'flavor-normal', label: 'Audio flavour: Normal', hint: audioMode === 'NORMAL' ? 'Current' : 'Switch', keywords: 'studio dry original', icon: <Sparkles size={15} />, run: () => handleAudioModeChange('NORMAL') },
        { id: 'flavor-snr', label: 'Audio flavour: SnR', hint: audioMode === 'SNR' ? 'Current' : 'Switch', keywords: 'slowed reverb', icon: <Sparkles size={15} />, run: () => handleAudioModeChange('SNR') },
        { id: 'flavor-nightcore', label: 'Audio flavour: Nightcore', hint: audioMode === 'NIGHTCORE' ? 'Current' : 'Switch', keywords: 'fast pitch', icon: <Sparkles size={15} />, run: () => handleAudioModeChange('NIGHTCORE') },
        { id: 'spatial-origin', label: `Spatial audio: ${spatialEnabled ? 'On' : 'Off'}`, hint: hyperMode ? 'Disabled in Hyper Mode' : (spatialEnabled ? 'Bypass spatial stage' : 'Place the mix around you'), keywords: 'origin sounds spatial 3d direction immersive', icon: <Sparkles size={15} />, run: () => handleSpatialChange({ enabled: !spatialEnabled }) },
        { id: 'hyper-mode', label: hyperMode ? 'Exit Hyper Mode (Gaming)' : 'Enter Hyper Mode (Gaming)', hint: hyperMode ? 'Restore visuals & Audio DSP' : 'Zero-lag FPS boost', keywords: 'hyper gaming fps boost valorant performance', icon: <Zap size={15} />, run: () => triggerHyperMode() },
        { id: 'theme-dark', label: 'Appearance: Dark theme', hint: 'Appearance', keywords: 'theme dark obsidian', icon: <Moon size={15} />, run: () => setColorMode('dark') },
        { id: 'theme-light', label: 'Appearance: Light theme', hint: 'Appearance', keywords: 'theme light bright white', icon: <Sun size={15} />, run: () => setColorMode('light') },
        { id: 'theme-auto', label: 'Appearance: Auto (device theme)', hint: 'Appearance', keywords: 'theme auto system os', icon: <Laptop2 size={15} />, run: () => setColorMode('auto') },
        {
          id: 'seasonal-toggle',
          label: getSeasonalEnabled() ? 'Turn seasonal effects off' : 'Turn seasonal effects on',
          hint: 'Snow, hearts, festivals',
          keywords: 'seasonal effects christmas snow holiday festival diwali holi halloween valentine new year confetti',
          icon: <Snowflake size={15} />,
          run: () => {
            const next = !getSeasonalEnabled();
            setSeasonalEnabled(next);
            pushToast(next ? 'Seasonal effects on' : 'Seasonal effects off', 'info');
          },
        },
        { id: 'mini-player', label: isMiniMode ? 'Exit mini player' : 'Enter mini player', hint: 'Window', keywords: 'compact float always on top', icon: <Maximize2 size={15} />, run: isMiniMode ? exitMiniPlayer : enterMiniPlayer },
      ]
    : [];

  // Mini mode is a full-window replacement: no titlebar, rail, player bar or
  // overlays. The same React tree keeps audio and queue state untouched.
  if (isMiniMode) {
    return (
      <Suspense fallback={null}>
        <MiniPlayer
          currentTrack={currentTrack}
          isPlaying={isPlaying}
          isLoading={isTrackLoading}
          disablePlayPause={(isInParty && !isPartyHost) || !currentTrack}
          onPlayPause={handlePlayPause}
          onExpand={exitMiniPlayer}
          onClose={() => window.electronAPI?.closeWindow()}
          onOpenNowPlaying={() => {
            exitMiniPlayer();
            setIsNowPlayingOpen(true);
          }}
        />
      </Suspense>
    );
  }

  return (
    <div className="fq-app">
      {!nowPlayingOpaque && (
        <>
          <div className="fq-ambient" aria-hidden="true" />
          <div className="fq-grain" aria-hidden="true" />
        </>
      )}
      {!nowPlayingOpaque && <SeasonalOverlay onGreet={message => pushToast(message, 'info')} />}

      {/* 1. Custom Frameless Windows TitleBar */}
      <TitleBar />

      {/* 2. Workspace: icon rail + active page (unmounted while fullscreen Now Playing covers viewport) */}
      {!nowPlayingOpaque && (
      <div className="fq-body">
        <Sidebar
          currentView={currentView}
          activeParam={activeParam}
          onNavigate={handleNavigate}
          audioMode={audioMode}
          onAudioModeChange={handleAudioModeChange}
          playlists={userPlaylists}
          likedCount={likedTracks.length}
          onCreatePlaylist={() => setIsCreatePlaylistOpen(true)}
          onRenamePlaylist={id => setRenamePlaylistId(id)}
          onDeletePlaylist={id => setPendingDeletePlaylistId(id)}
          hasUpdate={updateVisible}
          onOpenParty={() => handleNavigate('party')}
          isInParty={isInParty}
          partyMembersCount={partyMembersCount}
        />

        <div className="fq-main">
          {/* The Search view owns its own primary search field, so the chrome
              command bar steps aside there to avoid two competing inputs. */}
          {currentView !== 'search' && (
            <GlobalSearch
              onSearchSubmit={q => handleNavigate('search', q)}
              onPlayTrack={handlePlayTrack}
              onTrackContextMenu={(e, track) => { e.preventDefault(); setContextMenu({ x: e.clientX, y: e.clientY, track }); }}
            />
          )}

          <div className="fq-main-body">
            <div className="fq-scroll" key={`${currentView}:${activeParam || ''}`}>
              <Suspense fallback={<div style={{ padding: '40px', color: 'var(--text-muted)', fontSize: '12.5px' }}>Loading…</div>}>
          {currentView === 'home' && (
            <HomeView
                  onTrackContextMenu={(e, track) => { e.preventDefault(); setContextMenu({ x: e.clientX, y: e.clientY, track }); }} onPlayTrack={handlePlayTrack}
                  onOpenAlbum={id => handleNavigate('album', id)}
                  onOpenArtist={id => handleNavigate('artist', id)}
                  onOpenArtistByName={name => { void openArtistByName(name); }}
                  onOpenPlaylist={id => handleNavigate('playlist', id)}
                  onToggleLike={handleToggleLike}
                  isLiked={id => libraryStore.isLiked(id)}
                  recentlyPlayed={recentlyPlayed}
                  onSearchSubmit={q => handleNavigate('search', q)}
                  currentTrackId={currentTrack?.id ?? null}
                  isPlaying={isPlaying}
                  onOpenPlayer={() => setIsNowPlayingOpen(true)}
                  region={region}
                />
          )}

          {currentView === 'search' && (
            <SearchView
              key={activeParam || 'search'}
              initialQuery={activeParam}
              onTrackContextMenu={(e, track) => { e.preventDefault(); setContextMenu({ x: e.clientX, y: e.clientY, track }); }} onPlayTrack={handlePlayTrack}
              onToggleLike={handleToggleLike}
              isLiked={id => libraryStore.isLiked(id)}
              onOpenAddToPlaylist={track => {
                setTrackForPlaylist(track);
                setIsAddToPlaylistOpen(true);
              }}
              searchHistory={searchHistory} recentlyPlayed={recentlyPlayed}
              onAddSearchHistory={q => libraryStore.addSearchQuery(q)}
              onClearSearchHistory={() => libraryStore.clearSearchHistory()}
              onOpenArtist={name => { void openArtistByName(name); }}
            />
          )}

          {currentView === 'library' && (
            <LibraryView
              likedTracks={likedTracks}
              userPlaylists={userPlaylists}
              recentlyPlayed={recentlyPlayed}
              smartMixes={smartMixes}
              smartPlaylists={smartPlaylists}
              downloadedTracks={downloads}
              totalDownloadBytes={downloads.reduce((s, d) => s + (d.sizeBytes || 0), 0)}
              discoveryLoading={discoveryLoading}
              onPlayMix={handlePlayMix}
              onPlayDiscoveryMix={handlePlayDiscoveryMix}
              onRemoveDownloaded={handleRemoveDownload}
              onImportLocalFiles={handleImportLocalAudio}
              onImportPlaylistLink={handleImportPlaylistLink}
              onTrackContextMenu={(e, track) => { e.preventDefault(); setContextMenu({ x: e.clientX, y: e.clientY, track }); }} onPlayTrack={handlePlayTrack}
              onPlayPlaylist={tracks => {
                const playable = tracks.filter(t => !t.unavailable);
                const list = playable.length > 0 ? playable : tracks;
                if (list[0]) handlePlayTrack(list[0], list, true, 0, false, { playlistMode: true });
              }}
              onOpenPlaylist={id => handleNavigate('playlist', id)}
              onOpenLiked={() => handleNavigate('liked')}
              onCreatePlaylist={() => setIsCreatePlaylistOpen(true)}
              onDeletePlaylist={id => setPendingDeletePlaylistId(id)}
              onRenamePlaylist={id => setRenamePlaylistId(id)}
            />
          )}

          {currentView === 'artists' && (
            <ArtistsView
              artists={libraryArtists}
              followedArtists={followedArtists}
              onOpenArtist={key => handleNavigate('artist-local', key)}
              onOpenGlobalArtist={id => handleNavigate('artist', id)}
              onPlayTrack={handlePlayTrack}
            />
          )}

          {currentView === 'artist-local' && activeParam && (() => {
            const localArtist = libraryArtists.find(a => a.key === activeParam) ?? null;
            return (
            <ArtistLocalView
              key={activeParam}
              artist={localArtist}
              onBack={() => handleNavigate('artists')}
              onPlayTrack={handlePlayTrack}
              onShufflePlay={tracks => {
                const shuffled = shuffle(tracks);
                if (shuffled[0]) handlePlayTrack(shuffled[0], shuffled);
              }}
              onToggleLike={handleToggleLike}
              isLiked={id => libraryStore.isLiked(id)}
              onTrackContextMenu={(e, track) => { e.preventDefault(); setContextMenu({ x: e.clientX, y: e.clientY, track }); }}
              currentTrackId={currentTrack?.id ?? null}
              isPlaying={isPlaying}
              onPlayPause={handlePlayPause}
              isFollowing={localArtist ? libraryStore.isFollowingArtist(localArtist.name) : false}
              onToggleFollow={handleToggleFollowArtist}
              onExploreOnline={name => { void openArtistByName(name); }}
            />
            );
          })()}

          {currentView === 'liked' && (
            <PlaylistDetailView
              title="Liked Songs"
              description="Your curated private favorites, stored strictly on-device."
              tracks={likedTracks}
              onBack={() => handleNavigate('library')}
              onTrackContextMenu={(e, track) => { e.preventDefault(); setContextMenu({ x: e.clientX, y: e.clientY, track }); }} onPlayTrack={(t, pl) => handlePlayTrack(t, pl, true, 0, false, { playlistMode: true })}
              onShufflePlay={tracks => {
                const shuffled = shuffle(tracks);
                if (shuffled[0]) handlePlayTrack(shuffled[0], shuffled, true, 0, false, { playlistMode: true });
              }}
              onToggleLike={handleToggleLike}
              isLiked={id => libraryStore.isLiked(id)}
              onOpenArtist={name => { void openArtistByName(name); }}
              isLikedView={true}
            />
          )}

          {currentView === 'playlist' && activeParam && (
            (() => {
              const pl = userPlaylists.find(p => p.id === activeParam);
              if (!pl) return <div style={{ padding: '30px' }}>Playlist not found.</div>;
              return (
                <PlaylistDetailView
                  key={pl.id}
                  title={pl.title}
                  description={pl.description}
                  artworkUrl={pl.coverUrl || pl.artworkUrl}
                  hasCustomCover={!!pl.coverUrl}
                  onRename={() => setRenamePlaylistId(pl.id)}
                  onChangeCover={dataUrl => {
                    libraryStore.setPlaylistCover(pl.id, dataUrl);
                    pushToast(dataUrl ? 'Playlist cover updated' : 'Cover removed', 'info');
                  }}
                  tracks={pl.tracks}
                  onBack={() => handleNavigate('library')}
                  onTrackContextMenu={(e, track) => { e.preventDefault(); setContextMenu({ x: e.clientX, y: e.clientY, track }); }} onPlayTrack={(t, list) => handlePlayTrack(t, list, true, 0, false, { playlistMode: true })}
                  onShufflePlay={tracks => {
                    const shuffled = shuffle(tracks);
                    if (shuffled[0]) handlePlayTrack(shuffled[0], shuffled, true, 0, false, { playlistMode: true });
                  }}
                  onToggleLike={handleToggleLike}
                  isLiked={id => libraryStore.isLiked(id)}
                  onRemoveTrack={trackId => {
                    libraryStore.removeTrackFromPlaylist(pl.id, trackId);
                    pushToast('Removed from playlist', 'info');
                  }}
                  onMoveTrack={(from, to) => {
                    if (libraryStore.moveTrackInPlaylist(pl.id, from, to)) pushToast('Playlist reordered', 'info');
                  }}
                  onPlayNext={handlePlayNextTrack}
                  onOpenArtist={name => { void openArtistByName(name); }}
                />
              );
            })()
          )}

          {currentView === 'album' && activeParam && (
            <AlbumDetailView
              key={activeParam}
              albumId={activeParam}
              onBack={() => handleNavigate('home')}
              onTrackContextMenu={(e, track) => { e.preventDefault(); setContextMenu({ x: e.clientX, y: e.clientY, track }); }} onPlayTrack={handlePlayTrack}
              onShufflePlay={tracks => {
                const shuffled = shuffle(tracks);
                handlePlayTrack(shuffled[0], shuffled);
              }}
              onToggleLike={handleToggleLike}
              isLiked={id => libraryStore.isLiked(id)}
              onOpenArtist={name => { void openArtistByName(name); }}
            />
          )}

          {currentView === 'artist' && activeParam && (
            <ArtistDetailView
              key={activeParam}
              artistId={activeParam}
              onBack={() => handleNavigate('artists')}
              onTrackContextMenu={(e, track) => { e.preventDefault(); setContextMenu({ x: e.clientX, y: e.clientY, track }); }} onPlayTrack={handlePlayTrack}
              onShufflePlay={tracks => {
                const shuffled = shuffle(tracks);
                if (shuffled[0]) handlePlayTrack(shuffled[0], shuffled);
              }}
              onOpenAlbum={id => handleNavigate('album', id)}
              currentTrackId={currentTrack?.id ?? null}
              isPlaying={isPlaying}
              onPlayPause={handlePlayPause}
              onToggleLike={handleToggleLike}
              isLiked={id => libraryStore.isLiked(id)}
              isFollowing={
                libraryStore.isFollowingArtist(activeParam) ||
                libraryStore.isFollowingArtist(getGlobalArtist(activeParam)?.name || '')
              }
              onToggleFollow={handleToggleFollowArtist}
            />
          )}

          {currentView === 'settings' && (
            <SettingsView
              audioMode={audioMode}
              onAudioModeChange={handleAudioModeChange}
              likedCount={likedTracks.length}
              playlistCount={userPlaylists.length}
              historyCount={recentlyPlayed.length}
              onClearHistory={() => setConfirmClearHistory(true)}
              duplicates={duplicateGroups}
              onCleanDuplicates={() => setConfirmCleanDup(true)}
              onExportJSON={handleExportJSON}
              onExportM3U={handleExportM3U}
              onImportFile={handleImportFile}
              region={region}
              onRegionChange={handleRegionPick}
              privateMode={privateMode}
              onTogglePrivate={() => {
                const next = !privateMode;
                libraryStore.setPrivateMode(next);
                pushToast(next ? 'Private listening on' : 'Private listening off', 'info');
              }}
              closeToTray={desktopPrefs.closeToTray}
              minimizeToTray={desktopPrefs.minimizeToTray}
              trackNotifications={desktopPrefs.trackNotifications}
              hotkeysEnabled={desktopPrefs.hotkeysEnabled}
              discordRpcEnabled={desktopPrefs.discordRpcEnabled}
              desktopHotkeys={desktopPrefs.hotkeys}
              onToggleDesktopPref={key => patchDesktopPrefs({ [key]: !desktopPrefs[key] } as DesktopPrefsPatch)}
              onChangeDesktopHotkey={(action, accelerator) => patchDesktopPrefs({ hotkeys: { [action]: accelerator } })}
              onResetDesktopHotkeys={() => patchDesktopPrefs({ hotkeys: DEFAULT_DESKTOP_PREFS.hotkeys, hotkeysEnabled: true })}
              hasUpdate={updateVisible}
              updateInfo={updateInfo}
              updateChecking={updateChecking}
              updateError={updateError}
              updateIgnored={updateIgnored && updateAvailable}
              updateDownloading={updateDownloading}
              updateProgress={updateProgress}
              updateReady={updateReady}
              onCheckUpdate={handleCheckForUpdates}
              onDownloadUpdate={handleDownloadUpdate}
              onInstallUpdate={handleInstallUpdate}
              onIgnoreUpdate={() => setUpdateIgnored(true)}
              onOpenWhatsNew={handleOpenWhatsNew}
            />
          )}

          {currentView === 'stats' && (
            <StatsView
              stats={playStats}
              totalMs={playStats.reduce((sum, s) => sum + (s.totalMs || 0), 0)}
              onPlayTrack={(t, q) => handlePlayTrack(t, q)}
              onTrackContextMenu={(e, track) => { e.preventDefault(); setContextMenu({ x: e.clientX, y: e.clientY, track }); }}
            />
          )}

          {currentView === 'party' && (
            <PartyView
              currentTrack={currentTrack}
              isPlaying={isPlaying}
              duration={duration}
              onNavigate={handleNavigate}
            />
          )}
              </Suspense>
            </div>

            {currentView === 'home' && homeLyricsMounted && !!currentTrack && (
              <Suspense fallback={null}>
                <HomeLyricsRail
                  isOpen={isHomeLyricsOpen && !!currentTrack}
                  track={currentTrack}
                  onSeek={handleSeek}
                  onClose={() => setIsHomeLyricsOpen(false)}
                />
              </Suspense>
            )}
          </div>
        </div>
      </div>
      )}

      {/* 3. Persistent Bottom Liquid-Glass Player Bar (unmounted when idle or covered by fullscreen Now Playing) */}
      {currentTrack && !isNowPlayingOpen && (
      <PlayerBar
        currentTrack={currentTrack}
        isPlaying={isPlaying}
        isLoading={isTrackLoading}
        duration={duration}
        volume={volume}
        isMuted={isMuted}
        isShuffle={isShuffle}
        repeatMode={repeatMode}
        isLiked={currentTrack ? libraryStore.isLiked(currentTrack.id) : false}
        onPlayPause={handlePlayPause}
        onPrev={handlePrev}
        onNext={handleNext}
        onStop={handleStop}
        onSeek={handleSeek}
        onVolumeChange={handleVolumeChange}
        onToggleMute={handleToggleMute}
        onToggleShuffle={handleToggleShuffle}
        onToggleRepeat={handleToggleRepeat}
        loopRange={loopRange}
        loopPendingStart={loopPendingStart}
        onToggleLoopSection={handleToggleLoopSection}
        onToggleLike={() => handleToggleLike()}
        onOpenNowPlaying={() => setIsNowPlayingOpen(true)}
        alwaysOnTop={pinActive}
        onToggleAlwaysOnTop={handleToggleAlwaysOnTop}
        isLyricsActive={isHomeLyricsOpen && currentView === 'home'}
        onToggleLyrics={() => {
          if (currentTrack) {
            if (currentView !== 'home') handleNavigate('home');
            setIsHomeLyricsOpen(v => !v);
          }
        }}
        onOpenParty={() => handleNavigate('party')}
        isInParty={isInParty}
        partyMembersCount={partyMembersCount}
        isPartyGuest={isInParty && !isPartyHost}
        onOpenMiniPlayer={enterMiniPlayer}
        onOpenArtist={name => { void openArtistByName(name); }}
      />
      )}

      {/* 4. Full-Screen Now Playing Modal with 3D Flip Card & Synced Lyrics */}
      {nowPlayingMounted && currentTrack && (
      <Suspense fallback={null}>
      <NowPlayingModal
        isOpen={isNowPlayingOpen}
        onClose={() => setIsNowPlayingOpen(false)}
        currentTrack={currentTrack}
        isPlaying={isPlaying}
        isLoading={isTrackLoading}
        duration={duration}
        audioMode={audioMode}
        isShuffle={isShuffle}
        repeatMode={repeatMode}
        isLiked={currentTrack ? libraryStore.isLiked(currentTrack.id) : false}
        onPlayPause={handlePlayPause}
        onPrev={handlePrev}
        onNext={handleNext}
        onSeek={handleSeek}
        onToggleShuffle={handleToggleShuffle}
        onToggleRepeat={handleToggleRepeat}
        loopRange={loopRange}
        loopPendingStart={loopPendingStart}
        onToggleLoopSection={handleToggleLoopSection}
        onToggleLike={() => handleToggleLike()}
        onAudioModeChange={handleAudioModeChange}
        onOpenAddToPlaylist={track => {
          setTrackForPlaylist(track);
          setIsAddToPlaylistOpen(true);
        }}
        onToggleQueue={() => setIsQueueOpen(!isQueueOpen)}
        queue={queue}
        queueIndex={queueIndex}
        onSelectQueueTrack={idx => {
          if (queue[idx]) {
            setQueueIndex(idx);
            handlePlayTrack(queue[idx], queue, true, 0, false, { keepAutoplay: isAutoplaySessionRef.current, keepPlaylistRun: isPlaylistRunRef.current });
          }
        }}
        autoplayListenedCount={autoplayListenedCount}
        onSaveAutoplayPlaylist={handleSaveAutoplayPlaylist}
        autoplayRadioMode={autoplayRadioMode}
        onAutoplayRadioModeChange={handleChangeAutoplayRadioMode}
        onMoveQueueTrack={handleMoveQueueTrack}
        volume={volume}
        isMuted={isMuted}
        sleepMode={sleepMode}
        sleepRemainingSec={sleepRemaining}
        onSetSleep={handleSetSleep}
        onShare={handleShareTrack}
        onOpenArtist={name => { void openArtistByName(name); }}
        onRemoveQueueTrack={idx => {
          setQueue(prev => {
            if (idx < 0 || idx >= prev.length) return prev;
            const next = prev.filter((_, i) => i !== idx);
            if (next.length === 0) {
              setQueueIndex(0);
              return next;
            }
            setQueueIndex(cur => {
              if (idx < cur) return Math.max(0, cur - 1);
              if (idx === cur) return Math.min(cur, next.length - 1);
              return cur;
            });
            return next;
          });
        }}
      />
      </Suspense>
      )}

      {/* 5. Up-Next Queue Drawer */}
      {queueMounted && (
      <Suspense fallback={null}>
      <QueueDrawer
        isOpen={isQueueOpen}
        onClose={() => setIsQueueOpen(false)}
        currentTrack={currentTrack}
        queue={queue}
        queueIndex={queueIndex}
        onSelectTrack={handleQueueSelect}
        onRemoveTrack={handleQueueRemove}
        onClearQueue={handleQueueClear}
        onMoveTrack={handleMoveQueueTrack}
        onPlayNext={handlePlayNextInQueue}
        isPlaying={isPlaying}
        autoplayListenedCount={autoplayListenedCount}
        onSaveAutoplayPlaylist={handleSaveAutoplayPlaylist}
        autoplayRadioMode={autoplayRadioMode}
        onAutoplayRadioModeChange={handleChangeAutoplayRadioMode}
      />
      </Suspense>
      )}

      {/* 6. Add to Playlist Dialog */}
      {addToPlaylistMounted && (
      <Suspense fallback={null}>
      <AddToPlaylistModal
        isOpen={isAddToPlaylistOpen}
        onClose={() => setIsAddToPlaylistOpen(false)}
        track={trackForPlaylist}
        playlists={userPlaylists}
        onAddToPlaylist={(plId, track) => {
          libraryStore.addTrackToPlaylist(plId, track);
          pushToast(`Added to playlist`, 'success');
        }}
        onCreatePlaylist={(title, track) => {
          const newPl = libraryStore.createPlaylist(title);
          if (track) libraryStore.addTrackToPlaylist(newPl.id, track);
          pushToast(`Playlist “${title}” created`, 'success');
        }}
      />
      </Suspense>
      )}

      {/* 6b. What's new after an update */}
      {whatsNewMounted && whatsNewEntries.length > 0 && (
      <Suspense fallback={null}>
      <WhatsNewModal
        isOpen={isWhatsNewOpen}
        entries={whatsNewEntries}
        onClose={closeWhatsNew}
      />
      </Suspense>
      )}

      {/* 7. Glass Create / Rename + Delete confirm + Toasts (replaces prompt/confirm/alert) */}
      <CreatePlaylistDialog
        isOpen={isCreatePlaylistOpen}
        onClose={() => setIsCreatePlaylistOpen(false)}
        onImportLink={handleImportPlaylistLink}
        onSubmit={(title, description) => {
          const pl = libraryStore.createPlaylist(title, description);
          pushToast(`Playlist “${pl.title}” created`, 'success');
          handleNavigate('playlist', pl.id);
        }}
      />
      <CreatePlaylistDialog
        isOpen={renamePlaylistId !== null}
        mode="rename"
        initialTitle={userPlaylists.find(p => p.id === renamePlaylistId)?.title || ''}
        initialDescription={userPlaylists.find(p => p.id === renamePlaylistId)?.description || ''}
        onClose={() => setRenamePlaylistId(null)}
        onSubmit={(title, description) => {
          if (renamePlaylistId) {
            libraryStore.renamePlaylist(renamePlaylistId, title, description);
            pushToast('Playlist renamed', 'success');
          }
        }}
      />
      <ConfirmDialog
        isOpen={pendingDeletePlaylistId !== null}
        title="Delete playlist?"
        message={`“${userPlaylists.find(p => p.id === pendingDeletePlaylistId)?.title || 'This playlist'}” will be removed from this device. Tracks you liked stay in Liked Songs.`}
        confirmLabel="Delete"
        onCancel={() => setPendingDeletePlaylistId(null)}
        onConfirm={() => {
          if (pendingDeletePlaylistId) {
            libraryStore.deletePlaylist(pendingDeletePlaylistId);
            pushToast('Playlist deleted', 'info');
            if (activeParam === pendingDeletePlaylistId) handleNavigate('library');
          }
        }}
      />
      <ConfirmDialog
        isOpen={confirmClearHistory}
        title="Clear history?"
        message="This erases your listening history and search history on this device. Liked songs and playlists are kept."
        confirmLabel="Clear"
        onCancel={() => setConfirmClearHistory(false)}
        onConfirm={() => {
          libraryStore.clearSearchHistory();
          libraryStore.clearRecentlyPlayed();
          libraryStore.clearPlayStats();
          setConfirmClearHistory(false);
          pushToast('Listening & search history cleared', 'info');
        }}
      />
      <ConfirmDialog
        isOpen={confirmCleanDup}
        title="Remove duplicates?"
        message={`This keeps the first copy of ${duplicateGroups.length} duplicated song${duplicateGroups.length === 1 ? '' : 's'} and removes the rest across liked songs and playlists.`}
        confirmLabel="Remove"
        onCancel={() => setConfirmCleanDup(false)}
        onConfirm={() => {
          const removed = libraryStore.removeDuplicateTracks();
          setConfirmCleanDup(false);
          pushToast(`Removed ${removed} duplicate cop${removed === 1 ? 'y' : 'ies'}`, 'success');
        }}
      />
        {contextMenu && (
          <Suspense fallback={null}>
            <TrackContextMenu
              x={contextMenu.x}
              y={contextMenu.y}
              track={contextMenu.track}
              isLiked={libraryStore.isLiked(contextMenu.track.id)}
              trimDb={libraryStore.getTrackTrim(contextMenu.track.id)}
              onTrimAdjust={d => libraryStore.adjustTrackTrim(contextMenu.track.id, d)}
              onTrimReset={() => libraryStore.resetTrackTrim(contextMenu.track.id)}
              isDownloaded={libraryStore.isDownloaded(contextMenu.track.id)}
              downloadPct={dlProgress[contextMenu.track.id] ?? null}
              onDownload={() => handleDownloadTrack(contextMenu.track)}
              onRemoveDownload={() => handleRemoveDownload(contextMenu.track.id)}
              onClose={() => setContextMenu(null)}
              onPlay={() => handlePlayTrack(contextMenu.track)}
              onStartRadio={() => handleStartRadio(contextMenu.track)}
              onPlayNext={() => handlePlayNextTrack(contextMenu.track)}
              onAddToQueue={() => {
                setQueue(prev => [...prev, contextMenu.track]);
                pushToast('Added to queue', 'success');
              }}
              onAddToPlaylist={() => {
                setTrackForPlaylist(contextMenu.track);
                setIsAddToPlaylistOpen(true);
              }}
              onToggleLike={() => handleToggleLike(contextMenu.track)}
            />
          </Suspense>
        )}
      {isPaletteOpen && (
        <Suspense fallback={null}>
          <CommandPalette
            isOpen={isPaletteOpen}
            onClose={() => setIsPaletteOpen(false)}
            commands={paletteCommands}
            tracks={paletteTracks}
            currentTrackId={currentTrack?.id ?? null}
            onPlayTrack={track => handlePlayTrack(track)}
          />
        </Suspense>
      )}
      <HyperModeOverlay />
      <SplashIntro />
      {!isOnline && (
        <div className="fq-offline-banner" role="status" aria-live="polite">
          <WifiOff size={15} className="fq-offline-banner-icon" />
          <span className="fq-offline-banner-text">
            No internet connection
            <span className="fq-offline-banner-sub">Local files still play</span>
          </span>
          <button type="button" className="fq-offline-banner-retry" onClick={handleRetryNetwork}>
            <RefreshCw size={12} />
            Retry
          </button>
        </div>
      )}
      <ToastStack toasts={toasts} />
    </div>
  );
};





















