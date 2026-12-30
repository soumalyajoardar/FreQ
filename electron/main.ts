import {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  shell,
  Notification,
  session,
  Tray,
  Menu,
  globalShortcut,
  screen,
  nativeImage,
  nativeTheme,
  powerMonitor,
} from 'electron';
import { autoUpdater } from 'electron-updater';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { ChildProcess, execFile, spawn } from 'child_process';
import { pathToFileURL } from 'url';
import { promisify } from 'util';
import { discordRpcManager, DiscordActivityPayload } from './discordRpc';
import os from 'os';
import http from 'http';
import dgram from 'dgram';
import { WebSocketServer } from 'ws';

const execFileAsync = promisify(execFile);

const logFile = path.join(__dirname, '../freq-debug.log');
const MAX_LOG_BYTES = 5 * 1024 * 1024;
let logWritesSinceStat = 0;
let pendingLogChunks: string[] = [];
let logFlushTimer: ReturnType<typeof setTimeout> | null = null;
let logFlushing = false;

function flushLogAsync() {
  if (logFlushing || pendingLogChunks.length === 0) return;
  logFlushing = true;
  const batch = pendingLogChunks.join('');
  pendingLogChunks = [];
  const shouldCheckSize = logWritesSinceStat >= 200;
  if (shouldCheckSize) logWritesSinceStat = 0;
  const rotateIfNeeded = shouldCheckSize
    ? fs.promises
        .stat(logFile)
        .then(s => (s.size > MAX_LOG_BYTES ? fs.promises.writeFile(logFile, '') : undefined))
        .catch(() => {})
    : Promise.resolve();
  rotateIfNeeded
    .then(() => fs.promises.appendFile(logFile, batch))
    .catch(() => {})
    .finally(() => {
      logFlushing = false;
      if (pendingLogChunks.length > 0 && !logFlushTimer) {
        logFlushTimer = setTimeout(() => {
          logFlushTimer = null;
          flushLogAsync();
        }, 200);
      }
    });
}

function flushLogSync() {
  if (logFlushTimer) {
    clearTimeout(logFlushTimer);
    logFlushTimer = null;
  }
  if (pendingLogChunks.length === 0) return;
  const batch = pendingLogChunks.join('');
  pendingLogChunks = [];
  try {
    fs.appendFileSync(logFile, batch);
  } catch {}
}

function log(...args: any[]) {
  const msg = `[${new Date().toISOString()}] ${args.map(a => typeof a === 'object' ? JSON.stringify(a) : String(a)).join(' ')}\n`;
  pendingLogChunks.push(msg);
  // Keep the debug log bounded — renderer console forwarding can otherwise
  // grow this file without limit over a long session.
  logWritesSinceStat += 1;
  if (pendingLogChunks.length >= 32) {
    if (logFlushTimer) {
      clearTimeout(logFlushTimer);
      logFlushTimer = null;
    }
    flushLogAsync();
  } else if (!logFlushTimer) {
    logFlushTimer = setTimeout(() => {
      logFlushTimer = null;
      flushLogAsync();
    }, 200);
  }
  console.log(...args);
}

process.on('uncaughtException', err => {
  log('Uncaught Exception:', err);
  flushLogSync();
});
process.on('unhandledRejection', err => {
  log('Unhandled Rejection:', err);
  flushLogSync();
});

let mainWindow: BrowserWindow | null = null;
let hyperModeActive = false;
let gpuRecoveryNeeded = false;
let syncWindowPowerMode: (() => void) | null = null;
let requestSurfaceRecovery: ((withDwmRefresh?: boolean) => void) | null = null;

// Only ever hand http(s) URLs to the OS browser. Anything else (file:, ms-msdt:,
// javascript:, custom protocol handlers) is treated as hostile.
function isSafeExternalUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function openExternalSafe(raw: string) {
  if (!isSafeExternalUrl(raw)) {
    log('Blocked unsafe external URL:', raw);
    return;
  }
  void shell.openExternal(raw);
}

// "Pin window on top" intent. The actual topmost flag is derived from this and
// from the window state: a pinned window is a small floating player, so it is
// never allowed to be topmost while maximized or full screen.
let pinWanted = false;

function applyPin() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  const shouldPin = pinWanted && !mainWindow.isMaximized() && !mainWindow.isFullScreen();
  try {
    if (shouldPin) {
      mainWindow.setAlwaysOnTop(true, 'floating');
    } else {
      mainWindow.setAlwaysOnTop(false);
    }
  } catch {
    // Ignore: window may be closing.
  }
}

// Required for Windows toast notifications to attribute correctly.
// Dev runs get their own identity: sharing the production AUMID let the Windows
// shell associate FreQ's app identity (and taskbar icon) with the dev
// electron.exe, which then showed the default Electron icon for installed builds.
if (process.platform === 'win32') {
  app.setAppUserModelId(app.isPackaged ? 'com.freq.music' : 'com.freq.music.dev');
  // Prevent Windows occlusion tracking from evicting the DirectComposition / D3D11
  // compositor surface when a fullscreen/borderless game covers FreQ, which otherwise
  // causes a black window (with clickable DOM) upon Alt+Tab return.
  app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion');
  app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');
}

// ---------------------------------------------------------------------------
// Desktop integration: tray, thumbar, jump list, global hotkeys, mini mode.
// All of it is local-only; nothing here talks to a server.
// ---------------------------------------------------------------------------

type DesktopHotkeyAction = 'playPause' | 'next' | 'prev' | 'miniPlayer';

interface DesktopPrefs {
  closeToTray: boolean;
  minimizeToTray: boolean;
  trackNotifications: boolean;
  hotkeysEnabled: boolean;
  discordRpcEnabled: boolean;
  hotkeys: Record<DesktopHotkeyAction, string>;
}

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

let desktopPrefs: DesktopPrefs = { ...DEFAULT_DESKTOP_PREFS, hotkeys: { ...DEFAULT_DESKTOP_PREFS.hotkeys } };

let tray: Tray | null = null;
let trayHintShown = false;
let isQuitting = false;
let miniMode = false;
let miniRestore: { bounds: { x: number; y: number; width: number; height: number }; wasMaximized: boolean; pinWanted: boolean } | null = null;
let lastPlayback = { hasTrack: false, title: '', artist: '', isPlaying: false };
let jumpListRecent: { id: string; title: string; artist: string }[] = [];

interface LaunchAction {
  type: 'mini' | 'palette' | 'view' | 'play';
  view?: string;
  id?: string;
  title?: string;
  artist?: string;
}
const pendingLaunchActions: LaunchAction[] = [];

// Separate user-data-dir profiles keep separate locks, so two-instance party
// testing (--user-data-dir=...) still works.
const isPrimaryInstance = app.requestSingleInstanceLock();
if (!isPrimaryInstance) {
  app.quit();
} else {
  app.on('second-instance', (_event, argv) => {
    log('second-instance launch:', argv.join(' '));
    showMainWindow();
    handleLaunchArgs(argv);
  });
}

function desktopPrefsPath(): string {
  return path.join(app.getPath('userData'), 'freq_desktop_prefs.json');
}

function normalizeDesktopPrefs(raw: any): DesktopPrefs {
  const base = DEFAULT_DESKTOP_PREFS;
  const hotkeys = { ...base.hotkeys, ...(raw?.hotkeys || {}) };
  for (const key of Object.keys(hotkeys) as DesktopHotkeyAction[]) {
    hotkeys[key] = typeof hotkeys[key] === 'string' ? hotkeys[key].trim() : base.hotkeys[key];
  }
  return {
    closeToTray: raw?.closeToTray !== false,
    minimizeToTray: raw?.minimizeToTray === true,
    trackNotifications: raw?.trackNotifications !== false,
    hotkeysEnabled: raw?.hotkeysEnabled !== false,
    discordRpcEnabled: raw?.discordRpcEnabled !== false,
    hotkeys,
  };
}

function loadDesktopPrefs(): DesktopPrefs {
  try {
    const raw = fs.readFileSync(desktopPrefsPath(), 'utf8');
    return normalizeDesktopPrefs(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_DESKTOP_PREFS, hotkeys: { ...DEFAULT_DESKTOP_PREFS.hotkeys } };
  }
}

function saveDesktopPrefs() {
  try {
    fs.writeFileSync(desktopPrefsPath(), JSON.stringify(desktopPrefs, null, 2));
  } catch (err) {
    log('Failed to save desktop prefs:', err);
  }
}

/** Asset path that works in dev (app root) and packaged (extraResources). */
function desktopAssetPath(name: string): string {
  try {
    const packaged = path.join(process.resourcesPath, 'assets', name);
    if (app.isPackaged && fs.existsSync(packaged)) return packaged;
  } catch {}
  return path.join(app.getAppPath(), 'electron', 'assets', name);
}

function loadDesktopIcon(name: string) {
  try {
    const icon = nativeImage.createFromPath(desktopAssetPath(name));
    if (!icon.isEmpty()) return icon;
  } catch {}
  try {
    return nativeImage.createFromPath(path.join(app.getAppPath(), 'build', 'icon.png'));
  } catch {
    return nativeImage.createEmpty();
  }
}

function sendToRenderer(channel: string, payload?: any) {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  mainWindow.webContents.send(channel, payload);
}

function sendMediaCommand(action: 'playPause' | 'next' | 'prev') {
  sendToRenderer('desktop-media-command', action);
}

function showMainWindow() {
  if (!mainWindow || mainWindow.isDestroyed()) {
    createWindow();
    return;
  }
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
}

function toggleMiniMode() {
  setMiniMode(!miniMode);
}

function setMiniMode(on: boolean): boolean {
  if (!mainWindow || mainWindow.isDestroyed()) return false;
  const next = !!on;

  if (next === miniMode) {
    sendToRenderer('desktop-mini-mode', miniMode);
    return miniMode;
  }

  if (next) {
    miniRestore = {
      bounds: mainWindow.getBounds(),
      wasMaximized: mainWindow.isMaximized(),
      pinWanted,
    };
    if (mainWindow.isMaximized()) mainWindow.unmaximize();
    // The normal window has a 700x460 floor; relax it before shrinking.
    mainWindow.setMinimumSize(320, 76);
    mainWindow.setResizable(false);
    mainWindow.setMaximizable(false);

    const display = screen.getDisplayMatching(miniRestore.bounds);
    const width = 380;
    const height = 84;
    const margin = 22;
    mainWindow.setBounds(
      {
        x: display.workArea.x + display.workArea.width - width - margin,
        y: display.workArea.y + display.workArea.height - height - margin,
        width,
        height,
      },
      true,
    );

    miniMode = true;
    // Mini player floats above other windows, reusing the existing pin path.
    pinWanted = true;
    applyPin();
    mainWindow.show();
    mainWindow.focus();
    log('mini mode entered');
  } else {
    miniMode = false;
    mainWindow.setResizable(true);
    mainWindow.setMaximizable(true);
    mainWindow.setMinimumSize(700, 460);

    if (miniRestore) {
      pinWanted = miniRestore.pinWanted;
      mainWindow.setBounds(miniRestore.bounds, true);
      if (miniRestore.wasMaximized) mainWindow.maximize();
      miniRestore = null;
    }
    applyPin();
    log('mini mode exited');
  }

  sendToRenderer('desktop-mini-mode', miniMode);
  refreshTray();
  return miniMode;
}

function buildTrayMenu(): Menu {
  const label = lastPlayback.hasTrack
    ? `${lastPlayback.title}${lastPlayback.artist ? ` — ${lastPlayback.artist}` : ''}`
    : 'Nothing playing';
  return Menu.buildFromTemplate([
    { label: label.slice(0, 80), enabled: false },
    { type: 'separator' },
    {
      label: lastPlayback.isPlaying ? 'Pause' : 'Play',
      enabled: lastPlayback.hasTrack,
      click: () => sendMediaCommand('playPause'),
    },
    { label: 'Next track', enabled: lastPlayback.hasTrack, click: () => sendMediaCommand('next') },
    { label: 'Previous track', enabled: lastPlayback.hasTrack, click: () => sendMediaCommand('prev') },
    { type: 'separator' },
    { label: miniMode ? 'Exit mini player' : 'Mini player', click: toggleMiniMode },
    {
      label: 'Search…',
      accelerator: 'CommandOrControl+K',
      click: () => {
        showMainWindow();
        sendToRenderer('desktop-open-palette');
      },
    },
    { label: 'Open FreQ', click: showMainWindow },
    { type: 'separator' },
    {
      label: 'Quit FreQ',
      click: () => {
        isQuitting = true;
        app.quit();
      },
    },
  ]);
}

function refreshTray() {
  if (!tray) return;
  const tip = lastPlayback.hasTrack
    ? `FreQ — ${lastPlayback.title}${lastPlayback.artist ? ` · ${lastPlayback.artist}` : ''}`
    : 'FreQ — ready';
  try {
    tray.setToolTip(tip.slice(0, 120));
    tray.setContextMenu(buildTrayMenu());
  } catch {}
}

function createTray() {
  if (tray) return;
  try {
    tray = new Tray(loadDesktopIcon('tray.png'));
    tray.setToolTip('FreQ');
    tray.setContextMenu(buildTrayMenu());
    tray.on('click', showMainWindow);
    tray.on('double-click', showMainWindow);
    log('tray created');
  } catch (err) {
    log('tray create failed:', err);
    tray = null;
  }
}

function updateThumbar() {
  if (process.platform !== 'win32' || !mainWindow || mainWindow.isDestroyed()) return;
  try {
    if (!lastPlayback.hasTrack) {
      mainWindow.setThumbarButtons([]);
      return;
    }
    mainWindow.setThumbarButtons([
      { icon: loadDesktopIcon('thumb-prev.png'), tooltip: 'Previous', click: () => sendMediaCommand('prev') },
      {
        icon: loadDesktopIcon(lastPlayback.isPlaying ? 'thumb-pause.png' : 'thumb-play.png'),
        tooltip: lastPlayback.isPlaying ? 'Pause' : 'Play',
        click: () => sendMediaCommand('playPause'),
      },
      { icon: loadDesktopIcon('thumb-next.png'), tooltip: 'Next', click: () => sendMediaCommand('next') },
    ]);
    mainWindow.setThumbnailToolTip(
      lastPlayback.title ? `FreQ — ${lastPlayback.title}` : 'FreQ',
    );
  } catch (err) {
    log('thumbar update failed:', err);
  }
}

function jumpListArgs(args: string[]): string {
  // In dev the executable is Electron itself, so the app directory must lead.
  const all = app.isPackaged ? args : [app.getAppPath(), ...args];
  return all.map(a => (/\s/.test(a) ? `"${a}"` : a)).join(' ');
}

function refreshJumpList() {
  if (process.platform !== 'win32') return;
  const program = process.execPath;
  const tasks = [
    { title: 'Open FreQ', args: '--freq-view=home' },
    { title: 'Search…', args: '--freq-palette' },
    { title: 'Start a party', args: '--freq-view=party' },
    { title: 'Mini player', args: '--freq-mini' },
  ].map(t => ({
    type: 'task' as const,
    title: t.title,
    program,
    args: jumpListArgs([t.args]),
    iconPath: desktopAssetPath('tray.png'),
    iconIndex: 0,
  }));

  const categories: any[] = [{ type: 'tasks', items: tasks }];
  if (jumpListRecent.length > 0) {
    categories.unshift({
      type: 'custom',
      name: 'Recent tracks',
      items: jumpListRecent.slice(0, 7).map(t => ({
        type: 'task' as const,
        title: `${t.title}${t.artist ? ` — ${t.artist}` : ''}`.slice(0, 90),
        description: t.title,
        program,
        args: jumpListArgs([`--freq-play=${t.id}`, `--freq-title=${encodeURIComponent(t.title || '')}`, `--freq-artist=${encodeURIComponent(t.artist || '')}`]),
        iconPath: desktopAssetPath('tray.png'),
        iconIndex: 0,
      })),
    });
  }

  try {
    const err = app.setJumpList(categories as any);
    // Electron returns the string "ok" on success.
    if (err && err !== 'ok') log('setJumpList warning:', err);
  } catch (err) {
    log('setJumpList failed:', err);
  }
}

function registerGlobalHotkeys(): string[] {
  globalShortcut.unregisterAll();
  const conflicts: string[] = [];
  if (!desktopPrefs.hotkeysEnabled) return conflicts;

  const actions = Object.keys(desktopPrefs.hotkeys) as DesktopHotkeyAction[];
  for (const action of actions) {
    const accelerator = desktopPrefs.hotkeys[action];
    if (!accelerator) continue;
    try {
      const ok = globalShortcut.register(accelerator, () => {
        if (action === 'miniPlayer') {
          toggleMiniMode();
        } else {
          sendMediaCommand(action);
        }
      });
      if (!ok) conflicts.push(action);
    } catch (err) {
      log(`globalShortcut register failed for ${action}:`, err);
      conflicts.push(action);
    }
  }
  if (conflicts.length) log('global hotkey conflicts:', conflicts.join(', '));
  return conflicts;
}

function parseLaunchArgs(argv: string[]): LaunchAction[] {
  const actions: LaunchAction[] = [];
  for (const raw of argv) {
    if (typeof raw !== 'string') continue;
    if (raw === '--freq-mini') actions.push({ type: 'mini' });
    else if (raw === '--freq-palette') actions.push({ type: 'palette' });
    else if (raw.startsWith('--freq-view=')) actions.push({ type: 'view', view: raw.slice('--freq-view='.length) });
    else if (raw.startsWith('--freq-play=')) {
      const id = raw.slice('--freq-play='.length);
      if (/^[A-Za-z0-9_-]{11}$/.test(id)) actions.push({ type: 'play', id });
    } else if (raw.startsWith('--freq-title=')) {
      try {
        const title = decodeURIComponent(raw.slice('--freq-title='.length));
        const target = actions[actions.length - 1];
        if (target?.type === 'play') target.title = title;
      } catch {}
    } else if (raw.startsWith('--freq-artist=')) {
      try {
        const artist = decodeURIComponent(raw.slice('--freq-artist='.length));
        const target = actions[actions.length - 1];
        if (target?.type === 'play') target.artist = artist;
      } catch {}
    }
  }
  return actions;
}

function flushLaunchActions() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  const actions = pendingLaunchActions.splice(0);
  for (const action of actions) {
    // Mini mode is a window operation, not a renderer one.
    if (action.type === 'mini') setMiniMode(true);
    sendToRenderer('desktop-launch-action', action);
  }
}

function handleLaunchArgs(argv: string[]) {
  const actions = parseLaunchArgs(argv);
  if (actions.length === 0) return;
  log('launch actions:', JSON.stringify(actions));
  pendingLaunchActions.push(...actions);
  showMainWindow();
  if (mainWindow && !mainWindow.webContents.isLoadingMainFrame()) {
    flushLaunchActions();
  }
}

// Audio stream cache: videoId -> { url, expiresAt }. Expiry comes from the
// googlevideo `?expire=` param when present (true URL lifetime), else a
// 4h fallback. Reads apply a 60s safety margin (Android parity).
const MAX_STREAM_CACHE = 120;
const CLOUD_PLAYBACK_TIMEOUT_MS = 4500;
const LOCAL_PREFERENCE_TTL_MS = 5 * 60_000;
const streamCache = new Map<string, { url: string; expiresAt: number }>();
const streamSourceKind = new Map<string, 'cloud' | 'local'>();
const preferLocalUntil = new Map<string, number>();
// In-flight extractions per videoId (Android per-track Mutex parity):
// concurrent taps share one yt-dlp run instead of spawning duplicates.
const streamInflight = new Map<string, Promise<{ streamUrl: string; fromCache: boolean; expiresAtMs: number | null }>>();

function cacheStreamUrl(videoId: string, url: string, expiresAt: number) {
  if (streamCache.has(videoId)) streamCache.delete(videoId);
  streamCache.set(videoId, { url, expiresAt });
  while (streamCache.size > MAX_STREAM_CACHE) {
    const oldest = streamCache.keys().next().value;
    if (!oldest) break;
    streamCache.delete(oldest);
    streamSourceKind.delete(oldest);
  }
}

/** True googlevideo expiry from `?expire=<unix-sec>`, else null. */
function parseStreamExpiryMs(url: string): number | null {
  try {
    const exp = new URL(url).searchParams.get('expire');
    if (!exp) return null;
    const sec = parseInt(exp, 10);
    return Number.isFinite(sec) && sec > 0 ? sec * 1000 : null;
  } catch {
    return null;
  }
}

/** Only HTTPS non-manifest URLs with a real host are accepted as audio streams. */
function isValidStreamUrl(url: string): boolean {
  if (!url || !url.startsWith('https://')) return false;
  if (/\.m3u8(\?|$)/i.test(url)) return false;
  try {
    const parsed = new URL(url);
    return !!parsed.host && !parsed.hostname.startsWith('manifest.');
  } catch {
    return false;
  }
}

interface YtDlpCommand { cmd: string; prefixArgs: string[]; }

// --- yt-dlp self-update ----------------------------------------------------
// YouTube breaks older yt-dlp builds regularly, so the binary is allowed to
// update itself independently of app releases: at most once a day (or on
// demand) FreQ checks the official yt-dlp GitHub release, downloads the
// Windows build only when it is newer, verifies its SHA-256 against the
// release's SHA2-256SUMS, confirms the copy actually runs, and only then
// swaps it into <userData>/bin. App updates (NSIS replaces resources/) never
// touch userData, so an updated binary survives them. Any failure leaves the
// bundled binary in charge — this path must never break playback.
const YTDLP_RELEASE_API = 'https://api.github.com/repos/yt-dlp/yt-dlp/releases/latest';
const YTDLP_CHECK_INTERVAL_MS = 24 * 60 * 60 * 1000;

interface YtDlpUpdateState {
  lastCheckedAt: number;
  lastUpdatedAt: number | null;
  latestVersion: string | null;
}

const ytDlpStats: {
  attempts: number;
  successes: number;
  failures: number;
  lastSuccessAt: number | null;
  lastFailureAt: number | null;
  lastError: string | null;
} = {
  attempts: 0,
  successes: 0,
  failures: 0,
  lastSuccessAt: null,
  lastFailureAt: null,
  lastError: null,
};
let ytDlpSyncError: string | null = null;
let ytDlpCheckInflight: Promise<any> | null = null;

function noteYtDlpOutcome(ok: boolean, error?: string) {
  ytDlpStats.attempts += 1;
  if (ok) {
    ytDlpStats.successes += 1;
    ytDlpStats.lastSuccessAt = Date.now();
    ytDlpStats.lastError = null;
  } else {
    ytDlpStats.failures += 1;
    ytDlpStats.lastFailureAt = Date.now();
    ytDlpStats.lastError = error ? error.slice(0, 240) : 'yt-dlp extraction failed';
  }
}

function ytDlpUserBinPath(): string {
  return path.join(app.getPath('userData'), 'bin', 'yt-dlp.exe');
}

function ytDlpStatePath(): string {
  return path.join(app.getPath('userData'), 'yt-dlp-update.json');
}

function loadYtDlpState(): YtDlpUpdateState {
  try {
    const raw = JSON.parse(fs.readFileSync(ytDlpStatePath(), 'utf-8'));
    return {
      lastCheckedAt: Number(raw.lastCheckedAt) || 0,
      lastUpdatedAt: Number(raw.lastUpdatedAt) || null,
      latestVersion: typeof raw.latestVersion === 'string' ? raw.latestVersion : null,
    };
  } catch {
    return { lastCheckedAt: 0, lastUpdatedAt: null, latestVersion: null };
  }
}

function saveYtDlpState(state: YtDlpUpdateState) {
  try {
    fs.writeFileSync(ytDlpStatePath(), JSON.stringify(state));
  } catch {}
}

function compareDottedVersions(a: string, b: string): number {
  const pa = a.split('.').map(n => parseInt(n, 10) || 0);
  const pb = b.split('.').map(n => parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i++) {
    const diff = (pa[i] || 0) - (pb[i] || 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

async function probeYtDlpVersion(cmd: YtDlpCommand): Promise<string | null> {
  try {
    const { stdout } = await execFileAsync(cmd.cmd, [...cmd.prefixArgs, '--version'], { timeout: 8000 });
    const match = String(stdout).match(/(\d{4}\.\d+\.\d+|\d+\.\d+\.\d+)/);
    return match ? match[1] : null;
  } catch {
    return null;
  }
}

async function fetchWithTimeout(url: string, init: any = {}, timeoutMs = 15000): Promise<any> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function getYtDlpStatus() {
  const resolved = resolveYtDlp();
  const state = loadYtDlpState();
  const version = await probeYtDlpVersion(resolved);
  const userBin = ytDlpUserBinPath();
  const source = resolved.cmd === userBin ? 'updated' : resolved.cmd === 'yt-dlp' ? 'system' : 'bundled';
  return {
    path: resolved.cmd,
    source,
    version,
    latestVersion: state.latestVersion,
    updateAvailable: !!state.latestVersion && (!version || compareDottedVersions(state.latestVersion, version) > 0),
    lastCheckedAt: state.lastCheckedAt || null,
    lastUpdatedAt: state.lastUpdatedAt,
    lastError: ytDlpSyncError,
    stats: { ...ytDlpStats },
  };
}

function checkYtDlpUpdate(manual = false): Promise<any> {
  if (ytDlpCheckInflight) return ytDlpCheckInflight;
  ytDlpCheckInflight = (async () => {
    const tmpPath = ytDlpUserBinPath() + '.download';
    try {
      const state = loadYtDlpState();
      if (!manual && state.lastCheckedAt && Date.now() - state.lastCheckedAt < YTDLP_CHECK_INTERVAL_MS) {
        return await getYtDlpStatus();
      }
      const headers = { 'User-Agent': `FreQ-Desktop/${app.getVersion()}`, Accept: 'application/vnd.github+json' };
      const relRes = await fetchWithTimeout(YTDLP_RELEASE_API, { headers });
      if (!relRes.ok) throw new Error(`yt-dlp release check failed (HTTP ${relRes.status})`);
      const release = await relRes.json();
      const latestVersion = String(release?.tag_name || '').replace(/^v/, '') || null;
      if (!latestVersion) throw new Error('yt-dlp release has no version tag');
      const assets: any[] = Array.isArray(release?.assets) ? release.assets : [];
      const exeAsset = assets.find(a => a?.name === 'yt-dlp.exe');
      const sumsAsset = assets.find(a => a?.name === 'SHA2-256SUMS');
      if (!exeAsset?.browser_download_url || !sumsAsset?.browser_download_url) {
        throw new Error('yt-dlp release is missing expected assets');
      }

      state.latestVersion = latestVersion;
      state.lastCheckedAt = Date.now();
      saveYtDlpState(state);
      ytDlpSyncError = null;

      const currentVersion = await probeYtDlpVersion(resolveYtDlp());
      if (currentVersion && compareDottedVersions(latestVersion, currentVersion) <= 0) {
        return await getYtDlpStatus();
      }

      const sumsRes = await fetchWithTimeout(sumsAsset.browser_download_url, { headers });
      if (!sumsRes.ok) throw new Error(`yt-dlp checksums download failed (HTTP ${sumsRes.status})`);
      const sumsText = await sumsRes.text();
      const hashLine = sumsText
        .split(/\r?\n/)
        .map(l => l.trim())
        .find(l => l.toLowerCase().endsWith('yt-dlp.exe'));
      const expectedHash = hashLine?.split(/\s+/)[0]?.toLowerCase();
      if (!expectedHash || !/^[a-f0-9]{64}$/.test(expectedHash)) {
        throw new Error('yt-dlp checksums file has no yt-dlp.exe entry');
      }

      await fs.promises.mkdir(path.dirname(ytDlpUserBinPath()), { recursive: true });
      const exeRes = await fetchWithTimeout(exeAsset.browser_download_url, { headers }, 180000);
      if (!exeRes.ok) throw new Error(`yt-dlp download failed (HTTP ${exeRes.status})`);
      await fs.promises.writeFile(tmpPath, Buffer.from(await exeRes.arrayBuffer()));

      const actualHash = crypto.createHash('sha256').update(await fs.promises.readFile(tmpPath)).digest('hex');
      if (actualHash !== expectedHash) throw new Error('yt-dlp download failed SHA-256 verification');

      const probed = await probeYtDlpVersion({ cmd: tmpPath, prefixArgs: [] });
      if (!probed) throw new Error('downloaded yt-dlp binary does not run');

      const dest = ytDlpUserBinPath();
      try { await fs.promises.rename(dest, dest + '.bak'); } catch {}
      await fs.promises.rename(tmpPath, dest);

      state.lastUpdatedAt = Date.now();
      saveYtDlpState(state);
      log(`yt-dlp updated to ${probed} (was ${currentVersion || 'unknown'})`);
      return await getYtDlpStatus();
    } catch (err: any) {
      ytDlpSyncError = err?.message || String(err);
      log('yt-dlp update check failed:', ytDlpSyncError);
      try { await fs.promises.unlink(tmpPath); } catch {}
      return await getYtDlpStatus();
    } finally {
      ytDlpCheckInflight = null;
    }
  })();
  return ytDlpCheckInflight;
}

function resolveBundledYtDlp(): YtDlpCommand {
  // 1. Packaged Electron extraResources path
  try {
    const packagedPath = path.join(process.resourcesPath, 'bin', 'yt-dlp.exe');
    if (fs.existsSync(packagedPath)) {
      return { cmd: packagedPath, prefixArgs: [] };
    }
  } catch {}
  // 1.5 Local workspace / app build directory
  try {
    const localBuildPath = path.resolve(app.getAppPath(), 'build', 'yt-dlp.exe');
    if (fs.existsSync(localBuildPath)) {
      return { cmd: localBuildPath, prefixArgs: [] };
    }
  } catch {}
  try {
    const devBuildPath = path.resolve(__dirname, '../build/yt-dlp.exe');
    if (fs.existsSync(devBuildPath)) {
      return { cmd: devBuildPath, prefixArgs: [] };
    }
  } catch {}
  // 2. Venv python -m yt_dlp (robust against venv moves; .exe shims carry absolute paths)
  const siblingPython = path.resolve(__dirname, '../../Android/backend-python/.venv/Scripts/python.exe');
  try {
    if (fs.existsSync(siblingPython)) {
      return { cmd: siblingPython, prefixArgs: ['-m', 'yt_dlp'] };
    }
  } catch {}
  // 3. Direct exe in the sibling backend (may be stale after folder moves)
  try {
    const siblingExe = path.resolve(__dirname, '../../Android/backend-python/.venv/Scripts/yt-dlp.exe');
    if (fs.existsSync(siblingExe)) {
      return { cmd: siblingExe, prefixArgs: [] };
    }
  } catch {}
  // 4. System PATH fallback
  return { cmd: 'yt-dlp', prefixArgs: [] };
}

function resolveYtDlp(): YtDlpCommand {
  // Bundled binary first: this is the exact extractor 4.1.4 shipped with.
  // The self-updated userData binary is only a fallback (see
  // resolveStreamUrl) — auto-updates in the field have repeatedly broken
  // extraction for some songs while the bundled build kept working.
  return resolveBundledYtDlp();
}

function resolveUpdatedYtDlp(): YtDlpCommand | null {
  try {
    const userBin = ytDlpUserBinPath();
    if (fs.existsSync(userBin)) {
      return { cmd: userBin, prefixArgs: [] };
    }
  } catch {}
  return null;
}

function getLibraryFilePath(): string {
  const userDataDir = app.getPath('userData');
  return path.join(userDataDir, 'freq_library.json');
}

// Remember window size/position and maximised state between launches.
function windowStatePath() { return path.join(app.getPath('userData'), 'window-state.json'); }
function loadWindowState(): { width: number; height: number; x?: number; y?: number; maximized: boolean } {
  try {
    const st = JSON.parse(fs.readFileSync(windowStatePath(), 'utf-8'));
    if (st && Number.isFinite(st.width) && Number.isFinite(st.height)) {
      const visible = Number.isFinite(st.x) && Number.isFinite(st.y) &&
        screen.getAllDisplays().some(d => {
          const b = d.workArea;
          return st.x! + 80 > b.x && st.x! < b.x + b.width - 80 && st.y! + 40 > b.y && st.y! < b.y + b.height - 40;
        });
      return { width: Math.max(700, st.width), height: Math.max(460, st.height), x: visible ? st.x : undefined, y: visible ? st.y : undefined, maximized: !!st.maximized };
    }
  } catch {}
  return { width: 1536, height: 864, maximized: true };
}
function saveWindowState() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  try {
    const b = mainWindow.getNormalBounds();
    fs.writeFileSync(windowStatePath(), JSON.stringify({ ...b, maximized: mainWindow.isMaximized() }));
  } catch {}
}

function createWindow() {
  log('createWindow called');
  const winState = loadWindowState();
  mainWindow = new BrowserWindow({
    width: winState.width,
    height: winState.height,
    x: winState.x,
    y: winState.y,
    minWidth: 700,
    minHeight: 460,
    icon: loadDesktopIcon('app-icon.png'),
    frame: false, // Frameless for custom liquid-glass titlebar
    backgroundColor: '#090A0F',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false, // Keep running at full speed even when unfocused or behind another window
      // Keep the renderer sandboxed: same-origin/CORS enforcement stays on.
      // Remote thumbnails and audio do not need it disabled.
      webSecurity: true,
    },
    show: false,
  });

  const revealMainWindow = () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    if (winState.maximized && !mainWindow.isMaximized()) mainWindow.maximize();
    applyPin();
    if (!mainWindow.isVisible()) mainWindow.show();
    mainWindow.focus();
  };

  const showSafetyTimer = setTimeout(() => {
    log('mainWindow safety reveal triggered');
    revealMainWindow();
  }, 1500);

  // Lock aspect ratio to 16:9
  // mainWindow.setAspectRatio(16 / 9); // Unlocked for responsive snapping

  mainWindow.on('close', saveWindowState);
  mainWindow.webContents.on('did-fail-load', (e, code, desc, url) => {
    log('did-fail-load:', code, desc, url);
  });
  mainWindow.webContents.on('render-process-gone', (e, details) => {
    log('render-process-gone:', details);
  });
  mainWindow.webContents.on('console-message', (event) => {
    log(`[Renderer] ${event.message} (${event.sourceId}:${event.lineNumber})`);
  });
  mainWindow.webContents.on('did-finish-load', () => {
    updateThumbar();
    flushLaunchActions();
  });

  mainWindow.on('close', (event) => {
    log('mainWindow close event');
    // Closing to the tray keeps playback alive. A real quit (tray menu /
    // installer / OS shutdown) sets isQuitting first.
    if (!isQuitting && desktopPrefs.closeToTray) {
      event.preventDefault();
      mainWindow?.hide();
      if (!trayHintShown && tray) {
        trayHintShown = true;
        try {
          tray.displayBalloon({
            icon: loadDesktopIcon('tray.png'),
            title: 'FreQ is still playing',
            content: 'Playback continues in the tray. Click the tray icon to reopen, or quit from its menu.',
          });
        } catch {}
      }
      return;
    }
  });
  let repaintTimers: ReturnType<typeof setTimeout>[] = [];
  let dwmOpacityTimer: ReturnType<typeof setTimeout> | null = null;

  const clearRepaintTimers = () => {
    for (const timer of repaintTimers) clearTimeout(timer);
    repaintTimers = [];
  };

  const triggerSurfaceRepaint = (withDwmRefresh = false) => {
    if (!mainWindow || mainWindow.isDestroyed() || mainWindow.isMinimized() || !mainWindow.isVisible()) return;
    try {
      mainWindow.webContents.invalidate();
    } catch {}
    try {
      mainWindow.webContents.send('desktop-force-repaint');
    } catch {}
    if (withDwmRefresh && process.platform === 'win32') {
      try {
        mainWindow.setOpacity(0.996);
        if (dwmOpacityTimer) clearTimeout(dwmOpacityTimer);
        dwmOpacityTimer = setTimeout(() => {
          dwmOpacityTimer = null;
          if (mainWindow && !mainWindow.isDestroyed()) {
            try { mainWindow.setOpacity(1); } catch {}
          }
        }, 36);
      } catch {}
    }
  };

  const scheduleSurfaceRecovery = (withDwmRefresh = false) => {
    clearRepaintTimers();
    if (!mainWindow || mainWindow.isDestroyed() || mainWindow.isMinimized() || !mainWindow.isVisible()) return;
    const needsDwm = withDwmRefresh || gpuRecoveryNeeded;
    if (needsDwm) gpuRecoveryNeeded = false;
    triggerSurfaceRepaint(needsDwm);
    // Re-nudge after fullscreen DXGI/DWM transitions settle (~140ms & ~420ms after WM_SETFOCUS).
    for (const delay of [140, 420]) {
      repaintTimers.push(
        setTimeout(() => {
          triggerSurfaceRepaint(false);
        }, delay),
      );
    }
  };
  requestSurfaceRecovery = scheduleSurfaceRecovery;

  mainWindow.on('closed', () => {
    log('mainWindow closed event');
    clearRepaintTimers();
    if (dwmOpacityTimer) {
      clearTimeout(dwmOpacityTimer);
      dwmOpacityTimer = null;
    }
    syncWindowPowerMode = null;
    requestSurfaceRecovery = null;
    mainWindow = null;
  });

  mainWindow.once('ready-to-show', () => {
    log('mainWindow ready-to-show');
    clearTimeout(showSafetyTimer);
    // Open close to fullscreen (frameless custom chrome handles the rest)
    revealMainWindow();
  });

  mainWindow.once('closed', () => {
    clearTimeout(showSafetyTimer);
  });

  // Handle window maximize state changes
  mainWindow.on('maximize', () => {
    // Re-evaluate the pin: a maximized window must never sit on top of
    // everything else (see applyPin).
    applyPin();
    mainWindow?.webContents.send('window-maximized-state', true);
  });
  mainWindow.on('unmaximize', () => {
    applyPin();
    mainWindow?.webContents.send('window-maximized-state', false);
  });
  mainWindow.on('enter-full-screen', applyPin);
  mainWindow.on('leave-full-screen', applyPin);

  let windowBlurred = !mainWindow.isFocused();

  const applyWindowPowerMode = (hiddenOrMin?: boolean) => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    const hidden = hiddenOrMin !== undefined ? hiddenOrMin : (mainWindow.isMinimized() || !mainWindow.isVisible());
    const lowPower = hidden || (hyperModeActive && windowBlurred);
    // Only throttle Chromium timers/visibility when genuinely minimized or hidden.
    // Leaving backgroundThrottling active while visible behind a fullscreen game (or
    // focused in Hyper Mode) lets Windows/Chromium evict the compositor surface and
    // stall repaints on Alt+Tab, producing a black window with clickable DOM buttons.
    try {
      mainWindow.webContents.setBackgroundThrottling(hidden);
    } catch {}
    try {
      mainWindow.webContents.send('desktop-power-mode', lowPower);
    } catch {}
  };
  syncWindowPowerMode = () => applyWindowPowerMode();

  // Self-heal: if anything outside the app (a shell utility, a stray
  // setAlwaysOnTop, a restored session) left the maximized window topmost,
  // drop that flag the next time it takes focus or loses focus (blur).
  // Alt+Tab would otherwise keep landing behind a window that covers the whole screen.
  mainWindow.on('focus', () => {
    windowBlurred = false;
    if (mainWindow?.isMaximized() || mainWindow?.isFullScreen()) applyPin();
    applyWindowPowerMode();
    scheduleSurfaceRecovery(gpuRecoveryNeeded);
  });
  mainWindow.on('blur', () => {
    windowBlurred = true;
    clearRepaintTimers();
    if (mainWindow?.isMaximized() || mainWindow?.isFullScreen()) applyPin();
    applyWindowPowerMode();
  });

  // Track window bounds on minimize/restore for frameless custom chrome
  mainWindow.on('minimize', () => {
    clearRepaintTimers();
    applyWindowPowerMode(true);
    const bounds = mainWindow?.getBounds();
    if (bounds) mainWindow?.webContents.send('window-minimized', { bounds });
    // Minimize-to-tray: let the minimize animation finish, then hide the
    // window entirely so it leaves the taskbar but keeps playing.
    if (desktopPrefs.minimizeToTray && !isQuitting) {
      setTimeout(() => {
        if (mainWindow && !mainWindow.isDestroyed() && mainWindow.isMinimized()) {
          mainWindow.hide();
        }
      }, 80);
    }
  });
  mainWindow.on('hide', () => {
    clearRepaintTimers();
    applyWindowPowerMode(true);
  });
  mainWindow.on('restore', () => {
    applyWindowPowerMode(false);
    applyPin();
    mainWindow?.webContents.send('window-restored');
    scheduleSurfaceRecovery(gpuRecoveryNeeded);
  });
  mainWindow.on('show', () => {
    if (mainWindow && !mainWindow.isMinimized()) {
      applyWindowPowerMode(false);
      scheduleSurfaceRecovery(gpuRecoveryNeeded);
    }
  });

  // External links open in the default OS browser; never spawn an in-app window.
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    openExternalSafe(url);
    return { action: 'deny' };
  });

  // The app is a single-page shell. Any attempt to navigate the top frame away
  // from the app itself is treated as an external link.
  mainWindow.webContents.on('will-navigate', (event, url) => {
    const devUrl = process.env.VITE_DEV_SERVER_URL;
    const appIndex = pathToFileURL(path.join(__dirname, '../dist/index.html')).href;
    const internal = url.split('#')[0].split('?')[0] === appIndex || (!!devUrl && url.startsWith(devUrl));
    if (internal) return;
    event.preventDefault();
    openExternalSafe(url);
  });

  if (process.env.VITE_DEV_SERVER_URL) {
    log('Loading dev URL:', process.env.VITE_DEV_SERVER_URL);
    mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL);
  } else {
    const indexPath = path.join(__dirname, '../dist/index.html');
    log('Loading file path:', indexPath, 'exists:', fs.existsSync(indexPath));
    mainWindow.loadFile(indexPath).catch(err => log('Failed loadFile:', err));
  }
}

log('Starting Electron main script...');
// --- AUTO UPDATER (GitHub Releases) ---
// electron-builder publishes latest.yml + the NSIS installer to
// https://github.com/soumalyajoardar/FreQ/releases.
const UPDATER_OWNER = 'soumalyajoardar';
const UPDATER_REPO = 'FreQ';

autoUpdater.autoDownload = false; // We want user to confirm
autoUpdater.autoInstallOnAppQuit = true;

// Logger for updater events
autoUpdater.logger = {
  info: (msg: any) => log('[autoUpdater info]', msg),
  warn: (msg: any) => log('[autoUpdater warn]', msg),
  error: (msg: any) => log('[autoUpdater error]', msg),
  debug: (msg: any) => log('[autoUpdater debug]', msg),
};

// Bypass code signature check on unsigned community Windows builds
try {
  (autoUpdater as any).verifyUpdateCodeSignature = () => null;
} catch {}

function isNewerVersion(latest: string, current: string): boolean {
  const parse = (v: string) => v.replace(/^v/i, '').split('.').map(n => parseInt(n, 10) || 0);
  const l = parse(latest);
  const c = parse(current);
  for (let i = 0; i < Math.max(l.length, c.length); i++) {
    const lPart = l[i] ?? 0;
    const cPart = c[i] ?? 0;
    if (lPart > cPart) return true;
    if (lPart < cPart) return false;
  }
  return false;
}

let cachedLatestRelease: any = null;

// True while electron-updater is writing into its installer cache, so the
// cleanup below never deletes a download that is still in progress.
let updateDownloadInFlight = false;

async function checkGitHubReleasesDirectly(): Promise<boolean> {
  try {
    const res = await fetch(`https://api.github.com/repos/${UPDATER_OWNER}/${UPDATER_REPO}/releases/latest`, {
      headers: {
        'User-Agent': 'FreQ-Desktop',
        'Accept': 'application/vnd.github.v3+json',
      },
    });
    if (!res.ok) {
      log('Direct release fetch status:', res.status);
      return false;
    }
    const release = await res.json();
    const tag = (release.tag_name || '').replace(/^v/i, '');
    const currentVer = app.getVersion();
    cachedLatestRelease = release;

    if (tag && isNewerVersion(tag, currentVer)) {
      log(`Direct check: update available (latest ${tag} > current ${currentVer})`);
      sendUpdaterEvent({
        type: 'update-available',
        info: {
          version: tag,
          releaseName: release.name || `FreQ v${tag}`,
          releaseNotes: release.body || '',
          releaseDate: release.published_at,
          downloadUrl: release.html_url,
          assets: release.assets,
        },
      });
      showUpdateNotification(tag);
      return true;
    } else {
      log(`Direct check: app is up to date (${currentVer})`);
      sendUpdaterEvent({
        type: 'update-not-available',
        info: { version: currentVer },
      });
      return true;
    }
  } catch (err: any) {
    log('Direct GitHub release check failed:', err.message || err);
    return false;
  }
}

function sendUpdaterEvent(payload: any) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('updater-event', payload);
  }
}

// Native Windows toast when a new release is found. Once per version, with a
// 24h cooldown, so a pending update is announced without nagging on every
// launch. Clicking the toast focuses FreQ and opens the update card.
const UPDATE_NOTIFY_COOLDOWN_MS = 24 * 60 * 60 * 1000;

function showUpdateNotification(version: string) {
  if (!version) return;

  let alreadyNotified = false;
  try {
    const file = path.join(app.getPath('userData'), 'freq_update_notified.json');
    let last: { version?: string; at?: number } = {};
    try {
      last = JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch {}
    if (last.version === version && Date.now() - (last.at || 0) < UPDATE_NOTIFY_COOLDOWN_MS) {
      alreadyNotified = true;
    } else {
      fs.writeFileSync(file, JSON.stringify({ version, at: Date.now() }));
    }
  } catch {}

  if (alreadyNotified || !Notification.isSupported()) return;

  try {
    const iconPath = path.join(app.getAppPath(), 'build', 'icon.png');
    const notification = new Notification({
      title: 'FreQ update available',
      body: `Version ${version} is ready to download. Open FreQ Settings to update.`,
      icon: fs.existsSync(iconPath) ? iconPath : undefined,
    });
    notification.on('click', () => {
      if (!mainWindow || mainWindow.isDestroyed()) return;
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
      mainWindow.webContents.send('navigate-to-view', 'settings');
    });
    notification.show();
    log('Update notification shown for', version);
  } catch (err: any) {
    log('Update notification failed:', err?.message || err);
  }
}

function reportUpdaterError(err: unknown) {
  const message = err instanceof Error ? err.message : String(err);
  log('Updater error:', message);
  sendUpdaterEvent({ type: 'error', error: message });
}

// Packaged builds read the feed. Dev/unpackaged runs skip it so a local
// Electron session can never overwrite itself with a released build.
if (app.isPackaged) {
  autoUpdater.setFeedURL({
    provider: 'github',
    owner: UPDATER_OWNER,
    repo: UPDATER_REPO,
  });
}

ipcMain.handle('check-for-updates', async () => {
  log('check-for-updates triggered');
  sendUpdaterEvent({ type: 'checking-for-update' });

  // 1. Try electron-updater in packaged mode
  if (app.isPackaged) {
    try {
      const res = await autoUpdater.checkForUpdates();
      if (res && res.updateInfo) {
        log('autoUpdater check succeeded:', res.updateInfo.version);
        return;
      }
    } catch (err: any) {
      log('autoUpdater check failed, trying direct GitHub fallback:', err?.message || err);
    }
  }

  // 2. Direct GitHub Release API check (fallback & unpackaged testing)
  const handled = await checkGitHubReleasesDirectly();
  if (!handled) {
    reportUpdaterError('Could not check for updates. Please check your internet connection and try again.');
  }
});

ipcMain.handle('download-update', async () => {
  log('download-update triggered');
  try {
    if (app.isPackaged) {
      updateDownloadInFlight = true;
      await autoUpdater.downloadUpdate();
      updateDownloadInFlight = false;
      return;
    }
  } catch (err) {
    updateDownloadInFlight = false;
    log('autoUpdater.downloadUpdate failed, opening release in browser:', err);
  }

  // Fallback: open the GitHub release download in browser
  const releaseUrl = cachedLatestRelease?.html_url || ('https://github.com/' + UPDATER_OWNER + '/' + UPDATER_REPO + '/releases/latest');
  openExternalSafe(releaseUrl);
  sendUpdaterEvent({ type: 'update-downloaded', info: { version: cachedLatestRelease?.tag_name || 'latest' } });
});

ipcMain.handle('install-update', () => {
  log('install-update triggered');
  try {
    autoUpdater.quitAndInstall();
  } catch (err) {
    reportUpdaterError(err);
  }
});

// --- Update installer hygiene ------------------------------------------------
// electron-updater keeps the downloaded NSIS installer around so a failed
// install can be retried. Once the new version is actually running that copy is
// dead weight — roughly 110 MB per update left behind in
// %LOCALAPPDATA%\<app>-updater\pending. Clear it on startup and on demand.
const INSTALLER_CACHE_EXT = /\.(exe|blockmap|7z|zip)$/i;

function updaterCacheRoots(): string[] {
  const roots = new Set<string>();
  const bases = [process.env.LOCALAPPDATA, process.env.APPDATA, path.dirname(app.getPath('userData'))];
  const names = new Set<string>([app.getName(), 'freq-desktop', 'FreQ']);
  for (const base of bases) {
    if (!base) continue;
    for (const name of names) roots.add(path.join(base, `${name}-updater`));
  }
  return [...roots];
}

function walkFiles(dir: string, depth = 0): string[] {
  if (depth > 4) return [];
  let entries: fs.Dirent[] = [];
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return [];
  }
  const found: string[] = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) found.push(...walkFiles(full, depth + 1));
    else if (entry.isFile()) found.push(full);
  }
  return found;
}

function measureUpdaterCache(): { files: number; bytes: number } {
  let files = 0;
  let bytes = 0;
  for (const root of updaterCacheRoots()) {
    for (const file of walkFiles(root)) {
      if (!INSTALLER_CACHE_EXT.test(file)) continue;
      try {
        const stat = fs.statSync(file);
        files += 1;
        bytes += stat.size;
      } catch {}
    }
  }
  return { files, bytes };
}

function clearUpdaterCache(): { files: number; bytes: number } {
  let files = 0;
  let bytes = 0;
  const runningExe = path.resolve(process.execPath).toLowerCase();
  for (const root of updaterCacheRoots()) {
    for (const file of walkFiles(root)) {
      if (!INSTALLER_CACHE_EXT.test(file)) continue;
      // Never touch the executable that is currently running.
      if (path.resolve(file).toLowerCase() === runningExe) continue;
      try {
        const stat = fs.statSync(file);
        fs.unlinkSync(file);
        files += 1;
        bytes += stat.size;
      } catch {}
    }
  }
  return { files, bytes };
}

ipcMain.handle('update-cache-info', () => measureUpdaterCache());

ipcMain.handle('update-cache-clear', () => {
  if (updateDownloadInFlight) return { files: 0, bytes: 0, skipped: true };
  const freed = clearUpdaterCache();
  if (freed.files > 0) {
    log(`Cleared ${freed.files} update installer file(s), ${(freed.bytes / 1048576).toFixed(1)} MB freed`);
  }
  return { ...freed, skipped: false };
});

autoUpdater.on('checking-for-update', () => {
  sendUpdaterEvent({ type: 'checking-for-update' });
});
autoUpdater.on('update-available', (info) => {
  sendUpdaterEvent({ type: 'update-available', info });
  showUpdateNotification(info?.version);
});
autoUpdater.on('update-not-available', (info) => {
  sendUpdaterEvent({ type: 'update-not-available', info });
});
autoUpdater.on('error', (err) => {
  updateDownloadInFlight = false;
  reportUpdaterError(err);
});
autoUpdater.on('download-progress', (progressObj) => {
  sendUpdaterEvent({ type: 'download-progress', progress: progressObj.percent });
});
autoUpdater.on('update-downloaded', (info) => {
  updateDownloadInFlight = false;
  sendUpdaterEvent({ type: 'update-downloaded', info });
});

app.whenReady().then(() => {
  log('app.whenReady fired');
  // A second launch quits immediately at module load; make sure it never
  // creates a window or claims the tray/hotkeys while shutting down.
  if (!isPrimaryInstance) return;

  desktopPrefs = loadDesktopPrefs();
  log('desktop prefs loaded:', JSON.stringify(desktopPrefs));
  if (process.env.FREQ_DISCORD_RPC_NO_AUTOCONNECT !== '1') {
    discordRpcManager.setEnabled(desktopPrefs.discordRpcEnabled);
  }

  // The renderer only needs microphone-class permission to expose audio-output
  // device names (and speaker selection for setSinkId). Camera/video and every
  // other permission stay denied.
  const ses = session.defaultSession;
  ses.setPermissionRequestHandler((_wc, permission: any, callback: any, details: any) => {
    if (permission === 'media') {
      const types: any = Array.isArray(details?.mediaTypes) ? details.mediaTypes : [];
      const wantsVideo = types.some((t: any) => t === 'video' || t === 'camera');
      callback(!wantsVideo);
      return;
    }
    // Everything except media (handled above) and a short safe list is denied.
    callback(permission === 'speaker-selection' || permission === 'fullscreen' || permission === 'clipboard-sanitized-write');
  });
  ses.setPermissionCheckHandler((_wc, permission: any, _origin: any, details: any) => {
    if (permission === 'media') return details?.mediaType !== 'video';
    return permission === 'speaker-selection' || permission === 'clipboard-sanitized-write';
  });

  createWindow();
  createTray();
  registerGlobalHotkeys();
  // Quiet yt-dlp self-check shortly after launch (daily at most; bundled
  // binary stays in charge until a verified newer one is swapped in).
  setTimeout(() => { void checkYtDlpUpdate(false); }, 12000);
  setTimeout(() => refreshJumpList(), 2000);
  handleLaunchArgs(process.argv);

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });

  // Recover compositor surface if a fullscreen game triggers a GPU process reset
  // or display mode change while FreQ sits in the background.
  app.on('child-process-gone', (_event, details) => {
    if (details.type !== 'GPU') return;
    log('GPU child process gone:', details.reason, details.exitCode);
    gpuRecoveryNeeded = true;
    if (mainWindow && !mainWindow.isDestroyed() && !mainWindow.isMinimized() && mainWindow.isVisible()) {
      requestSurfaceRecovery?.(true);
    }
  });

  const handleOsDisplayResume = () => {
    gpuRecoveryNeeded = true;
    if (mainWindow && !mainWindow.isDestroyed() && !mainWindow.isMinimized() && mainWindow.isVisible()) {
      requestSurfaceRecovery?.(true);
    }
  };
  powerMonitor.on('resume', handleOsDisplayResume);
  powerMonitor.on('unlock-screen', handleOsDisplayResume);

  nativeTheme.on('updated', () => {
    const resolved = nativeTheme.shouldUseDarkColors ? 'dark' : 'light';
    if (mainWindow && !mainWindow.isDestroyed()) {
      try {
        mainWindow.setBackgroundColor(resolved === 'light' ? '#f4f5f8' : '#090A0F');
        mainWindow.webContents.send('system-theme-changed', resolved);
      } catch {}
    }
  });

  // We are running, so any leftover installer in the updater cache has already
  // been applied (or abandoned). Sweep it a few seconds after launch so a
  // pending install hand-off can release its file handles first.
  setTimeout(() => {
    if (updateDownloadInFlight) return;
    const freed = clearUpdaterCache();
    if (freed.files > 0) {
      log(
        `Cleared ${freed.files} applied update installer file(s) — ` +
          `${(freed.bytes / 1048576).toFixed(1)} MB freed`
      );
    }
  }, 8000);
});

app.on('window-all-closed', () => {
  log('app window-all-closed fired');
  // With close-to-tray on, the window is normally hidden rather than closed.
  // If it really did close, keep the tray alive only when the user asked for it.
  if (isQuitting) return;
  if (tray && desktopPrefs.closeToTray) return;
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

let quitFlushed = false;
app.on('before-quit', event => {
  isQuitting = true;
  if (!quitFlushed) {
    quitFlushed = true;
    event.preventDefault();
    const bail = setTimeout(() => app.quit(), 3000);
    libraryWriteChain.finally(() => {
      clearTimeout(bail);
      app.quit();
    });
  }
});

app.on('will-quit', () => {
  log('app will-quit fired');
  killActiveVoiceProc();
  stopLanBeacon();
  try {
    globalShortcut.unregisterAll();
  } catch {}
  try {
    tray?.destroy();
  } catch {}
  tray = null;
  discordRpcManager.destroy();
  flushLogSync();
});
app.on('quit', () => {
  log('app quit fired');
  flushLogSync();
});

// Window control IPC handlers
// FreQ virtual output: route this process session to a chosen render device
// (e.g. VB-CABLE) via the user-scoped per-app volume key, so the music plays
// into the cable and voice apps can record it as a microphone.
const VBCABLE_PACK_URL = 'https://download.vb-audio.com/Download_CABLE/VBCABLE_Driver_Pack46.zip';
const VBCABLE_PACK_SHA256 = 'bc44e8974191a5a2427d6c979e2dab08dbb09925f3f435dfa2f0ba3e45b6eb90';

function vbCableStatusDir(): string {
  const dir = path.join(app.getPath('userData'), 'vbcable');
  try { fs.mkdirSync(dir, { recursive: true }); } catch {}
  return dir;
}

async function sha256File(file: string): Promise<string> {
  const cryptoMod = await import('crypto');
  const hash = cryptoMod.createHash('sha256');
  await new Promise<void>((resolve, reject) => {
    const stream = fs.createReadStream(file);
    stream.on('data', (chunk: Buffer) => hash.update(chunk));
    stream.on('end', resolve);
    stream.on('error', reject);
  });
  return hash.digest('hex');
}

ipcMain.handle('install-vbcable', async (event) => {
  const dir = vbCableStatusDir();
  const zipPath = path.join(dir, 'VBCABLE_Driver_Pack46.zip');
  const extractDir = path.join(dir, 'pack46');
  const progress = (phase: string, pct?: number) => {
    try { event.sender.send('vbcable-progress', { phase, pct }); } catch {}
  };
  try {
    progress('download', 0);
    const res = await fetch(VBCABLE_PACK_URL, { redirect: 'follow' });
    if (!res.ok) throw new Error(`Download failed (HTTP ${res.status})`);
    const total = Number(res.headers.get('content-length') || 0);
    const chunks: Buffer[] = [];
    let received = 0;
    const reader = (res.body as any)?.getReader?.();
    if (!reader) throw new Error('Download stream unavailable');
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(Buffer.from(value));
      received += value.length;
      if (total > 0) progress('download', Math.min(100, Math.round((received / total) * 100)));
    }
    fs.writeFileSync(zipPath, Buffer.concat(chunks));
    progress('verify', 100);
    const digest = await sha256File(zipPath);
    if (digest.toLowerCase() !== VBCABLE_PACK_SHA256) throw new Error('Downloaded package checksum mismatch');
    progress('extract', 0);
    try { fs.rmSync(extractDir, { recursive: true, force: true }); } catch {}
    fs.mkdirSync(extractDir, { recursive: true });
    await execFileAsync('powershell', [
      '-NoProfile', '-NonInteractive', '-Command',
      `Expand-Archive -LiteralPath '${zipPath.replace(/'/g, "''")}' -DestinationPath '${extractDir.replace(/'/g, "''")}' -Force`,
    ], { timeout: 60000, windowsHide: true });
    const setup = path.join(extractDir, 'VBCABLE_Setup_x64.exe');
    if (!fs.existsSync(setup)) throw new Error('Installer not found in package');
    progress('install', 0);
    // Elevated child: driver installs require admin. A UAC prompt appears;
    // the user must accept it. The VB installer is interactive, so we only
    // launch it elevated and let the user finish the wizard.
    await new Promise<void>((resolve, reject) => {
      const child = spawn('powershell', [
        '-NoProfile', '-NonInteractive', '-Command',
        `Start-Process -FilePath '${setup.replace(/'/g, "''")}' -Verb RunAs`,
      ], { windowsHide: true });
      child.on('error', reject);
      child.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`Elevated launch failed (${code})`))));
    });
    progress('done', 100);
    return { ok: true };
  } catch (e: any) {
    return { ok: false, error: String(e?.message || e).slice(0, 240) };
  }
});

ipcMain.handle('route-app-to-device', async (_event, deviceName: string) => {
  if (!deviceName || typeof deviceName !== 'string' || deviceName.length > 200) return { ok: false, error: 'No device name' };
  const exe = path.basename(process.execPath);
  const safeName = deviceName.replace(/'/g, "''");
  const safeExe = exe.replace(/'/g, "''");
  const script = [
    "$ErrorActionPreference = 'Stop'",
    "Add-Type -TypeDefinition @' using System; using System.Runtime.InteropServices; public static class FreqPolicy { [ComImport, Guid(\"870A797D-9E7C-4B29-BC9B-3B2F9D8F0E24\")] [InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] public interface IPolicyConfig { int GetAllStereoMixProperties(IntPtr p1, IntPtr p2); int GetAllCaptureEndpoints(IntPtr p1, IntPtr p2); int GetAllRenderEndpoints(IntPtr p1, IntPtr p2); int GetDefaultEndpoint(IntPtr p1, IntPtr p2, out IntPtr p3); int GetDeviceEndpointCount(IntPtr p1, out uint p2, out IntPtr p3); int SetDefaultEndpoint([MarshalAs(UnmanagedType.LPWStr)] string id, IntPtr roles); int SetEndpointVisibility([MarshalAs(UnmanagedType.LPWStr)] string id, int vis); int SetRenderEndpointForSession(Guid sid, [MarshalAs(UnmanagedType.LPWStr)] string id); int SetSystemEffectForSession(Guid sid, [MarshalAs(UnmanagedType.LPWStr)] string id); } }'@",
    "$dev = Get-PnpDevice -Class AudioEndpoint -ErrorAction SilentlyContinue | Where-Object { $_.FriendlyName -eq '" + "${safeName}" + "' } | Select-Object -First 1",
    "if (-not $dev) { Write-Output 'NOTFOUND'; exit 0 }",
    "$proc = Get-Process -Name ([IO.Path]::GetFileNameWithoutExtension('" + "${safeExe}" + "')) -ErrorAction SilentlyContinue | Select-Object -First 1",
    "if (-not $proc) { Write-Output 'NOPROC'; exit 0 }",
    "$type = [FreqPolicy+IPolicyConfig]",
    "$obj = [Activator]::CreateInstance([Type]::GetTypeFromCLSID([Guid]'870A797D-9E7C-4B29-BC9B-3B2F9D8F0E24'))",
    "$cfg = $obj -as $type",
    "$sid = [Guid]::new($proc.SessionId, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0)",
    "$hr = $cfg.SetRenderEndpointForSession($sid, $dev.InstanceId)",
    "if ($hr -eq 0) { Write-Output 'OK' } else { Write-Output ('HR:' + $hr) }",
  ].join('; ');
  try {
    const { stdout } = await execFileAsync('powershell', ['-NoProfile', '-NonInteractive', '-Command', script], { timeout: 20000, windowsHide: true });
    const out = String(stdout || '').trim();
    if (out.includes('OK')) return { ok: true };
    return { ok: false, error: out || 'Routing failed' };
  } catch (e: any) {
    return { ok: false, error: String(e?.message || e).slice(0, 200) };
  }
});
ipcMain.handle('window-minimize', () => {
  mainWindow?.minimize();
});

ipcMain.handle('set-color-mode', (_event, mode: string) => {
  const source = mode === 'light' ? 'light' : mode === 'dark' ? 'dark' : 'system';
  nativeTheme.themeSource = source;
  if (mainWindow && !mainWindow.isDestroyed()) {
    try {
      mainWindow.setBackgroundColor(nativeTheme.shouldUseDarkColors ? '#090A0F' : '#f4f5f8');
    } catch {}
  }
  return nativeTheme.shouldUseDarkColors ? 'dark' : 'light';
});

ipcMain.handle('window-maximize', () => {
  if (!mainWindow || mainWindow.isDestroyed()) return false;
  if (mainWindow.isMaximized()) {
    mainWindow.unmaximize();
    applyPin();
    return false;
  } else {
    mainWindow.maximize();
    applyPin();
    return true;
  }
});

ipcMain.handle('window-close', () => {
  mainWindow?.close();
});

ipcMain.handle('window-is-maximized', () => {
  return mainWindow?.isMaximized() || false;
});

ipcMain.handle('open-dev-tools', (event) => {
  // Only our own renderer may pop the inspector.
  if (!mainWindow || mainWindow.isDestroyed()) return false;
  if (event.sender !== mainWindow.webContents) return false;
  mainWindow.webContents.toggleDevTools();
  return true;
});

// --- Local Wi-Fi party sync bridge ---
// Listen Together normally relays through a public MQTT broker. When this PC
// hosts the party, the renderer starts this tiny WebSocket relay on the LAN so
// phones on the same Wi-Fi get sub-10 ms sync ticks instead of internet RTT.
const LAN_DISCOVERY_PORT = 38769;
const LAN_DISCOVER_PROBE = 'FREQ_DISCOVER_V1';
let lanPartyServer: any = null;
let lanPartyPort = 0;
let lanBeaconSocket: dgram.Socket | null = null;
let lanBeaconTimer: ReturnType<typeof setInterval> | null = null;
let lanHostMeta: { code: string; hostName: string; lanOnly: boolean } = {
  code: '',
  hostName: 'FreQ Host',
  lanOnly: false,
};

function lanBroadcastTargets(): string[] {
  const targets = new Set<string>();
  try {
    const nets = os.networkInterfaces();
    for (const addrs of Object.values(nets)) {
      for (const info of addrs || []) {
        const fam = (info as any).family;
        if (fam !== 'IPv4' && fam !== 4) continue;
        if ((info as any).internal) continue;
        const ip = String((info as any).address || '');
        const mask = String((info as any).netmask || '');
        if (!ip || ip.startsWith('169.254.')) continue;
        const ipParts = ip.split('.').map(Number);
        const maskParts = mask.split('.').map(Number);
        if (ipParts.length === 4 && maskParts.length === 4 && ipParts.every(Number.isFinite) && maskParts.every(Number.isFinite)) {
          const bcast = ipParts.map((p, i) => (p | (~maskParts[i] & 255))).join('.');
          targets.add(bcast);
        }
      }
    }
  } catch {}
  targets.add('255.255.255.255');
  return Array.from(targets);
}

function buildLanBeaconPayload(): Buffer {
  const addrs = lanPartyAddresses();
  return Buffer.from(
    JSON.stringify({
      type: 'FREQ_HOST',
      code: lanHostMeta.code || '',
      hostName: lanHostMeta.hostName || 'FreQ Host',
      ip: addrs[0] || '',
      port: lanPartyPort,
      lanOnly: !!lanHostMeta.lanOnly,
    }),
    'utf8',
  );
}

function stopLanBeacon() {
  if (lanBeaconTimer) {
    clearInterval(lanBeaconTimer);
    lanBeaconTimer = null;
  }
  const sock = lanBeaconSocket;
  lanBeaconSocket = null;
  if (sock) {
    try { sock.close(); } catch {}
  }
}

function startLanBeacon() {
  stopLanBeacon();
  if (!lanPartyPort) return;
  let sock: dgram.Socket;
  try {
    sock = dgram.createSocket({ type: 'udp4', reuseAddr: true });
  } catch {
    return;
  }
  lanBeaconSocket = sock;

  const sendBeacon = () => {
    if (!lanPartyServer || !lanPartyPort || lanBeaconSocket !== sock) return;
    const data = buildLanBeaconPayload();
    for (const target of lanBroadcastTargets()) {
      try {
        sock.send(data, 0, data.length, LAN_DISCOVERY_PORT, target);
      } catch {}
    }
  };

  sock.on('message', (msg, rinfo) => {
    if (!lanPartyServer || !lanPartyPort) return;
    const text = msg.toString('utf8').trim();
    if (text.startsWith(LAN_DISCOVER_PROBE)) {
      const reply = buildLanBeaconPayload();
      try {
        sock.send(reply, 0, reply.length, rinfo.port, rinfo.address);
      } catch {}
    }
  });
  sock.on('error', () => {});

  const begin = () => {
    try { sock.setBroadcast(true); } catch {}
    sendBeacon();
    lanBeaconTimer = setInterval(sendBeacon, 1500);
  };

  try {
    sock.bind(LAN_DISCOVERY_PORT, () => begin());
  } catch {
    try {
      sock.bind(0, () => begin());
    } catch {
      stopLanBeacon();
    }
  }
}

function lanPartyAddresses(): string[] {
  const found: Array<{ ip: string; score: number }> = [];
  try {
    const nets = os.networkInterfaces();
    for (const [name, addrs] of Object.entries(nets)) {
      for (const info of addrs || []) {
        const fam = (info as any).family;
        if (fam !== 'IPv4' && fam !== 4) continue;
        if ((info as any).internal) continue;
        const ip = String((info as any).address || '');
        if (!ip || ip.startsWith('169.254.')) continue;
        let score = 50;
        if (ip.startsWith('192.168.')) score = 0;
        else if (ip.startsWith('10.')) score = 10;
        else if (/^172\.(1[6-9]|2\d|3[01])\./.test(ip)) score = 20;
        if (/vethernet|wsl|hyper-v|virtualbox|vmware|docker|tailscale|zerotier|loopback/i.test(name || '')) score += 40;
        // On a dual-homed PC, guests almost always arrive over Wi-Fi/hotspot.
        if (/wi-fi|wifi|wlan|wireless/i.test(name || '')) score -= 15;
        found.push({ ip, score });
      }
    }
  } catch {}
  const scores = new Map<string, number>();
  for (const f of found) {
    if (!scores.has(f.ip) || f.score < scores.get(f.ip)!) scores.set(f.ip, f.score);
  }
  return Array.from(scores.entries())
    .sort((a, b) => a[1] - b[1])
    .slice(0, 8)
    .map(([ip]) => ip);
}

function lanNotifyClients() {
  try {
    const count = lanPartyServer
      ? Array.from(lanPartyServer.clients as Set<any>).filter((c: any) => c.readyState === 1).length
      : 0;
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('lan-host-clients', count);
  } catch {}
}

ipcMain.handle('lan-host-start', async (_event, meta?: { code?: string; hostName?: string; lanOnly?: boolean }) => {
  if (meta && typeof meta === 'object') {
    lanHostMeta = {
      code: String(meta.code || '').trim(),
      hostName: String(meta.hostName || 'FreQ Host').trim() || 'FreQ Host',
      lanOnly: !!meta.lanOnly,
    };
  }
  if (lanPartyServer) {
    startLanBeacon();
    return { ok: true, port: lanPartyPort, addresses: lanPartyAddresses() };
  }
  const tryPort = (port: number) =>
    new Promise<{ ok: boolean }>((resolve) => {
      let wss: any;
      try {
        wss = new WebSocketServer({ port, host: '0.0.0.0', perMessageDeflate: false, maxPayload: 256 * 1024 });
      } catch {
        resolve({ ok: false });
        return;
      }
      let done = false;
      wss.once('listening', () => {
        if (done) return;
        done = true;
        lanPartyServer = wss;
        const addr = wss.address?.();
        lanPartyPort = addr && typeof addr === 'object' ? addr.port : port;
        wss.on('connection', (ws: any, req: any) => {
          // Disable Nagle's algorithm so sub-10 ms sync ticks go out immediately.
          try { req?.socket?.setNoDelay?.(true); } catch {}
          try { ws?._socket?.setNoDelay?.(true); } catch {}
          ws.isAlive = true;
          ws.on('pong', () => { ws.isAlive = true; });
          // Reap half-open zombie clients (sleeping phone, closed lid) that
          // would otherwise inflate the client count gating fast ticks.
          const hbTimer = setInterval(() => {
            if (ws.readyState !== 1) return;
            if (!ws.isAlive) {
              try { ws.terminate(); } catch {}
              return;
            }
            ws.isAlive = false;
            try { ws.ping(); } catch {}
          }, 20000);
          ws.on('message', (data: any) => {
            try {
              const text = typeof data === 'string' ? data : data.toString('utf8');
              if (!text || text.length > 256 * 1024) return;
              // Answer clock pings right here with t1/t2 stamped at the socket:
              // no renderer IPC hops polluting the guest's RTT/offset estimate,
              // and the pong goes only to the asker (publish() broadcasts).
              try {
                const obj = JSON.parse(text);
                if (obj?.type === 'TIME_PING' && typeof obj.pingId === 'string') {
                  const t1 = Date.now();
                  const t2 = Date.now();
                  ws.send(JSON.stringify({
                    type: 'TIME_PONG',
                    pingId: obj.pingId,
                    t0: obj.t0,
                    t1,
                    t2,
                    timestamp: t2,
                    senderId: 'lan-host',
                  }));
                  return;
                }
              } catch {}
              if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('lan-host-message', text);
            } catch {}
          });
          ws.on('close', () => { clearInterval(hbTimer); lanNotifyClients(); });
          ws.on('error', () => {});
          lanNotifyClients();
        });
        wss.on('error', () => {});
        startLanBeacon();
        resolve({ ok: true });
      });
      wss.once('error', () => {
        if (done) return;
        done = true;
        try { wss.close(); } catch {}
        resolve({ ok: false });
      });
    });
  for (const port of [38765, 38766, 38767, 38768, 0]) {
    const res = await tryPort(port);
    if (res.ok) return { ok: true, port: lanPartyPort, addresses: lanPartyAddresses() };
  }
  return { ok: false, addresses: [] };
});

ipcMain.handle('lan-host-update-meta', (_event, meta?: { code?: string; hostName?: string; lanOnly?: boolean }) => {
  if (meta && typeof meta === 'object') {
    if (typeof meta.code === 'string' && meta.code.trim()) lanHostMeta.code = meta.code.trim();
    if (typeof meta.hostName === 'string' && meta.hostName.trim()) lanHostMeta.hostName = meta.hostName.trim();
    if (typeof meta.lanOnly === 'boolean') lanHostMeta.lanOnly = meta.lanOnly;
  }
  return { ok: true };
});

ipcMain.handle('lan-discover', async (_event, timeoutMs = 1400) => {
  const waitMs = Math.max(500, Math.min(4000, Number(timeoutMs) || 1400));
  const myAddrs = new Set(lanPartyAddresses());
  const seen = new Set<string>();
  const rooms: Array<{ code: string; hostName: string; ip: string; port: number; lanOnly: boolean }> = [];

  await new Promise<void>((resolve) => {
    let sock: dgram.Socket;
    try {
      sock = dgram.createSocket({ type: 'udp4', reuseAddr: true });
    } catch {
      resolve();
      return;
    }
    let finished = false;
    let probeTimer: ReturnType<typeof setInterval> | null = null;
    let sweepTimer: ReturnType<typeof setTimeout> | null = null;
    const finish = () => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      if (probeTimer) clearInterval(probeTimer);
      if (sweepTimer) clearTimeout(sweepTimer);
      try { sock.close(); } catch {}
      resolve();
    };
    const timer = setTimeout(finish, waitMs);

    sock.on('message', (msg, rinfo) => {
      try {
        const text = msg.toString('utf8').trim();
        if (!text.startsWith('{')) return;
        const obj = JSON.parse(text);
        if (obj?.type !== 'FREQ_HOST') return;
        const port = Number(obj?.port) || 0;
        if (port <= 0) return;
        // Prefer the packet source: reachable by definition, unlike a payload
        // IP the host picked from a possibly-different interface.
        const ip = (typeof rinfo.address === 'string' && rinfo.address) ? rinfo.address : (typeof obj?.ip === 'string' && obj.ip.trim()) ? obj.ip.trim() : '';
        if (!ip) return;
        if (lanPartyServer && port === lanPartyPort && myAddrs.has(ip)) return;
        const code = String(obj?.code || '').trim();
        const key = `${code}@${ip}:${port}`;
        if (seen.has(key)) return;
        seen.add(key);
        rooms.push({
          code,
          hostName: String(obj?.hostName || 'FreQ Host').trim() || 'FreQ Host',
          ip,
          port,
          lanOnly: !!obj?.lanOnly,
        });
      } catch {}
    });
    sock.on('error', finish);

    const probe = () => {
      try { sock.setBroadcast(true); } catch {}
      const data = Buffer.from(LAN_DISCOVER_PROBE, 'utf8');
      for (const target of lanBroadcastTargets()) {
        try { sock.send(data, 0, data.length, LAN_DISCOVERY_PORT, target); } catch {}
      }
    };

    // Unicast fallback for broadcast-swallowing networks (AP isolation, some
    // hotspots): probe every host address on our local /24 subnets directly.
    const sweepUnicast = () => {
      const data = Buffer.from(LAN_DISCOVER_PROBE, 'utf8');
      const bases = new Set<string>();
      try {
        const nets = os.networkInterfaces();
        for (const addrs of Object.values(nets)) {
          for (const info of addrs || []) {
            const fam = (info as any).family;
            if (fam !== 'IPv4' && fam !== 4) continue;
            if ((info as any).internal) continue;
            const parts = String((info as any).address || '').split('.');
            if (parts.length === 4) bases.add(`${parts[0]}.${parts[1]}.${parts[2]}`);
          }
        }
      } catch {}
      let sent = 0;
      for (const base of bases) {
        for (let h = 1; h <= 254 && sent < 600; h++) {
          try { sock.send(data, 0, data.length, LAN_DISCOVERY_PORT, `${base}.${h}`); sent++; } catch {}
        }
      }
    };

    const startProbing = () => {
      probe();
      // A single broadcast probe is easily lost (power-save/DTIM): repeat it.
      probeTimer = setInterval(probe, 250);
      sweepTimer = setTimeout(() => { if (rooms.length === 0) sweepUnicast(); }, Math.min(1200, Math.floor(waitMs / 2)));
    };

    try {
      sock.bind(LAN_DISCOVERY_PORT, startProbing);
    } catch {
      try {
        sock.bind(0, startProbing);
      } catch {
        finish();
      }
    }
  });
  return rooms;
});

ipcMain.handle('lan-host-send', (_event, json: string) => {
  if (!lanPartyServer || typeof json !== 'string' || json.length > 256 * 1024) return false;
  let sent = 0;
  for (const client of Array.from(lanPartyServer.clients as Set<any>)) {
    if (client.readyState === 1) {
      try {
        client.send(json);
        sent += 1;
      } catch {}
    }
  }
  return sent > 0;
});

ipcMain.handle('lan-host-stop', () => {
  stopLanBeacon();
  const srv = lanPartyServer;
  lanPartyServer = null;
  lanPartyPort = 0;
  if (srv) {
    try {
      for (const c of Array.from(srv.clients as Set<any>)) {
        try { c.terminate(); } catch {}
      }
      srv.close();
    } catch {}
  }
  lanNotifyClients();
  return true;
});

// Keep the window above all others (mini-player pin). The pin is only ever
// honoured for a floating (non-maximized, non-fullscreen) window — a topmost
// maximized window covers the entire desktop and makes Alt+Tab look broken.
ipcMain.handle('set-always-on-top', (_event, on: boolean) => {
  pinWanted = !!on;
  applyPin();
  const pinned = !!mainWindow && !mainWindow.isDestroyed() && mainWindow.isAlwaysOnTop();
  return { success: true, pinned };
});

// --- Desktop integration IPC ---

ipcMain.handle('desktop-get-prefs', () => desktopPrefs);

ipcMain.handle('desktop-set-prefs', (_event, patch: any) => {
  const prevDiscord = desktopPrefs.discordRpcEnabled;
  const merged = {
    ...desktopPrefs,
    ...(patch || {}),
    hotkeys: { ...desktopPrefs.hotkeys, ...(patch?.hotkeys || {}) },
  };
  desktopPrefs = normalizeDesktopPrefs(merged);
  saveDesktopPrefs();
  if (desktopPrefs.discordRpcEnabled !== prevDiscord) {
    discordRpcManager.setEnabled(desktopPrefs.discordRpcEnabled);
  }
  const conflicts = registerGlobalHotkeys();
  refreshTray();
  return { prefs: desktopPrefs, conflicts };
});

ipcMain.handle('desktop-set-mini-mode', (_event, on: boolean) => ({ mini: setMiniMode(!!on) }));

ipcMain.handle('desktop-set-hyper-mode', (_event, on: boolean) => {
  hyperModeActive = !!on;
  syncWindowPowerMode?.();
  return { hyper: hyperModeActive };
});

ipcMain.handle('desktop-show-window', () => {
  showMainWindow();
  return true;
});

ipcMain.handle('desktop-playback-state', (_event, payload: any) => {
  lastPlayback = {
    hasTrack: !!payload?.hasTrack,
    title: typeof payload?.title === 'string' ? payload.title.slice(0, 120) : '',
    artist: typeof payload?.artist === 'string' ? payload.artist.slice(0, 120) : '',
    isPlaying: !!payload?.isPlaying,
  };
  if (tray) tray.setToolTip(
    lastPlayback.hasTrack
      ? `FreQ — ${lastPlayback.title}${lastPlayback.artist ? ` · ${lastPlayback.artist}` : ''}`.slice(0, 120)
      : 'FreQ — ready',
  );
  refreshTray();
  updateThumbar();
});

ipcMain.handle('desktop-show-track-notification', (_event, payload: any) => {
  if (!desktopPrefs.trackNotifications || hyperModeActive) return { shown: false };
  if (!Notification.isSupported()) return { shown: false };
  const title = typeof payload?.title === 'string' && payload.title.trim() ? payload.title.trim() : 'Now playing';
  const artist = typeof payload?.artist === 'string' ? payload.artist.trim() : '';
  try {
    const notification = new Notification({
      title: title.slice(0, 120),
      body: artist ? artist.slice(0, 120) : 'FreQ',
      silent: false,
    });
    notification.on('click', showMainWindow);
    notification.show();
    return { shown: true };
  } catch (err) {
    log('track notification failed:', err);
    return { shown: false };
  }
});

ipcMain.handle('desktop-set-jump-list', (_event, tracks: any) => {
  jumpListRecent = Array.isArray(tracks)
    ? tracks
        .filter((t: any) => t && typeof t.id === 'string' && /^[A-Za-z0-9_-]{11}$/.test(t.id))
        .slice(0, 8)
        .map((t: any) => ({
          id: t.id,
          title: typeof t.title === 'string' ? t.title : '',
          artist: typeof t.artist === 'string' ? t.artist : '',
        }))
    : [];
  refreshJumpList();
  return { ok: true };
});

// Audio stream resolution IPC (parallel Cloud + fast local race, priority-queued local fallbacks)
const MAX_YTDLP_STREAM_CONCURRENCY = 2;
let ytDlpStreamRunning = 0;
const ytDlpStreamQueue: Array<{
  key: string;
  background: boolean;
  start: () => void;
}> = [];

function promoteYtDlpStream(key: string) {
  const idx = ytDlpStreamQueue.findIndex(item => item.key === key && item.background);
  if (idx === -1) return;
  const [entry] = ytDlpStreamQueue.splice(idx, 1);
  entry.background = false;
  const insertAt = ytDlpStreamQueue.findIndex(item => item.background);
  if (insertAt === -1) ytDlpStreamQueue.push(entry);
  else ytDlpStreamQueue.splice(insertAt, 0, entry);
}

/** Caps simultaneous PyInstaller yt-dlp spawns so prefetches never starve active playback. */
async function runWithYtDlpStreamSlot<T>(
  key: string,
  task: () => Promise<T>,
  signal?: AbortSignal,
  background = false,
): Promise<T> {
  if (signal?.aborted) {
    throw new Error('Aborted');
  }
  if (ytDlpStreamRunning < MAX_YTDLP_STREAM_CONCURRENCY) {
    ytDlpStreamRunning += 1;
  } else {
    await new Promise<void>((resolve, reject) => {
      let settled = false;
      const onAbort = () => {
        if (settled) return;
        settled = true;
        const pos = ytDlpStreamQueue.indexOf(entry);
        if (pos !== -1) ytDlpStreamQueue.splice(pos, 1);
        reject(new Error('Aborted'));
      };
      const entry = {
        key,
        background,
        start: () => {
          if (settled) return;
          settled = true;
          signal?.removeEventListener('abort', onAbort);
          resolve();
        },
      };
      signal?.addEventListener('abort', onAbort, { once: true });
      if (background) {
        ytDlpStreamQueue.push(entry);
      } else {
        const insertAt = ytDlpStreamQueue.findIndex(item => item.background);
        if (insertAt === -1) ytDlpStreamQueue.push(entry);
        else ytDlpStreamQueue.splice(insertAt, 0, entry);
      }
    });
  }
  try {
    if (signal?.aborted) throw new Error('Aborted');
    return await task();
  } finally {
    const next = ytDlpStreamQueue.shift();
    if (next) {
      next.start();
    } else {
      ytDlpStreamRunning = Math.max(0, ytDlpStreamRunning - 1);
    }
  }
}

ipcMain.handle('get-stream-url', async (_event, videoId: string, opts?: { skipCloud?: boolean; background?: boolean }) => {
  if (!videoId || typeof videoId !== 'string' || !/^[A-Za-z0-9_-]{11}$/.test(videoId)) {
    throw new Error('Valid videoId is required');
  }
  const forceSkipCloud = !!opts?.skipCloud;
  const background = !!opts?.background;

  // 1. Check in-memory cache (60s safety margin: refresh near-expiry URLs
  // instead of handing the player a link that dies mid-track).
  const cached = streamCache.get(videoId);
  if (
    !(forceSkipCloud && streamSourceKind.get(videoId) === 'cloud') &&
    cached &&
    Date.now() + 60_000 < cached.expiresAt &&
    isValidStreamUrl(cached.url)
  ) {
    // Refresh LRU order without allocating a new entry.
    streamCache.delete(videoId);
    streamCache.set(videoId, cached);
    return { streamUrl: cached.url, fromCache: true, expiresAtMs: cached.expiresAt };
  }

  // Share one extraction across concurrent requests for the same track (unless overriding cloud).
  const running = !forceSkipCloud ? streamInflight.get(videoId) : undefined;
  if (running) {
    if (!background) promoteYtDlpStream(videoId);
    return running;
  }
  const job = resolveStreamUrl(videoId, forceSkipCloud, background).finally(() => {
    if (streamInflight.get(videoId) === job) streamInflight.delete(videoId);
  });
  if (!forceSkipCloud) streamInflight.set(videoId, job);
  return job;
});

type ResolvedStreamCandidate = {
  streamUrl: string;
  expiresAt: number;
  source: 'cloud' | 'local';
};

async function resolveFromCloud(videoId: string, parentSignal: AbortSignal): Promise<ResolvedStreamCandidate> {
  const ctrl = new AbortController();
  const onParentAbort = () => ctrl.abort();
  if (parentSignal.aborted) ctrl.abort();
  else parentSignal.addEventListener('abort', onParentAbort, { once: true });
  const timer = setTimeout(() => ctrl.abort(), CLOUD_PLAYBACK_TIMEOUT_MS);

  try {
    const res = await fetch(`https://freq-api.vercel.app/api/playback/${videoId}`, { signal: ctrl.signal });
    if (!res.ok) throw new Error(`Cloud HTTP ${res.status}`);
    const data: any = await res.json();
    if (!data?.available || typeof data.streamUrl !== 'string' || !isValidStreamUrl(data.streamUrl)) {
      throw new Error('Cloud returned no playable stream');
    }
    const expiresFromField =
      typeof data.expiresIn === 'number' && data.expiresIn > 0
        ? Date.now() + data.expiresIn * 1000
        : null;
    const expiresAt =
      expiresFromField ?? parseStreamExpiryMs(data.streamUrl) ?? Date.now() + 4 * 60 * 60 * 1000;
    return { streamUrl: data.streamUrl, expiresAt, source: 'cloud' };
  } finally {
    clearTimeout(timer);
    parentSignal.removeEventListener('abort', onParentAbort);
  }
}

const AUDIO_FORMAT_SELECTOR =
  'ba[vcodec=none][protocol!=m3u8][protocol!=m3u8_native]/' +
  'ba[protocol!=m3u8][protocol!=m3u8_native]/' +
  'ba*[vcodec!*=avc][protocol!=m3u8][protocol!=m3u8_native]/' +
  'ba[protocol!*=m3u8]';

function extractErrorSummary(err: any): string {
  const raw = String(err?.stderr || err?.stdout || err?.message || err || 'yt-dlp extraction failed');
  const lines = raw.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  const errLine = lines.find(l => /^ERROR:/i.test(l)) || lines[0] || 'yt-dlp extraction failed';
  return errLine.slice(0, 240);
}

function isPermanentUnavailableError(err: any): boolean {
  const msg = String(err?.stderr || err?.stdout || err?.message || err || '');
  if (!msg) return false;
  if (/\b(bot|sign in|confirm|age|format|reload|timed?\s*out)\b/i.test(msg)) return false;
  return /(video unavailable|this video is not available|private video|has been removed|account associated with this video has been terminated|copyright claim)/i.test(msg);
}

async function runYtDlpAttempt(
  ytdlp: YtDlpCommand,
  attempt: { url: string; extraArgs: string[] },
  signal?: AbortSignal,
  timeoutMs = 20000,
  queueKey = attempt.url,
  background = false,
): Promise<ResolvedStreamCandidate> {
  const { stdout } = await runWithYtDlpStreamSlot(
    queueKey,
    () =>
      execFileAsync(
        ytdlp.cmd,
        [
          ...ytdlp.prefixArgs,
          ...attempt.extraArgs,
          '--no-playlist',
          '--socket-timeout',
          '6',
          '-f',
          AUDIO_FORMAT_SELECTOR,
          '-g',
          attempt.url,
        ],
        signal ? { timeout: timeoutMs, signal } : { timeout: timeoutMs },
      ),
    signal,
    background,
  );

  const lines = stdout.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  for (const line of lines) {
    if (isValidStreamUrl(line)) {
      const expiresAt = parseStreamExpiryMs(line) || Date.now() + 4 * 60 * 60 * 1000;
      return { streamUrl: line, expiresAt, source: 'local' };
    }
  }
  throw new Error('No valid progressive stream URL in yt-dlp output');
}

async function resolveStreamUrl(videoId: string, forceSkipCloud = false, background = false) {
  const ytdlp = resolveYtDlp();
  const updatedYtdlp = resolveUpdatedYtDlp();
  const useUpdatedFallback = !!updatedYtdlp && updatedYtdlp.cmd !== ytdlp.cmd;
  // Default multi-client yt-dlp mode (VISIONOS progressive audio) is resilient across
  // both bundled (2026.08) and auto-updated (2026.12+) binaries. In 2026.12+, legacy
  // android/ios/mweb overrides fail format negotiation, so fall back cleanly via
  // music.youtube, IPv4, and the self-updated binary when needed.
  const primaryAttempt = {
    url: `https://www.youtube.com/watch?v=${videoId}`,
    extraArgs: ['--no-warnings'],
  };
  const fallbackAttempts: { url: string; extraArgs: string[]; bin?: YtDlpCommand }[] = [
    { url: `https://music.youtube.com/watch?v=${videoId}`, extraArgs: ['--no-warnings'] },
    { url: `https://www.youtube.com/watch?v=${videoId}`, extraArgs: ['--force-ipv4', '--no-warnings'] },
    ...(useUpdatedFallback && updatedYtdlp
      ? [{ url: `https://www.youtube.com/watch?v=${videoId}`, extraArgs: ['--no-warnings'], bin: updatedYtdlp }]
      : []),
  ];

  // If a cloud-resolved URL recently failed in <audio> (e.g. IP-locked 403),
  // skip cloud on retry so local extraction resolves on the user's IP.
  const bypassUntil = preferLocalUntil.get(videoId) ?? 0;
  const skipCloud = forceSkipCloud || bypassUntil > Date.now();
  if (!forceSkipCloud && !skipCloud && bypassUntil > 0) preferLocalUntil.delete(videoId);

  let lastLocalErr: any = null;
  let localPermanentFail = false;

  if (!skipCloud) {
    const raceController = new AbortController();
    const trackedLocal = runYtDlpAttempt(ytdlp, primaryAttempt, raceController.signal, 22000, videoId, background).catch(err => {
      if (!raceController.signal.aborted) {
        lastLocalErr = err;
        localPermanentFail = isPermanentUnavailableError(err);
      }
      throw err;
    });
    try {
      const winner = await Promise.any([
        resolveFromCloud(videoId, raceController.signal),
        trackedLocal,
      ]);
      // Immediately terminate the losing extraction child process or request.
      raceController.abort();
      if (winner.source === 'local') {
        noteYtDlpOutcome(true);
        preferLocalUntil.delete(videoId);
      }
      cacheStreamUrl(videoId, winner.streamUrl, winner.expiresAt);
      streamSourceKind.set(videoId, winner.source);
      return { streamUrl: winner.streamUrl, fromCache: false, expiresAtMs: winner.expiresAt };
    } catch (raceErr: any) {
      raceController.abort();
      console.warn(`Primary stream race failed for ${videoId}:`, raceErr?.errors ?? raceErr?.message ?? raceErr);
    }
  } else {
    try {
      const primaryLocal = await runYtDlpAttempt(ytdlp, primaryAttempt, undefined, 22000, videoId, background);
      noteYtDlpOutcome(true);
      cacheStreamUrl(videoId, primaryLocal.streamUrl, primaryLocal.expiresAt);
      streamSourceKind.set(videoId, 'local');
      preferLocalUntil.delete(videoId);
      return { streamUrl: primaryLocal.streamUrl, fromCache: false, expiresAtMs: primaryLocal.expiresAt };
    } catch (err: any) {
      lastLocalErr = err;
      localPermanentFail = isPermanentUnavailableError(err);
      console.warn(`Primary local yt-dlp attempt failed for ${videoId}:`, extractErrorSummary(err));
    }
  }

  if (!localPermanentFail) {
    for (const attempt of fallbackAttempts) {
      try {
        const candidate = await runYtDlpAttempt(attempt.bin || ytdlp, attempt, undefined, 16000, videoId, background);
        noteYtDlpOutcome(true);
        cacheStreamUrl(videoId, candidate.streamUrl, candidate.expiresAt);
        streamSourceKind.set(videoId, 'local');
        preferLocalUntil.delete(videoId);
        return { streamUrl: candidate.streamUrl, fromCache: false, expiresAtMs: candidate.expiresAt };
      } catch (err: any) {
        lastLocalErr = err;
        console.warn(`Local yt-dlp fallback failed for ${videoId} (${attempt.url}):`, extractErrorSummary(err));
        if (isPermanentUnavailableError(err)) break;
      }
    }
  }

  const errSummary = extractErrorSummary(lastLocalErr);
  noteYtDlpOutcome(false, errSummary);
  log(`All stream resolution attempts failed for ${videoId} via ${ytdlp.cmd}: ${errSummary}`);
  throw new Error(`Failed to resolve audio stream for track ${videoId}: ${errSummary}`);
}

// Drop a poisoned stream URL so the next attempt re-extracts fresh.
ipcMain.handle('invalidate-stream', async (_event, videoId: string) => {
  if (typeof videoId === 'string' && videoId) {
    streamCache.delete(videoId);
    if (streamSourceKind.get(videoId) === 'cloud') {
      preferLocalUntil.set(videoId, Date.now() + LOCAL_PREFERENCE_TTL_MS);
    }
    streamSourceKind.delete(videoId);
  }
});

// yt-dlp self-update status + on-demand check (Settings → Source health).
ipcMain.handle('yt-dlp-status', async () => getYtDlpStatus());
ipcMain.handle('yt-dlp-check-update', async () => checkYtDlpUpdate(true));

// Offline downloads: best-audio → mp3 into userData/downloads, keyed by
// videoId so repeats are free. Progress streams via 'download-progress'.
function downloadsDir(): string {
  const dir = path.join(app.getPath('userData'), 'downloads');
  try {
    fs.mkdirSync(dir, { recursive: true });
  } catch {}
  return dir;
}

ipcMain.handle('download-track', async (event, videoId: string) => {
  if (!videoId || typeof videoId !== 'string' || !/^[A-Za-z0-9_-]{11}$/.test(videoId)) {
    throw new Error('Valid videoId is required');
  }
  const dir = downloadsDir();
  const dest = path.join(dir, `${videoId}.mp3`);
  if (fs.existsSync(dest)) {
    return { path: dest, sizeBytes: fs.statSync(dest).size, fromCache: true };
  }
  const ytdlp = resolveYtDlp();
  const template = path.join(dir, '%(id)s.%(ext)s');
  await new Promise<void>((resolve, reject) => {
    const child = spawn(
      ytdlp.cmd,
      [
        ...ytdlp.prefixArgs,
        '-f', 'ba',
        '-x', '--audio-format', 'mp3',
        '--no-playlist',
        '--newline',
        '--no-warnings',
        '-o', template,
        `https://www.youtube.com/watch?v=${videoId}`,
      ],
      { timeout: 10 * 60 * 1000 },
    );
    const onProgress = (chunk: Buffer) => {
      const m = /(\d+(?:\.\d+)?)%/.exec(chunk.toString());
      if (m) {
        try {
          event.sender.send('download-progress', { videoId, pct: parseFloat(m[1]) });
        } catch {}
      }
    };
    // yt-dlp prints [download] progress on stdout; keep stderr for completeness.
    child.stdout?.on('data', onProgress);
    child.stderr?.on('data', onProgress);
    child.on('error', reject);
    child.on('close', code => {
      if (code === 0) resolve();
      else reject(new Error(`yt-dlp download exited with code ${code}`));
    });
  });
  if (!fs.existsSync(dest)) throw new Error('Download produced no file');
  return { path: dest, sizeBytes: fs.statSync(dest).size, fromCache: false };
});

ipcMain.handle('delete-downloaded-file', async (_event, filePath: string) => {
  if (typeof filePath !== 'string' || !filePath) return { success: false };
  const dir = path.resolve(downloadsDir());
  const resolved = path.resolve(filePath);
  if (resolved !== dir && !resolved.startsWith(dir + path.sep)) {
    throw new Error('Refusing to delete outside the downloads folder');
  }
  try {
    fs.unlinkSync(resolved);
  } catch {}
  return { success: true };
});

ipcMain.handle('file-exists', async (_event, filePath: string) => {
  if (typeof filePath !== 'string' || !filePath) return false;
  // Only answer existence questions about files inside the downloads folder;
  // the renderer has no legitimate reason to probe the rest of the disk.
  const dir = path.resolve(downloadsDir());
  const resolved = path.resolve(filePath);
  if (resolved !== dir && !resolved.startsWith(dir + path.sep)) return false;
  try {
    return fs.existsSync(resolved);
  } catch {
    return false;
  }
});

let activeVoiceProc: ChildProcess | null = null;
let activeVoiceCancelled = false;

function killActiveVoiceProc() {
  const proc = activeVoiceProc;
  activeVoiceProc = null;
  if (!proc) return;
  try {
    proc.kill();
  } catch {}
}

ipcMain.handle('voice-search-cancel', () => {
  activeVoiceCancelled = true;
  killActiveVoiceProc();
  return { ok: true };
});

ipcMain.handle('voice-search-start', async () => {
  if (process.platform !== 'win32') {
    return { text: '', error: 'Native voice search is only available on Windows.' };
  }
  activeVoiceCancelled = false;
  killActiveVoiceProc();
  // Local Windows System.Speech works offline without Chromium's Google Speech API key.
  const psScript = [
    '[Console]::OutputEncoding = [System.Text.Encoding]::UTF8',
    'try {',
    '  Add-Type -AssemblyName System.Speech',
    '  $rec = New-Object System.Speech.Recognition.SpeechRecognitionEngine',
    '  $rec.LoadGrammar((New-Object System.Speech.Recognition.DictationGrammar))',
    '  $rec.InitialSilenceTimeout = [TimeSpan]::FromSeconds(7)',
    '  $rec.BabbleTimeout = [TimeSpan]::FromSeconds(4)',
    '  $rec.EndSilenceTimeout = [TimeSpan]::FromSeconds(1.2)',
    '  $rec.SetInputToDefaultAudioDevice()',
    '  $res = $rec.Recognize([TimeSpan]::FromSeconds(11))',
    '  $rec.Dispose()',
    '  if ($null -ne $res -and -not [string]::IsNullOrWhiteSpace($res.Text)) {',
    '    Write-Output (@{ text = $res.Text.Trim(); cancelled = $false } | ConvertTo-Json -Compress)',
    '  } else {',
    '    Write-Output (@{ text = ""; cancelled = $false; error = "No speech detected. Try again." } | ConvertTo-Json -Compress)',
    '  }',
    '} catch {',
    '  $msg = $_.Exception.Message',
    '  if ($msg -match "no audio|input device|No input|capture") {',
    '    $msg = "No microphone was found or microphone access is disabled."',
    '  }',
    '  Write-Output (@{ text = ""; error = $msg } | ConvertTo-Json -Compress)',
    '}',
  ].join('; ');

  return await new Promise<{ text: string; cancelled?: boolean; error?: string }>((resolve) => {
    let stdout = '';
    let settled = false;
    const finish = (payload: { text: string; cancelled?: boolean; error?: string }) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (activeVoiceProc === child) activeVoiceProc = null;
      resolve(payload);
    };

    const child = spawn(
      'powershell',
      ['-NoProfile', '-NonInteractive', '-STA', '-Command', psScript],
      { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] },
    );
    activeVoiceProc = child;

    const timer = setTimeout(() => {
      try { child.kill(); } catch {}
      finish({ text: '', error: 'Voice search timed out. Try again.' });
    }, 16000);

    child.stdout?.on('data', chunk => {
      stdout += chunk.toString('utf8');
    });

    child.on('error', (err) => {
      finish({ text: '', error: err?.message || 'Could not start voice search.' });
    });

    child.on('close', () => {
      if (activeVoiceCancelled) {
        finish({ text: '', cancelled: true });
        return;
      }
      const line = stdout.trim().split(/\r?\n/).reverse().find(l => l.trim().startsWith('{'));
      if (!line) {
        finish({ text: '', error: 'Could not recognize speech. Check microphone settings.' });
        return;
      }
      try {
        const parsed = JSON.parse(line);
        finish({
          text: String(parsed?.text || '').trim(),
          cancelled: !!parsed?.cancelled,
          error: parsed?.error ? String(parsed.error) : undefined,
        });
      } catch {
        finish({ text: '', error: 'Could not parse voice search result.' });
      }
    });
  });
});

// --- Google OAuth 2.0 PKCE + Drive appDataFolder session ---
// Official RFC 8252 desktop loopback flow: opens the user's real default
// browser, receives the authorization code on 127.0.0.1:<ephemeral-port>,
// exchanges it with PKCE (no backend server required), and auto-refreshes.
const GOOGLE_OAUTH_SCOPE = 'openid email profile https://www.googleapis.com/auth/drive.appdata';
const GOOGLE_AUTH_ENDPOINT = 'https://accounts.google.com/o/oauth2/v2/auth';
const GOOGLE_TOKEN_ENDPOINT = 'https://oauth2.googleapis.com/token';
const GOOGLE_USERINFO_ENDPOINT = 'https://www.googleapis.com/oauth2/v3/userinfo';
let activeOAuthServer: http.Server | null = null;

interface StoredGoogleAuth {
  clientId: string;
  clientSecret?: string;
  accessToken: string;
  refreshToken?: string;
  expiresAt: number;
  profile: { email: string; name: string; picture?: string | null };
}

function googleAuthPath(): string {
  return path.join(app.getPath('userData'), 'google-auth.json');
}

function loadGoogleAuth(): StoredGoogleAuth | null {
  try {
    const p = googleAuthPath();
    if (!fs.existsSync(p)) return null;
    const data = JSON.parse(fs.readFileSync(p, 'utf8'));
    if (!data?.clientId || !data?.profile?.email) return null;
    return data as StoredGoogleAuth;
  } catch {
    return null;
  }
}

function saveGoogleAuth(data: StoredGoogleAuth | null) {
  try {
    const p = googleAuthPath();
    if (!data) {
      if (fs.existsSync(p)) fs.unlinkSync(p);
      return;
    }
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, JSON.stringify(data, null, 2), 'utf8');
  } catch {}
}

function stopActiveOAuthServer() {
  const srv = activeOAuthServer;
  activeOAuthServer = null;
  if (srv) {
    try { srv.close(); } catch {}
  }
}

async function refreshGoogleAccessToken(auth: StoredGoogleAuth): Promise<StoredGoogleAuth | null> {
  if (!auth.refreshToken) return null;
  const params = new URLSearchParams({
    client_id: auth.clientId,
    grant_type: 'refresh_token',
    refresh_token: auth.refreshToken,
  });
  if (auth.clientSecret) params.set('client_secret', auth.clientSecret);
  const res = await fetch(GOOGLE_TOKEN_ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: params.toString(),
  });
  if (!res.ok) return null;
  const tok: any = await res.json();
  if (!tok?.access_token) return null;
  const updated: StoredGoogleAuth = {
    ...auth,
    accessToken: tok.access_token,
    refreshToken: tok.refresh_token || auth.refreshToken,
    expiresAt: Date.now() + Math.max(60, Number(tok.expires_in) || 3600) * 1000,
  };
  saveGoogleAuth(updated);
  return updated;
}

ipcMain.handle('google-auth-status', () => {
  const saved = loadGoogleAuth();
  if (!saved) return { signedIn: false, profile: null };
  return {
    signedIn: true,
    profile: saved.profile,
    clientId: saved.clientId,
  };
});

ipcMain.handle('google-auth-sign-out', () => {
  stopActiveOAuthServer();
  saveGoogleAuth(null);
  return { ok: true };
});

ipcMain.handle('google-auth-get-token', async () => {
  const saved = loadGoogleAuth();
  if (!saved) return { accessToken: null, error: 'Not signed in with Google.' };
  if (saved.accessToken && saved.expiresAt - 60_000 > Date.now()) {
    return { accessToken: saved.accessToken };
  }
  try {
    const refreshed = await refreshGoogleAccessToken(saved);
    if (refreshed?.accessToken) return { accessToken: refreshed.accessToken };
    return { accessToken: null, error: 'Google session expired. Please sign in again.' };
  } catch (e: any) {
    return { accessToken: null, error: String(e?.message || 'Could not refresh Google token.') };
  }
});

ipcMain.handle('google-auth-sign-in', async (_event, opts?: { clientId?: string; clientSecret?: string }) => {
  const clientId = String(opts?.clientId || '').trim();
  const clientSecret = String(opts?.clientSecret || '').trim();
  if (!clientId || !clientId.includes('.apps.googleusercontent.com')) {
    return { signedIn: false, error: 'Enter a valid Google OAuth Client ID.' };
  }
  stopActiveOAuthServer();

  const verifier = crypto.randomBytes(32).toString('base64url');
  const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');
  const state = crypto.randomBytes(16).toString('base64url');

  return await new Promise<{ signedIn: boolean; profile?: any; error?: string }>((resolve) => {
    let settled = false;
    const finish = (result: { signedIn: boolean; profile?: any; error?: string }) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      stopActiveOAuthServer();
      resolve(result);
    };

    const server = http.createServer(async (req, res) => {
      try {
        const reqUrl = new URL(req.url || '/', 'http://127.0.0.1');
        if (reqUrl.pathname !== '/oauth2callback') {
          res.writeHead(404);
          res.end('Not found');
          return;
        }
        const err = reqUrl.searchParams.get('error');
        const code = reqUrl.searchParams.get('code');
        const returnedState = reqUrl.searchParams.get('state');
        if (err || !code || returnedState !== state) {
          res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
          res.end('<!doctype html><html><body style="font-family:sans-serif;padding:40px;background:#111;color:#eee"><h2>Sign-in cancelled</h2><p>You can close this tab and return to FreQ.</p></body></html>');
          finish({ signedIn: false, error: err ? `Google sign-in error: ${err}` : 'Sign-in cancelled or state mismatch.' });
          return;
        }
        const addr = server.address();
        const port = addr && typeof addr === 'object' ? addr.port : 0;
        const redirectUri = `http://127.0.0.1:${port}/oauth2callback`;

        const tokenParams = new URLSearchParams({
          client_id: clientId,
          code,
          code_verifier: verifier,
          grant_type: 'authorization_code',
          redirect_uri: redirectUri,
        });
        if (clientSecret) tokenParams.set('client_secret', clientSecret);

        const tokRes = await fetch(GOOGLE_TOKEN_ENDPOINT, {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: tokenParams.toString(),
        });
        const tok: any = await tokRes.json().catch(() => ({}));
        if (!tokRes.ok || !tok?.access_token) {
          res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
          res.end('<!doctype html><html><body style="font-family:sans-serif;padding:40px;background:#111;color:#eee"><h2>Sign-in failed</h2><p>Check your Google OAuth Client ID / Secret and try again.</p></body></html>');
          finish({ signedIn: false, error: tok?.error_description || tok?.error || 'Could not exchange Google authorization code.' });
          return;
        }

        const profRes = await fetch(GOOGLE_USERINFO_ENDPOINT, {
          headers: { Authorization: `Bearer ${tok.access_token}` },
        });
        const prof: any = await profRes.json().catch(() => ({}));
        const stored: StoredGoogleAuth = {
          clientId,
          ...(clientSecret ? { clientSecret } : {}),
          accessToken: tok.access_token,
          refreshToken: tok.refresh_token || undefined,
          expiresAt: Date.now() + Math.max(60, Number(tok.expires_in) || 3600) * 1000,
          profile: {
            email: String(prof?.email || 'Google Account'),
            name: String(prof?.name || prof?.email || 'Google User'),
            picture: typeof prof?.picture === 'string' ? prof.picture : null,
          },
        };
        saveGoogleAuth(stored);
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end('<!doctype html><html><body style="font-family:sans-serif;padding:40px;background:#111;color:#eee"><h2>Signed in to FreQ</h2><p>You can close this tab and return to FreQ.</p></body></html>');
        finish({ signedIn: true, profile: stored.profile });
      } catch (e: any) {
        try {
          res.writeHead(500);
          res.end('Sign-in error');
        } catch {}
        finish({ signedIn: false, error: String(e?.message || 'Google sign-in failed.') });
      }
    });

    activeOAuthServer = server;
    const timer = setTimeout(() => {
      finish({ signedIn: false, error: 'Google sign-in timed out.' });
    }, 180_000);

    server.on('error', (err: any) => {
      finish({ signedIn: false, error: err?.message || 'Could not start local sign-in callback.' });
    });

    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      const port = addr && typeof addr === 'object' ? addr.port : 0;
      const redirectUri = `http://127.0.0.1:${port}/oauth2callback`;
      const authUrl = new URL(GOOGLE_AUTH_ENDPOINT);
      authUrl.searchParams.set('client_id', clientId);
      authUrl.searchParams.set('redirect_uri', redirectUri);
      authUrl.searchParams.set('response_type', 'code');
      authUrl.searchParams.set('scope', GOOGLE_OAUTH_SCOPE);
      authUrl.searchParams.set('code_challenge', challenge);
      authUrl.searchParams.set('code_challenge_method', 'S256');
      authUrl.searchParams.set('state', state);
      authUrl.searchParams.set('access_type', 'offline');
      authUrl.searchParams.set('prompt', 'consent');
      void shell.openExternal(authUrl.toString()).catch((err: any) => {
        finish({ signedIn: false, error: err?.message || 'Could not open system browser.' });
      });
    });
  });
});

ipcMain.handle('pick-local-audio', async (event) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  const res = await dialog.showOpenDialog(win!, {
    title: 'Import audio files',
    properties: ['openFile', 'multiSelections'],
    filters: [{ name: 'Audio files', extensions: ['mp3', 'm4a', 'wav', 'ogg', 'flac', 'opus', 'aac'] }],
  });
  if (res.canceled) return [];
  const allowed = ['mp3', 'm4a', 'wav', 'ogg', 'flac', 'opus', 'aac'];
  const dir = downloadsDir();
  const out: Array<{ path: string; sizeBytes: number; originalName: string }> = [];
  for (const src of res.filePaths) {
    try {
      const ext = path.extname(src).toLowerCase().replace('.', '');
      if (!allowed.includes(ext)) continue;
      const dest = path.join(dir, `local_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}.${ext}`);
      fs.copyFileSync(src, dest);
      out.push({ path: dest, sizeBytes: fs.statSync(dest).size, originalName: path.basename(src) });
    } catch {}
  }
  return out;
});

function pickPlaylistThumb(list: any): string | null {
  if (!Array.isArray(list) || list.length === 0) return null;
  const withUrl = list.filter((t: any) => t && typeof t.url === 'string' && /^https?:\/\//i.test(t.url));
  if (withUrl.length === 0) return null;
  const sq500 = withUrl.find((t: any) => t.id === 't500x500' || t.url.includes('-t500x500.'));
  if (sq500) return sq500.url;
  const withW = withUrl.filter((t: any) => typeof t.width === 'number');
  if (withW.length > 0) {
    return withW.reduce((a: any, b: any) => (b.width > a.width ? b : a)).url;
  }
  return withUrl[withUrl.length - 1].url;
}

const IMPORT_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

async function importYouTubePlaylist(listId: string) {
  const ytdlp = resolveYtDlp();
  const { stdout } = await execFileAsync(
    ytdlp.cmd,
    [
      ...ytdlp.prefixArgs,
      '--flat-playlist',
      '--dump-single-json',
      '--no-warnings',
      '--ignore-errors',
      '--no-playlist-reverse',
      // The app keeps at most 300 tracks; fetching a 1000-track playlist
      // end-to-end took ~22s vs ~7s capped. Bound retries/timeouts so dead
      // entries cannot stall the import either.
      '--playlist-items', '1:300',
      '--retries', '2',
      '--socket-timeout', '10',
      `https://music.youtube.com/playlist?list=${listId}`,
    ],
    { timeout: 90000, maxBuffer: 32 * 1024 * 1024 },
  );
  const data: any = JSON.parse(stdout);
  const entries: any[] = Array.isArray(data?.entries) ? data.entries : [];
  const playlistThumb =
    pickPlaylistThumb(data?.thumbnails) ||
    (typeof data?.thumbnail === 'string' && data.thumbnail ? data.thumbnail : null);

  const tracks = entries.slice(0, 300).map((e: any, idx: number) => {
    const rawId = typeof e?.id === 'string' ? e.id : '';
    const rawTitle = typeof e?.title === 'string' ? e.title.trim() : '';
    const avail = typeof e?.availability === 'string' ? e.availability : '';
    const isDeletedTitle = /^\[(deleted|private|unavailable)\s+(video|song)\]$/i.test(rawTitle);
    const isBlockedAvail = ['private', 'needs_auth', 'premium_only', 'subscriber_only', 'unavailable'].includes(avail);
    const unavailable = !rawId || !/^[A-Za-z0-9_-]{11}$/.test(rawId) || isDeletedTitle || isBlockedAvail;
    const artist =
      typeof e?.uploader === 'string' && e.uploader
        ? e.uploader
        : typeof e?.channel === 'string' && e.channel
          ? e.channel
          : unavailable
            ? 'Unavailable on YouTube'
            : 'Unknown Artist';
    return {
      id: rawId || `unavail_yt_${idx}_${Date.now()}`,
      title: rawTitle && !isDeletedTitle ? rawTitle : 'Song unavailable',
      artist,
      album: typeof data?.title === 'string' && data.title ? data.title : 'Playlist',
      durationSeconds: typeof e?.duration === 'number' && e.duration > 0 ? Math.round(e.duration) : 0,
      thumbnails: Array.isArray(e?.thumbnails) ? e.thumbnails : [],
      artworkUrl: pickPlaylistThumb(e?.thumbnails),
      unavailable,
      unavailableReason: unavailable ? 'Song unavailable' : undefined,
      provider: 'youtube_music',
    };
  });

  if (tracks.length === 0) throw new Error('No songs found in that YouTube playlist');
  return {
    source: 'youtube' as const,
    title: typeof data?.title === 'string' && data.title ? data.title : 'Imported Playlist',
    thumbnailUrl: playlistThumb || tracks.find(t => !t.unavailable && t.artworkUrl)?.artworkUrl || null,
    tracks,
  };
}

async function importSpotifyPlaylist(rawUrl: string) {
  let targetUrl = rawUrl;
  const host0 = new URL(rawUrl).hostname.replace(/^www\./, '').toLowerCase();
  if (host0 === 'spotify.link' || host0 === 'spoti.fi') {
    const redir = await fetch(rawUrl, { headers: { 'User-Agent': IMPORT_UA }, redirect: 'follow' });
    if (redir.url) targetUrl = redir.url;
  }
  const u = new URL(targetUrl);
  const match = u.pathname.match(/\/(?:embed\/|intl-[a-z-]+\/)?playlist\/([A-Za-z0-9]{10,40})/i);
  const playlistId = match?.[1];
  if (!playlistId) throw new Error('Could not find Spotify playlist ID in link');

  const embedRes = await fetch(`https://open.spotify.com/embed/playlist/${playlistId}`, {
    headers: { 'User-Agent': IMPORT_UA },
  });
  if (!embedRes.ok) {
    throw new Error(embedRes.status === 404 ? 'Spotify playlist is private or does not exist' : `Spotify returned HTTP ${embedRes.status}`);
  }
  const html = await embedRes.text();
  const nextMatch = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
  const nextData = nextMatch ? JSON.parse(nextMatch[1]) : null;
  const entity = nextData?.props?.pageProps?.state?.data?.entity;
  if (!entity || !Array.isArray(entity.trackList)) {
    throw new Error('Could not read tracks from Spotify playlist (make sure it is public)');
  }

  let thumbnailUrl = pickPlaylistThumb(entity?.coverArt?.sources);
  let title = typeof entity.name === 'string' && entity.name.trim() ? entity.name.trim() : '';
  if (!thumbnailUrl || !title) {
    try {
      const oe = await fetch(`https://open.spotify.com/oembed?url=${encodeURIComponent(`https://open.spotify.com/playlist/${playlistId}`)}`);
      if (oe.ok) {
        const oj: any = await oe.json();
        if (!title && typeof oj?.title === 'string') title = oj.title.trim();
        if (!thumbnailUrl && typeof oj?.thumbnail_url === 'string') thumbnailUrl = oj.thumbnail_url;
      }
    } catch {}
  }

  const tracks = entity.trackList.slice(0, 300).map((item: any, idx: number) => {
    const tTitle = typeof item?.title === 'string' && item.title.trim() ? item.title.trim() : 'Song unavailable';
    const tArtist = typeof item?.subtitle === 'string' && item.subtitle.trim()
      ? item.subtitle.replace(/\u00a0/g, ' ').trim()
      : 'Unknown Artist';
    const durSec = typeof item?.duration === 'number' && item.duration > 0 ? Math.round(item.duration / 1000) : 0;
    const unavail = item?.isPlayable === false || tTitle === 'Song unavailable';
    return {
      id: typeof item?.uri === 'string' && item.uri ? item.uri : `spotify_${playlistId}_${idx}`,
      title: tTitle,
      artist: tArtist,
      album: title || 'Spotify Playlist',
      durationSeconds: durSec,
      artworkUrl: thumbnailUrl,
      unavailable: unavail,
      unavailableReason: unavail ? 'Song unavailable' : undefined,
      provider: 'spotify',
    };
  });

  if (tracks.length === 0) throw new Error('No songs found in that Spotify playlist');
  return {
    source: 'spotify' as const,
    title: title || 'Spotify Playlist',
    thumbnailUrl: thumbnailUrl || null,
    tracks,
  };
}

function upgradeSoundCloudArt(url: unknown): string | null {
  if (typeof url !== 'string' || !/^https?:\/\//i.test(url)) return null;
  return url.replace(/-large\.(jpg|jpeg|png)/i, '-t500x500.$1');
}

async function importSoundCloudPlaylist(rawUrl: string) {
  let targetUrl = rawUrl;
  const host0 = new URL(rawUrl).hostname.replace(/^www\./, '').toLowerCase();
  if (host0 === 'on.soundcloud.com') {
    const redir = await fetch(rawUrl, { headers: { 'User-Agent': IMPORT_UA }, redirect: 'follow' });
    if (redir.url) targetUrl = redir.url;
  }

  // Fast path: parse hydrated SoundCloud playlist state (~700ms) when all tracks carry metadata.
  try {
    const htmlRes = await fetch(targetUrl, { headers: { 'User-Agent': IMPORT_UA }, redirect: 'follow' });
    if (htmlRes.ok) {
      const html = await htmlRes.text();
      const m = html.match(/window\.__sc_hydration\s*=\s*(\[.*?\]);<\/script>/s);
      if (m) {
        const arr: any[] = JSON.parse(m[1]);
        const plData = arr.find(x => x?.hydratable === 'playlist' || x?.hydratable === 'systemPlaylist')?.data;
        const rawTracks: any[] = Array.isArray(plData?.tracks) ? plData.tracks : [];
        const allHydrated = rawTracks.length > 0 && rawTracks.every(t => t && typeof t.title === 'string' && t.title.trim());
        if (plData && allHydrated) {
          const cover =
            upgradeSoundCloudArt(plData.artwork_url) ||
            upgradeSoundCloudArt(rawTracks.find(t => t?.artwork_url)?.artwork_url) ||
            upgradeSoundCloudArt(plData.user?.avatar_url);
          const plTitle = typeof plData.title === 'string' && plData.title.trim() ? plData.title.trim() : 'SoundCloud Playlist';
          const tracks = rawTracks.slice(0, 300).map((t: any, idx: number) => {
            const blocked =
              t?.policy === 'BLOCK' ||
              t?.policy === 'SNIP' ||
              t?.streamable === false ||
              !t?.title;
            return {
              id: t?.id ? `sc_${t.id}` : `unavail_sc_${idx}_${Date.now()}`,
              title: typeof t?.title === 'string' && t.title.trim() ? t.title.trim() : 'Song unavailable',
              artist: typeof t?.user?.username === 'string' && t.user.username ? t.user.username : 'SoundCloud',
              album: plTitle,
              durationSeconds: typeof t?.duration === 'number' && t.duration > 0 ? Math.round(t.duration / 1000) : 0,
              artworkUrl: upgradeSoundCloudArt(t?.artwork_url) || cover,
              unavailable: blocked,
              unavailableReason: blocked ? 'Song unavailable' : undefined,
              provider: 'soundcloud',
            };
          });
          return {
            source: 'soundcloud' as const,
            title: plTitle,
            thumbnailUrl: cover,
            tracks,
          };
        }
      }
    }
  } catch {
    // Fall back to yt-dlp for stubbed large sets or non-standard SoundCloud pages
  }

  const ytdlp = resolveYtDlp();
  const { stdout } = await execFileAsync(
    ytdlp.cmd,
    [
      ...ytdlp.prefixArgs,
      '--flat-playlist',
      '--dump-single-json',
      '--no-warnings',
      '--ignore-errors',
      '--playlist-items', '1:300',
      '--retries', '2',
      '--socket-timeout', '10',
      targetUrl,
    ],
    { timeout: 120000, maxBuffer: 32 * 1024 * 1024 },
  );
  const data: any = JSON.parse(stdout);
  const entries: any[] = Array.isArray(data?.entries) ? data.entries : [];
  const plTitle = typeof data?.title === 'string' && data.title.trim() ? data.title.trim() : 'SoundCloud Playlist';
  const cover =
    pickPlaylistThumb(data?.thumbnails) ||
    upgradeSoundCloudArt(data?.thumbnail) ||
    null;

  const tracks = entries.slice(0, 300).map((e: any, idx: number) => {
    const blocked = !e || !e.title || e.availability === 'needs_auth' || e.availability === 'subscriber_only';
    return {
      id: e?.id ? `sc_${e.id}` : `unavail_sc_${idx}_${Date.now()}`,
      title: typeof e?.title === 'string' && e.title.trim() ? e.title.trim() : 'Song unavailable',
      artist: typeof e?.uploader === 'string' && e.uploader ? e.uploader : 'SoundCloud',
      album: plTitle,
      durationSeconds: typeof e?.duration === 'number' && e.duration > 0 ? Math.round(e.duration) : 0,
      artworkUrl: pickPlaylistThumb(e?.thumbnails) || upgradeSoundCloudArt(e?.thumbnail) || cover,
      unavailable: blocked,
      unavailableReason: blocked ? 'Song unavailable' : undefined,
      provider: 'soundcloud',
    };
  });
  if (tracks.length === 0) throw new Error('No songs found in that SoundCloud playlist');
  return {
    source: 'soundcloud' as const,
    title: plTitle,
    thumbnailUrl: cover || tracks.find(t => t.artworkUrl)?.artworkUrl || null,
    tracks,
  };
}

// Multi-platform playlist link import: YouTube / YouTube Music, Spotify, and SoundCloud.
ipcMain.handle('import-playlist-link', async (_event, url: string) => {
  if (typeof url !== 'string' || !url.trim()) throw new Error('Playlist URL is required');
  let parsed: URL;
  try {
    parsed = new URL(url.trim());
  } catch {
    throw new Error('Invalid playlist URL');
  }
  const host = parsed.hostname.replace(/^www\./, '').toLowerCase();

  if (
    host === 'youtube.com' ||
    host === 'music.youtube.com' ||
    host === 'm.youtube.com' ||
    host === 'youtu.be' ||
    host === 'youtube-nocookie.com'
  ) {
    const listId = parsed.searchParams.get('list') || '';
    if (!listId || !/^[A-Za-z0-9_-]{10,64}$/.test(listId)) {
      throw new Error('No playlist ID found in that YouTube URL');
    }
    return importYouTubePlaylist(listId);
  }

  if (host === 'open.spotify.com' || host === 'spotify.link' || host === 'spoti.fi') {
    return importSpotifyPlaylist(parsed.toString());
  }

  if (host === 'soundcloud.com' || host === 'm.soundcloud.com' || host === 'on.soundcloud.com') {
    return importSoundCloudPlaylist(parsed.toString());
  }

  throw new Error('Unsupported link — paste a Spotify, YouTube Music, or SoundCloud playlist URL');
});

// Local Library Storage IPC
ipcMain.handle('get-library-data', async () => {
  const filePath = getLibraryFilePath();
  // Try the main file, then the last-known-good backup. A corrupt main file is
  // kept aside (never overwritten silently) so the user's data can be recovered.
  for (const candidate of [filePath, filePath + '.bak']) {
    try {
      if (!fs.existsSync(candidate)) continue;
      const parsed = JSON.parse(fs.readFileSync(candidate, 'utf-8'));
      if (candidate !== filePath) log('Library restored from backup');
      return parsed;
    } catch (e) {
      console.error('Failed to read library file:', candidate, e);
      try { fs.copyFileSync(candidate, `${candidate}.corrupt-${Date.now()}`); } catch {}
    }
  }
  return null;
});

// Saves are queued and written with async I/O so a big library never freezes the
// main process, and always atomically (temp file + fsync + rename) so a crash or
// power cut can never leave a half-written library behind.
let libraryWriteChain: Promise<unknown> = Promise.resolve();
let lastLibraryBackupAt = 0;
const LIBRARY_BACKUP_EVERY_MS = 60_000;

/** Cheap sanity check (reads only the tail): does this file end like a complete JSON object? */
async function looksComplete(file: string): Promise<boolean> {
  try {
    const handle = await fs.promises.open(file, 'r');
    try {
      const { size } = await handle.stat();
      if (size < 2) return false;
      const len = Math.min(64, size);
      const buf = Buffer.alloc(len);
      await handle.read(buf, 0, len, size - len);
      return buf.toString('utf-8').trimEnd().endsWith('}');
    } finally {
      await handle.close();
    }
  } catch {
    return false;
  }
}

async function writeLibraryAtomic(filePath: string, json: string) {
  const tmp = filePath + '.tmp';
  const handle = await fs.promises.open(tmp, 'w');
  try {
    await handle.writeFile(json, 'utf-8');
    await handle.sync();
  } finally {
    await handle.close();
  }
  // Keep the previous good copy, at most once a minute, and never replace a good
  // backup with a file that already looks damaged.
  if (Date.now() - lastLibraryBackupAt > LIBRARY_BACKUP_EVERY_MS && (await looksComplete(filePath))) {
    try {
      await fs.promises.copyFile(filePath, filePath + '.bak');
      lastLibraryBackupAt = Date.now();
    } catch {}
  }
  await fs.promises.rename(tmp, filePath);
}

ipcMain.handle('save-library-data', (_event, payload: any) => {
  const filePath = getLibraryFilePath();
  const job = libraryWriteChain.then(async () => {
    try {
      const json = JSON.stringify(payload);
      if (typeof json !== 'string') return { success: false, error: 'Library payload is not serialisable' };
      // Guard against a runaway/compromised renderer filling the disk.
      if (json.length > 64 * 1024 * 1024) {
        return { success: false, error: 'Library data exceeds the 64 MB limit' };
      }
      await writeLibraryAtomic(filePath, json);
      return { success: true };
    } catch (e: any) {
      console.error('Failed to save library file:', e);
      return { success: false, error: e.message };
    }
  });
  libraryWriteChain = job.catch(() => {});
  return job;
});

// Local yt-dlp Track Search IPC Handler (cached; interactive typing aborts prior
// interactive keystrokes, while background imports/fallback lookups run queued without aborting each other)
const ytSearchCache = new Map<string, { results: any[]; expiresAt: number }>();
const ytSearchInflight = new Map<string, Promise<any[]>>();
let activeYtSearchAbort: AbortController | null = null;
let activeYtSearchKey = '';
const MAX_BG_SEARCH_CONCURRENCY = 2;
let bgSearchRunning = 0;
const bgSearchWaiters: Array<() => void> = [];

async function runWithBgSearchSlot<T>(task: () => Promise<T>): Promise<T> {
  if (bgSearchRunning >= MAX_BG_SEARCH_CONCURRENCY) {
    await new Promise<void>(resolve => bgSearchWaiters.push(resolve));
  }
  bgSearchRunning += 1;
  try {
    return await task();
  } finally {
    bgSearchRunning -= 1;
    const next = bgSearchWaiters.shift();
    if (next) next();
  }
}

ipcMain.handle('search-tracks', async (_event, query: string, options?: { interactive?: boolean }) => {
  if (!query || typeof query !== 'string' || !query.trim()) {
    return [];
  }
  const q = query.trim();
  const key = q.toLowerCase();
  const interactive = !!options?.interactive;

  const cached = ytSearchCache.get(key);
  if (cached && Date.now() < cached.expiresAt) {
    return cached.results;
  }

  const existingInflight = ytSearchInflight.get(key);
  if (existingInflight && !interactive) {
    return existingInflight;
  }

  let ac: AbortController | undefined;
  if (interactive) {
    if (activeYtSearchKey !== key && activeYtSearchAbort) {
      try { activeYtSearchAbort.abort(); } catch {}
      activeYtSearchAbort = null;
    }
    activeYtSearchKey = key;
    ac = new AbortController();
    activeYtSearchAbort = ac;
  }

  const executeSearch = async () => {
    const ytdlp = resolveYtDlp();
    try {
      const { stdout } = await execFileAsync(
        ytdlp.cmd,
        [
          ...ytdlp.prefixArgs,
          `ytsearch15:${q}`,
          '--dump-json',
          '--flat-playlist',
          '--no-warnings',
        ],
        ac
          ? { timeout: 20000, maxBuffer: 16 * 1024 * 1024, signal: ac.signal }
          : { timeout: 20000, maxBuffer: 16 * 1024 * 1024 },
      );
      if (ac?.signal.aborted) return [];
      const lines = stdout.trim().split('\n').filter(Boolean);
      const results = [];
      for (const line of lines) {
        try {
          const item = JSON.parse(line);
          const id = typeof item?.id === 'string' ? item.id.trim() : '';
          if (!id || !/^[A-Za-z0-9_-]{11}$/.test(id) || !item?.title) continue;
          const url = typeof item?.url === 'string' ? item.url : '';
          if (url.includes('/shorts/')) continue;
          // Skip YouTube Shorts clips (<25s when duration is known).
          const dur = typeof item.duration === 'number' && item.duration > 0 ? Math.round(item.duration) : 194;
          if (dur > 0 && dur < 25) continue;
          results.push({
            id,
            title: item.title,
            artist: item.uploader || item.channel || 'YouTube',
            album: 'YouTube',
            durationSeconds: dur,
            artworkUrl: `https://i.ytimg.com/vi/${id}/mqdefault.jpg`,
            provider: 'youtube',
          });
        } catch {}
      }
      if (results.length > 0) {
        ytSearchCache.set(key, { results, expiresAt: Date.now() + 3 * 60 * 1000 });
        if (ytSearchCache.size > 40) {
          const oldest = ytSearchCache.keys().next().value;
          if (oldest) ytSearchCache.delete(oldest);
        }
      }
      return results;
    } catch (err: any) {
      if (!ac?.signal.aborted) {
        console.error('yt-dlp search error:', err?.message || err);
      }
      return [];
    } finally {
      if (ac && activeYtSearchAbort === ac) activeYtSearchAbort = null;
    }
  };

  if (interactive) {
    return executeSearch();
  }

  const job = runWithBgSearchSlot(executeSearch).finally(() => {
    if (ytSearchInflight.get(key) === job) ytSearchInflight.delete(key);
  });
  ytSearchInflight.set(key, job);
  return job;
});

// ---------------------------------------------------------------------------
// Artist directory bridge
//
// YouTube's public search with the channel filter returns artist channels.
// Keeping only channels with YouTube's "verified artist" badge gives a clean,
// Spotify-style artist directory without an account or a server. The full
// profile (photo, top songs, albums) then comes from the existing catalog API.
const ARTIST_SEARCH_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const ARTIST_SEARCH_TTL_MS = 10 * 60 * 1000;
const artistSearchCache = new Map<string, { results: any[]; expiresAt: number }>();

function parseYouTubeInitialData(html: string): any | null {
  const patterns = [
    /var ytInitialData\s*=\s*(\{.+?\});<\/script>/s,
    /window\["ytInitialData"\]\s*=\s*(\{.+?\});/s,
  ];
  for (const pattern of patterns) {
    const match = html.match(pattern);
    if (!match) continue;
    try {
      return JSON.parse(match[1]);
    } catch {
      // Try the next pattern.
    }
  }
  return null;
}

function collectChannelRenderers(root: any): any[] {
  const out: any[] = [];
  const stack: any[] = [root];
  while (stack.length > 0) {
    const node = stack.pop();
    if (!node || typeof node !== 'object') continue;
    if (node.channelRenderer) out.push(node.channelRenderer);
    for (const value of Object.values(node)) {
      if (value && typeof value === 'object') stack.push(value);
    }
  }
  return out;
}

function youtubeText(value: any): string {
  if (!value) return '';
  if (typeof value.simpleText === 'string') return value.simpleText;
  if (Array.isArray(value.runs)) {
    return value.runs.map((run: any) => (typeof run?.text === 'string' ? run.text : '')).join('');
  }
  return '';
}

function normalizeArtistName(name: string): string {
  return (name || '')
    .toLowerCase()
    .replace(/\s*-\s*topic$/i, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function upgradeChannelAvatar(url: string | null | undefined): string | null {
  if (!url) return null;
  const absolute = url.startsWith('//') ? `https:${url}` : url;
  // Ask for a 400px square; the page usually ships 88/176px.
  return absolute.replace(/=s\d+(-[^=]*)?$/, '=s400-c-k-c0x00ffffff-no-rj-mo');
}

function rankArtistChannels(channels: any[], query: string) {
  const queryKey = normalizeArtistName(query);
  if (!queryKey) return [];
  const firstToken = queryKey.split(' ')[0] || '';
  const fanTerms = /\b(fan|fans|hub|lyrics?|playlist|mixes?|best of|compilation|status|edits?|shorts|clips?|tribute|songs?)\b/i;

  interface Entry {
    id: string;
    name: string;
    handle: string | null;
    description: string | null;
    artworkUrl: string | null;
    verified: boolean;
    verifiedChannel: boolean;
    isTopic: boolean;
    exact: boolean;
    startsWith: boolean;
  }

  const byName = new Map<string, Entry>();

  for (const channel of channels) {
    const rawName = youtubeText(channel?.title).trim();
    const id = typeof channel?.channelId === 'string' ? channel.channelId : '';
    if (!rawName || !id) continue;

    const isTopic = /\s-\s*topic$/i.test(rawName);
    const name = rawName.replace(/\s-\s*topic$/i, '').trim();
    const nameKey = normalizeArtistName(name);
    if (!nameKey) continue;

    const badges = Array.isArray(channel?.ownerBadges) ? channel.ownerBadges : [];
    const styleOf = (badge: any) => badge?.metadataBadgeRenderer?.style;
    // Only "verified artist" marks a real artist profile; a plain verified
    // badge also exists on fan hubs and lyric channels.
    const verified = badges.some((badge: any) => styleOf(badge) === 'BADGE_STYLE_TYPE_VERIFIED_ARTIST');
    const verifiedChannel = verified || badges.some((badge: any) => styleOf(badge) === 'BADGE_STYLE_TYPE_VERIFIED');

    // Topic channels are auto-generated by YouTube Music for real artists, so
    // they are kept. Fan pages, lyric channels and playlists are not artists.
    if (!verifiedChannel && !isTopic && fanTerms.test(name)) continue;

    const handleText = youtubeText(channel?.videoCountText).trim();
    const handle = handleText.startsWith('@') ? handleText : null;
    const artworkUrl = upgradeChannelAvatar(channel?.thumbnail?.thumbnails?.slice(-1)?.[0]?.url);

    const entry: Entry = {
      id,
      name,
      handle,
      description: youtubeText(channel?.descriptionSnippet).trim() || null,
      artworkUrl,
      verified,
      verifiedChannel,
      isTopic,
      exact: nameKey === queryKey,
      startsWith: nameKey.startsWith(queryKey),
    };

    const score = (value: Entry) =>
      (value.verified ? 20 : 0) + (value.verifiedChannel ? 2 : 0) + (value.isTopic ? 0 : 4) + (value.artworkUrl ? 1 : 0);
    const previous = byName.get(nameKey);
    if (!previous || score(entry) > score(previous)) byName.set(nameKey, entry);
  }

  let pool = [...byName.values()];
  const realArtists = pool.filter(entry => entry.verified);
  if (realArtists.length > 0) {
    // YouTube knows this artist: show only the real artist channels.
    pool = realArtists;
  } else {
    // Smaller artists often only have a Topic channel.
    const fallback = pool.filter(entry => entry.isTopic || entry.exact || entry.verifiedChannel);
    if (fallback.length > 0) pool = fallback;
  }

  return pool
    .map(entry => ({
      entry,
      score:
        (entry.verified ? 40 : 0) +
        (entry.exact
          ? 30
          : entry.startsWith
          ? 18
          : firstToken && normalizeArtistName(entry.name).includes(firstToken)
          ? 6
          : 0),
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 12)
    .map(({ entry }) => ({
      id: entry.id,
      name: entry.name,
      handle: entry.handle,
      description: entry.description,
      artworkUrl: entry.artworkUrl,
      verified: entry.verified,
    }));
}

ipcMain.handle('search-artists', async (_event, query: string) => {
  if (typeof query !== 'string' || query.trim().length < 2) return [];
  const q = query.trim();
  const key = q.toLowerCase();

  const cached = artistSearchCache.get(key);
  if (cached && Date.now() < cached.expiresAt) return cached.results;

  const url = `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}&sp=EgIQAg%253D%253D`;
  let initialData: any = null;

  // Retry once when YouTube serves a consent/challenge page instead of data.
  for (let attempt = 0; attempt < 2 && !initialData; attempt += 1) {
    try {
      const res = await fetch(url, {
        headers: {
          'User-Agent': ARTIST_SEARCH_UA,
          'Accept-Language': 'en-US,en;q=0.9',
          // Skip the EU consent interstitial when YouTube offers it.
          Cookie: 'CONSENT=YES+cb.20210328-17-p0.en+FX+000; SOCS=CAI',
        },
      });
      if (res.ok) initialData = parseYouTubeInitialData(await res.text());
    } catch (err) {
      if (attempt === 1) console.error('Artist search fetch failed:', err);
    }
  }

  const results = initialData
    ? rankArtistChannels(collectChannelRenderers(initialData), q)
    : [];

  if (results.length > 0) {
    artistSearchCache.set(key, { results, expiresAt: Date.now() + ARTIST_SEARCH_TTL_MS });
    if (artistSearchCache.size > 60) {
      const oldest = artistSearchCache.keys().next().value;
      if (oldest) artistSearchCache.delete(oldest);
    }
  }

  return results;
});

// ---------------------------------------------------------------------------
// JioSaavn audio bridge (primary audio resolver; YouTube extraction is the fallback)
//
// The public `sumitkolhe/jiosaavn-api` deployments come and go, so the primary
// layer talks to JioSaavn's own endpoint (the very API that project wraps).
// Main-process fetch avoids CORS, and Node's crypto decrypts the DES-encoded
// media URL so the renderer receives a plain 320 kbps link.
//
// Single DES is emulated with 3DES + a repeated key: EDE(K, K, K) == DES(K),
// which keeps us on OpenSSL's default provider (plain `des-ecb` needs the
// legacy provider and is unavailable in packaged Electron).
const SAAVN_DES_KEY = Buffer.from('38346591');
const SAAVN_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';

function saavnDecrypt(encrypted: unknown): string | null {
  if (typeof encrypted !== 'string' || !encrypted) return null;
  const key = SAAVN_DES_KEY;
  // Node/OpenSSL exposes `des-ede3-ecb`; Electron's BoringSSL only lists the
  // CBC-flavoured names and DES-ECB. Try in that order and keep the first
  // plaintext that actually looks like a media URL.
  const schemes: Array<[string, Buffer]> = [
    ['des-ede3-ecb', Buffer.concat([key, key, key])],
    ['des-ede3', Buffer.concat([key, key, key])],
    ['des-ecb', key],
  ];

  for (const [name, cipherKey] of schemes) {
    try {
      const decipher = crypto.createDecipheriv(name, cipherKey, null);
      decipher.setAutoPadding(false);
      const raw = Buffer.concat([
        decipher.update(Buffer.from(encrypted, 'base64')),
        decipher.final(),
      ])
        .toString('utf8')
        // DES padding leaves control bytes behind; a URL never contains any.
        .replace(/[\u0000-\u001f\u007f]/g, '')
        .trim();
      if (raw.startsWith('http')) return raw;
    } catch {
      // Try the next scheme.
    }
  }
  return null;
}

/** Decrypted 96 kbps link normalized to HTTPS and upgraded to 320 kbps when available. */
function saavnUpgradeUrl(url: string | null, allow320 = true): string | null {
  if (!url) return null;
  const httpsUrl = url.replace(/^http:\/\//i, 'https://');
  if (allow320 && httpsUrl.includes('_96.mp4')) return httpsUrl.replace('_96.mp4', '_320.mp4');
  return httpsUrl;
}

async function saavnGet(pathAndQuery: string): Promise<any | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(`https://www.jiosaavn.com/api.php${pathAndQuery}`, {
      signal: controller.signal,
      headers: { 'User-Agent': SAAVN_UA, Accept: 'application/json' },
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    return await res.json();
  } catch {
    clearTimeout(timer);
    return null;
  }
}

interface SaavnTrackPayload {
  id: string;
  title: string;
  artist: string;
  album: string;
  durationSeconds: number;
  artworkUrl: string | null;
  mediaUri: string | null;
}

function saavnShape(raw: any): SaavnTrackPayload | null {
  if (!raw || typeof raw.id !== 'string' || typeof raw.title !== 'string') return null;
  const info = raw.more_info || {};
  const duration = Number(info.duration ?? raw.duration) || 0;
  const encrypted = info.encrypted_media_url || raw.encrypted_media_url;
  const allow320 = info['320kbps'] !== 'false' && raw['320kbps'] !== 'false';
  const primaryArtists = Array.isArray(info.artistMap?.primary_artists)
    ? info.artistMap.primary_artists
        .map((a: any) => (typeof a?.name === 'string' ? a.name.trim() : ''))
        .filter(Boolean)
        .join(', ')
    : '';
  return {
    id: raw.id,
    title: raw.title,
    artist: primaryArtists || raw.subtitle || info.music || 'Unknown artist',
    album: info.album || '',
    durationSeconds: duration > 0 ? Math.round(duration) : 0,
    artworkUrl: typeof raw.image === 'string' ? raw.image.replace('150x150', '500x500') : null,
    mediaUri: saavnUpgradeUrl(saavnDecrypt(encrypted), allow320),
  };
}

ipcMain.handle('saavn-search', async (_event, query: string, limit = 20) => {
  const trimmed = typeof query === 'string' ? query.trim() : '';
  if (trimmed.length < 2) return [];
  const n = Math.min(Math.max(Number(limit) || 20, 1), 50);
  const data = await saavnGet(
    `?__call=search.getResults&q=${encodeURIComponent(trimmed)}&_format=json&_marker=0&api_version=4&ctx=web6dot0&n=${n}&p=1`
  );
  const results = Array.isArray(data?.results) ? data.results : [];
  return results.map(saavnShape).filter((t: SaavnTrackPayload | null): t is SaavnTrackPayload => !!t);
});

ipcMain.handle('saavn-stream', async (_event, songId: string) => {
  if (typeof songId !== 'string' || !songId.trim()) return null;
  const data = await saavnGet(
    `?__call=song.getDetails&cc=in&_marker=0&_format=json&pids=${encodeURIComponent(songId.trim())}`
  );
  if (!data) return null;
  const first = data[songId.trim()] ?? Object.values(data)[0];
  if (!first) return null;
  const allow320 = (first as any)['320kbps'] !== 'false' && (first as any).more_info?.['320kbps'] !== 'false';
  return saavnUpgradeUrl(
    saavnDecrypt((first as any).encrypted_media_url ?? (first as any).more_info?.encrypted_media_url),
    allow320,
  );
});

// Discord Rich Presence IPC Handlers
ipcMain.handle('discord-update-activity', (_event, payload: DiscordActivityPayload) => {
  discordRpcManager.updateActivity(payload);
});

ipcMain.handle('discord-poke', () => {
  discordRpcManager.poke();
});

ipcMain.handle('discord-clear-activity', () => {
  discordRpcManager.clearActivity();
});

ipcMain.handle('discord-set-enabled', (_event, enabled: boolean) => {
  const next = !!enabled;
  desktopPrefs = normalizeDesktopPrefs({ ...desktopPrefs, discordRpcEnabled: next });
  saveDesktopPrefs();
  discordRpcManager.setEnabled(next);
});

ipcMain.handle('discord-set-client-id', (_event, clientId: string) => {
  discordRpcManager.setClientId(clientId);
});

ipcMain.handle('discord-get-status', () => {
  return discordRpcManager.getStatus();
});

// Discord "Join" from the presence. A friend clicked join (or we approved an
// Ask to Join) — hand the party code to the renderer, which runs the normal
// join flow. Public parties only; private ones never advertise a secret.
discordRpcManager.onJoin((code: string) => {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('discord-join-party', code);
  }
});







