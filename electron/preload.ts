import { contextBridge, ipcRenderer } from 'electron';

export type DesktopHotkeyAction = 'playPause' | 'next' | 'prev' | 'miniPlayer';

export interface DesktopPrefs {
  closeToTray: boolean;
  minimizeToTray: boolean;
  trackNotifications: boolean;
  hotkeysEnabled: boolean;
  discordRpcEnabled: boolean;
  hotkeys: Record<DesktopHotkeyAction, string>;
}

export type DesktopPrefsPatch =
  Partial<Omit<DesktopPrefs, 'hotkeys'>> & { hotkeys?: Partial<Record<DesktopHotkeyAction, string>> };

export interface DesktopPlaybackState {
  hasTrack: boolean;
  title: string;
  artist: string;
  isPlaying: boolean;
}

export interface JumpListTrack {
  id: string;
  title: string;
  artist: string;
}

export interface DiscoveredLanRoom {
  code: string;
  hostName: string;
  ip: string;
  port: number;
  lanOnly?: boolean;
}

export interface DesktopLaunchAction {
  type: 'mini' | 'palette' | 'view' | 'play';
  view?: string;
  id?: string;
  title?: string;
  artist?: string;
}

/** A real artist channel returned by the on-device artist directory search. */
export interface ArtistSearchResult {
  id: string;
  name: string;
  handle: string | null;
  description: string | null;
  artworkUrl: string | null;
  verified: boolean;
}

export interface YtDlpStatus {
  path: string;
  source: 'updated' | 'bundled' | 'system';
  version: string | null;
  latestVersion: string | null;
  updateAvailable: boolean;
  lastCheckedAt: number | null;
  lastUpdatedAt: number | null;
  lastError: string | null;
  stats: {
    attempts: number;
    successes: number;
    failures: number;
    lastSuccessAt: number | null;
    lastFailureAt: number | null;
    lastError: string | null;
  };
}

export interface ElectronAPI {
  minimizeWindow: () => Promise<void>;
  maximizeWindow: () => Promise<boolean>;
  closeWindow: () => Promise<void>;
  isWindowMaximized: () => Promise<boolean>;
  setAlwaysOnTop: (on: boolean) => Promise<{ success: boolean }>;
  onWindowMaximizedChange: (callback: (isMaximized: boolean) => void) => () => void;
  getDesktopPrefs: () => Promise<DesktopPrefs>;
  setDesktopPrefs: (patch: DesktopPrefsPatch) => Promise<{ prefs: DesktopPrefs; conflicts: DesktopHotkeyAction[] }>;
  setMiniMode: (on: boolean) => Promise<{ mini: boolean }>;
  setHyperMode: (on: boolean) => Promise<{ hyper: boolean }>;
  showMainWindow: () => Promise<boolean>;
  updateDesktopPlayback: (state: DesktopPlaybackState) => Promise<void>;
  showTrackNotification: (payload: { title: string; artist: string }) => Promise<{ shown: boolean }>;
  updateJumpList: (tracks: JumpListTrack[]) => Promise<{ ok: boolean }>;
  onMiniModeChange: (callback: (isMini: boolean) => void) => () => void;
  onPowerModeChange: (callback: (lowPower: boolean) => void) => () => void;
  onForceRepaint: (callback: () => void) => () => void;
  onGlobalMediaCommand: (callback: (action: 'playPause' | 'next' | 'prev') => void) => () => void;
  onOpenCommandPalette: (callback: () => void) => () => void;
  onLaunchAction: (callback: (action: DesktopLaunchAction) => void) => () => void;
  getStreamUrl: (videoId: string, opts?: { skipCloud?: boolean; background?: boolean }) =>
    Promise<{ streamUrl: string; fromCache: boolean; expiresAtMs?: number | null }>;
  getYtDlpStatus: () => Promise<YtDlpStatus>;
  checkYtDlpUpdate: () => Promise<YtDlpStatus>;
  invalidateStreamUrl: (videoId: string) => Promise<void>;
  downloadTrack: (videoId: string) => Promise<{ path: string; sizeBytes: number; fromCache: boolean }>;
  pickLocalAudio: () => Promise<Array<{ path: string; sizeBytes: number; originalName: string; title?: string; artist?: string; durationMs?: number }>>;
  startVoiceSearch: () => Promise<{ text: string; cancelled?: boolean; error?: string }>;
  cancelVoiceSearch: () => Promise<{ ok: boolean }>;
  routeAppToDevice?: (deviceName: string) => Promise<{ ok: boolean; error?: string }>;
  installVbCable?: () => Promise<{ ok: boolean; error?: string }>;
  onVbCableProgress?: (callback: (data: { phase: string; pct?: number }) => void) => () => void;
  deleteDownloadedFile: (filePath: string) => Promise<{ success: boolean }>;
  fileExists: (filePath: string) => Promise<boolean>;
  importPlaylistLink: (url: string) => Promise<{
    source: 'youtube' | 'spotify' | 'soundcloud';
    title: string;
    thumbnailUrl: string | null;
    tracks: any[];
  }>;
  onDownloadProgress: (callback: (data: { videoId: string; pct: number }) => void) => () => void;
  searchTracks: (query: string, options?: { interactive?: boolean }) => Promise<any[]>;
  searchArtists: (query: string) => Promise<ArtistSearchResult[]>;
  saavnSearch: (query: string, limit?: number) => Promise<any[]>;
  saavnStream: (songId: string) => Promise<string | null>;
  getLibraryData: () => Promise<any>;
  saveLibraryData: (data: any) => Promise<{ success: boolean; error?: string }>;
  updateDiscordPresence: (payload: any) => Promise<void>;
  pokeDiscordPresence: () => Promise<void>;
  clearDiscordPresence: () => Promise<void>;
  setDiscordEnabled: (enabled: boolean) => Promise<void>;
  setDiscordClientId: (clientId: string) => Promise<void>;
  getDiscordStatus: () => Promise<{
    isConnected: boolean;
    isEnabled: boolean;
    clientId: string;
    joinableParty: { code: string; privacy: 'public' | 'private' } | null;
  }>;
  onDiscordJoinParty: (callback: (partyCode: string) => void) => () => void;
  onNavigateToView: (callback: (view: string) => void) => () => void;
  checkForUpdates: () => Promise<void>;
  downloadUpdate: () => Promise<void>;
  installUpdate: () => Promise<void>;
  getUpdateCacheInfo: () => Promise<{ files: number; bytes: number }>;
  clearUpdateCache: () => Promise<{ files: number; bytes: number; skipped?: boolean }>;
  onUpdaterEvent: (callback: (data: any) => void) => () => void;
  setColorMode: (mode: 'dark' | 'light' | 'auto') => Promise<'dark' | 'light'>;
  onSystemThemeChange: (callback: (resolved: 'dark' | 'light') => void) => () => void;
  openDevTools: () => Promise<boolean>;
  lanHostStart: (meta?: { code?: string; hostName?: string; lanOnly?: boolean }) => Promise<{ ok: boolean; port: number; addresses: string[] }>;
  lanHostUpdateMeta: (meta: { code?: string; hostName?: string; lanOnly?: boolean }) => Promise<{ ok: boolean }>;
  lanHostSend: (json: string) => Promise<void>;
  lanHostStop: () => Promise<void>;
  lanDiscover: (timeoutMs?: number) => Promise<DiscoveredLanRoom[]>;
  googleAuthStatus?: () => Promise<{ signedIn: boolean; profile: { email: string; name: string; picture?: string | null } | null; clientId?: string; error?: string }>;
  googleAuthSignIn?: (opts: { clientId: string; clientSecret?: string }) => Promise<{ signedIn: boolean; profile?: { email: string; name: string; picture?: string | null } | null; error?: string }>;
  googleAuthGetToken?: () => Promise<{ accessToken: string | null; error?: string }>;
  googleAuthSignOut?: () => Promise<{ ok: boolean }>;
  onLanHostMessage: (callback: (json: string) => void) => () => void;
  onLanHostClients: (callback: (count: number) => void) => () => void;
}

const api: ElectronAPI = {
  minimizeWindow: () => ipcRenderer.invoke('window-minimize'),
  maximizeWindow: () => ipcRenderer.invoke('window-maximize'),
  closeWindow: () => ipcRenderer.invoke('window-close'),
  isWindowMaximized: () => ipcRenderer.invoke('window-is-maximized'),
  setAlwaysOnTop: (on: boolean) => ipcRenderer.invoke('set-always-on-top', on),
  onWindowMaximizedChange: (callback: (isMaximized: boolean) => void) => {
    const subscription = (_event: any, isMaximized: boolean) => callback(isMaximized);
    ipcRenderer.on('window-maximized-state', subscription);
    return () => {
      ipcRenderer.removeListener('window-maximized-state', subscription);
    };
  },
  getDesktopPrefs: () => ipcRenderer.invoke('desktop-get-prefs'),
  setDesktopPrefs: (patch: DesktopPrefsPatch) => ipcRenderer.invoke('desktop-set-prefs', patch),
  setMiniMode: (on: boolean) => ipcRenderer.invoke('desktop-set-mini-mode', on),
  setHyperMode: (on: boolean) => ipcRenderer.invoke('desktop-set-hyper-mode', on),
  showMainWindow: () => ipcRenderer.invoke('desktop-show-window'),
  updateDesktopPlayback: (state: DesktopPlaybackState) => ipcRenderer.invoke('desktop-playback-state', state),
  showTrackNotification: (payload: { title: string; artist: string }) =>
    ipcRenderer.invoke('desktop-show-track-notification', payload),
  updateJumpList: (tracks: JumpListTrack[]) => ipcRenderer.invoke('desktop-set-jump-list', tracks),
  onMiniModeChange: (callback: (isMini: boolean) => void) => {
    const subscription = (_event: any, isMini: boolean) => callback(isMini);
    ipcRenderer.on('desktop-mini-mode', subscription);
    return () => {
      ipcRenderer.removeListener('desktop-mini-mode', subscription);
    };
  },
  onPowerModeChange: (callback: (lowPower: boolean) => void) => {
    const subscription = (_event: any, lowPower: boolean) => callback(!!lowPower);
    ipcRenderer.on('desktop-power-mode', subscription);
    return () => {
      ipcRenderer.removeListener('desktop-power-mode', subscription);
    };
  },
  onForceRepaint: (callback: () => void) => {
    const subscription = () => callback();
    ipcRenderer.on('desktop-force-repaint', subscription);
    return () => {
      ipcRenderer.removeListener('desktop-force-repaint', subscription);
    };
  },
  onGlobalMediaCommand: (callback: (action: 'playPause' | 'next' | 'prev') => void) => {
    const subscription = (_event: any, action: 'playPause' | 'next' | 'prev') => callback(action);
    ipcRenderer.on('desktop-media-command', subscription);
    return () => {
      ipcRenderer.removeListener('desktop-media-command', subscription);
    };
  },
  onOpenCommandPalette: (callback: () => void) => {
    const subscription = () => callback();
    ipcRenderer.on('desktop-open-palette', subscription);
    return () => {
      ipcRenderer.removeListener('desktop-open-palette', subscription);
    };
  },
  onLaunchAction: (callback: (action: DesktopLaunchAction) => void) => {
    const subscription = (_event: any, action: DesktopLaunchAction) => callback(action);
    ipcRenderer.on('desktop-launch-action', subscription);
    return () => {
      ipcRenderer.removeListener('desktop-launch-action', subscription);
    };
  },
  getStreamUrl: (videoId: string, opts?: { skipCloud?: boolean; background?: boolean }) =>
    ipcRenderer.invoke('get-stream-url', videoId, opts),
  getYtDlpStatus: () => ipcRenderer.invoke('yt-dlp-status'),
  checkYtDlpUpdate: () => ipcRenderer.invoke('yt-dlp-check-update'),
  invalidateStreamUrl: (videoId: string) => ipcRenderer.invoke('invalidate-stream', videoId),
  downloadTrack: (videoId: string) => ipcRenderer.invoke('download-track', videoId),
  pickLocalAudio: () => ipcRenderer.invoke('pick-local-audio'),
  startVoiceSearch: () => ipcRenderer.invoke('voice-search-start'),
  cancelVoiceSearch: () => ipcRenderer.invoke('voice-search-cancel'),
  routeAppToDevice: (deviceName: string) => ipcRenderer.invoke('route-app-to-device', deviceName),
  installVbCable: () => ipcRenderer.invoke('install-vbcable'),
  onVbCableProgress: (callback: (data: { phase: string; pct?: number }) => void) => {
    const subscription = (_event: any, data: { phase: string; pct?: number }) => callback(data);
    ipcRenderer.on('vbcable-progress', subscription);
    return () => {
      ipcRenderer.removeListener('vbcable-progress', subscription);
    };
  },
  deleteDownloadedFile: (filePath: string) => ipcRenderer.invoke('delete-downloaded-file', filePath),
  fileExists: (filePath: string) => ipcRenderer.invoke('file-exists', filePath),
  importPlaylistLink: (url: string) => ipcRenderer.invoke('import-playlist-link', url),
  onDownloadProgress: (callback: (data: { videoId: string; pct: number }) => void) => {
    const subscription = (_event: any, data: { videoId: string; pct: number }) => callback(data);
    ipcRenderer.on('download-progress', subscription);
    return () => {
      ipcRenderer.removeListener('download-progress', subscription);
    };
  },
  searchTracks: (query: string, options?: { interactive?: boolean }) => ipcRenderer.invoke('search-tracks', query, options),
  searchArtists: (query: string) => ipcRenderer.invoke('search-artists', query),
  saavnSearch: (query: string, limit?: number) => ipcRenderer.invoke('saavn-search', query, limit),
  saavnStream: (songId: string) => ipcRenderer.invoke('saavn-stream', songId),
  getLibraryData: () => ipcRenderer.invoke('get-library-data'),
  saveLibraryData: (data: any) => ipcRenderer.invoke('save-library-data', data),
  updateDiscordPresence: (payload: any) => ipcRenderer.invoke('discord-update-activity', payload),
  pokeDiscordPresence: () => ipcRenderer.invoke('discord-poke'),
  clearDiscordPresence: () => ipcRenderer.invoke('discord-clear-activity'),
  setDiscordEnabled: (enabled: boolean) => ipcRenderer.invoke('discord-set-enabled', enabled),
  setDiscordClientId: (clientId: string) => ipcRenderer.invoke('discord-set-client-id', clientId),
  getDiscordStatus: () => ipcRenderer.invoke('discord-get-status'),
  onDiscordJoinParty: (callback: (partyCode: string) => void) => {
    const subscription = (_event: any, partyCode: string) => callback(partyCode);
    ipcRenderer.on('discord-join-party', subscription);
    return () => {
      ipcRenderer.removeListener('discord-join-party', subscription);
    };
  },
  onNavigateToView: (callback: (view: string) => void) => {
    const subscription = (_event: any, view: string) => callback(view);
    ipcRenderer.on('navigate-to-view', subscription);
    return () => {
      ipcRenderer.removeListener('navigate-to-view', subscription);
    };
  },
  checkForUpdates: () => ipcRenderer.invoke('check-for-updates'),
  downloadUpdate: () => ipcRenderer.invoke('download-update'),
  installUpdate: () => ipcRenderer.invoke('install-update'),
  getUpdateCacheInfo: () => ipcRenderer.invoke('update-cache-info'),
  clearUpdateCache: () => ipcRenderer.invoke('update-cache-clear'),
  onUpdaterEvent: (callback: (data: any) => void) => {
    const subscription = (_event: any, data: any) => callback(data);
    ipcRenderer.on('updater-event', subscription);
    return () => {
      ipcRenderer.removeListener('updater-event', subscription);
    };
  },
  setColorMode: (mode: 'dark' | 'light' | 'auto') => ipcRenderer.invoke('set-color-mode', mode),
  onSystemThemeChange: (callback: (resolved: 'dark' | 'light') => void) => {
    const subscription = (_event: any, resolved: 'dark' | 'light') => callback(resolved);
    ipcRenderer.on('system-theme-changed', subscription);
    return () => {
      ipcRenderer.removeListener('system-theme-changed', subscription);
    };
  },
  openDevTools: () => ipcRenderer.invoke('open-dev-tools'),
  lanHostStart: (meta?: { code?: string; hostName?: string; lanOnly?: boolean }) => ipcRenderer.invoke('lan-host-start', meta),
  lanHostUpdateMeta: (meta: { code?: string; hostName?: string; lanOnly?: boolean }) => ipcRenderer.invoke('lan-host-update-meta', meta),
  lanHostSend: (json: string) => ipcRenderer.invoke('lan-host-send', json),
  lanHostStop: () => ipcRenderer.invoke('lan-host-stop'),
  lanDiscover: (timeoutMs = 1400) => ipcRenderer.invoke('lan-discover', timeoutMs),
  googleAuthStatus: () => ipcRenderer.invoke('google-auth-status'),
  googleAuthSignIn: (opts: { clientId: string; clientSecret?: string }) => ipcRenderer.invoke('google-auth-sign-in', opts),
  googleAuthGetToken: () => ipcRenderer.invoke('google-auth-get-token'),
  googleAuthSignOut: () => ipcRenderer.invoke('google-auth-sign-out'),
  onLanHostMessage: (callback: (json: string) => void) => {
    const subscription = (_event: any, json: string) => callback(json);
    ipcRenderer.on('lan-host-message', subscription);
    return () => {
      ipcRenderer.removeListener('lan-host-message', subscription);
    };
  },
  onLanHostClients: (callback: (count: number) => void) => {
    const subscription = (_event: any, count: number) => callback(count);
    ipcRenderer.on('lan-host-clients', subscription);
    return () => {
      ipcRenderer.removeListener('lan-host-clients', subscription);
    };
  },
};

contextBridge.exposeInMainWorld('electronAPI', api);
