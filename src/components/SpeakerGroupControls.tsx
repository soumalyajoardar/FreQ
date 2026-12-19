import React, { useEffect, useState } from 'react';
import { partyService, SpeakerChannel } from '../services/partyService';
import { Speaker, RefreshCw } from 'lucide-react';

/**
 * Speaker group controls (Listen Together): when enabled, the host's party
 * devices act as synchronized stereo speakers. Each device plays the same
 * track locally, started at a shared future instant (SPEAKER_SYNC), with
 * only gentle drift corrections afterwards. The host can assign each member
 * a Left / Right / Full channel; members hear only their channel.
 */
export const SpeakerGroupControls: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const [isHost, setIsHost] = useState<boolean>(partyService.getIsHost());
  const [speakerMode, setSpeakerMode] = useState<boolean>(partyService.isSpeakerMode());
  const [syncing, setSyncing] = useState(false);

  useEffect(() => {
    const unsub = partyService.subscribe(() => {
      setIsHost(partyService.getIsHost());
      setSpeakerMode(partyService.isSpeakerMode());
    });
    return unsub;
  }, []);

  if (!isHost) return null;

  const toggle = () => {
    partyService.setSpeakerMode(!speakerMode);
  };

  const syncNow = async () => {
    setSyncing(true);
    try {
      partyService.broadcastSpeakerSync();
    } finally {
      setTimeout(() => setSyncing(false), 800);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', alignItems: 'flex-end' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
        <button
          type="button"
          onClick={toggle}
          aria-pressed={speakerMode}
          className="fq-btn"
          title="Turn every device in this party into synced stereo speakers"
          style={{
            color: speakerMode ? 'var(--accent-cyan)' : 'var(--text-secondary)',
            borderColor: speakerMode ? 'rgba(var(--accent-rgb), 0.45)' : 'var(--line)',
            background: speakerMode ? 'rgba(var(--accent-rgb), 0.12)' : 'rgba(var(--ink-rgb), 0.03)',
          }}
        >
          <Speaker size={13} />
          <span>{speakerMode ? 'Speaker group on' : 'Speaker group'}</span>
        </button>
        <button
          type="button"
          className="fq-btn fq-btn-ghost"
          onClick={syncNow}
          disabled={syncing}
          title="Re-align every device to play in perfect sync"
          style={{ opacity: syncing ? 0.6 : 1 }}
        >
          <RefreshCw size={13} style={{ animation: syncing ? 'freqSpin 0.8s linear infinite' : undefined }} />
          <span>Sync now</span>
        </button>
      </div>
      {!compact && (
        <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
          Assign Left / Right / Full per person below. Everyone starts together, no weird sounds.
        </span>
      )}
    </div>
  );
};

/** Per-member channel picker shown to the host on each member row. */
export const SpeakerChannelPicker: React.FC<{ memberId: string; current?: SpeakerChannel }> = ({ memberId, current }) => {
  const [value, setValue] = useState<SpeakerChannel>(current || 'full');
  useEffect(() => setValue(current || 'full'), [current]);
  const options: { id: SpeakerChannel; label: string }[] = [
    { id: 'left', label: 'L' },
    { id: 'right', label: 'R' },
    { id: 'full', label: 'Full' },
  ];
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '2px', padding: '2px', borderRadius: '8px', background: 'rgba(var(--ink-rgb), 0.08)' }} role="group" aria-label="Speaker channel">
      {options.map(opt => {
        const active = value === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            aria-pressed={active}
            title={opt.id === 'full' ? 'Full stereo' : opt.id === 'left' ? 'Left speaker' : 'Right speaker'}
            onClick={() => {
              setValue(opt.id);
              partyService.setMemberSpeakerChannel(memberId, opt.id);
            }}
            style={{
              height: '22px',
              padding: '0 8px',
              borderRadius: '6px',
              fontSize: '10px',
              fontWeight: 700,
              cursor: 'pointer',
              border: 'none',
              color: active ? 'var(--accent-ink)' : 'var(--text-muted)',
              background: active ? 'var(--accent-cyan)' : 'transparent',
            }}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
};
