import React, { useEffect, useRef, useState } from 'react';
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
  PlusCircle,
  X,
  PanelRight,
  Timer,
  Share2,
} from 'lucide-react';
import { LyricsIcon } from './LyricsIcon';
import { AudioMode, MediaTrack, RepeatMode, TrackLyrics } from '../types';
import { audioEngine } from '../services/audioEngine';
import { usePlaybackPosition } from '../services/playbackPosition';
import { fetchLyrics } from '../services/lyrics';
import { formatTime } from './PlayerBar';
import { FlatScrubber } from './FlatScrubber';
import { SquareArt } from './SquareArt';
import { SafeArtwork } from './SafeArtwork';
import freqIcon from '../assets/freq-icon.png';
import { useExitTransition } from './useExitTransition';
import { LyricalStageView } from '../lyrics/LyricalStageView';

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
}

const ModalTimeline: React.FC<{ duration: number; onSeek: (seconds: number) => void }> = ({ duration, onSeek }) => {
  const position = usePlaybackPosition();
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', width: '100%' }}>
      <FlatScrubber
        value={position}
        max={duration}
        height={6}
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
}) => {
  const [showLyrics, setShowLyrics] = useState(false);
  const [showQueue, setShowQueue] = useState(false);
  const [showSleep, setShowSleep] = useState(false);
  const [canvasOn, setCanvasOn] = useState(false);
  const [canvasUrl, setCanvasUrl] = useState<string | null>(null);
  const [canvasLoading, setCanvasLoading] = useState(false);
  const [canvasFailed, setCanvasFailed] = useState(false);
  const [canvasReady, setCanvasReady] = useState(false);
  const canvasVideoRef = useRef<HTMLVideoElement>(null);
  const canvasLoopRef = useRef<{ start: number; end: number }>({ start: 0, end: 10 });
  const [lyrics, setLyrics] = useState<TrackLyrics | null>(null);
  const [isLyricsLoading, setIsLyricsLoading] = useState(false);

  // Fetch / clear looping video canvas in background when enabled via clicking thumbnail.
  useEffect(() => {
    if (!isOpen || showLyrics || !canvasOn || !currentTrack) {
      return;
    }
    let alive = true;
    setCanvasLoading(true);
    setCanvasFailed(false);
    setCanvasReady(false);
    setCanvasUrl(null);
    window.electronAPI?.getCanvasVideo?.({
      videoId: currentTrack.id,
      title: currentTrack.title,
      artist: currentTrack.artist,
    }).then(res => {
      if (!alive) return;
      if (res?.videoUrl) {
        setCanvasUrl(res.videoUrl);
        setCanvasFailed(false);
      } else {
        setCanvasUrl(null);
        setCanvasFailed(true);
      }
      setCanvasLoading(false);
    }).catch(() => {
      if (!alive) return;
      setCanvasUrl(null);
      setCanvasFailed(true);
      setCanvasLoading(false);
    });
    return () => {
      alive = false;
    };
  }, [isOpen, showLyrics, canvasOn, currentTrack?.id]);

  // Keep canvas video synchronized with playback & window visibility (0 idle decode CPU).
  useEffect(() => {
    const vid = canvasVideoRef.current;
    if (!vid || !canvasOn || !canvasUrl || showLyrics || !isOpen) return;
    const sync = () => {
      if (isPlaying && !document.hidden) {
        vid.play().catch(() => {});
      } else {
        vid.pause();
      }
    };
    sync();
    document.addEventListener('visibilitychange', sync);
    return () => document.removeEventListener('visibilitychange', sync);
  }, [isPlaying, canvasOn, canvasUrl, showLyrics, isOpen]);
  const lyricsLookupRef = useRef<{ trackId: string; dur: number }>({ trackId: '', dur: 0 });

  // Fetch lyrics on track change, and re-match if real audio duration arrives (>6s off initial metadata).
  useEffect(() => {
    if (!currentTrack) {
      setLyrics(null);
      lyricsLookupRef.current = { trackId: '', dur: 0 };
      return;
    }
    const targetDur = Math.round(duration || currentTrack.durationSeconds || 0);
    const prev = lyricsLookupRef.current;
    const trackChanged = prev.trackId !== currentTrack.id;
    const durationShifted = !trackChanged && targetDur > 0 && Math.abs(targetDur - prev.dur) > 6;
    if (!trackChanged && !durationShifted) return;

    lyricsLookupRef.current = { trackId: currentTrack.id, dur: targetDur };
    let isMounted = true;
    if (trackChanged) setIsLyricsLoading(true);
    fetchLyrics(
      currentTrack.id,
      currentTrack.title,
      currentTrack.artist,
      currentTrack.album,
      targetDur || undefined,
      fast => {
        if (isMounted) {
          setLyrics(fast);
          setIsLyricsLoading(false);
        }
      }
    ).then(res => {
      if (isMounted) {
        setLyrics(res);
        setIsLyricsLoading(false);
      }
    }).catch(() => {
      if (isMounted) setIsLyricsLoading(false);
    });
    return () => {
      isMounted = false;
    };
  }, [currentTrack?.id, duration]);

  const { visible: modalVisible, closing: modalClosing } = useExitTransition(isOpen, 220);
  const { visible: panelVisible, closing: panelClosing } = useExitTransition(showQueue, 240);
  if (!modalVisible || !currentTrack) return null;

  const upcoming = queue.slice(queueIndex + 1);

  const iconBtn: React.CSSProperties = {
    width: '40px',
    height: '40px',
    borderRadius: '12px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    background: 'linear-gradient(165deg, rgba(255, 255, 255, 0.14) 0%, rgba(255, 255, 255, 0.04) 48%, rgba(255, 255, 255, 0.08) 100%)',
    border: '1px solid rgba(255, 255, 255, 0.18)',
    boxShadow: 'inset 0 1px 0 rgba(255, 255, 255, 0.28), inset 0 -1px 0 rgba(0, 0, 0, 0.28), 0 6px 18px rgba(0, 0, 0, 0.24)',
    color: 'var(--text-secondary)',
    transition: 'background 0.15s ease, color 0.15s ease, border-color 0.15s ease, transform 0.15s ease',
  };

  const iconBtnActive: React.CSSProperties = {
    ...iconBtn,
    background: 'linear-gradient(160deg, rgba(255, 255, 255, 0.98) 0%, rgba(236, 236, 242, 0.92) 100%)',
    borderColor: 'rgba(255, 255, 255, 0.65)',
    boxShadow: 'inset 0 1px 0 #ffffff, 0 8px 22px rgba(255, 255, 255, 0.18)',
    color: '#08080c',
  };

  const hoverOn = (e: React.MouseEvent<HTMLButtonElement>, active = false) => {
    if (active) return;
    e.currentTarget.style.background = 'linear-gradient(165deg, rgba(255, 255, 255, 0.22) 0%, rgba(255, 255, 255, 0.07) 48%, rgba(255, 255, 255, 0.12) 100%)';
    e.currentTarget.style.color = '#fff';
    e.currentTarget.style.borderColor = 'rgba(255, 255, 255, 0.28)';
  };
  const hoverOff = (e: React.MouseEvent<HTMLButtonElement>, active = false) => {
    if (active) return;
    e.currentTarget.style.background = 'linear-gradient(165deg, rgba(255, 255, 255, 0.14) 0%, rgba(255, 255, 255, 0.04) 48%, rgba(255, 255, 255, 0.08) 100%)';
    e.currentTarget.style.color = 'var(--text-secondary)';
    e.currentTarget.style.borderColor = 'rgba(255, 255, 255, 0.16)';
  };

  const flavors: { id: AudioMode; label: string }[] = [
    { id: 'SNR', label: 'SnR' },
    { id: 'NORMAL', label: 'Normal' },
    { id: 'NIGHTCORE', label: 'Nightcore' },
  ];

  return (
    <div
      style={{
        position: 'fixed',
        top: 'var(--titlebar-height)',
        left: 0,
        right: 0,
        bottom: 0,
        zIndex: 9000,
        display: 'flex',
        flexDirection: 'column',
        backgroundColor: '#07070a',
        overflow: 'hidden',
        animation: modalClosing
          ? 'freqSlideDownOut 0.2s ease'
          : 'freqSlideUp 0.3s cubic-bezier(0.16, 1, 0.3, 1)',
      }}
    >
      {showLyrics ? (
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
            filter: 'blur(58px) brightness(0.58) saturate(1.35)',
            transform: 'scale(1.12)',
            zIndex: 1,
            pointerEvents: 'none',
          }}
        />
      )}

      {/* Looping 10-second middle segment Video Canvas */}
      {canvasOn && canvasUrl && (
        <video
          ref={canvasVideoRef}
          key={canvasUrl}
          src={canvasUrl}
          autoPlay
          loop
          muted
          playsInline
          onLoadedMetadata={e => {
            const vid = e.currentTarget;
            const dur = vid.duration;
            if (Number.isFinite(dur) && dur > 10.5) {
              const start = Math.max(0, Math.min(dur - 10.5, dur * 0.42));
              canvasLoopRef.current = { start, end: start + 10 };
              if (Math.abs(vid.currentTime - start) > 0.3) {
                vid.currentTime = start;
              } else {
                setCanvasReady(true);
              }
            } else {
              canvasLoopRef.current = { start: 0, end: Number.isFinite(dur) ? dur : 10 };
              setCanvasReady(true);
            }
          }}
          onSeeked={() => setCanvasReady(true)}
          onTimeUpdate={e => {
            const vid = e.currentTarget;
            const { start, end } = canvasLoopRef.current;
            if (Number.isFinite(vid.duration) && vid.duration > 10.5 && vid.currentTime >= end) {
              vid.currentTime = start;
              if (isPlaying && !document.hidden && vid.paused) {
                vid.play().catch(() => {});
              }
            }
          }}
          onError={() => {
            setCanvasUrl(null);
            setCanvasReady(false);
            setCanvasFailed(true);
          }}
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            filter: 'brightness(0.62) saturate(1.18)',
            transform: 'scale(1.04)',
            opacity: canvasReady ? 1 : 0,
            transition: 'opacity 0.45s ease',
            zIndex: 2,
            pointerEvents: 'none',
          }}
        />
      )}

      {/* Fine grain + vignette */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background: canvasOn && canvasUrl
            ? 'linear-gradient(180deg, rgba(6,6,10,0.52) 0%, rgba(6,6,10,0.22) 45%, rgba(6,6,10,0.72) 100%)'
            : 'radial-gradient(120% 90% at 50% 0%, rgba(255,255,255,0.06), transparent 62%), radial-gradient(100% 100% at 50% 100%, rgba(0,0,0,0.42), transparent 62%)',
          zIndex: 3,
          pointerEvents: 'none',
        }}
      />

      {/* Readability scrim */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          backgroundColor: canvasOn && canvasUrl ? 'rgba(7, 7, 10, 0.14)' : 'rgba(7, 7, 10, 0.28)',
          backdropFilter: canvasOn && canvasUrl ? 'none' : 'blur(6px)',
          WebkitBackdropFilter: canvasOn && canvasUrl ? 'none' : 'blur(6px)',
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
            style={iconBtn}
            onMouseEnter={e => hoverOn(e)}
            onMouseLeave={e => hoverOff(e)}
          >
            <ChevronDown size={19} />
          </button>

          <div style={{ position: 'absolute', left: '50%', top: '50%', transform: 'translate(-50%, -50%)', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '3px', pointerEvents: 'none' }}>
            <span className="fq-kicker" style={{ fontSize: '9px', color: 'var(--text-muted)' }}>Now playing</span>
            <span style={{ fontSize: '12px', fontWeight: 560, letterSpacing: '-0.005em', color: 'var(--text-secondary)' }}>
              FreQ · High fidelity
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
            <button
              onClick={onToggleLike}
              title={isLiked ? 'Liked' : 'Like'}
              style={{
                ...iconBtn,
                color: isLiked ? 'var(--accent-cyan)' : 'var(--text-secondary)',
                borderColor: isLiked ? 'rgba(var(--accent-rgb), 0.42)' : 'rgba(255, 255, 255, 0.16)',
                background: isLiked
                  ? 'linear-gradient(165deg, rgba(var(--accent-rgb), 0.24) 0%, rgba(var(--accent-rgb), 0.1) 100%)'
                  : iconBtn.background,
              }}
              onMouseEnter={e => { if (!isLiked) hoverOn(e); }}
              onMouseLeave={e => { if (!isLiked) hoverOff(e); }}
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
              style={showLyrics ? iconBtnActive : iconBtn}
              onMouseEnter={e => hoverOn(e, showLyrics)}
              onMouseLeave={e => hoverOff(e, showLyrics)}
            >
              <LyricsIcon size={17} />
            </button>
            <button
              onClick={() => onOpenAddToPlaylist(currentTrack)}
              title="Add to playlist"
              style={iconBtn}
              onMouseEnter={e => hoverOn(e)}
              onMouseLeave={e => hoverOff(e)}
            >
              <PlusCircle size={17} />
            </button>
            <button
              onClick={() => setShowQueue((v: boolean) => !v)}
              title={showQueue ? 'Hide up next' : 'Up next'}
              style={showQueue ? iconBtnActive : iconBtn}
              onMouseEnter={e => hoverOn(e, showQueue)}
              onMouseLeave={e => hoverOff(e, showQueue)}
            >
              <PanelRight size={17} />
            </button>
            {onShare && (
              <button
                onClick={onShare}
                title="Save share card"
                style={iconBtn}
                onMouseEnter={e => hoverOn(e)}
                onMouseLeave={e => hoverOff(e)}
              >
                <Share2 size={17} />
              </button>
            )}
          </div>
        </div>

        {/* Body */}
        <div className="np-body">
          <div className="np-left">
            {/* Artwork (click thumbnail to toggle looping Video Canvas background) */}
            <div
              key={currentTrack.id + (showLyrics ? '-lyrics' : '')}
              className={showLyrics ? 'np-lyrics' : undefined}
              onClick={showLyrics ? undefined : () => setCanvasOn(v => !v)}
              title={showLyrics ? undefined : (canvasOn ? 'Hide video canvas (click thumbnail)' : 'Show video canvas in background (click thumbnail)')}
              style={showLyrics ? {
                width: 'clamp(260px, 42vh, 400px)',
                height: 'clamp(260px, 42vh, 400px)',
                flexShrink: 0,
                animation: 'freqFadeIn 0.25s ease',
              } : {
                width: 'clamp(260px, 42vh, 400px)',
                height: 'clamp(260px, 42vh, 400px)',
                flexShrink: 0,
                borderRadius: '18px',
                overflow: 'hidden',
                position: 'relative',
                cursor: 'pointer',
                boxShadow: canvasOn && canvasUrl
                  ? '0 26px 72px rgba(0, 0, 0, 0.85), 0 0 0 1px rgba(var(--accent-rgb), 0.35)'
                  : '0 26px 64px rgba(0, 0, 0, 0.7)',
                border: '1px solid rgba(255, 255, 255, 0.14)',
                backgroundColor: '#101015',
                animation: 'freqArtIn 0.35s cubic-bezier(0.16, 1, 0.3, 1)',
              }}
            >
              {currentTrack.artworkUrl ? (
                <>
                  <SafeArtwork src={currentTrack.artworkUrl} videoId={currentTrack.id} alt="" style={{
                      position: 'absolute',
                      inset: 0,
                      width: '100%',
                      height: '100%',
                      objectFit: 'cover',
                      filter: 'blur(28px) brightness(0.65) saturate(1.4)',
                      transform: 'scale(1.25)',
                      pointerEvents: 'none',
                    }} />
                  <SafeArtwork src={currentTrack.artworkUrl} videoId={currentTrack.id} alt={currentTrack.title} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} />
                </>
              ) : (
                <img
                  src={freqIcon}
                  alt="FreQ"
                  style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                />
              )}
              {!showLyrics && (
                <span
                  style={{
                    position: 'absolute',
                    right: '10px',
                    bottom: '10px',
                    zIndex: 4,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    height: '24px',
                    padding: '0 9px',
                    borderRadius: '999px',
                    backgroundColor: 'rgba(8, 8, 12, 0.72)',
                    border: canvasOn ? '1px solid rgba(var(--accent-rgb), 0.45)' : '1px solid rgba(255, 255, 255, 0.16)',
                    color: canvasOn ? '#fff' : 'rgba(255, 255, 255, 0.78)',
                    fontSize: '10px',
                    fontWeight: 600,
                    letterSpacing: '0.02em',
                    pointerEvents: 'none',
                  }}
                >
                  <span
                    style={{
                      width: '6px',
                      height: '6px',
                      borderRadius: '50%',
                      backgroundColor: canvasLoading
                        ? '#facc15'
                        : canvasOn && canvasUrl
                          ? 'var(--accent-cyan)'
                          : canvasOn && canvasFailed
                            ? '#f87171'
                            : 'rgba(255, 255, 255, 0.45)',
                    }}
                  />
                  {canvasLoading ? 'Loading canvas…' : canvasOn && canvasFailed ? 'Canvas unavailable' : canvasOn ? 'Canvas' : 'Tap for Canvas'}
                </span>
              )}
            </div>

            {/* Title + artist */}
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', overflow: 'hidden', width: '100%', gap: '5px', padding: '2px 0' }}>
              <h2 style={{ fontFamily: 'var(--font-serif)', fontSize: 'clamp(26px, 3.4vh, 36px)', fontWeight: 400, lineHeight: 1.02, color: '#fff', letterSpacing: '-0.02em', textAlign: 'center', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '100%' }}>
                {currentTrack.title}
              </h2>
              <span style={{ fontSize: '12.5px', color: 'var(--text-muted)', fontWeight: 500, letterSpacing: '0.005em' }}>
                {currentTrack.artist}
              </span>
            </div>

            {/* Timeline */}
            <ModalTimeline duration={duration} onSeek={onSeek} />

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
                  style={{
                    width: '64px',
                    height: '64px',
                    borderRadius: '50%',
                    background:
                      'radial-gradient(120% 100% at 20% 0%, rgba(255, 255, 255, 0.32) 0%, transparent 56%), linear-gradient(145deg, rgba(var(--accent-rgb), 0.36) 0%, rgba(var(--accent-rgb), 0.16) 55%, rgba(255, 255, 255, 0.08) 100%)',
                    border: '1px solid rgba(var(--accent-rgb), 0.5)',
                    backdropFilter: 'blur(16px) saturate(180%)',
                    WebkitBackdropFilter: 'blur(16px) saturate(180%)',
                    color: '#ffffff',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    boxShadow:
                      'inset 0 1px 0 rgba(255, 255, 255, 0.52), inset 0 -1px 0 rgba(var(--accent-rgb), 0.24), inset 0 0 20px rgba(var(--accent-rgb), 0.18), 0 12px 30px rgba(var(--accent-rgb), 0.26)',
                    transition: 'transform 0.15s',
                  }}
                  onMouseEnter={e => { e.currentTarget.style.transform = 'scale(1.06)'; }}
                  onMouseLeave={e => { e.currentTarget.style.transform = 'scale(1)'; }}
                >
                  {isLoading ? (
                    <div style={{ width: '27px', height: '27px', borderRadius: '50%', border: '3px solid rgba(255, 255, 255, 0.26)', borderTopColor: '#ffffff', animation: 'freqSpin 0.8s linear infinite' }} />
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
                    style={{
                      position: 'absolute',
                      bottom: 'calc(100% + 12px)',
                      left: '50%',
                      transform: 'translateX(-50%)',
                      backgroundColor: 'rgba(12, 12, 17, 0.97)',
                      backdropFilter: 'blur(20px)',
                      WebkitBackdropFilter: 'blur(20px)',
                      border: '1px solid var(--line-strong)',
                      borderRadius: '13px',
                      padding: '6px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '1px',
                      minWidth: '156px',
                      boxShadow: '0 20px 48px rgba(0, 0, 0, 0.6)',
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
                          style={{
                            padding: '8px 11px',
                            borderRadius: '8px',
                            fontSize: '12.5px',
                            fontWeight: active ? 650 : 500,
                            color: active ? '#fff' : 'var(--text-secondary)',
                            backgroundColor: active ? 'rgba(255, 255, 255, 0.08)' : 'transparent',
                            textAlign: 'left',
                          }}
                          onMouseEnter={e => { if (!active) e.currentTarget.style.backgroundColor = 'rgba(255,255,255,0.05)'; }}
                          onMouseLeave={e => { if (!active) e.currentTarget.style.backgroundColor = 'transparent'; }}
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
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '2px', padding: '3px', borderRadius: '999px', border: '1px solid var(--line)', background: 'rgba(255, 255, 255, 0.035)' }}>
              {flavors.map(f => {
                const active = audioMode === f.id;
                return (
                  <button
                    key={f.id}
                    onClick={() => onAudioModeChange(f.id)}
                    style={{
                      padding: '5px 16px',
                      borderRadius: '999px',
                      fontSize: '11px',
                      fontWeight: 650,
                      letterSpacing: '-0.005em',
                      backgroundColor: active ? '#f2f2f4' : 'transparent',
                      color: active ? '#0a0a0f' : 'var(--text-muted)',
                      border: '1px solid transparent',
                      transition: 'all 0.15s ease',
                    }}
                    onMouseEnter={e => { if (!active) e.currentTarget.style.color = 'var(--text-primary)'; }}
                    onMouseLeave={e => { if (!active) e.currentTarget.style.color = 'var(--text-muted)'; }}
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
              backgroundColor: 'rgba(11, 11, 16, 0.94)',
              backdropFilter: 'blur(26px) saturate(150%)',
              WebkitBackdropFilter: 'blur(26px) saturate(150%)',
              border: '1px solid var(--line-strong)',
              boxShadow: '0 30px 80px rgba(0, 0, 0, 0.65)',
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
              <span className="fq-chip" style={{ height: '20px', fontSize: '9.5px' }}>{upcoming.length}</span>
            </div>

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
                    onMouseEnter={e => { e.currentTarget.style.backgroundColor = 'rgba(255, 255, 255, 0.055)'; }}
                    onMouseLeave={e => { e.currentTarget.style.backgroundColor = 'transparent'; }}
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
