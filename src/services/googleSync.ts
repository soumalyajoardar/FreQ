import { libraryStore } from './libraryStore';

export interface GoogleUserProfile {
  email: string;
  name: string;
  picture?: string | null;
}

export interface GoogleAuthStatus {
  signedIn: boolean;
  profile: GoogleUserProfile | null;
  clientId?: string;
  lastSyncAt?: number | null;
  error?: string;
}

export interface GoogleSyncResult {
  likedCount: number;
  playlistCount: number;
  artistCount: number;
  addedLiked: number;
  addedPlaylists: number;
  addedTracks: number;
  addedArtists: number;
  syncedAt: number;
}

const DRIVE_API = 'https://www.googleapis.com/drive/v3';
const DRIVE_UPLOAD_API = 'https://www.googleapis.com/upload/drive/v3';
const BACKUP_FILE_NAME = 'freq_library.json';
const LAST_SYNC_KEY = 'freq_google_last_sync_at';
const AUTO_SYNC_KEY = 'freq_google_auto_sync';
const CLIENT_ID_KEY = 'freq_google_client_id';
const CLIENT_SECRET_KEY = 'freq_google_client_secret';

function getBridge(): any {
  return typeof window !== 'undefined' ? (window as any).electronAPI : null;
}

export function getSavedClientId(envDefault = ''): string {
  try {
    return localStorage.getItem(CLIENT_ID_KEY) || envDefault;
  } catch {
    return envDefault;
  }
}

export function saveClientConfig(clientId: string, clientSecret = ''): void {
  try {
    const cleanId = clientId.trim();
    if (cleanId) localStorage.setItem(CLIENT_ID_KEY, cleanId);
    else localStorage.removeItem(CLIENT_ID_KEY);
    const cleanSecret = clientSecret.trim();
    if (cleanSecret) localStorage.setItem(CLIENT_SECRET_KEY, cleanSecret);
    else localStorage.removeItem(CLIENT_SECRET_KEY);
  } catch {}
}

export function getSavedClientSecret(): string {
  try {
    return localStorage.getItem(CLIENT_SECRET_KEY) || '';
  } catch {
    return '';
  }
}

export function getLastSyncAt(): number | null {
  try {
    const raw = Number(localStorage.getItem(LAST_SYNC_KEY));
    return Number.isFinite(raw) && raw > 0 ? raw : null;
  } catch {
    return null;
  }
}

export function isAutoSyncEnabled(): boolean {
  try {
    return localStorage.getItem(AUTO_SYNC_KEY) === '1';
  } catch {
    return false;
  }
}

export function setAutoSyncEnabled(on: boolean): void {
  try {
    localStorage.setItem(AUTO_SYNC_KEY, on ? '1' : '0');
  } catch {}
}

export async function getGoogleAuthStatus(): Promise<GoogleAuthStatus> {
  const api = getBridge();
  if (!api?.googleAuthStatus) {
    return { signedIn: false, profile: null, lastSyncAt: getLastSyncAt() };
  }
  try {
    const res = await api.googleAuthStatus();
    return {
      signedIn: !!res?.signedIn,
      profile: res?.profile || null,
      clientId: res?.clientId || '',
      lastSyncAt: getLastSyncAt(),
      error: res?.error,
    };
  } catch (e: any) {
    return {
      signedIn: false,
      profile: null,
      lastSyncAt: getLastSyncAt(),
      error: String(e?.message || 'Could not check Google sign-in status.'),
    };
  }
}

export async function signInWithGoogle(clientId: string, clientSecret = ''): Promise<GoogleAuthStatus> {
  const api = getBridge();
  if (!api?.googleAuthSignIn) {
    throw new Error('Google Sign-In requires the FreQ Windows or Android app.');
  }
  const cleanId = clientId.trim();
  if (!cleanId || !cleanId.includes('.apps.googleusercontent.com')) {
    throw new Error('Enter a valid Google OAuth Client ID (ending in .apps.googleusercontent.com).');
  }
  saveClientConfig(cleanId, clientSecret);
  const res = await api.googleAuthSignIn({ clientId: cleanId, clientSecret: clientSecret.trim() });
  if (!res?.signedIn) {
    throw new Error(res?.error || 'Google sign-in was cancelled or failed.');
  }
  return {
    signedIn: true,
    profile: res.profile || null,
    clientId: cleanId,
    lastSyncAt: getLastSyncAt(),
  };
}

export async function signOutFromGoogle(): Promise<void> {
  const api = getBridge();
  try {
    await api?.googleAuthSignOut?.();
  } catch {}
}

async function getAccessToken(): Promise<string> {
  const api = getBridge();
  if (!api?.googleAuthGetToken) {
    throw new Error('Google Sign-In bridge is unavailable.');
  }
  const res = await api.googleAuthGetToken();
  if (!res?.accessToken) {
    throw new Error(res?.error || 'Please sign in with Google again.');
  }
  return String(res.accessToken);
}

async function findBackupFileId(accessToken: string): Promise<string | null> {
  const q = encodeURIComponent(`name='${BACKUP_FILE_NAME}' and trashed=false`);
  const res = await fetch(`${DRIVE_API}/files?spaces=appDataFolder&q=${q}&fields=files(id,modifiedTime)&pageSize=1`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Could not read Google Drive (${res.status}): ${errText.slice(0, 120) || 'check drive.appdata scope'}`);
  }
  const data: any = await res.json();
  const id = data?.files?.[0]?.id;
  return typeof id === 'string' && id ? id : null;
}

async function downloadBackup(accessToken: string, fileId: string): Promise<any | null> {
  const res = await fetch(`${DRIVE_API}/files/${encodeURIComponent(fileId)}?alt=media`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Could not download backup from Google Drive (${res.status}).`);
  const text = await res.text();
  if (!text.trim()) return null;
  return JSON.parse(text);
}

async function uploadBackup(accessToken: string, fileId: string | null, payload: any): Promise<void> {
  const boundary = `freq_boundary_${Date.now().toString(36)}`;
  const metadata = fileId
    ? { name: BACKUP_FILE_NAME }
    : { name: BACKUP_FILE_NAME, parents: ['appDataFolder'] };
  const body =
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${JSON.stringify(payload)}\r\n` +
    `--${boundary}--`;

  const url = fileId
    ? `${DRIVE_UPLOAD_API}/files/${encodeURIComponent(fileId)}?uploadType=multipart`
    : `${DRIVE_UPLOAD_API}/files?uploadType=multipart`;
  const res = await fetch(url, {
    method: fileId ? 'PATCH' : 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': `multipart/related; boundary=${boundary}`,
    },
    body,
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Could not save backup to Google Drive (${res.status}): ${errText.slice(0, 120)}`);
  }
}

export async function syncLibraryWithGoogleDrive(): Promise<GoogleSyncResult> {
  const accessToken = await getAccessToken();
  const fileId = await findBackupFileId(accessToken);
  const remote = fileId ? await downloadBackup(accessToken, fileId) : null;
  const merged = libraryStore.mergeCloudSyncPayload(remote || {});
  await uploadBackup(accessToken, fileId, merged.mergedPayload);
  const syncedAt = Date.now();
  try {
    localStorage.setItem(LAST_SYNC_KEY, String(syncedAt));
  } catch {}
  return {
    likedCount: merged.likedCount,
    playlistCount: merged.playlistCount,
    artistCount: merged.artistCount,
    addedLiked: merged.addedLiked,
    addedPlaylists: merged.addedPlaylists,
    addedTracks: merged.addedTracks,
    addedArtists: merged.addedArtists,
    syncedAt,
  };
}
