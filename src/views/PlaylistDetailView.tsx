import React from 'react';
import { ArrowLeft, Play, Shuffle, Heart, Trash2, Music, ChevronUp, ChevronDown, ListPlus, Camera, X, Ban, Pencil } from 'lucide-react';
import { MediaTrack } from '../types';
import { playbackManager } from '../services/playbackManager';
import { formatTime } from '../components/PlayerBar';
import { SquareArt } from '../components/SquareArt';
import { PlaylistCover } from '../components/PlaylistCover';

interface PlaylistDetailViewProps {
  title: string;
  description?: string;
  artworkUrl?: string | null;
  tracks: MediaTrack[];
  onBack: () => void;
  onPlayTrack: (track: MediaTrack, playlist: MediaTrack[]) => void;
  onShufflePlay: (tracks: MediaTrack[]) => void;
  onToggleLike: (track: MediaTrack) => void;
  isLiked: (trackId: string) => boolean;
  onRemoveTrack?: (trackId: string) => void;
  onMoveTrack?: (fromIndex: number, toIndex: number) => void;
  onPlayNext?: (track: MediaTrack) => void;
  isLikedView?: boolean;
  onTrackContextMenu?: (e: React.MouseEvent, track: MediaTrack) => void;
  /** True when the current cover came from the user (not track artwork). */
  hasCustomCover?: boolean;
  /** Persist a compressed data URL, or null to clear the custom cover. */
  onChangeCover?: (dataUrl: string | null) => void;
  onRename?: () => void;
  onOpenArtist?: (artistName: string) => void;
}

/** Downscale an image file to a square JPEG data URL small enough for localStorage. */
async function fileToCoverDataUrl(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const edge = Math.min(bitmap.width, bitmap.height);
  const sx = (bitmap.width - edge) / 2;
  const sy = (bitmap.height - edge) / 2;
  const canvas = document.createElement('canvas');
  canvas.width = 480;
  canvas.height = 480;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    bitmap.close();
    throw new Error('Canvas unavailable');
  }
  ctx.drawImage(bitmap, sx, sy, edge, edge, 0, 0, 480, 480);
  bitmap.close();
  return canvas.toDataURL('image/jpeg', 0.82);
}

export const PlaylistDetailView: React.FC<PlaylistDetailViewProps> = ({
  title,
  description,
  artworkUrl,
  tracks,
  onBack,
  onPlayTrack,
  onShufflePlay,
  onToggleLike,
  isLiked,
  onRemoveTrack,
  onMoveTrack,
  onPlayNext,
  isLikedView = false,
  onTrackContextMenu,
  hasCustomCover = false,
  onChangeCover,
  onRename,
  onOpenArtist,
}) => {
  const playableTracks = tracks.filter(t => !t.unavailable);
  const unavailableCount = tracks.length - playableTracks.length;
  const totalSeconds = tracks.reduce((acc, t) => acc + (t.durationSeconds || 0), 0);
  const totalDurationStr = formatTime(totalSeconds);
  const empty = tracks.length === 0;
  const coverInputRef = React.useRef<HTMLInputElement>(null);
  const [coverBusy, setCoverBusy] = React.useState(false);

  const handleCoverFile = async (file: File | undefined) => {
    if (!file || !onChangeCover) return;
    if (!file.type.startsWith('image/') || file.size > 12 * 1024 * 1024) return;
    setCoverBusy(true);
    try {
      onChangeCover(await fileToCoverDataUrl(file));
    } catch {
      // Unreadable/corrupt image — leave the existing cover untouched.
    } finally {
      setCoverBusy(false);
      if (coverInputRef.current) coverInputRef.current.value = '';
    }
  };

  return (
    <div className="fq-view view-enter" style={{ display: 'flex', flexDirection: 'column', gap: '30px', paddingTop: '18px' }}>
      <button onClick={onBack} className="fq-back">
        <ArrowLeft size={14} />
        Back
      </button>

      <header className="fq-detail-head">
        <div className="fq-detail-art" style={{ position: 'relative' }}>
          {artworkUrl ? (
            <SquareArt src={artworkUrl} alt={title} style={{ width: '100%', height: '100%' }} />
          ) : isLikedView ? (
            <div
              style={{
                width: '100%',
                height: '100%',
                background: 'linear-gradient(145deg, rgba(var(--accent-pop-rgb, var(--accent-rgb)), 0.28) 0%, rgba(var(--ink-rgb), 0.06) 100%)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Heart size={62} fill="var(--accent-cyan)" color="var(--accent-cyan)" />
            </div>
          ) : tracks.some(t => !!t.artworkUrl) ? (
            <PlaylistCover tracks={tracks} title={title} />
          ) : (
            <Music size={52} color="var(--text-muted)" />
          )}

          {onChangeCover && !isLikedView && (
            <>
              <input
                ref={coverInputRef}
                type="file"
                accept="image/*"
                hidden
                onChange={e => handleCoverFile(e.target.files?.[0])}
              />
              <button
                type="button"
                className="fq-cover-edit"
                disabled={coverBusy}
                onClick={() => coverInputRef.current?.click()}
                title={artworkUrl ? 'Change playlist cover' : 'Upload playlist cover'}
              >
                <Camera size={15} />
                <span>{coverBusy ? 'Working…' : 'Cover'}</span>
              </button>
            </>
          )}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', minWidth: 0 }}>
          <span className="fq-kicker" style={{ color: 'var(--accent-cyan)' }}>
            {isLikedView ? 'Collection' : 'Playlist'}
          </span>
          <h1 className="fq-detail-title">{title}</h1>
          {description && (
            <p style={{ fontSize: '13px', color: 'var(--text-secondary)', maxWidth: '640px', lineHeight: 1.6 }}>
              {description}
            </p>
          )}
          <div className="fq-detail-meta">
            {tracks.length} {tracks.length === 1 ? 'track' : 'tracks'}
            {unavailableCount > 0 ? ` · ${unavailableCount} unavailable` : ''}
            {' · '}
            {totalDurationStr} total
          </div>

          <div className="fq-detail-actions">
            <button
              className="fq-btn fq-btn-primary"
              onClick={() => playableTracks.length > 0 && onPlayTrack(playableTracks[0], playableTracks)}
              disabled={playableTracks.length === 0}
            >
              <Play size={13} fill="currentColor" />
              {isLikedView ? 'Play liked' : 'Play all'}
            </button>
            <button
              className="fq-btn"
              onClick={() => playableTracks.length > 0 && onShufflePlay(playableTracks)}
              disabled={playableTracks.length === 0}
            >
              <Shuffle size={13} />
              Shuffle
            </button>
            {onRename && !isLikedView && (
              <button
                className="fq-btn"
                onClick={onRename}
                title="Rename playlist"
              >
                <Pencil size={13} />
                Rename
              </button>
            )}
            {hasCustomCover && onChangeCover && (
              <button
                className="fq-btn fq-btn-ghost"
                onClick={() => onChangeCover(null)}
                title="Remove the custom cover"
              >
                <X size={13} />
                Remove cover
              </button>
            )}
          </div>
        </div>
      </header>

      <div className="fq-table">
        {tracks.length > 0 && (
          <div className="fq-thead">
            <span style={{ width: '22px', textAlign: 'right' }}>#</span>
            <span style={{ flex: 1 }}>Title</span>
            <span className="fq-talbum">Album</span>
            <span style={{ width: '56px', textAlign: 'right' }}>Time</span>
            <span style={{ width: '132px', textAlign: 'right' }}>Actions</span>
          </div>
        )}

        {tracks.map((track, idx) => {
          const hasSearchableTitle =
            !!track.title?.trim() &&
            !/^song unavailable$/i.test(track.title.trim()) &&
            !/^\[?(deleted|private|unavailable)/i.test(track.title.trim());
          const canAttemptPlay = !track.unavailable || hasSearchableTitle;
          return (
          <div
            key={`${track.id}-${idx}`}
            className="fq-trow"
            onContextMenu={e => onTrackContextMenu?.(e, track)}
            onMouseEnter={() => { if (!track.unavailable) playbackManager.scheduleHoverPrefetch(track); }}
            onMouseLeave={() => { if (!track.unavailable) playbackManager.cancelHoverPrefetch(track.id); }}
            style={track.unavailable && !hasSearchableTitle ? { opacity: 0.56 } : track.unavailable ? { opacity: 0.82 } : undefined}
          >
            <span className="fq-tnum">{String(idx + 1).padStart(2, '0')}</span>

            <div
              className="fq-tmain"
              onClick={() => onPlayTrack(track, playableTracks.length > 0 ? playableTracks : tracks)}
              title={track.unavailable && hasSearchableTitle ? 'Click to fetch & play from YouTube' : undefined}
              style={{ cursor: canAttemptPlay ? 'pointer' : 'not-allowed' }}
            >
              <SquareArt
                src={track.artworkUrl}
                videoId={track.id}
                alt={track.title}
                style={{
                  width: '38px',
                  height: '38px',
                  borderRadius: '8px',
                  objectFit: 'cover',
                  flexShrink: 0,
                  filter: track.unavailable && !hasSearchableTitle ? 'grayscale(0.9) brightness(0.65)' : undefined,
                }}
              />
              <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                <span className="fq-ttitle" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {track.title}
                  </span>
                  {track.unavailable && (
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                        padding: '1px 7px',
                        borderRadius: '999px',
                        fontSize: '10px',
                        fontWeight: 600,
                        letterSpacing: '0.01em',
                        color: hasSearchableTitle ? 'var(--warm-text)' : 'var(--danger-text)',
                        backgroundColor: hasSearchableTitle ? 'rgba(245, 158, 11, 0.16)' : 'rgba(239, 68, 68, 0.16)',
                        border: hasSearchableTitle ? '1px solid rgba(245, 158, 11, 0.34)' : '1px solid rgba(239, 68, 68, 0.34)',
                        flexShrink: 0,
                      }}
                    >
                      <Ban size={10} />
                      {hasSearchableTitle ? 'Fetch YouTube' : 'Song unavailable'}
                    </span>
                  )}
                </span>
                <span className="fq-tsub">
                  {onOpenArtist && track.artist ? (
                    <span
                      className="fq-artist-link"
                      onClick={e => {
                        e.stopPropagation();
                        onOpenArtist(track.artist);
                      }}
                    >
                      {track.artist}
                    </span>
                  ) : (
                    track.artist
                  )}
                  {track.unavailable ? ` · ${hasSearchableTitle ? 'Click to try YouTube' : (track.unavailableReason || 'Song unavailable')}` : ''}
                </span>
              </div>
            </div>

            <span className="fq-talbum" title={track.album}>{track.album}</span>
            <span className="fq-tdur">{track.durationSeconds > 0 ? formatTime(track.durationSeconds) : '--:--'}</span>

            <div className="fq-tact">
              {onMoveTrack && (
                <>
                  <button
                    onClick={() => idx > 0 && onMoveTrack(idx, idx - 1)}
                    disabled={idx === 0}
                    title="Move up"
                    className="fq-icon-btn"
                    style={{ width: '26px', height: '26px', borderRadius: '7px', opacity: idx === 0 ? 0.25 : 1 }}
                  >
                    <ChevronUp size={14} />
                  </button>
                  <button
                    onClick={() => idx < tracks.length - 1 && onMoveTrack(idx, idx + 1)}
                    disabled={idx === tracks.length - 1}
                    title="Move down"
                    className="fq-icon-btn"
                    style={{ width: '26px', height: '26px', borderRadius: '7px', opacity: idx === tracks.length - 1 ? 0.25 : 1 }}
                  >
                    <ChevronDown size={14} />
                  </button>
                </>
              )}
              {onPlayNext && !track.unavailable && (
                <button
                  onClick={() => onPlayNext(track)}
                  title="Play next"
                  className="fq-icon-btn"
                  style={{ width: '26px', height: '26px', borderRadius: '7px', color: 'var(--accent-cyan)' }}
                >
                  <ListPlus size={14} />
                </button>
              )}
              <button
                onClick={() => onToggleLike(track)}
                title={isLiked(track.id) ? 'Unlike' : 'Like'}
                className="fq-icon-btn"
                style={{
                  width: '26px',
                  height: '26px',
                  borderRadius: '7px',
                  color: isLiked(track.id) ? 'var(--accent-cyan)' : 'var(--text-muted)',
                }}
              >
                <Heart size={14} fill={isLiked(track.id) ? 'currentColor' : 'transparent'} />
              </button>

              {onRemoveTrack && (
                <button
                  onClick={() => onRemoveTrack(track.id)}
                  title="Remove from playlist"
                  className="fq-icon-btn"
                  style={{ width: '26px', height: '26px', borderRadius: '7px', color: 'var(--text-muted)' }}
                  onMouseEnter={e => { e.currentTarget.style.color = '#f43f5e'; }}
                  onMouseLeave={e => { e.currentTarget.style.color = 'var(--text-muted)'; }}
                >
                  <Trash2 size={14} />
                </button>
              )}
            </div>
          </div>
          );
        })}

        {empty && (
          <div
            className="fq-panel"
            style={{ padding: '52px 24px', textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '10px' }}
          >
            <Music size={26} color="var(--text-muted)" />
            <div style={{ fontSize: '14px', fontWeight: 600, color: 'var(--text-primary)' }}>Nothing here yet</div>
            <div style={{ fontSize: '12.5px', color: 'var(--text-muted)', maxWidth: '320px', lineHeight: 1.6 }}>
              Songs you add from Home or Search will collect here.
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
