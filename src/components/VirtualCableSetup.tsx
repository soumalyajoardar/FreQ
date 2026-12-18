import React, { useEffect, useState } from 'react';
import { Cable, Check, DownloadCloud, Loader2 } from 'lucide-react';
import { audioEngine } from '../services/audioEngine';

type CablePhase = 'idle' | 'download' | 'verify' | 'extract' | 'install' | 'done' | 'error';

const PHASE_LABEL: Record<string, string> = {
  download: 'Downloading VB-CABLE…',
  verify: 'Verifying package…',
  extract: 'Extracting…',
  install: 'Opening installer — accept the Windows prompt and finish the wizard, then reboot if asked.',
};

/**
 * One-click virtual-audio setup for party hosts (and anyone who wants to play
 * FreQ music into voice chat): detects a VB-CABLE-style device; when missing,
 * downloads the official signed package, verifies its checksum and launches
 * the installer elevated. After the reboot, the cable appears in the output
 * picker and FreQ routes to it automatically.
 */
export const VirtualCableSetup: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const [phase, setPhase] = useState<CablePhase>('idle');
  const [pct, setPct] = useState<number | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [hasCable, setHasCable] = useState<boolean | null>(null);

  useEffect(() => {
    let alive = true;
    const check = async () => {
      const devices = await audioEngine.listOutputDevices();
      if (!alive) return;
      setHasCable(!!audioEngine.findVirtualOutput(devices));
    };
    void check();
    const off = window.electronAPI?.onVbCableProgress?.(data => {
      setPct(data.pct);
      setPhase((data.phase as CablePhase) || 'idle');
      if (data.phase === 'done') {
        setPhase('done');
        setTimeout(() => { void check(); }, 1500);
      }
    });
    return () => {
      alive = false;
      off?.();
    };
  }, []);

  const install = async () => {
    setError(null);
    setPhase('download');
    setPct(0);
    try {
      const res = await window.electronAPI?.installVbCable?.();
      if (!res?.ok) {
        setPhase('error');
        setError(res?.error || 'Install failed');
        return;
      }
      setPhase('done');
      setTimeout(() => { void audioEngine.listOutputDevices().then(d => setHasCable(!!audioEngine.findVirtualOutput(d))); }, 2000);
    } catch (e: any) {
      setPhase('error');
      setError(e?.message || 'Install failed');
    }
  };

  if (hasCable) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', color: 'var(--text-secondary)' }}>
        <Check size={14} color="var(--accent-cyan)" />
        <span>Virtual cable detected — pick it in the audio output menu to play into voice chat.</span>
      </div>
    );
  }

  const busy = phase === 'download' || phase === 'verify' || phase === 'extract' || phase === 'install';
  const label = phase === 'done'
    ? 'Installer launched. Finish setup, reboot if asked, then select the cable in the output menu.'
    : phase === 'error'
      ? `Setup failed: ${error || 'unknown error'}`
      : busy
        ? `${PHASE_LABEL[phase] || 'Working…'}${phase === 'download' && pct != null ? ` ${pct}%` : ''}`
        : compact
          ? 'Set up virtual cable'
          : 'Play FreQ music into voice chat';
  const sub = compact
    ? ''
    : 'One click installs VB-CABLE (official package, checksum verified). Windows will ask for administrator permission, and a reboot may be required before the cable appears.';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
      <button
        type="button"
        className="fq-btn fq-btn-primary"
        onClick={install}
        disabled={busy}
        style={{ opacity: busy ? 0.65 : 1 }}
        title="Downloads the official VB-CABLE driver, verifies it, and launches the installer"
      >
        {busy ? <Loader2 size={14} style={{ animation: 'freqSpin 0.8s linear infinite' }} /> : phase === 'done' ? <Check size={14} /> : <DownloadCloud size={14} />}
        <span>{label}</span>
      </button>
      {sub && <span style={{ fontSize: '11.5px', color: 'var(--text-muted)', lineHeight: 1.5 }}>{sub}</span>}
      {phase === 'install' && (
        <span style={{ fontSize: '11.5px', color: 'var(--text-muted)', lineHeight: 1.5 }}>
          <Cable size={12} style={{ verticalAlign: '-2px', marginRight: '4px' }} />
          After reboot, open the output menu (top bar) and choose the cable; FreQ will route there.
        </span>
      )}
    </div>
  );
};
