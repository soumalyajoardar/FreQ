import React, { useEffect, useState } from 'react';
import { X, AlertTriangle, CheckCircle2, Info, DownloadCloud, Link2, Plus } from 'lucide-react';
import { useExitTransition } from './useExitTransition';

export interface ToastItem {
  id: number;
  message: string;
  kind?: 'success' | 'info' | 'danger' | 'update';
  onClick?: () => void;
}

function backdropStyle(): React.CSSProperties {
  return {
    position: 'fixed',
    inset: 0,
    backgroundColor: 'rgba(3, 3, 6, 0.74)',
    backdropFilter: 'blur(14px)',
    WebkitBackdropFilter: 'blur(14px)',
    zIndex: 9600,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    animation: 'freqFadeIn 0.18s ease',
  };
}

function panelStyle(maxWidth = 440): React.CSSProperties {
  return {
    width: `min(${maxWidth}px, calc(100vw - 48px))`,
    borderRadius: '20px',
    padding: '24px',
    backgroundColor: 'var(--menu-bg, rgba(14, 14, 19, 0.96))',
    backdropFilter: 'blur(24px)',
    WebkitBackdropFilter: 'blur(24px)',
    border: '1px solid rgba(var(--ink-rgb), 0.11)',
    boxShadow: '0 30px 80px rgba(0,0,0,0.65), inset 0 1px 0 rgba(var(--ink-rgb), 0.05)',
    display: 'flex',
    flexDirection: 'column',
    gap: '16px',
    animation: 'freqPopIn 0.22s cubic-bezier(0.16,1,0.3,1)',
  };
}

export const GlassModal: React.FC<{
  onClose: () => void;
  children: React.ReactNode;
  maxWidth?: number;
  closing?: boolean;
}> = ({ onClose, children, maxWidth, closing = false }) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div style={backdropStyle()} onClick={onClose}>
      <div className="liquid-panel" style={{ ...panelStyle(maxWidth), animation: closing ? 'freqFadeScaleOut 0.18s ease' : 'freqPopIn 0.22s cubic-bezier(0.16,1,0.3,1)' }} onClick={e => e.stopPropagation()}>
        {children}
      </div>
    </div>
  );
};

export const CreatePlaylistDialog: React.FC<{
  isOpen: boolean;
  initialTitle?: string;
  initialDescription?: string;
  mode?: 'create' | 'rename';
  onClose: () => void;
  onSubmit: (title: string, description: string) => void;
  onImportLink?: (url: string, customTitle?: string) => Promise<{ title: string; count: number } | null>;
}> = ({ isOpen, initialTitle = '', initialDescription = '', mode = 'create', onClose, onSubmit, onImportLink }) => {
  const { visible, closing } = useExitTransition(isOpen, 180);
  const [tab, setTab] = useState<'blank' | 'link'>('blank');
  const [title, setTitle] = useState(initialTitle);
  const [description, setDescription] = useState(initialDescription);
  const [linkUrl, setLinkUrl] = useState('');
  const [linkBusy, setLinkBusy] = useState(false);
  const [linkError, setLinkError] = useState<string | null>(null);
  useEffect(() => {
    if (isOpen) {
      setTab('blank');
      setTitle(initialTitle);
      setDescription(initialDescription);
      setLinkUrl('');
      setLinkBusy(false);
      setLinkError(null);
    }
  }, [isOpen, initialTitle, initialDescription]);
  if (!visible) return null;
  const valid = tab === 'link' ? linkUrl.trim().length > 0 && !linkBusy : title.trim().length > 0;

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!valid) return;
    if (tab === 'link' && onImportLink && mode === 'create') {
      setLinkBusy(true);
      setLinkError(null);
      try {
        const res = await onImportLink(linkUrl.trim(), title.trim() || undefined);
        if (!res) {
          setLinkError('No songs found in that link.');
          return;
        }
        onClose();
      } catch (err: any) {
        setLinkError(err?.message || 'Failed to import playlist — check that the link is public.');
      } finally {
        setLinkBusy(false);
      }
      return;
    }
    onSubmit(title.trim(), description.trim());
    onClose();
  };

  return (
    <GlassModal onClose={linkBusy ? () => {} : onClose} closing={closing}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <h3 style={{ fontFamily: 'var(--font-serif)', fontSize: '24px', fontWeight: 400, color: 'var(--text-strong)', letterSpacing: '-0.02em' }}>
          {mode === 'rename' ? 'Rename playlist' : 'New playlist'}
        </h3>
        <button onClick={linkBusy ? undefined : onClose} disabled={linkBusy} className="fq-icon-btn" style={{ width: '28px', height: '28px', borderRadius: '8px', opacity: linkBusy ? 0.4 : 1 }}>
          <X size={16} />
        </button>
      </div>

      {mode === 'create' && onImportLink && (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: 6,
            padding: 4,
            borderRadius: 12,
            background: 'rgba(var(--ink-rgb), 0.04)',
            border: '1px solid var(--line)',
          }}
        >
          <button
            type="button"
            disabled={linkBusy}
            onClick={() => { setTab('blank'); setLinkError(null); }}
            className="fq-btn"
            style={{
              height: 32,
              justifyContent: 'center',
              fontSize: 12,
              borderRadius: 9,
              background: tab === 'blank' ? 'rgba(var(--ink-rgb), 0.12)' : 'transparent',
              borderColor: tab === 'blank' ? 'rgba(var(--ink-rgb), 0.22)' : 'transparent',
              boxShadow: 'none',
            }}
          >
            <Plus size={13} />
            Blank playlist
          </button>
          <button
            type="button"
            disabled={linkBusy}
            onClick={() => { setTab('link'); setLinkError(null); }}
            className="fq-btn"
            style={{
              height: 32,
              justifyContent: 'center',
              fontSize: 12,
              borderRadius: 9,
              background: tab === 'link' ? 'rgba(var(--accent-rgb), 0.22)' : 'transparent',
              borderColor: tab === 'link' ? 'rgba(var(--accent-rgb), 0.4)' : 'transparent',
              boxShadow: 'none',
            }}
          >
            <Link2 size={13} />
            From link
          </button>
        </div>
      )}

      <form
        onSubmit={handleFormSubmit}
        style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
      >
        {tab === 'link' && mode === 'create' ? (
          <>
            <p style={{ fontSize: '12px', color: 'var(--text-secondary)', lineHeight: 1.55, margin: 0 }}>
              Paste a <strong>Spotify</strong>, <strong>YouTube Music</strong>, or <strong>SoundCloud</strong> playlist link. FreQ imports all songs and saves the playlist with its original cover.
            </p>
            <input
              autoFocus
              value={linkUrl}
              onChange={e => setLinkUrl(e.target.value)}
              disabled={linkBusy}
              placeholder="https://open.spotify.com/playlist/… · music.youtube.com · soundcloud.com"
              spellCheck={false}
              style={{
                padding: '12px 14px',
                borderRadius: 12,
                background: 'rgba(var(--ink-rgb), 0.05)',
                border: '1px solid var(--line-strong)',
                color: 'var(--text-strong)',
                fontSize: 12.5,
                outline: 'none',
              }}
            />
            <input
              value={title}
              onChange={e => setTitle(e.target.value)}
              disabled={linkBusy}
              placeholder="Custom title (optional — uses playlist name)"
              maxLength={60}
              style={{
                padding: '12px 14px',
                borderRadius: 12,
                background: 'rgba(var(--ink-rgb), 0.04)',
                border: '1px solid var(--line)',
                color: 'var(--text-strong)',
                fontSize: 12.5,
                outline: 'none',
              }}
            />
            {linkError && (
              <span style={{ fontSize: 12, color: 'var(--danger-text)', lineHeight: 1.4 }}>{linkError}</span>
            )}
          </>
        ) : (
          <>
            <input
              autoFocus
              value={title}
              onChange={e => setTitle(e.target.value)}
              placeholder="Playlist title…"
              maxLength={60}
              style={{
                padding: '12px 14px',
                borderRadius: 12,
                background: 'rgba(var(--ink-rgb), 0.05)',
                border: '1px solid var(--line-strong)',
                color: 'var(--text-strong)',
                fontSize: 13.5,
                outline: 'none',
              }}
            />
            <input
              value={description}
              onChange={e => setDescription(e.target.value)}
              placeholder="Description (optional)…"
              maxLength={140}
              style={{
                padding: '12px 14px',
                borderRadius: 12,
                background: 'rgba(var(--ink-rgb), 0.04)',
                border: '1px solid var(--line)',
                color: 'var(--text-strong)',
                fontSize: 12.5,
                outline: 'none',
              }}
            />
          </>
        )}
        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 4 }}>
          <button type="button" onClick={onClose} disabled={linkBusy} className="fq-btn" style={{ opacity: linkBusy ? 0.5 : 1 }}>
            Cancel
          </button>
          <button
            type="submit"
            disabled={!valid}
            className={`fq-btn${valid ? ' fq-btn-primary' : ''}`}
            style={{ cursor: valid ? 'pointer' : 'default', opacity: valid ? 1 : 0.55 }}
          >
            {mode === 'rename'
              ? 'Save'
              : tab === 'link'
                ? (linkBusy ? 'Fetching songs…' : 'Import playlist')
                : 'Create'}
          </button>
        </div>
      </form>
    </GlassModal>
  );
};

export const ConfirmDialog: React.FC<{
  isOpen: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}> = ({ isOpen, title, message, confirmLabel = 'Delete', danger = true, onCancel, onConfirm }) => {
  const { visible: confirmVisible, closing: confirmClosing } = useExitTransition(isOpen, 180);
  if (!confirmVisible) return null;
  return (
    <GlassModal onClose={onCancel} maxWidth={400} closing={confirmClosing}>
      <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
        <div style={{
          width: 40, height: 40, borderRadius: 12, flexShrink: 0,
          background: danger ? 'rgba(239,68,68,0.14)' : 'rgba(var(--ink-rgb), 0.12)',
          border: danger ? '1px solid rgba(239,68,68,0.3)' : '1px solid rgba(var(--ink-rgb), 0.3)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}>
          <AlertTriangle size={18} color={danger ? '#ef4444' : 'var(--accent-cyan)'} />
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <h3 style={{ fontSize: 16, fontWeight: 650, letterSpacing: '-0.01em', color: 'var(--text-strong)' }}>{title}</h3>
          <p style={{ fontSize: 12.5, color: 'var(--text-secondary)', lineHeight: 1.55 }}>{message}</p>
        </div>
      </div>
      <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
        <button onClick={onCancel} className="fq-btn">
          Cancel
        </button>
        <button
          onClick={() => { onConfirm(); onCancel(); }}
          className="fq-btn"
          style={{
            backgroundColor: danger ? '#f43f5e' : 'var(--accent-cyan)',
            borderColor: 'transparent',
            color: danger ? '#fff' : 'var(--accent-ink)',
          }}
        >
          {confirmLabel}
        </button>
      </div>
    </GlassModal>
  );
};

export const ToastStack: React.FC<{ toasts: ToastItem[] }> = ({ toasts }) => {
  if (toasts.length === 0) return null;
  return (
    <div style={{
      position: 'fixed', bottom: 'calc(var(--playerbar-height) + 18px)', left: '50%',
      transform: 'translateX(-50%)', zIndex: 9900,
      display: 'flex', flexDirection: 'column', gap: 8, alignItems: 'center',
      pointerEvents: 'none',
    }}>
      {toasts.map(t => {
        const isUpdate = t.kind === 'update';
        return (
        <div
          key={t.id}
          onClick={t.onClick}
          role={t.onClick ? 'button' : undefined}
          style={{
            display: 'flex', alignItems: 'center', gap: 8,
            padding: '10px 18px', borderRadius: 999,
            background: isUpdate ? 'var(--menu-bg, rgba(7, 26, 42, 0.95))' : 'var(--menu-bg, rgba(13, 13, 18, 0.95))',
            border: t.kind === 'danger'
              ? '1px solid rgba(248,113,113,0.4)'
              : isUpdate
                ? '1px solid rgba(56,189,248,0.55)'
                : '1px solid var(--line-strong)',
            boxShadow: isUpdate
              ? '0 12px 32px rgba(0,0,0,0.5), 0 0 18px rgba(56,189,248,0.22)'
              : '0 12px 32px rgba(0,0,0,0.5)',
            backdropFilter: 'blur(16px)',
            fontSize: 13, fontWeight: 600, color: 'var(--text-strong)',
            animation: 'freqPopIn 0.22s cubic-bezier(0.16,1,0.3,1)',
            maxWidth: 'min(520px, 90vw)',
            overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
            pointerEvents: t.onClick ? 'auto' : 'none',
            cursor: t.onClick ? 'pointer' : 'default',
          }}
        >
          {t.kind === 'danger'
            ? <AlertTriangle size={15} color="#ef4444" />
            : isUpdate
              ? <DownloadCloud size={15} color="#38bdf8" />
              : t.kind === 'success'
                ? <CheckCircle2 size={15} color="#6366f1" />
                : <Info size={15} color="var(--accent-cyan)" />}
          <span>{t.message}</span>
          {isUpdate && (
            <span style={{
              fontSize: 10, fontWeight: 800, letterSpacing: '0.6px',
              color: '#38bdf8', backgroundColor: 'rgba(56,189,248,0.14)',
              padding: '2px 7px', borderRadius: 999, flexShrink: 0,
            }}>
              UPDATE
            </span>
          )}
        </div>
        );
      })}
    </div>
  );
};
