import React, { useEffect, useRef, useState } from 'react';
import { Search, ArrowRight, Play, User, Headphones, Volume2, Tv, ChevronDown, Check, Mic } from 'lucide-react';
import { MediaTrack } from '../types';
import { ytMusicService } from '../services/ytmusic';
import { audioEngine } from '../services/audioEngine';
import { startVoiceSearch, VoiceSearchSession } from '../services/voiceSearch';
import { SquareArt } from './SquareArt';
import { VirtualCableSetup } from './VirtualCableSetup';
import { useExitTransition } from './useExitTransition';

interface GlobalSearchProps {
  onSearchSubmit: (query: string) => void;
  onPlayTrack: (track: MediaTrack) => void;
  onTrackContextMenu?: (e: React.MouseEvent, track: MediaTrack) => void;
  placeholder?: string;
}

// Global command bar: search lives in the app chrome so it is reachable from
// every view, not just Home.
export const GlobalSearch: React.FC<GlobalSearchProps> = React.memo(({
  onSearchSubmit,
  onPlayTrack,
  onTrackContextMenu,
  placeholder = 'Search songs, artists, albums…',
}) => {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [tracks, setTracks] = useState<MediaTrack[]>([]);
  const [outputOpen, setOutputOpen] = useState(false);
  const [outputDevices, setOutputDevices] = useState<MediaDeviceInfo[]>([]);
  const [outputId, setOutputId] = useState(() => audioEngine.getOutputDeviceId());
  const [dualOutput, setDualOutput] = useState(() => audioEngine.isDualOutputEnabled());
  const [isListening, setIsListening] = useState(false);
  const [voiceNote, setVoiceNote] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const searchFormRef = useRef<HTMLFormElement>(null);
  const outputRef = useRef<HTMLDivElement>(null);
  const voiceSessionRef = useRef<VoiceSearchSession | null>(null);
  const voiceNoteTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      voiceSessionRef.current?.cancel();
      if (voiceNoteTimerRef.current) clearTimeout(voiceNoteTimerRef.current);
    };
  }, []);

  const showVoiceNote = (msg: string) => {
    setVoiceNote(msg);
    if (voiceNoteTimerRef.current) clearTimeout(voiceNoteTimerRef.current);
    voiceNoteTimerRef.current = setTimeout(() => {
      setVoiceNote(null);
      voiceNoteTimerRef.current = null;
    }, 4000);
  };

  const refreshOutputs = async () => {
    const devices = await audioEngine.listOutputDevices();
    setOutputDevices(devices);

    // A device saved by an older build may have been folded into the merged
    // "System default" entry. Fall back to default instead of leaving the
    // picker with nothing selected.
    const current = audioEngine.getOutputDeviceId();
    if (
      current !== 'default' &&
      devices.length > 0 &&
      devices.every(d => d.deviceId) &&
      !devices.some(d => d.deviceId === current)
    ) {
      await audioEngine.setOutputDevice('default');
      setOutputId('default');
    }
  };

  useEffect(() => {
    void refreshOutputs();
    const media = navigator.mediaDevices;
    if (!media?.addEventListener) return;
    const onChange = () => void refreshOutputs();
    media.addEventListener('devicechange', onChange);
    return () => media.removeEventListener('devicechange', onChange);
  }, []);

  useEffect(() => {
    if (!outputOpen) return;
    const onDocDown = (e: MouseEvent) => {
      if (outputRef.current && !outputRef.current.contains(e.target as Node)) {
        setOutputOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocDown);
    return () => document.removeEventListener('mousedown', onDocDown);
  }, [outputOpen]);

  // Clean Windows driver artifacts while preserving distinct device identity
  const cleanDeviceLabel = (label: string, isDefault = false) => {
    if (!label) return '';
    let clean = label.replace(/^(Default|Communications)\s*-\s*/i, '').trim();
    clean = clean.replace(/\(R\)/gi, '').replace(/\(TM\)/gi, '').replace(/\s+/g, ' ').trim();
    if (isDefault) {
      const baseName = clean.replace(/\s*\(.*\)\s*$/, '').trim();
      return baseName ? `System default — ${baseName}` : 'System default';
    }
    return clean;
  };

  const renderDeviceIcon = (label: string, size = 13) => {
    const l = (label || '').toLowerCase();
    if (l.includes('speaker')) {
      return <Volume2 size={size} style={{ opacity: 0.8 }} />;
    }
    if (l.includes('tv') || l.includes('hdmi') || l.includes('display') || l.includes('monitor')) {
      return <Tv size={size} style={{ opacity: 0.8 }} />;
    }
    return <Headphones size={size} style={{ opacity: 0.8 }} />;
  };

  const outputLabel = (device: MediaDeviceInfo, index: number) => {
    const isDefault = device.deviceId === 'default';
    const cleaned = cleanDeviceLabel(device.label || '', isDefault);
    if (cleaned) return cleaned;
    return isDefault ? 'System default' : `Output ${index + 1}`;
  };

  const currentOutputLabel = (() => {
    const device = outputDevices.find(d => d.deviceId === outputId);
    if (device) return outputLabel(device, outputDevices.indexOf(device));
    return outputId === 'default' ? 'System default' : 'Output device';
  })();

  const anim = useExitTransition(open && query.trim().length >= 2, 160);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setTracks([]);
      setLoading(false);
      return;
    }
    let alive = true;
    setLoading(true);
    const timeout = setTimeout(() => {
      ytMusicService
        .searchMerged(trimmed, (merged, isFinal) => {
          if (!alive) return;
          setTracks(merged.slice(0, 10));
          if (isFinal) setLoading(false);
        })
        .catch(() => {
          if (alive) setLoading(false);
        });
    }, 280);
    return () => {
      alive = false;
      clearTimeout(timeout);
    };
  }, [query]);

  // Close quick-search dropdown only when clicking outside BOTH the search form
  // and any open TrackContextMenu so right-clicking a result keeps the list visible.
  useEffect(() => {
    if (!open) return;
    const onDocDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (searchFormRef.current?.contains(target)) return;
      if (target.closest('[data-track-context-menu="true"]')) return;
      setOpen(false);
    };
    document.addEventListener('mousedown', onDocDown);
    return () => document.removeEventListener('mousedown', onDocDown);
  }, [open]);

  // "/" focuses search from anywhere, Escape leaves it.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const typing =
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);
      if (!typing && (e.key === '/' || (e.key.toLowerCase() === 'k' && (e.ctrlKey || e.metaKey)))) {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const submit = (value?: string) => {
    const q = (value ?? query).trim();
    if (!q) return;
    setOpen(false);
    setQuery(q);
    onSearchSubmit(q);
  };

  const handleVoiceSearch = async () => {
    if (isListening) {
      voiceSessionRef.current?.cancel();
      voiceSessionRef.current = null;
      setIsListening(false);
      return;
    }
    setOpen(false);
    setVoiceNote(null);
    setIsListening(true);
    const session = startVoiceSearch({
      onInterim: text => setQuery(text),
    });
    voiceSessionRef.current = session;
    const res = await session.done;
    if (voiceSessionRef.current === session) voiceSessionRef.current = null;
    setIsListening(false);
    if (res.text) {
      submit(res.text);
    } else if (!res.cancelled && res.error) {
      showVoiceNote(res.error);
    }
  };

  const artists = Array.from(
    tracks.reduce((map, t) => {
      const name = (t.artist || '').trim();
      if (name && name !== 'Unknown Artist' && !map.has(name)) {
        map.set(name, { name, artworkUrl: t.artworkUrl });
      }
      return map;
    }, new Map<string, { name: string; artworkUrl: string | null }>()).values()
  ).slice(0, 2);

  return (
    <div className="fq-topbar">
      <form
        ref={searchFormRef}
        className="fq-search"
        onSubmit={e => {
          e.preventDefault();
          submit();
        }}
      >
        <span className="fq-search-icon">
          <Search size={17} strokeWidth={2} />
        </span>

        <input
          ref={inputRef}
          type="text"
          value={query}
          placeholder={isListening ? 'Listening… speak a song or artist' : placeholder}
          onChange={e => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={e => {
            if (e.key === 'Escape') {
              if (isListening) {
                voiceSessionRef.current?.cancel();
                setIsListening(false);
                return;
              }
              setOpen(false);
              (e.target as HTMLInputElement).blur();
            }
          }}
          spellCheck={false}
          autoComplete="off"
        />

        <div className="fq-search-tail">
          <span className="fq-atmos-badge" style={{ height: '24px', pointerEvents: 'none' }} title="POWERED BY ORIGIN SOUNDS">
            <span>POWERED BY ORIGIN SOUNDS</span>
          </span>
          <button
            type="button"
            className={`fq-search-mic${isListening ? ' is-listening' : ''}`}
            onClick={() => void handleVoiceSearch()}
            title={isListening ? 'Stop voice search' : 'Search by voice'}
            aria-label={isListening ? 'Stop voice search' : 'Search by voice'}
            aria-pressed={isListening}
          >
            <Mic size={15} strokeWidth={2.2} />
          </button>
          <button type="submit" className="fq-search-go" title="Search">
            <ArrowRight size={16} strokeWidth={2.4} />
          </button>
        </div>

        {voiceNote && (
          <div className="fq-voice-note fq-voice-note-float" role="status" aria-live="polite">
            {voiceNote}
          </div>
        )}

        {anim.visible && (
          <div
            className="fq-suggest"
            style={anim.closing ? { animation: 'freqFadeScaleOut 0.14s ease forwards' } : undefined}
          >
            {artists.length > 0 && (
              <div style={{ display: 'flex', gap: '8px', padding: '12px 12px 2px' }}>
                {artists.map(a => (
                  <button
                    key={a.name}
                    type="button"
                    onClick={() => submit(a.name)}
                    className="fq-chip"
                    style={{ height: '30px', paddingRight: '12px' }}
                  >
                    {a.artworkUrl ? (
                      <SquareArt
                        src={a.artworkUrl}
                        alt={a.name}
                        style={{ width: '22px', height: '22px', borderRadius: '50%' }}
                      />
                    ) : (
                      <User size={13} />
                    )}
                    <span style={{ maxWidth: '150px', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {a.name}
                    </span>
                  </button>
                ))}
              </div>
            )}

            <div style={{ display: 'flex', flexDirection: 'column', padding: '6px' }}>
              {loading && tracks.length === 0 && (
                <div style={{ padding: '16px', fontSize: '12px', color: 'var(--text-muted)', textAlign: 'center' }}>
                  Finding matches…
                </div>
              )}

              {tracks.slice(0, 6).map(t => (
                <button
                  key={t.id}
                  type="button"
                  onMouseDown={e => { if (e.button === 2) e.preventDefault(); }}
                  onClick={() => {
                    setOpen(false);
                    onPlayTrack(t);
                  }}
                  onContextMenu={e => {
                    e.preventDefault();
                    onTrackContextMenu?.(e, t);
                  }}
                  className="fq-suggest-row"
                >
                  <SquareArt
                    src={t.artworkUrl}
                    videoId={t.id}
                    alt={t.title}
                    style={{ width: '38px', height: '38px', borderRadius: '9px', objectFit: 'cover', flexShrink: 0 }}
                  />
                  <span style={{ display: 'flex', flexDirection: 'column', flex: 1, minWidth: 0 }}>
                    <span
                      style={{
                        fontSize: '13px',
                        fontWeight: 600,
                        color: 'var(--text-primary)',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {t.title}
                    </span>
                    <span
                      style={{
                        fontSize: '11.5px',
                        color: 'var(--text-muted)',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {t.artist}
                    </span>
                  </span>
                  <Play size={14} color="var(--text-muted)" style={{ flexShrink: 0 }} />
                </button>
              ))}

              {!loading && tracks.length === 0 && (
                <div style={{ padding: '16px', fontSize: '12px', color: 'var(--text-muted)', textAlign: 'center' }}>
                  No quick matches — press Enter for full search
                </div>
              )}
            </div>
          </div>
        )}
      </form>

      <div className="fq-topbar-actions">
        <span className="fq-keyhint">
          <kbd>/</kbd>
          <span>to search</span>
        </span>
        <span className="fq-topbar-div" />

        <div className="fq-topbar-output" ref={outputRef}>
          <button
            type="button"
            onClick={() => {
              setOutputOpen(prev => !prev);
              if (!outputOpen) void refreshOutputs();
            }}
            className={`fq-topbar-party${outputOpen ? ' is-open' : ''}`}
            title={`Audio output — ${currentOutputLabel}`}
            aria-haspopup="menu"
            aria-expanded={outputOpen}
          >
            {renderDeviceIcon(currentOutputLabel, 14)}
            <span>{currentOutputLabel}</span>
            <ChevronDown
              size={12}
              style={{
                opacity: 0.7,
                transform: outputOpen ? 'rotate(180deg)' : 'none',
                transition: 'transform var(--transition-fast)',
              }}
            />
          </button>

          {outputOpen && (
            <div className="fq-output-menu" role="menu">
              <span className="fq-output-menu-head">Playback device</span>
              {outputDevices.length === 0 && (
                <span className="fq-output-empty">No audio outputs found. Connect a device and reopen.</span>
              )}
              {outputDevices.map((device, index) => {
                const label = outputLabel(device, index);
                const active = device.deviceId === outputId;
                return (
                  <button
                    key={device.deviceId || `out-${index}`}
                    type="button"
                    role="menuitemradio"
                    aria-checked={active}
                    className={`fq-output-item${active ? ' is-active' : ''}`}
                    onClick={async () => {
                      setOutputId(device.deviceId);
                      await audioEngine.setOutputDevice(device.deviceId);
                      // Virtual cables (VB-CABLE etc.): route this app session
                      // to the cable so voice apps can record the music.
                      if (audioEngine.isVirtualOutputLabel(outputLabel(device, index)) && window.electronAPI?.routeAppToDevice) {
                        await window.electronAPI.routeAppToDevice(outputLabel(device, index)).catch(() => {});
                      }
                      setOutputOpen(false);
                    }}
                  >
                    {renderDeviceIcon(label, 13)}
                    <span>{label}</span>
                    {active && <Check size={13} color="var(--accent-cyan)" />}
                  </button>
                );
              })}
              {(() => {
                const cable = outputDevices.find(d => audioEngine.isVirtualOutputLabel(outputLabel(d, 0)));
                if (!cable) return null;
                const cableLabel = outputLabel(cable, outputDevices.indexOf(cable));
                return (
                  <button
                    type="button"
                    role="menuitemcheckbox"
                    aria-checked={dualOutput}
                    className={`fq-output-item${dualOutput ? ' is-active' : ''}`}
                    onClick={async () => {
                      const next = !dualOutput;
                      setDualOutput(next);
                      await audioEngine.setDualOutput(next, cable.deviceId);
                      setOutputOpen(false);
                    }}
                  >
                    {renderDeviceIcon(cableLabel, 13)}
                    <span>Both outputs (headphones + {cableLabel})</span>
                    {dualOutput && <Check size={13} color="var(--accent-cyan)" />}
                  </button>
                );
              })()}
              <span className="fq-output-note">
                {outputDevices.some(d => audioEngine.isVirtualOutputLabel(outputLabel(d, 0)))
                  ? 'Virtual cable found: selecting it sends FreQ audio into the cable for voice apps. "Both outputs" keeps your headphones live too.'
                  : 'No virtual cable yet — set one up in one click, then pick it here.'}
              </span>
              <div style={{ padding: '2px 10px 8px' }}>
                <VirtualCableSetup compact />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
});
