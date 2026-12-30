import React, { useEffect, useRef, useState } from 'react';
import { Cloud, RefreshCw, LogOut, Check, Settings2 } from 'lucide-react';
import {
  getGoogleAuthStatus,
  getLastSyncAt,
  getSavedClientId,
  getSavedClientSecret,
  GoogleUserProfile,
  isAutoSyncEnabled,
  setAutoSyncEnabled,
  signInWithGoogle,
  signOutFromGoogle,
  syncLibraryWithGoogleDrive,
} from '../services/googleSync';
import { libraryStore } from '../services/libraryStore';

const DEFAULT_CLIENT_ID = ((import.meta as any).env?.VITE_GOOGLE_DESKTOP_CLIENT_ID as string) || '';

export const GoogleSyncCard: React.FC = () => {
  const [signedIn, setSignedIn] = useState(false);
  const [profile, setProfile] = useState<GoogleUserProfile | null>(null);
  const [clientId, setClientId] = useState(() => getSavedClientId(DEFAULT_CLIENT_ID));
  const [clientSecret, setClientSecret] = useState(() => getSavedClientSecret());
  const [showSetup, setShowSetup] = useState(() => !getSavedClientId(DEFAULT_CLIENT_ID));
  const [autoSync, setAutoSync] = useState(() => isAutoSyncEnabled());
  const [lastSyncAt, setLastSyncAt] = useState<number | null>(() => getLastSyncAt());
  const [busy, setBusy] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [note, setNote] = useState<{ text: string; isError?: boolean } | null>(null);
  const autoTimerRef = useRef<number | null>(null);

  useEffect(() => {
    let alive = true;
    void getGoogleAuthStatus().then(status => {
      if (!alive) return;
      setSignedIn(status.signedIn);
      setProfile(status.profile);
      setLastSyncAt(status.lastSyncAt ?? getLastSyncAt());
      if (status.clientId && !clientId) {
        setClientId(status.clientId);
        setShowSetup(false);
      }
    });
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    if (!signedIn || !autoSync) return;
    const unsub = libraryStore.subscribe(() => {
      if (autoTimerRef.current) window.clearTimeout(autoTimerRef.current);
      autoTimerRef.current = window.setTimeout(() => {
        autoTimerRef.current = null;
        void syncLibraryWithGoogleDrive()
          .then(res => setLastSyncAt(res.syncedAt))
          .catch(() => {});
      }, 4000);
    });
    return () => {
      unsub();
      if (autoTimerRef.current) window.clearTimeout(autoTimerRef.current);
    };
  }, [signedIn, autoSync]);

  const handleSignIn = async () => {
    setBusy(true);
    setNote(null);
    try {
      const res = await signInWithGoogle(clientId, clientSecret);
      setSignedIn(true);
      setProfile(res.profile);
      setShowSetup(false);
      setNote({ text: 'Signed in. Tap Sync now to back up or pull your library.' });
    } catch (e: any) {
      setNote({ text: e?.message || 'Google sign-in failed.', isError: true });
    } finally {
      setBusy(false);
    }
  };

  const handleSignOut = async () => {
    setBusy(true);
    setNote(null);
    try {
      await signOutFromGoogle();
      setSignedIn(false);
      setProfile(null);
      setNote({ text: 'Signed out. Your local library stays on this PC.' });
    } finally {
      setBusy(false);
    }
  };

  const handleSyncNow = async () => {
    setSyncing(true);
    setNote(null);
    try {
      const res = await syncLibraryWithGoogleDrive();
      setLastSyncAt(res.syncedAt);
      const added = res.addedLiked + res.addedTracks + res.addedPlaylists + res.addedArtists;
      setNote({
        text: added > 0
          ? `Synced — ${res.likedCount} liked, ${res.playlistCount} playlists (+${added} merged from Drive).`
          : `Up to date — ${res.likedCount} liked, ${res.playlistCount} playlists.`,
      });
    } catch (e: any) {
      setNote({ text: e?.message || 'Sync failed.', isError: true });
    } finally {
      setSyncing(false);
    }
  };

  const toggleAuto = () => {
    const next = !autoSync;
    setAutoSync(next);
    setAutoSyncEnabled(next);
  };

  return (
    <section className="fq-set-section">
      <div className="fq-set-head">
        <span className="fq-set-icon"><Cloud size={16} /></span>
        <div style={{ flex: 1 }}>
          <h2 className="fq-set-title">Google Account & Sync</h2>
          <p className="fq-set-desc">
            Uses a hidden app folder in your own Google Drive — FreQ stores nothing on its own servers.
          </p>
        </div>
        {signedIn && (
          <span className="fq-chip fq-chip-accent" style={{ height: '22px', fontSize: '10px' }}>
            <Check size={11} />
            Connected
          </span>
        )}
      </div>

      {!signedIn ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="fq-btn fq-btn-primary"
              disabled={busy}
              onClick={() => void handleSignIn()}
            >
              <Cloud size={14} />
              {busy ? 'Waiting for browser…' : 'Sign in with Google'}
            </button>
            <button
              type="button"
              className="fq-btn fq-btn-ghost"
              onClick={() => setShowSetup(v => !v)}
            >
              <Settings2 size={13} />
              {showSetup ? 'Hide OAuth setup' : 'OAuth setup'}
            </button>
          </div>

          {showSetup && (
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: '8px',
                padding: '12px 14px',
                borderRadius: '12px',
                border: '1px solid var(--line)',
                background: 'rgba(var(--ink-rgb), 0.025)',
              }}
            >
              <span style={{ fontSize: '11.5px', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                Paste your Google Cloud <strong>Desktop app</strong> OAuth Client ID (with Google Drive API enabled).
              </span>
              <input
                type="text"
                value={clientId}
                onChange={e => setClientId(e.target.value)}
                placeholder="123456-abc.apps.googleusercontent.com"
                spellCheck={false}
                style={{
                  height: '36px',
                  padding: '0 11px',
                  borderRadius: '9px',
                  border: '1px solid var(--line-strong)',
                  background: 'rgba(var(--ink-rgb), 0.04)',
                  color: 'var(--text-primary)',
                  fontSize: '12px',
                }}
              />
              <input
                type="password"
                value={clientSecret}
                onChange={e => setClientSecret(e.target.value)}
                placeholder="Client Secret (optional — if Google issued one)"
                spellCheck={false}
                style={{
                  height: '36px',
                  padding: '0 11px',
                  borderRadius: '9px',
                  border: '1px solid var(--line-strong)',
                  background: 'rgba(var(--ink-rgb), 0.04)',
                  color: 'var(--text-primary)',
                  fontSize: '12px',
                }}
              />
            </div>
          )}
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div className="fq-set-row" style={{ gap: '12px', background: 'rgba(var(--ink-rgb), 0.025)' }}>
            {profile?.picture ? (
              <img
                src={profile.picture}
                alt={profile.name}
                referrerPolicy="no-referrer"
                style={{ width: '36px', height: '36px', borderRadius: '999px', objectFit: 'cover', flexShrink: 0 }}
              />
            ) : (
              <div
                style={{
                  width: '36px',
                  height: '36px',
                  borderRadius: '999px',
                  display: 'grid',
                  placeItems: 'center',
                  background: 'rgba(var(--accent-rgb), 0.16)',
                  color: 'var(--accent-cyan)',
                  fontWeight: 700,
                  fontSize: '14px',
                  flexShrink: 0,
                }}
              >
                {(profile?.name || 'G')[0].toUpperCase()}
              </div>
            )}
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {profile?.name || 'Google Account'}
              </div>
              <div style={{ fontSize: '11.5px', color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {profile?.email}
                {lastSyncAt ? ` · Last synced ${new Date(lastSyncAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : ''}
              </div>
            </div>
            <button
              type="button"
              className="fq-btn fq-btn-primary"
              disabled={syncing}
              onClick={() => void handleSyncNow()}
            >
              <RefreshCw size={13} style={{ animation: syncing ? 'freqSpin 0.8s linear infinite' : undefined }} />
              {syncing ? 'Syncing…' : 'Sync now'}
            </button>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="fq-btn"
              onClick={toggleAuto}
              aria-pressed={autoSync}
              style={autoSync ? { color: 'var(--accent-cyan)', borderColor: 'rgba(var(--accent-rgb), 0.4)' } : undefined}
            >
              {autoSync ? 'Auto-sync: On' : 'Auto-sync: Off'}
            </button>
            <button
              type="button"
              className="fq-btn fq-btn-ghost"
              disabled={busy}
              onClick={() => void handleSignOut()}
              style={{ color: 'var(--danger-text)' }}
            >
              <LogOut size={13} />
              Sign out
            </button>
          </div>
        </div>
      )}

      {note && (
        <div
          role="status"
          aria-live="polite"
          style={{
            fontSize: '12px',
            lineHeight: 1.45,
            color: note.isError ? 'var(--danger-text)' : 'var(--text-secondary)',
          }}
        >
          {note.text}
        </div>
      )}
    </section>
  );
};
