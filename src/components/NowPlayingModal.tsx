import React, { Suspense, useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Shuffle,
  Repeat,
  Repeat1,
  Heart,
  ListMusic,
  ListPlus,
  PlusCircle,
  X,
  PanelRight,
  Timer,
  Share2,
} from 'lucide-react';
import { LyricsIcon } from './LyricsIcon';
import { AudioMode, MediaTrack, RepeatMode, TrackLyrics } from '../types';
import { AUTOPLAY_RADIO_MODES, AutoplayRadioMode } from '../services/autoplayEngine';
import { audioEngine } from '../services/audioEngine';
import { usePlaybackPosition } from '../services/playbackPosition';
import { fetchLyrics } from '../services/lyrics';
import { formatTime } from './PlayerBar';
import { FlatScrubber } from './FlatScrubber';
import { SquareArt } from './SquareArt';
import { SafeArtwork } from './SafeArtwork';
import { useDominantColor } from '../services/dominantColor';
import freqIcon from '../assets/freq-icon.png';
import { useExitTransition } from './useExitTransition';
import { useHyperMode } from '../services/powerMode';

const LyricalStageView = React.lazy(() =>
  import('../lyrics/LyricalStageView').then(m => ({ default: m.LyricalStageView })),
);

interface NowPlayingModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentTrack: MediaTrack | null;
  isPlaying: boolean;
  isLoading?: boolean;
  duration: number;
  audioMode: AudioMode;
  isShuffle: boolean;
  repeatMode: RepeatMode;
  isLiked: boolean;
  onPlayPause: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSeek: (seconds: number) => void;
  onToggleShuffle: () => void;
  onToggleRepeat: () => void;
  loopRange?: { start: number; end: number } | null;
  loopPendingStart?: number | null;
  onToggleLoopSection?: () => void;
  onToggleLike: () => void;
  onAudioModeChange: (mode: AudioMode) => void;
  onOpenAddToPlaylist: (track: MediaTrack) => void;
  onToggleQueue: () => void;
  queue?: MediaTrack[];
  queueIndex?: number;
  onSelectQueueTrack?: (index: number) => void;
  onRemoveQueueTrack?: (index: number) => void;
  onMoveQueueTrack?: (from: number, to: number) => void;
  volume?: number;
  isMuted?: boolean;
  sleepMode?: 'off' | 'timer' | 'end';
  sleepRemainingSec?: number;
  onSetSleep?: (minutes: number | null | 'end') => void;
  onShare?: () => void;
  onOpenArtist?: (artistName: string) => void;
  autoplayListenedCount?: number;
  onSaveAutoplayPlaylist?: () => void;
  autoplayRadioMode?: AutoplayRadioMode;
  onAutoplayRadioModeChange?: (mode: AutoplayRadioMode) => void;
}

const ModalTimeline: React.FC<{ duration: number; onSeek: (seconds: number) => void; loopRange?: { start: number; end: number } | null; loopPendingStart?: number | null }> = ({ duration, onSeek, loopRange = null, loopPendingStart = null }) => {
  const position = usePlaybackPosition();
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', width: '100%' }}>
      <FlatScrubber
        value={position}
        max={duration}
        height={6}
        loopRange={loopRange}
        loopPendingStart={loopPendingStart}
        ariaLabel="Seek track position"
        onSeek={v => onSeek(v)}
      />
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11.5px', color: 'var(--text-muted)', fontVariantNumeric: 'tabular-nums' }}>
        <span>{formatTime(position)}</span>
        <span>{formatTime(duration)}</span>
      </div>
    </div>
  );
};

export const NowPlayingModal: React.FC<NowPlayingModalProps> = ({
  isOpen,
  onClose,
  currentTrack,
  isPlaying,
  isLoading = false,
  duration,
  audioMode,
  isShuffle,
  repeatMode,
  isLiked,
  onPlayPause,
  onPrev,
  onNext,
  onSeek,
  onToggleShuffle,
  onToggleRepeat,
  loopRange = null,
  loopPendingStart = null,
  onToggleLoopSection,
  onToggleLike,
  onAudioModeChange,
  onOpenAddToPlaylist,
  onToggleQueue,
  queue = [],
  queueIndex = 0,
  onSelectQueueTrack,
  onRemoveQueueTrack,
  onMoveQueueTrack,
  volume = 0.85,
  isMuted = false,
  sleepMode = 'off',
  sleepRemainingSec = 0,
  onSetSleep,
  onShare,
  onOpenArtist,
  autoplayListenedCount = 0,
  onSaveAutoplayPlaylist,
  autoplayRadioMode = 'all',
  onAutoplayRadioModeChange,
}) => {
  const hyperMode = useHyperMode();
  const [showLyrics, setShowLyrics] = useState(false);
  const [showQueue, setShowQueue] = useState(false);
  const [showSleep, setShowSleep] = useState(false);
  const [lyrics, setLyrics] = useState<TrackLyrics | null>(null);
  const [isLyricsLoading, setIsLyricsLoading] = useState(false);
  const lyricsLookupRef = useRef<{ trackId: string; dur: number }>({ trackId: '', dur: 0 });
  const lyricsReqIdRef = useRef(0);

  // Fetch lyrics on track change, and re-match if real audio duration arrives (>6s off initial metadata).
  useEffect(() => {
    if (!currentTrack) {
      lyricsReqIdRef.current += 1;
      setLyrics(null);
      setIsLyricsLoading(false);
      lyricsLookupRef.current = { trackId: '', dur: 0 };
      return;
    }
    const targetDur = Math.round(duration || currentTrack.durationSeconds || 0);
    const prev = lyricsLookupRef.current;
    const trackChanged = prev.trackId !== currentTrack.id;
    const durationShifted = !trackChanged && targetDur > 0 && Math.abs(targetDur - prev.dur) > 6;
    if (!trackChanged && !durationShifted) return;

    lyricsLookupRef.current = { trackId: currentTrack.id, dur: targetDur };
    const reqId = ++lyricsReqIdRef.current;
    if (trackChanged) {
      setLyrics(null);
      setIsLyricsLoading(true);
    }

    // Hard fail-safe guard so UI can never stay stuck on "Finding lyrics…" if network hangs.
    const safetyTimer = window.setTimeout(() => {
      if (lyricsReqIdRef.current === reqId) setIsLyricsLoading(false);
    }, 8000);

    fetchLyrics(
      currentTrack.id,
      currentTrack.title,
      currentTrack.artist,
      currentTrack.album,
      targetDur || undefined,
      fast => {
        if (lyricsReqIdRef.current === reqId) {
          setLyrics(fast);
          setIsLyricsLoading(false);
        }
      }
    ).then(res => {
      if (lyricsReqIdRef.current === reqId) {
        if (res || trackChanged) setLyrics(res);
        setIsLyricsLoading(false);
      }
    }).catch(() => {
      if (lyricsReqIdRef.current === reqId) setIsLyricsLoading(false);
    }).finally(() => {
      window.clearTimeout(safetyTimer);
    });

    return () => {
      window.clearTimeout(safetyTimer);
    };
  }, [currentTrack?.id, duration]);

  const { visible: modalVisible, closing: modalClosing } = useExitTransition(isOpen, 220);
  const { visible: panelVisible, closing: panelClosing } = useExitTransition(showQueue, 240);
  const artDominant = useDominantColor(currentTrack?.artworkUrl || null, currentTrack?.title || 'freq');
  if (!modalVisible || !currentTrack) return null;

  const upcoming = queue.slice(queueIndex + 1);
  const contextLabel = autoplayListenedCount > 0
    ? `Autoplay · ${autoplayRadioMode === 'all' ? 'All' : autoplayRadioMode === 'familiar' ? 'Familiar' : autoplayRadioMode === 'discover' ? 'Discover' : autoplayRadioMode === 'popular' ? 'Popular' : 'Deep cuts'}`
    : (currentTrack.album && currentTrack.album !== 'Single' ? currentTrack.album : 'Up next');

  const flavors: { id: AudioMode; label: string }[] = [
    { id: 'SNR', label: 'SnR' },
    { id: 'NORMAL', label: 'Normal' },
    { id: 'NIGHTCORE', label: 'Nightcore' },
  ];

  return (
    <div
      className={`fq-np-root${showLyrics ? ' is-lyrics-mode' : ''}`}
      style={{
        position: 'fixed',
        top: 'var(--titlebar-height)',
        left: 0,
        right: 0,
        bottom: 0,
        zIndex: 9000,
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        animation: modalClosing
          ? 'freqSlideDownOut 0.2s ease'
          : 'freqSlideUp 0.3s cubic-bezier(0.16, 1, 0.3, 1)',
      }}
    >
      {showLyrics ? (
        <Suspense fallback={<div className="fq-np-fallback" style={{ width: '100%', height: '100%' }} />}>
          <LyricalStageView
            track={currentTrack}
            lyrics={lyrics}
            isLyricsLoading={isLyricsLoading}
            isPlaying={isPlaying}
            duration={duration}
            onPlayPause={onPlayPause}
            onPrev={onPrev}
            onNext={onNext}
            onSeek={onSeek}
            onCloseLyrics={() => setShowLyrics(false)}
            onCollapsePlayer={onClose}
          />
        </Suspense>
      ) : (
      <>
      {/* 1. Blurred artwork atmosphere (always underneath so seeking into the 10s slice never flashes black) */}
      {currentTrack.artworkUrl && (
        <div
          className="np-atmosphere"
          style={{
            position: 'absolute',
            top: '-25%',
            left: '-20%',
            width: '140%',
            height: '150%',
            backgroundImage: `url(${currentTrack.artworkUrl})`,
            backgroundSize: 'cover',
            backgroundPosition: 'center',
            transform: 'scale(1.12)',
            zIndex: 1,
            pointerEvents: 'none',
          }}
        />
      )}

      {/* Fine grain + vignette */}
      <div
        className="np-vignette"
        style={{
          position: 'absolute',
          inset: 0,
          zIndex: 3,
          pointerEvents: 'none',
        }}
      />

      {/* Readability scrim */}
      <div
        className="np-scrim"
        style={{
          position: 'absolute',
          inset: 0,
          zIndex: 4,
          pointerEvents: 'none',
        }}
      />

      {/* Foreground content */}
      <div
        style={{
          position: 'relative',
          zIndex: 10,
          display: 'flex',
          flexDirection: 'column',
          height: '100%',
          minHeight: 0,
          padding: '14px 32px 26px 32px',
          animation: 'freqRiseIn 0.32s cubic-bezier(0.16, 1, 0.3, 1)',
        }}
      >
        {/* Header */}
        <div style={{ position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px', flexShrink: 0, minHeight: '40px' }}>
          <button
            onClick={onClose}
            title="Collapse player"
            className="np-icon-btn"
          >
            <ChevronDown size={19} />
          </button>

          <div style={{ position: 'absolute', left: '50%', top: '50%', transform: 'translate(-50%, -50%)', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '3px', pointerEvents: 'none' }}>
            <span className="fq-kicker" style={{ fontSize: '10px', color: 'var(--text-muted)' }}>Now playing</span>
            <span style={{ fontSize: '12.5px', fontWeight: 560, letterSpacing: '-0.005em', color: 'var(--text-secondary)', maxWidth: '320px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {contextLabel}
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
            <button
              onClick={onToggleLike}
              title={isLiked ? 'Liked' : 'Like'}
              className={`np-icon-btn${isLiked ? ' is-liked' : ''}`}
            >
              <Heart
                key={String(isLiked)}
                size={17}
                fill={isLiked ? 'currentColor' : 'transparent'}
                style={{ animation: 'freqHeartPop 0.3s cubic-bezier(0.16, 1, 0.3, 1)' }}
              />
            </button>
            <button
              onClick={() => setShowLyrics(v => !v)}
              title={showLyrics ? 'Hide lyrics' : 'Show lyrics'}
              className={`np-icon-btn${showLyrics ? ' is-active' : ''}`}
            >
              <LyricsIcon size={17} />
            </button>
            <button
              onClick={() => onOpenAddToPlaylist(currentTrack)}
              title="Add to playlist"
              className="np-icon-btn"
            >
              <PlusCircle size={17} />
            </button>
            <button
              onClick={() => setShowQueue((v: boolean) => !v)}
              title={showQueue ? 'Hide up next' : 'Up next'}
              className={`np-icon-btn${showQueue ? ' is-active' : ''}`}
            >
              <PanelRight size={17} />
            </button>
            {onShare && (
              <button
                onClick={onShare}
                title="Save share card"
                className="np-icon-btn"
              >
                <Share2 size={17} />
              </button>
            )}
          </div>
        </div>

        {/* Body */}
        <div className="np-body">
          <div className="np-left">
            {/* Artwork */}
            <div
              key={currentTrack.id + (showLyrics ? '-lyrics' : '')}
              className={showLyrics ? 'np-lyrics' : 'np-art-frame'}
              style={showLyrics ? {
                width: 'clamp(280px, 46vh, 440px)',
                height: 'clamp(280px, 46vh, 440px)',
                flexShrink: 0,
                animation: 'freqFadeIn 0.25s ease',
              } : {
                width: 'clamp(280px, 46vh, 440px)',
                height: 'clamp(280px, 46vh, 440px)',
                flexShrink: 0,
                borderRadius: '20px',
                overflow: 'hidden',
                position: 'relative',
                transform: isPlaying ? 'scale(1)' : 'scale(0.94)',
                transition: 'transform 0.42s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 0.42s ease',
                boxShadow: isPlaying
                  ? `0 28px 64px rgba(0, 0, 0, 0.56), 0 0 80px -24px ${artDominant}`
                  : '0 16px 34px rgba(0, 0, 0, 0.42)',
                animation: 'freqArtIn 0.35s cubic-bezier(0.16, 1, 0.3, 1)',
              }}
            >
              {currentTrack.artworkUrl ? (
                <>
                  <div
                    className="np-art-glow"
                    style={{
                      position: 'absolute',
                      inset: 0,
                      width: '100%',
                      height: '100%',
                      transform: 'scale(1.25)',
                      pointerEvents: 'none',
                    }}
                  >
                    <SafeArtwork
                      src={currentTrack.artworkUrl}
                      videoId={currentTrack.id}
                      alt=""
                      style={{
                        width: '100%',
                        height: '100%',
                        objectFit: 'cover',
                      }}
                    />
                  </div>
                  <SafeArtwork src={currentTrack.artworkUrl} videoId={currentTrack.id} alt={currentTrack.title} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} />
                </>
              ) : (
                <img
                  src={freqIcon}
                  alt="FreQ"
                  style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                />
              )}
            </div>

            {/* Title + artist */}
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', overflow: 'hidden', width: '100%', gap: '5px', padding: '2px 0' }}>
              <h2 className="np-title" style={{ fontFamily: 'var(--font-serif)', fontSize: 'clamp(26px, 3.4vh, 36px)', fontWeight: 400, lineHeight: 1.02, letterSpacing: '-0.02em', textAlign: 'center', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '100%' }}>
                {currentTrack.title}
              </h2>
              <span
                className={onOpenArtist && currentTrack.artist ? 'fq-artist-link' : undefined}
                onClick={
                  onOpenArtist && currentTrack.artist
                    ? () => {
                        onClose();
                        onOpenArtist(currentTrack.artist);
                      }
                    : undefined
                }
                style={{ fontSize: '12.5px', color: 'var(--text-muted)', fontWeight: 500, letterSpacing: '0.005em' }}
              >
                {currentTrack.artist}
              </span>
            </div>

            {/* Timeline */}
            <ModalTimeline duration={duration} onSeek={onSeek} loopRange={loopRange} loopPendingStart={loopPendingStart} />

            {/* Primary controls — 1fr | auto | 1fr so the play button sits on
                the exact horizontal centre of the panel regardless of how many
                secondary controls live on each side. */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr auto 1fr', alignItems: 'center', padding: '2px 0' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', paddingRight: '24px' }}>
                <button
                  onClick={onToggleShuffle}
                  title={isShuffle ? 'Shuffle on' : 'Shuffle off'}
                  style={{
                    color: isShuffle ? 'var(--accent-cyan)' : 'var(--text-muted)',
                    transition: 'color 0.15s, transform 0.15s',
                  }}
                  onMouseEnter={e => { e.currentTarget.style.transform = 'scale(1.12)'; }}
                  onMouseLeave={e => { e.currentTarget.style.transform = 'scale(1)'; }}
                >
                  <Shuffle size={18} />
                </button>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '26px' }}>
                <button
                  onClick={onPrev}
                  title="Previous"
                  style={{ color: 'var(--text-primary)', transition: 'transform 0.1s' }}
                  onMouseDown={e => { e.currentTarget.style.transform = 'scale(0.9)'; }}
                  onMouseUp={e => { e.currentTarget.style.transform = 'scale(1)'; }}
                >
                  <SkipBack size={24} fill="currentColor" />
                </button>

                <button
                  onClick={onPlayPause}
                  title={isPlaying ? 'Pause' : 'Play'}
                  className="np-play-btn"
                >
                  {isLoading ? (
                    <div style={{ width: '27px', height: '27px', borderRadius: '50%', border: '3px solid rgba(var(--ink-rgb), 0.24)', borderTopColor: 'currentColor', animation: 'freqSpin 0.8s linear infinite' }} />
                  ) : isPlaying ? (
                    <Pause size={27} fill="currentColor" />
                  ) : (
                    <Play size={27} fill="currentColor" style={{ marginLeft: '3px' }} />
                  )}
                </button>

                <button
                  onClick={onNext}
                  title="Next"
                  style={{ color: 'var(--text-primary)', transition: 'transform 0.1s' }}
                  onMouseDown={e => { e.currentTarget.style.transform = 'scale(0.9)'; }}
                  onMouseUp={e => { e.currentTarget.style.transform = 'scale(1)'; }}
                >
                  <SkipForward size={24} fill="currentColor" />
                </button>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-start', gap: '24px', paddingLeft: '24px' }}>
                <button
                  onClick={onToggleRepeat}
                  title={`Repeat: ${repeatMode}`}
                  style={{
                    color: repeatMode !== 'OFF' ? 'var(--accent-cyan)' : 'var(--text-muted)',
                    transition: 'color 0.15s, transform 0.15s',
                  }}
                  onMouseEnter={e => { e.currentTarget.style.transform = 'scale(1.12)'; }}
                  onMouseLeave={e => { e.currentTarget.style.transform = 'scale(1)'; }}
                >
                  {repeatMode === 'ONE' ? <Repeat1 size={20} /> : <Repeat size={20} />}
                </button>

                <button
                  onClick={() => onToggleLoopSection?.()}
                  title={
                    loopRange
                      ? `Looping ${formatTime(loopRange.start)} to ${formatTime(loopRange.end)}. Click to clear`
                      : loopPendingStart !== null && loopPendingStart !== undefined
                        ? `Loop start set at ${formatTime(loopPendingStart)}. Click to set the end`
                        : 'Loop a section: click to set the start, click again to set the end'
                  }
                  aria-pressed={!!loopRange}
                  aria-label="Loop section"
                  style={{
                    color: loopRange ? 'var(--accent-cyan)' : loopPendingStart !== null && loopPendingStart !== undefined ? '#f59e0b' : 'var(--text-muted)',
                    transition: 'color 0.15s, transform 0.15s',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                  onMouseEnter={e => { e.currentTarget.style.transform = 'scale(1.12)'; }}
                  onMouseLeave={e => { e.currentTarget.style.transform = 'scale(1)'; }}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', minWidth: '28px', height: '20px', padding: '0 5px', border: '1.5px solid currentColor', borderRadius: '999px', fontSize: '9.5px', fontWeight: 800, letterSpacing: '0.04em', fontVariantNumeric: 'tabular-nums' }}>A-B</span>
                </button>

                <div style={{ position: 'relative' }}>
                  <button
                    onClick={() => setShowSleep(v => !v)}
                    title={sleepMode === 'off' ? 'Sleep timer' : `Sleep: ${sleepMode === 'end' ? 'end of track' : formatTime(sleepRemainingSec) + ' left'}`}
                    style={{
                      color: sleepMode !== 'off' ? 'var(--text-primary)' : 'var(--text-muted)',
                      transition: 'color 0.15s, transform 0.15s',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '4px',
                    }}
                    onMouseEnter={e => { e.currentTarget.style.transform = 'scale(1.12)'; }}
                    onMouseLeave={e => { e.currentTarget.style.transform = 'scale(1)'; }}
                  >
                    <Timer size={18} />
                    {sleepMode === 'timer' && sleepRemainingSec > 0 && (
                      <span style={{ fontSize: '10.5px', fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
                        {formatTime(sleepRemainingSec)}
                      </span>
                    )}
                    {sleepMode === 'end' && (
                      <span style={{ fontSize: '10.5px', fontWeight: 700 }}>1</span>
                    )}
                  </button>
                {showSleep && (
                  <div
                    className="np-sleep-menu"
                    style={{
                      position: 'absolute',
                      bottom: 'calc(100% + 12px)',
                      left: '50%',
                      transform: 'translateX(-50%)',
                      borderRadius: '13px',
                      padding: '6px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '1px',
                      minWidth: '156px',
                      animation: 'freqRiseIn 0.2s ease',
                      zIndex: 30,
                    }}
                  >
                    {[
                      { label: 'Off', value: null as number | null | 'end' },
                      { label: '15 min', value: 15 as number | null | 'end' },
                      { label: '30 min', value: 30 as number | null | 'end' },
                      { label: '45 min', value: 45 as number | null | 'end' },
                      { label: '60 min', value: 60 as number | null | 'end' },
                      { label: 'End of track', value: 'end' as number | null | 'end' },
                    ].map(opt => {
                      const active = (opt.value === null && sleepMode === 'off') ||
                        (opt.value === 'end' && sleepMode === 'end');
                      return (
                        <button
                          key={opt.label}
                          onClick={() => { onSetSleep?.(opt.value); setShowSleep(false); }}
                          className={`np-sleep-opt${active ? ' is-active' : ''}`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                )}
                </div>
              </div>
            </div>

            {/* Audio flavor segmented control */}
            <div
              className="np-flavor-wrap"
              title={hyperMode ? 'Audio flavors bypassed in Hyper Mode' : undefined}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '2px', padding: '3px', borderRadius: '999px', opacity: hyperMode ? 0.42 : 1 }}
            >
              {flavors.map(f => {
                const active = !hyperMode && audioMode === f.id;
                return (
                  <button
                    key={f.id}
                    disabled={hyperMode}
                    onClick={() => onAudioModeChange(f.id)}
                    className={`np-flavor-btn${active ? ' is-active' : ''}`}
                    style={{ cursor: hyperMode ? 'not-allowed' : 'pointer' }}
                  >
                    {f.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Up Next panel */}
        {panelVisible && (
          <div
            className="np-queue"
            style={{
              position: 'absolute',
              right: '22px',
              top: '84px',
              bottom: '5vh',
              zIndex: 20,
              borderRadius: '20px',
              padding: '16px',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
              overflow: 'hidden',
              animation: panelClosing
                ? 'freqSlideOutRight 0.22s ease'
                : 'freqSlideInRight 0.3s cubic-bezier(0.16, 1, 0.3, 1)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', padding: '0 2px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <ListMusic size={14} color="var(--text-muted)" />
                <span className="fq-h3" style={{ fontSize: '14px' }}>Up next</span>
              </div>
              {autoplayListenedCount > 0 && onSaveAutoplayPlaylist && (
                <button
                  type="button"
                  className="fq-btn fq-btn-primary"
                  onClick={onSaveAutoplayPlaylist}
                  title={`Save the ${autoplayListenedCount} ${autoplayListenedCount === 1 ? 'song' : 'songs'} you listened to in autoplay as a playlist`}
                  style={{ height: '26px', padding: '0 9px', fontSize: '11px', gap: '5px' }}
                >
                  <ListPlus size={12} aria-hidden="true" />
                  Save ({autoplayListenedCount})
                </button>
              )}
            </div>

            {autoplayListenedCount > 0 && onAutoplayRadioModeChange && (
              <div
                role="group"
                aria-label="Autoplay radio tuner"
                style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap', padding: '0 2px' }}
              >
                {AUTOPLAY_RADIO_MODES.map(m => {
                  const active = autoplayRadioMode === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => onAutoplayRadioModeChange(m.id)}
                      className={active ? 'fq-btn fq-btn-primary' : 'fq-chip'}
                      style={{ height: '24px', padding: '0 9px', fontSize: '11px', cursor: 'pointer', borderRadius: '999px' }}
                    >
                      {m.label}
                    </button>
                  );
                })}
              </div>
            )}

            <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '2px', minHeight: 0, margin: '0 -4px', padding: '0 4px' }}>
              {upcoming.map((track, i) => {
                const actualIndex = queueIndex + 1 + i;
                const isFirst = i === 0;
                const isLast = i === upcoming.length - 1;
                return (
                  <div
                    key={`${track.id}_${actualIndex}`}
                    className="np-queue-row"
                    onClick={() => onSelectQueueTrack?.(actualIndex)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '10px',
                      padding: '7px 8px',
                      borderRadius: '10px',
                      cursor: 'pointer',
                      transition: 'background 0.15s ease',
                      animation: 'freqRiseIn 0.3s ease both',
                      animationDelay: `${Math.min(i, 12) * 30}ms`,
                    }}
                  >
                    <SquareArt
                      src={track.artworkUrl || freqIcon}
                      videoId={track.id}
                      alt={track.title}
                      fit="cover"
                      style={{ width: '34px', height: '34px', borderRadius: '8px', flexShrink: 0 }}
                    />
                    <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minWidth: 0 }}>
                      <span className="fq-ttitle" style={{ fontSize: '12.5px' }}>{track.title}</span>
                      <span className="fq-tsub">{track.artist}</span>
                    </div>
                    <span className="np-queue-time">
                      {formatTime(track.durationSeconds)}
                    </span>
                    {(onMoveQueueTrack || onRemoveQueueTrack) && (
                      <span className="np-queue-tools">
                        {onMoveQueueTrack && (
                          <>
                            <button
                              onClick={e => { e.stopPropagation(); if (!isFirst) onMoveQueueTrack(actualIndex, actualIndex - 1); }}
                              disabled={isFirst}
                              title="Move up"
                              className="fq-icon-btn"
                              style={{ width: '22px', height: '22px', borderRadius: '6px', flexShrink: 0, opacity: isFirst ? 0.25 : 1 }}
                            >
                              <ChevronUp size={13} />
                            </button>
                            <button
                              onClick={e => { e.stopPropagation(); if (!isLast) onMoveQueueTrack(actualIndex, actualIndex + 1); }}
                              disabled={isLast}
                              title="Move down"
                              className="fq-icon-btn"
                              style={{ width: '22px', height: '22px', borderRadius: '6px', flexShrink: 0, opacity: isLast ? 0.25 : 1 }}
                            >
                              <ChevronDown size={13} />
                            </button>
                          </>
                        )}
                        {onRemoveQueueTrack && (
                          <button
                            onClick={e => { e.stopPropagation(); onRemoveQueueTrack(actualIndex); }}
                            title="Remove"
                            className="fq-icon-btn"
                            style={{ width: '22px', height: '22px', borderRadius: '6px', flexShrink: 0 }}
                            onMouseEnter={e => { e.currentTarget.style.color = '#f87171'; }}
                            onMouseLeave={e => { e.currentTarget.style.color = ''; }}
                          >
                            <X size={13} />
                          </button>
                        )}
                      </span>
                    )}
                  </div>
                );
              })}
              {upcoming.length === 0 && (
                <div style={{
                  textAlign: 'center', padding: '30px 14px', borderRadius: '13px',
                  border: '1px dashed var(--line-strong)',
                  color: 'var(--text-muted)', fontSize: '12.5px', lineHeight: 1.6,
                }}>
                  Queue is empty.<br />Vibe autoplay will fill Up Next.
                </div>
              )}
            </div>
          </div>
        )}
      </div>
      </>
      )}
    </div>
  );
};
