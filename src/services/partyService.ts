import type { MqttClient } from 'mqtt';
import { MediaTrack } from '../types';

export interface PartyMember {
  id: string;
  name: string;
  isHost: boolean;
  joinedAt: number;
  avatarColor: string;
}

export interface RecentParty {
  code: string;
  hostName: string;
  isHost: boolean;
  timestamp: number;
}

export interface PartyReaction {
  id: string;
  emoji: string;
  senderName: string;
  timestamp: number;
}

export type PartyStatus = 'idle' | 'connecting' | 'connected' | 'error';

// Public parties advertise a Discord join secret, so anyone viewing the
// host's presence can click "Join" and land straight in the room. Private
// parties omit the secret — the 4-digit code is the only way in.
export type PartyPrivacy = 'public' | 'private';

export interface PartySyncEvent {
  type:
    | 'track'
    | 'playState'
    | 'seek'
    | 'timelineSync'
    | 'reaction'
    | 'memberJoined'
    | 'memberLeft'
    | 'kicked'
    | 'hostEnded'
    | 'hostChanged';
  track?: MediaTrack;
  /** Optional public HTTPS CDN URL (never localhost/googlevideo) so guests can decode the same bytes. */
  sharedAudioUrl?: string | null;
  /** Host's upcoming track, sent ahead in the last 30s so guests can pre-resolve its stream. */
  nextTrack?: MediaTrack | null;
  isPlaying?: boolean;
  position?: number;
  timestamp?: number;
  /** Host audio is currently stalled (buffering): freeze projection this tick. */
  buffering?: boolean;
  reaction?: PartyReaction;
  member?: PartyMember;
  previousHostId?: string;
  reason?: string;
}

export type PartyListener = () => void;
export type SyncEventListener = (event: PartySyncEvent) => void;

// Public MQTT-over-WebSocket brokers, tried in order until one answers.
// All entries must be TLS (wss) because the renderer only permits secure
// sockets. HiveMQ's public wss endpoint (8884) stopped completing handshakes,
// which is why a room could sit on "connecting" until the timeout fired.
const BROKERS = [
  'wss://broker.emqx.io:8084/mqtt',
  'wss://test.mosquitto.org:8081/mqtt',
];

const PRIMARY_BROKER = BROKERS[0];

const AVATAR_COLORS = [
  'var(--accent-cyan)', // Active accent theme
  '#00d2ff', // Electric cyan
  '#8b5cf6', // Purple
  '#ec4899', // Pink
  '#f59e0b', // Amber
  '#3b82f6', // Royal blue
  '#6366f1', // Indigo
];

function getRandomColor(): string {
  return AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)];
}

export class PartyService {
  private client: MqttClient | null = null;
  private partyCode: string | null = null;
  private isHost: boolean = false;
  private status: PartyStatus = 'idle';
  private errorMessage: string | null = null;

  private myMemberId: string = 'usr_' + Math.random().toString(36).substring(2, 9);
  private myName: string = 'User ' + Math.floor(100 + Math.random() * 900);
  private myAvatarColor: string = getRandomColor();

  private members: PartyMember[] = [];
  private currentTrack: MediaTrack | null = null;
  private isPlaying: boolean = false;
  private position: number = 0;

  // Remembered between parties — the host's last choice is the default.
  private privacy: PartyPrivacy = 'private';

  private syncListeners: Set<SyncEventListener> = new Set();
  private stateListeners: Set<PartyListener> = new Set();

  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  private presenceTimer: ReturnType<typeof setInterval> | null = null;
  // Last time each member was heard from (host prunes ghosts past 35s).
  private memberLastSeen: Map<string, number> = new Map();
  private joinTimeoutTimer: ReturnType<typeof setInterval> | null = null;
  // Settles the pending joinParty() wait promptly on accept/reject instead
  // of relying on the retry interval (JOIN_ACCEPTED clears that interval,
  // which used to leave the promise pending forever).
  private joinResolve: (() => void) | null = null;
  private joinReject: ((e: Error) => void) | null = null;
  private hostEpoch: number = 0;
  private activeBroker: string = PRIMARY_BROKER;
  private positionGetter: (() => number) | null = null;
  private nextTrackGetter: (() => MediaTrack | null) | null = null;
  private msgSeq: number = 0;
  private seenMsgIds: string[] = [];
  private seenMsgIdSet: Set<string> = new Set();
  // Host-clock sync (NTP-style pings over MQTT and the LAN link):
  // clockOffsetMs = hostClock - localClock.
  private clockOffsetMs: number = 0;
  private clockRttMs: number = 9999;
  private clockSynced: boolean = false;
  private clockSamples: Array<{ offset: number; rtt: number; transport: 'lan' | 'mqtt'; at: number }> = [];
  private bufferingGetter: (() => boolean) | null = null;
  private lastTimelineTs: number = 0;
  private lastPlayBroadcastAt: number = 0;
  private lastPlayBroadcastState: boolean | null = null;
  private clockPingTimer: ReturnType<typeof setInterval> | null = null;
  private clockPingSeq: number = 0;
  private pendingClockPings: Map<string, number> = new Map();
  private lastClockBurstAt: number = 0;
  private clockAnchor: { hostMs: number; perfMs: number } | null = null;
  private sharedAudioUrl: { trackId: string; url: string } | null = null;
  // Local Wi-Fi direct sync channel. Host (PC or Android): embedded WebSocket
  // server. Guest: browser WebSocket to host's LAN address.
  private lanInfo: { port: number; addresses: string[] } | null = null;
  private lanHostActive: boolean = false;
  private lanHostUnsubs: Array<() => void> = [];
  private lanClientCount: number = 0;
  private lanLastClientSyncAt: number = 0;
  private lanFastTimer: ReturnType<typeof setInterval> | null = null;
  private lanGuestSocket: WebSocket | null = null;
  private lanGuestConnecting: boolean = false;
  private lanProbeTimer: ReturnType<typeof setInterval> | null = null;
  private lanProbeSeq: number = 0;
  private lanLastProbeReplyAt: number = 0;
  private lastTrackSyncAskAt: number = 0;
  private lastTrackSyncReplyAt: number = 0;

  constructor() {
    // Try restoring saved display name if present
    try {
      const saved = localStorage.getItem('freq_party_username');
      if (saved && saved.trim()) {
        this.myName = saved.trim().slice(0, 24);
      }
    } catch {
      // Ignore
    }
    try {
      if (localStorage.getItem('freq_party_privacy') === 'public') {
        this.privacy = 'public';
      }
    } catch {
      // Ignore
    }
  }

  // --- Public Getters ---
  public getPartyCode(): string | null {
    return this.partyCode;
  }

  public getIsHost(): boolean {
    return this.isHost;
  }

  public getPrivacy(): PartyPrivacy {
    return this.privacy;
  }

  // Host-only. Guests follow the host through JOIN_ACCEPTED / PRIVACY_UPDATE.
  // Returns whether the change was actually applied so the UI never shows a
  // state the room did not accept.
  public setPrivacy(privacy: PartyPrivacy): boolean {
    if (!this.isHost || this.status !== 'connected' || !this.partyCode) return false;
    if (this.privacy === privacy) return true;
    this.privacy = privacy;
    try {
      localStorage.setItem('freq_party_privacy', privacy);
    } catch {}
    this.publish({
      type: 'PRIVACY_UPDATE',
      privacy,
      hostEpoch: this.hostEpoch,
      senderId: this.myMemberId,
    });
    this.notifyState();
    return true;
  }

  public getStatus(): PartyStatus {
    return this.status;
  }

  public getErrorMessage(): string | null {
    return this.errorMessage;
  }

  public getMembers(): PartyMember[] {
    return [...this.members];
  }

  public getHostMember(): PartyMember | undefined {
    return this.members.find(m => m.isHost);
  }

  public getHostName(): string {
    const host = this.getHostMember();
    if (host) return host.name;
    if (this.isHost) return this.myName;
    return 'Host';
  }

  public getRecentParties(): RecentParty[] {
    try {
      const raw = localStorage.getItem('freq_recent_parties');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return [];
  }

  public saveRecentParty(party: RecentParty) {
    try {
      const recents = this.getRecentParties().filter(p => p.code !== party.code);
      recents.unshift(party);
      localStorage.setItem('freq_recent_parties', JSON.stringify(recents.slice(0, 8)));
    } catch {}
    this.notifyState();
  }

  public removeRecentParty(code: string) {
    try {
      const recents = this.getRecentParties().filter(p => p.code !== code);
      localStorage.setItem('freq_recent_parties', JSON.stringify(recents));
    } catch {}
    this.notifyState();
  }

  public clearRecentParties() {
    try {
      localStorage.removeItem('freq_recent_parties');
    } catch {}
    this.notifyState();
  }

  public getMyMemberId(): string {
    return this.myMemberId;
  }

  public getMyName(): string {
    return this.myName;
  }

  public setMyName(name: string) {
    const clean = name.trim().slice(0, 24);
    if (!clean) return;
    this.myName = clean;
    try {
      localStorage.setItem('freq_party_username', clean);
    } catch {}
    // If in party, update our own member entry and notify peers
    const me = this.members.find(m => m.id === this.myMemberId);
    if (me && me.name !== clean) {
      this.members = this.members.map(m => (m.id === this.myMemberId ? { ...m, name: clean } : m));
      if (this.isHost && this.partyCode) {
        this.saveRecentParty({
          code: this.partyCode,
          hostName: clean,
          isHost: true,
          timestamp: Date.now(),
        });
        try {
          void this.getElectronApi()?.lanHostUpdateMeta?.({
            code: this.partyCode,
            hostName: clean,
          });
        } catch {}
        this.broadcastStateSync();
      } else if (this.partyCode && this.status === 'connected') {
        this.publish({
          type: 'MEMBER_RENAME',
          memberId: this.myMemberId,
          name: clean,
          senderId: this.myMemberId,
        });
      }
      this.notifyState();
    }
  }

  public isInParty(): boolean {
    return this.status === 'connected' && !!this.partyCode;
  }

  public setPositionGetter(getter: () => number) {
    this.positionGetter = getter;
  }

  /** Host-side source of the track that will play after the current one. */
  public setNextTrackGetter(getter: () => MediaTrack | null) {
    this.nextTrackGetter = getter;
  }

  /** Host-side: reports whether local audio is currently stalled/buffering. */
  public setBufferingGetter(getter: () => boolean) {
    this.bufferingGetter = getter;
  }

  private isHostBuffering(): boolean {
    if (!this.bufferingGetter) return false;
    try {
      return !!this.bufferingGetter();
    } catch {
      return false;
    }
  }

  /** hostClock - localClock in ms, measured with NTP-style pings. */
  public getClockOffsetMs(): number {
    return this.clockOffsetMs;
  }

  public isClockSynced(): boolean {
    return this.clockSynced;
  }

  public getClockRttMs(): number {
    return this.clockRttMs;
  }

  public hostTimeToLocalMs(hostMs: number): number {
    return hostMs - this.clockOffsetMs;
  }

  private isPublicSharedAudioUrl(url?: string | null): boolean {
    if (!url || typeof url !== 'string') return false;
    const trimmed = url.trim();
    if (!trimmed.startsWith('https://')) return false;
    if (/^https:\/\/(127\.0\.0\.1|localhost|\[::1\])/i.test(trimmed)) return false;
    // googlevideo URLs are bound to the requesting client IP/user-agent.
    if (/googlevideo\.com/i.test(trimmed)) return false;
    return true;
  }

  public setCurrentSharedAudioUrl(trackId: string, url: string | null) {
    if (!trackId) return;
    if (url && this.isPublicSharedAudioUrl(url)) {
      this.sharedAudioUrl = { trackId, url: url.trim() };
    } else if (this.sharedAudioUrl?.trackId === trackId) {
      this.sharedAudioUrl = null;
    }
  }

  private getActiveSharedAudioUrl(trackId?: string | null): string | null {
    if (!trackId || !this.sharedAudioUrl || this.sharedAudioUrl.trackId !== trackId) return null;
    return this.sharedAudioUrl.url;
  }

  private getHostNowMs(): number {
    if (this.clockAnchor && typeof performance !== 'undefined') {
      return this.clockAnchor.hostMs + (performance.now() - this.clockAnchor.perfMs);
    }
    return Date.now() + this.clockOffsetMs;
  }

  /** Project the host's playback position to "right now" on this device. */
  public projectHostPosition(hostPos: number, hostTimestampMs: number, isPlaying: boolean): number {
    if (!isPlaying) return hostPos;
    const hostNow = this.getHostNowMs();
    // Allow small negative residual so clock noise stays centered around 0
    // instead of always biasing guests forward.
    const elapsedSec = Math.max(-1.5, Math.min(6, (hostNow - hostTimestampMs) / 1000));
    return Math.max(0, hostPos + elapsedSec);
  }

  /** True when this device is on the low-latency local Wi-Fi sync link. */
  public isLanDirect(): boolean {
    return this.isHost
      ? this.lanHostActive && this.lanClientCount > 0
      : !!this.lanGuestSocket && this.lanGuestSocket.readyState === 1;
  }

  private getElectronApi(): any {
    try {
      return typeof window !== 'undefined' ? (window as any).electronAPI : null;
    } catch {
      return null;
    }
  }

  /**
   * The upcoming track to announce to guests, but only inside the last 30s
   * of the current track (the same window the host uses to warm its own next
   * URL). Announcing earlier would waste guest bandwidth if the queue is
   * edited; announcing at the boundary is too late — resolving a stream via
   * yt-dlp takes ~5s, which guests would otherwise spend missing the intro.
   * Pause/seek are unaffected: this is a preload hint only, never a command.
   */
  private getNextTrackHint(currentPos: number): MediaTrack | null {
    if (!this.isHost || !this.isPlaying || !this.nextTrackGetter || !this.currentTrack) return null;
    const duration = this.currentTrack.durationSeconds || 0;
    if (!duration || duration <= 0) return null;
    const remaining = duration - currentPos;
    if (remaining < 0 || remaining > 30) return null;
    try {
      const next = this.nextTrackGetter();
      if (!next?.id || next.id === this.currentTrack.id) return null;
      return next;
    } catch {
      return null;
    }
  }

  public getCurrentPosition(): number {
    if (this.isHost && this.positionGetter) {
      try {
        const live = this.positionGetter();
        if (typeof live === 'number' && Number.isFinite(live) && live >= 0) {
          this.position = live;
          return live;
        }
      } catch {}
    }
    return this.position;
  }

  public subscribe(listener: PartyListener): () => void {
    this.stateListeners.add(listener);
    return () => this.stateListeners.delete(listener);
  }

  public onSyncEvent(listener: SyncEventListener): () => void {
    this.syncListeners.add(listener);
    return () => this.syncListeners.delete(listener);
  }

  private notifyState() {
    this.stateListeners.forEach(cb => cb());
  }

  private notifySync(event: PartySyncEvent) {
    this.syncListeners.forEach(cb => cb(event));
  }

  // --- Topic Helpers ---
  private getTopic(code: string): string {
    return `freq/party/v1/room/${code}`;
  }

  // --- Host: Create Party ---
  public async createParty(initialTrack?: MediaTrack | null, isPlaying = false, position = 0): Promise<string> {
    this.leaveParty();

    // Generate random 4-digit code (1000 - 9999)
    const code = Math.floor(1000 + Math.random() * 9000).toString();
    this.partyCode = code;
    this.isHost = true;
    this.hostEpoch = 0;
    this.status = 'connecting';
    this.errorMessage = null;

    this.members = [
      {
        id: this.myMemberId,
        name: this.myName,
        isHost: true,
        joinedAt: Date.now(),
        avatarColor: this.myAvatarColor,
      },
    ];
    this.currentTrack = initialTrack || null;
    this.isPlaying = isPlaying;
    this.position = position;

    this.notifyState();

    try {
      await this.connectMqtt(code);
      this.status = 'connected';
      this.startHostHeartbeat();
      void this.startLanHost();
      this.saveRecentParty({ code, hostName: this.myName, isHost: true, timestamp: Date.now() });
      this.notifyState();
      return code;
    } catch (err: any) {
      this.status = 'error';
      this.errorMessage = 'Could not connect to party network. Please check your internet connection.';
      this.notifyState();
      throw err;
    }
  }

  // --- Guest: Join Party ---
  public async joinParty(code: string): Promise<void> {
    const cleanCode = code.trim().replace(/\D/g, '');
    if (cleanCode.length !== 4) {
      throw new Error('Please enter a valid 4-digit party code.');
    }

    this.leaveParty();

    this.partyCode = cleanCode;
    this.isHost = false;
    this.hostEpoch = 0;
    this.status = 'connecting';
    this.errorMessage = null;
    this.notifyState();

    try {
      await this.connectMqtt(cleanCode);

      // Announce liveness so the host can prune us if we vanish abruptly.
      this.startGuestPresence();

      // Send JOIN_REQUEST to room
      this.sendJoinRequest();

      // Wait up to 6 seconds for host acceptance
      await new Promise<void>((resolve, reject) => {
        let attempts = 0;
        const settleResolve = () => { this.joinResolve = null; this.joinReject = null; resolve(); };
        const settleReject = (e: Error) => { this.joinResolve = null; this.joinReject = null; reject(e); };
        this.joinResolve = settleResolve;
        this.joinReject = settleReject;
        const retryInterval = globalThis.setInterval(() => {
          if (this.status === 'connected') {
            globalThis.clearInterval(retryInterval);
            settleResolve();
            return;
          }
          if (this.status === 'error') {
            globalThis.clearInterval(retryInterval);
            settleReject(new Error(this.errorMessage || 'Failed to join party.'));
            return;
          }
          attempts++;
          if (attempts > 3) {
            globalThis.clearInterval(retryInterval);
            const msg = 'Party not found or Host is offline. Check the 4-digit code and try again.';
            settleReject(new Error(msg));
            this.leaveParty();
            this.errorMessage = msg;
            this.status = 'error';
            this.notifyState();
          } else {
            this.sendJoinRequest();
          }
        }, 1500);

        this.joinTimeoutTimer = retryInterval;
      });
    } catch (err: any) {
      this.status = 'error';
      this.errorMessage = err.message || 'Unable to join party.';
      this.notifyState();
      throw err;
    }
  }

  private sendJoinRequest() {
    if (!this.client || !this.partyCode) return;
    const packet = {
      type: 'JOIN_REQUEST',
      senderId: this.myMemberId,
      member: {
        id: this.myMemberId,
        name: this.myName,
        isHost: false,
        joinedAt: Date.now(),
        avatarColor: this.myAvatarColor,
      },
      timestamp: Date.now(),
    };
    this.publish(packet);
  }

  // --- Leave / End Party ---
  public leaveParty() {
    this.stopClockSync();
    this.resetLanChannel();
    if (this.heartbeatTimer) {
      globalThis.clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    this.stopGuestPresence();
    this.memberLastSeen.clear();
    this.joinReject?.(new Error('Left party before joining completed.'));
    if (this.joinTimeoutTimer) {
      globalThis.clearInterval(this.joinTimeoutTimer);
      this.joinTimeoutTimer = null;
    }

    if (this.client && this.partyCode) {
      // Publish the leave and wait for the flush before ending the socket:
      // force-ending immediately after publish often dropped the message,
      // leaving a ghost member in everyone else's roster forever.
      const client = this.client;
      const code = this.partyCode;
      const payload = this.isHost
        ? { type: 'HOST_LEAVE', senderId: this.myMemberId }
        : { type: 'MEMBER_LEAVE', memberId: this.myMemberId, senderId: this.myMemberId };
      let finished = false;
      const finish = () => {
        if (finished) return;
        finished = true;
        try {
          client.end(false);
        } catch {}
        if (this.client === client) this.client = null;
      };
      try {
        client.publish(this.getTopic(code), JSON.stringify(payload), { qos: 0 }, () => finish());
      } catch {
        finish();
      }
      globalThis.setTimeout(finish, 700);
    }

    this.partyCode = null;
    this.isHost = false;
    this.hostEpoch = 0;
    this.status = 'idle';
    this.errorMessage = null;
    this.members = [];
    this.notifyState();
  }

  // --- Host: Transfer Host Role to Any Listener ---
  public transferHost(targetMemberId: string): boolean {
    if (!this.isHost || !this.partyCode || this.status !== 'connected') return false;
    const target = this.members.find(m => m.id === targetMemberId);
    if (!target || target.id === this.myMemberId) return false;

    // Capture live host position before relinquishing host role.
    const livePos = this.getCurrentPosition();
    if (this.heartbeatTimer) {
      globalThis.clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }

    this.hostEpoch += 1;
    this.members = this.members.map(m => ({
      ...m,
      isHost: m.id === targetMemberId,
    }));
    this.isHost = false;

    const promoted = this.members.find(m => m.id === targetMemberId);
    this.saveRecentParty({
      code: this.partyCode,
      hostName: target.name,
      isHost: false,
      timestamp: Date.now(),
    });

    this.notifyState();
    this.notifySync({
      type: 'hostChanged',
      member: promoted,
      previousHostId: this.myMemberId,
    });

    this.publish({
      type: 'HOST_TRANSFER',
      newHostId: targetMemberId,
      previousHostId: this.myMemberId,
      hostEpoch: this.hostEpoch,
      members: this.members,
      privacy: this.privacy,
      currentTrack: this.currentTrack,
      isPlaying: this.isPlaying,
      position: livePos,
      timestamp: Date.now(),
      senderId: this.myMemberId,
    });
    // We are a guest now: announce liveness so the new host keeps us listed.
    this.startGuestPresence();
    return true;
  }

  // --- Host: Kick Member ---
  public kickMember(memberId: string) {
    if (!this.isHost || !this.partyCode || memberId === this.myMemberId) return;
    this.publish({
      type: 'KICK_MEMBER',
      targetMemberId: memberId,
      senderId: this.myMemberId,
    });
    this.members = this.members.filter(m => m.id !== memberId);
    this.notifyState();
    this.broadcastStateSync();
  }

  // --- Host: Playback Broadcasts ---
  public broadcastTrackChange(track: MediaTrack, position = 0, isPlaying = true, sharedAudioUrl?: string | null) {
    if (!this.isHost || !this.partyCode || this.status !== 'connected') return;
    this.currentTrack = track;
    this.position = position;
    this.isPlaying = isPlaying;
    if (sharedAudioUrl !== undefined) {
      this.setCurrentSharedAudioUrl(track.id, sharedAudioUrl);
    }
    // Timestamp AFTER the position was sampled: every guest projection gains
    // a small lead error otherwise.
    const ts = Date.now();
    this.publish({
      type: 'TRACK_CHANGE',
      track,
      sharedAudioUrl: this.getActiveSharedAudioUrl(track.id),
      position,
      isPlaying,
      hostEpoch: this.hostEpoch,
      timestamp: ts,
      senderId: this.myMemberId,
    });
  }

  public broadcastPlayState(isPlaying: boolean, position?: number) {
    if (!this.isHost || !this.partyCode || this.status !== 'connected') return;
    // Audio elements fire "playing" again after every rebuffer resume; only
    // broadcast genuine state *changes* (timeline ticks carry position).
    const nowMs = Date.now();
    if (this.lastPlayBroadcastState === isPlaying && nowMs - this.lastPlayBroadcastAt < 1500) return;
    this.lastPlayBroadcastState = isPlaying;
    this.lastPlayBroadcastAt = nowMs;
    const finalPos = typeof position === 'number' ? position : this.getCurrentPosition();
    const ts = Date.now();
    this.isPlaying = isPlaying;
    this.position = finalPos;
    this.publish({
      type: 'PLAY_STATE',
      isPlaying,
      position: finalPos,
      hostEpoch: this.hostEpoch,
      timestamp: ts,
      senderId: this.myMemberId,
    });
  }

  public broadcastSeek(position: number) {
    if (!this.isHost || !this.partyCode || this.status !== 'connected') return;
    this.position = position;
    const ts = Date.now();
    this.publish({
      type: 'SEEK',
      position,
      isPlaying: this.isPlaying,
      hostEpoch: this.hostEpoch,
      timestamp: ts,
      senderId: this.myMemberId,
    });
  }

  // Send fun live reaction (both Host and Guests can send)
  public sendReaction(emoji: string) {
    if (!this.partyCode || this.status !== 'connected') return;
    const reaction: PartyReaction = {
      id: Math.random().toString(36).substring(2, 9),
      emoji,
      senderName: this.myName,
      timestamp: Date.now(),
    };
    this.publish({
      type: 'REACTION',
      reaction,
      senderId: this.myMemberId,
    });
    this.notifySync({ type: 'reaction', reaction });
  }


  // --- Clock sync + local Wi-Fi direct channel ---
  private startClockSync() {
    this.stopClockSync();
    if (this.isHost) return;
    this.clockSamples = [];
    this.clockPingTimer = setInterval(() => this.sendClockPing(), this.isLanDirect() ? 2000 : 3500);
    this.pingClockBurst();
  }

  public pingClockBurst() {
    if (this.isHost || !this.partyCode) return;
    const now = Date.now();
    if (now - this.lastClockBurstAt < 450) return;
    this.lastClockBurstAt = now;
    const count = this.isLanDirect() ? 8 : 3;
    const spacingMs = this.isLanDirect() ? 45 : 160;
    for (let i = 0; i < count; i += 1) {
      if (i === 0) this.sendClockPing();
      else globalThis.setTimeout(() => this.sendClockPing(), i * spacingMs);
    }
  }

  private stopClockSync() {
    if (this.clockPingTimer) {
      globalThis.clearInterval(this.clockPingTimer);
      this.clockPingTimer = null;
    }
    this.pendingClockPings.clear();
    this.clockSamples = [];
    this.clockSynced = false;
    this.clockOffsetMs = 0;
    this.clockAnchor = null;
    this.clockRttMs = 9999;
    this.lastTimelineTs = 0;
  }

  private sendClockPing() {
    if (this.isHost || !this.partyCode || this.status !== 'connected') return;
    const pingId = `${this.myMemberId}-${++this.clockPingSeq}`;
    const t0 = Date.now();
    this.pendingClockPings.set(pingId, t0);
    if (this.pendingClockPings.size > 24) {
      const first = this.pendingClockPings.keys().next().value;
      if (first) this.pendingClockPings.delete(first);
    }
    this.publish(
      {
        type: 'TIME_PING',
        pingId,
        t0,
        hostEpoch: this.hostEpoch,
        timestamp: t0,
        senderId: this.myMemberId,
      },
      this.isLanDirect() ? { lanOnly: true } : undefined,
    );
  }

  private sendOverLan(json: string) {
    try {
      if (this.isHost) {
        const api = this.getElectronApi();
        if (this.lanHostActive && api?.lanHostSend) void api.lanHostSend(json);
      } else if (this.lanGuestSocket && this.lanGuestSocket.readyState === 1) {
        this.lanGuestSocket.send(json);
      }
    } catch {}
  }

  private async startLanHost(): Promise<boolean> {
    const api = this.getElectronApi();
    if (!api?.lanHostStart) return false;
    try {
      const res = await api.lanHostStart({
        code: this.partyCode || '',
        hostName: this.myName || 'FreQ Host',
      });
      if (!res?.ok || !this.isHost || !this.partyCode) {
        if (res?.ok) {
          try { api.lanHostStop?.(); } catch {}
        }
        return false;
      }
      this.lanHostActive = true;
      this.lanInfo = {
        port: res.port,
        addresses: Array.isArray(res.addresses) ? res.addresses.filter((a: any) => typeof a === 'string' && a.length > 0) : [],
      };
      this.bindLanHostEvents(api);
      this.startLanFastSync();
      if (this.status === 'connected') {
        this.publish(
          {
            type: 'LAN_INFO',
            lan: { ...this.lanInfo },
            hostEpoch: this.hostEpoch,
            timestamp: Date.now(),
            senderId: this.myMemberId,
          },
          { noLan: true },
        );
      }
      this.notifyState();
      return true;
    } catch {
      return false;
    }
  }

  private bindLanHostEvents(api: any) {
    if (this.lanHostUnsubs.length) return;
    try {
      if (api.onLanHostMessage) {
        this.lanHostUnsubs.push(api.onLanHostMessage((json: string) => {
          if (!this.isHost || !this.partyCode) return;
          try {
            const payload = JSON.parse(json);
            this.handleIncomingMessage(payload, 'lan');
          } catch {}
        }));
      }
      if (api.onLanHostClients) {
        this.lanHostUnsubs.push(api.onLanHostClients((count: number) => {
          if (!this.isHost) return;
          const prev = this.lanClientCount;
          this.lanClientCount = Math.max(0, Number(count) || 0);
          if (this.lanClientCount > prev) {
            this.pushImmediateSync();
          }
          this.notifyState();
        }));
      }
    } catch {}
  }

  private stopLanHost() {
    if (this.lanFastTimer) {
      globalThis.clearInterval(this.lanFastTimer);
      this.lanFastTimer = null;
    }
    if (this.lanHostActive) {
      this.lanHostActive = false;
      try { this.getElectronApi()?.lanHostStop?.(); } catch {}
    }
    this.lanInfo = null;
    this.lanClientCount = 0;
  }

  private startLanFastSync() {
    if (this.lanFastTimer) globalThis.clearInterval(this.lanFastTimer);
    // 500 ms timeline ticks over local Wi-Fi; MQTT keeps its 2 s cadence.
    this.lanFastTimer = setInterval(() => {
      if (!this.isHost || !this.lanHostActive || !this.partyCode || this.status !== 'connected') return;
      if (!this.isPlaying || this.lanClientCount <= 0) return;
      // Sample position first, then stamp: timestamp must be >= the instant
      // the position was read, or every projection gains a small lead error.
      const pos = this.getCurrentPosition();
      const now = Date.now();
      const json = JSON.stringify({
        type: 'TIMELINE_SYNC',
        position: pos,
        isPlaying: true,
        buffering: this.isHostBuffering(),
        currentTrackId: this.currentTrack?.id || null,
        nextTrack: this.getNextTrackHint(pos),
        hostEpoch: this.hostEpoch,
        timestamp: now,
        senderId: this.myMemberId,
        msgId: `lan-${this.myMemberId}-${now.toString(36)}-${(++this.msgSeq).toString(36)}`,
      });
      try { this.getElectronApi()?.lanHostSend?.(json); } catch {}
    }, 500);
  }

  private pushImmediateSync() {
    if (!this.isHost || !this.partyCode || this.status !== 'connected') return;
    const now = Date.now();
    if (now - this.lanLastClientSyncAt < 250) return;
    this.lanLastClientSyncAt = now;
    const pos = this.getCurrentPosition();
    const ts = Date.now();
    if (this.isPlaying) {
      this.publish({
        type: 'TIMELINE_SYNC',
        position: pos,
        isPlaying: true,
        buffering: this.isHostBuffering(),
        currentTrackId: this.currentTrack?.id || null,
        nextTrack: this.getNextTrackHint(pos),
        hostEpoch: this.hostEpoch,
        timestamp: ts,
        senderId: this.myMemberId,
      });
    }
    this.publish({
      type: 'HEARTBEAT',
      position: pos,
      isPlaying: this.isPlaying,
      buffering: this.isHostBuffering(),
      sharedAudioUrl: this.getActiveSharedAudioUrl(this.currentTrack?.id),
      currentTrackId: this.currentTrack?.id || null,
      currentTrack: this.currentTrack,
      nextTrack: this.getNextTrackHint(pos),
      membersCount: this.members.length,
      members: this.members,
      privacy: this.privacy,
      hostEpoch: this.hostEpoch,
      timestamp: ts,
      senderId: this.myMemberId,
    });
  }

  private handleLanInfo(lan: any) {
    if (this.isHost) return;
    if (!lan || typeof lan.port !== 'number' || !Array.isArray(lan.addresses)) return;
    const addresses = lan.addresses.filter((a: any) => typeof a === 'string' && a.length > 0).slice(0, 8);
    if (!addresses.length) return;
    this.lanInfo = { port: lan.port, addresses };
    this.connectLanGuest();
  }

  private startLanProbing() {
    if (this.isHost || this.lanProbeTimer) return;
    const probe = () => {
      if (this.isHost || !this.partyCode || this.status !== 'connected') return;
      if (this.lanGuestSocket && this.lanGuestSocket.readyState === 1) return;
      this.publish({
        type: 'LAN_PROBE',
        partyCode: this.partyCode,
        probeSeq: ++this.lanProbeSeq,
        timestamp: Date.now(),
        senderId: this.myMemberId,
      });
    };
    this.lanProbeTimer = setInterval(probe, 3000);
    probe();
  }

  private connectLanGuest() {
    if (this.isHost || !this.lanInfo || !this.partyCode || this.status !== 'connected') return;
    if (this.lanGuestSocket && this.lanGuestSocket.readyState <= 1) return;
    if (this.lanGuestConnecting) return;
    if (typeof WebSocket === 'undefined') return;
    const { port, addresses } = this.lanInfo;
    const urls = addresses.map(ip => `ws://${ip}:${port}`);
    if (!urls.length) return;
    this.lanGuestConnecting = true;
    let settled = false;
    const sockets: WebSocket[] = [];
    let timer: ReturnType<typeof setTimeout> | null = null;
    const cleanupLosers = (winner: WebSocket | null) => {
      sockets.forEach(ws => {
        if (ws === winner) return;
        try {
          ws.onopen = null;
          ws.onmessage = null;
          ws.onerror = null;
          ws.onclose = null;
          ws.close();
        } catch {}
      });
    };
    const fail = () => {
      if (settled) return;
      settled = true;
      if (timer) globalThis.clearTimeout(timer);
      cleanupLosers(null);
      this.lanGuestConnecting = false;
      this.notifyState();
    };
    const accept = (ws: WebSocket) => {
      if (settled || this.isHost || !this.partyCode) {
        try { ws.close(); } catch {}
        return;
      }
      settled = true;
      if (timer) globalThis.clearTimeout(timer);
      this.lanGuestConnecting = false;
      cleanupLosers(ws);
      this.lanGuestSocket = ws;
      // New direct transport: discard old offset samples and re-measure.
      this.clockSamples = [];
      try {
        ws.send(JSON.stringify({ type: 'LAN_HELLO', senderId: this.myMemberId, partyCode: this.partyCode }));
      } catch {}
      ws.onmessage = (e: MessageEvent) => {
        try {
          const payload = JSON.parse(String((e as any).data));
          if (payload?.partyCode && payload.partyCode !== this.partyCode) return;
          this.handleIncomingMessage(payload, 'lan');
        } catch {}
      };
      ws.onclose = () => {
        if (this.lanGuestSocket !== ws) return;
        this.lanGuestSocket = null;
        this.clockSamples = [];
        this.notifyState();
        if (!this.isHost && this.partyCode && this.status === 'connected') {
          globalThis.setTimeout(() => { this.connectLanGuest(); }, 900);
        }
      };
      ws.onerror = () => {};
      if (this.clockPingTimer) {
        globalThis.clearInterval(this.clockPingTimer);
        this.clockPingTimer = setInterval(() => this.sendClockPing(), 2000);
      }
      this.pingClockBurst();
      this.notifyState();
    };
    timer = globalThis.setTimeout(fail, 1500);
    for (const url of urls) {
      let ws: WebSocket;
      try {
        ws = new WebSocket(url);
      } catch {
        continue;
      }
      sockets.push(ws);
      ws.onopen = () => {
        if (settled) {
          try { ws.close(); } catch {}
          return;
        }
        accept(ws);
      };
      ws.onerror = () => {
        try { ws.close(); } catch {}
      };
      ws.onclose = () => {
        if (!settled && sockets.length > 0 && sockets.every(s => s.readyState === 3)) fail();
      };
    }
    if (!sockets.length) fail();
  }

  private disconnectGuestLan() {
    if (this.lanProbeTimer) {
      globalThis.clearInterval(this.lanProbeTimer);
      this.lanProbeTimer = null;
    }
    const ws = this.lanGuestSocket;
    if (ws) {
      this.lanGuestSocket = null;
      try {
        ws.onclose = null;
        ws.onmessage = null;
        ws.onerror = null;
        ws.close();
      } catch {}
    }
    this.lanGuestConnecting = false;
  }

  private resetLanChannel() {
    this.stopLanHost();
    this.disconnectGuestLan();
    this.lanHostUnsubs.forEach(off => { try { off(); } catch {} });
    this.lanHostUnsubs = [];
    this.seenMsgIds = [];
    this.seenMsgIdSet.clear();
  }

  // --- Host Heartbeat & Periodic Sync ---
  private startGuestPresence() {
    if (this.presenceTimer || this.isHost) return;
    this.presenceTimer = globalThis.setInterval(() => {
      if (this.isHost || !this.partyCode || this.status !== 'connected') return;
      this.publish({
        type: 'PRESENCE',
        memberId: this.myMemberId,
        senderId: this.myMemberId,
        timestamp: Date.now(),
      });
    }, 10000);
  }

  private stopGuestPresence() {
    if (this.presenceTimer) {
      globalThis.clearInterval(this.presenceTimer);
      this.presenceTimer = null;
    }
  }

  // Host-only: drop members that stopped announcing liveness (app closed,
  // network died, leave message lost) so nobody haunts the roster forever.
  private pruneStaleMembers() {
    if (!this.isHost || !this.partyCode) return;
    const now = Date.now();
    const stale: PartyMember[] = [];
    for (const m of this.members) {
      if (m.id === this.myMemberId) continue;
      const seen = this.memberLastSeen.get(m.id);
      if (!seen) {
        this.memberLastSeen.set(m.id, now);
        continue;
      }
      if (now - seen > 35000) stale.push(m);
    }
    if (!stale.length) return;
    const staleIds = new Set(stale.map(m => m.id));
    this.members = this.members.filter(m => !staleIds.has(m.id));
    stale.forEach(m => this.memberLastSeen.delete(m.id));
    this.notifyState();
    stale.forEach(m => this.notifySync({ type: 'memberLeft', member: m }));
    this.broadcastStateSync();
  }

  private startHostHeartbeat() {
    if (this.heartbeatTimer) globalThis.clearInterval(this.heartbeatTimer);
    let syncTick = 0;
    // Continuous 2.0s timeline sync — provides real-time phase alignment with negligible bandwidth (~0.05 KB/s)
    this.heartbeatTimer = globalThis.setInterval(() => {
      if (!this.isHost || !this.partyCode || this.status !== 'connected') return;
      this.pruneStaleMembers();
      syncTick++;
      const now = Date.now();
      const currentPos = this.getCurrentPosition();

      // When host is playing, broadcast timeline sync every 2.0s
      if (this.isPlaying) {
        this.publish({
          type: 'TIMELINE_SYNC',
          position: currentPos,
          isPlaying: true,
          buffering: this.isHostBuffering(),
          currentTrackId: this.currentTrack?.id || null,
          nextTrack: this.getNextTrackHint(currentPos),
          hostEpoch: this.hostEpoch,
          timestamp: now,
          senderId: this.myMemberId,
        });
      }

      // Heartbeat keepalive every 16 seconds (or when paused)
      if (syncTick % 8 === 0 || !this.isPlaying) {
        this.publish({
          type: 'HEARTBEAT',
          position: currentPos,
          isPlaying: this.isPlaying,
          buffering: this.isHostBuffering(),
          sharedAudioUrl: this.getActiveSharedAudioUrl(this.currentTrack?.id),
          currentTrackId: this.currentTrack?.id || null,
          currentTrack: this.currentTrack,
          membersCount: this.members.length,
          members: this.members,
          privacy: this.privacy,
          hostEpoch: this.hostEpoch,
          timestamp: now,
          senderId: this.myMemberId,
        });
      }
    }, 2000);
  }

  private broadcastStateSync() {
    if (!this.isHost || !this.partyCode) return;
    this.publish({
      type: 'MEMBERS_UPDATE',
      members: this.members,
      hostEpoch: this.hostEpoch,
      timestamp: Date.now(),
      senderId: this.myMemberId,
    });
  }

  /**
   * Reconciles a remote member roster snapshot with local state, preserving self
   * membership and optionally enforcing an explicit host member ID.
   */
  private applyMemberRoster(incoming: PartyMember[], explicitHostId?: string): boolean {
    const normalized: PartyMember[] = incoming
      .filter(m => m && typeof m.id === 'string' && typeof m.name === 'string')
      .map(m => ({
        ...m,
        isHost: explicitHostId ? m.id === explicitHostId : !!m.isHost,
      }));

    if (!normalized.some(m => m.id === this.myMemberId)) {
      normalized.push({
        id: this.myMemberId,
        name: this.myName,
        isHost: explicitHostId ? this.myMemberId === explicitHostId : this.isHost,
        joinedAt: Date.now(),
        avatarColor: this.myAvatarColor,
      });
    }

    const normalizedIds = new Set(normalized.map(m => m.id));
    const removed = this.members.filter(m => m.id !== this.myMemberId && !normalizedIds.has(m.id));

    const changed =
      normalized.length !== this.members.length ||
      normalized.some((m, idx) => {
        const prev = this.members[idx];
        return !prev || prev.id !== m.id || prev.name !== m.name || prev.isHost !== m.isHost;
      });

    if (changed) {
      this.members = normalized;
    }
    // Roster removals are leaves too: surface them like MEMBER_LEAVE does.
    removed.forEach(m => {
      this.memberLastSeen.delete(m.id);
      this.notifySync({ type: 'memberLeft', member: m });
    });
    return changed;
  }

  // Update current playback position from the host's audio loop
  public updateLocalPlaybackStatus(position: number, isPlaying: boolean, track: MediaTrack | null) {
    this.position = position;
    this.isPlaying = isPlaying;
    if (track) this.currentTrack = track;
  }

  // --- MQTT Client Connection ---
  private async connectMqtt(code: string): Promise<void> {
    // mqtt.js is ~340 KB. Load it only when someone actually starts or joins a party,
    // so it no longer weighs down every app launch.
    const mqttModule: any = await import('mqtt');
    const mqtt = (mqttModule.default ?? mqttModule) as typeof import('mqtt').default;
    return new Promise((resolve, reject) => {
      const topic = this.getTopic(code);
      const clientId = `freq_${this.myMemberId}_${Math.floor(Math.random() * 10000)}`;

      let settled = false;
      let attempt = 0;
      let client: MqttClient | null = null;
      let timeoutHandle: ReturnType<typeof setTimeout> | null = null;

      const clearTimer = () => {
        if (timeoutHandle) {
          clearTimeout(timeoutHandle);
          timeoutHandle = null;
        }
      };

      const finish = (err?: Error) => {
        if (settled) return;
        settled = true;
        clearTimer();
        if (err) {
          try {
            client?.end(true);
          } catch {}
          this.client = null;
          reject(err);
        } else {
          resolve();
        }
      };

      const tryBroker = () => {
        if (settled) return;
        const brokerUrl = BROKERS[attempt];
        if (!brokerUrl) {
          finish(new Error('Could not reach any party server. Check your connection and try again.'));
          return;
        }
        attempt += 1;
        this.activeBroker = brokerUrl;

        // One broker attempt may only move on once: an error and the timeout
        // can both fire, and moving on twice would start duplicate clients.
        let answered = false;
        const nextBroker = (reason: string) => {
          if (settled || answered) return;
          answered = true;
          clearTimer();
          try {
            client?.end(true);
          } catch {}
          console.warn(`[PartyService] Broker ${brokerUrl} unavailable: ${reason}`);
          tryBroker();
        };

        try {
          client = mqtt.connect(brokerUrl, {
            clientId,
            clean: true,
            connectTimeout: 8000,
            reconnectPeriod: 3000,
            keepalive: 30,
          });
        } catch (err: any) {
          nextBroker(err?.message || 'connect threw');
          return;
        }

        timeoutHandle = setTimeout(() => nextBroker('timed out'), 8500);

        client.on('connect', () => {
          if (settled) return;
          // The browser build of mqtt.js keeps its keepalive clock in a blob
          // worker, so a CSP without worker-src blob: breaks the handshake
          // here. Guard so a failed subscribe rejects instead of hanging.
          clearTimer();
          this.client = client;
          const active = client;
          if (!active) return;
          active.subscribe(topic, { qos: 0 }, err => {
            if (err) finish(err);
            else finish();
          });
        });

        client.on('message', (_topic, message) => {
          try {
            const payload = JSON.parse(message.toString());
            this.handleIncomingMessage(payload, 'mqtt');
          } catch (e) {
            console.warn('[PartyService] Failed to parse message:', e);
          }
        });

        client.on('error', err => {
          console.warn('[PartyService] MQTT error on broker:', brokerUrl, err);
          nextBroker(err?.message || 'socket error');
        });

        client.on('close', () => {
          if (this.status === 'connected') {
            console.log('[PartyService] Connection closed, reconnecting...');
          }
        });
      };

      tryBroker();
    });
  }

  private publish(payload: any, opts?: { noLan?: boolean; lanOnly?: boolean }) {
    if (!this.partyCode) return;
    if (!this.client && !this.lanGuestSocket && !this.lanHostActive) return;
    const enriched: any = { ...payload };
    if (!enriched.msgId) {
      enriched.msgId = `${this.myMemberId}-${Date.now().toString(36)}-${(++this.msgSeq).toString(36)}`;
    }
    const msg = JSON.stringify(enriched);
    if (!opts?.lanOnly && this.client && this.partyCode) {
      this.client.publish(this.getTopic(this.partyCode), msg, { qos: 0 });
    }
    if (!opts?.noLan) this.sendOverLan(msg);
  }

  // --- Inbound Message Handler ---
  private handleIncomingMessage(payload: any, transport: 'lan' | 'mqtt' = 'mqtt') {
    if (!payload || !payload.type) return;

    // Ignore packets from self
    if (payload.senderId === this.myMemberId) return;

    // A message can arrive twice (MQTT + local Wi-Fi link); act on it once.
    // TIME_PONG is exempt so the guest can keep the lowest-RTT (LAN) sample.
    if (payload.msgId && payload.type !== 'TIME_PONG') {
      if (this.seenMsgIdSet.has(payload.msgId)) return;
      this.seenMsgIdSet.add(payload.msgId);
      this.seenMsgIds.push(payload.msgId);
      if (this.seenMsgIds.length > 500) {
        const old = this.seenMsgIds.shift();
        if (old) this.seenMsgIdSet.delete(old);
      }
    }

    // Any traffic from a known member counts as liveness for pruning.
    if (payload.senderId && this.members.some(m => m.id === payload.senderId)) {
      this.memberLastSeen.set(payload.senderId, Date.now());
    }

    switch (payload.type) {
      case 'JOIN_REQUEST': {
        if (!this.isHost) return;
        const newMember: PartyMember = payload.member;
        if (!newMember || !newMember.id) return;

        // Capacity guard: Maximum 5 people (1 Host + 4 Members)
        if (this.members.length >= 5) {
          this.publish({
            type: 'JOIN_REJECTED',
            targetMemberId: newMember.id,
            reason: 'Party is already full (maximum 5 people).',
            senderId: this.myMemberId,
          });
          return;
        }

        this.memberLastSeen.set(newMember.id, Date.now());
        // Add member if not already present
        const addedNewMember = !this.members.some(m => m.id === newMember.id);
        if (addedNewMember) {
          this.members.push({ ...newMember, isHost: false });
          this.notifyState();
          this.notifySync({ type: 'memberJoined', member: newMember });
        }

        // Accept and send current state
        const livePos = this.getCurrentPosition();
        this.publish({
          type: 'JOIN_ACCEPTED',
          targetMemberId: newMember.id,
          partyCode: this.partyCode,
          members: this.members,
          currentTrack: this.currentTrack,
          sharedAudioUrl: this.getActiveSharedAudioUrl(this.currentTrack?.id),
          isPlaying: this.isPlaying,
          position: livePos,
          nextTrack: this.getNextTrackHint(livePos),
          lan: this.lanInfo ? { ...this.lanInfo } : null,
          privacy: this.privacy,
          hostEpoch: this.hostEpoch,
          timestamp: Date.now(),
          senderId: this.myMemberId,
        });

        // Keep existing listeners' member lists (and Discord RPC rosters) in sync
        if (addedNewMember) {
          this.broadcastStateSync();
        }
        break;
      }

      case 'JOIN_ACCEPTED': {
        if (this.isHost) return;
        // Verify this acceptance is for me
        if (payload.targetMemberId !== this.myMemberId) return;

        if (this.joinTimeoutTimer) {
          globalThis.clearInterval(this.joinTimeoutTimer);
          this.joinTimeoutTimer = null;
        }

        if (typeof payload.partyCode === 'string' && payload.partyCode.length === 4) {
          this.partyCode = payload.partyCode;
        }
        this.status = 'connected';
        this.joinResolve?.();
        if (typeof payload.hostEpoch === 'number') {
          this.hostEpoch = payload.hostEpoch;
        }
        this.startClockSync();
        if (payload.lan) this.handleLanInfo(payload.lan);
        this.startLanProbing();
        this.privacy = payload.privacy === 'public' ? 'public' : 'private';
        this.members = Array.isArray(payload.members) ? payload.members : [];
        // Ensure my record is in the members list
        if (!this.members.some(m => m.id === this.myMemberId)) {
          this.members.push({
            id: this.myMemberId,
            name: this.myName,
            isHost: false,
            joinedAt: Date.now(),
            avatarColor: this.myAvatarColor,
          });
        }
        const hostMember = this.members.find(m => m.isHost);
        this.saveRecentParty({
          code: this.partyCode!,
          hostName: hostMember?.name || 'Party Host',
          isHost: false,
          timestamp: Date.now(),
        });
        this.notifyState();

        // Initial sync of track & position
        if (payload.currentTrack) {
          const directPos = Math.max(0, payload.position || 0);
          this.notifySync({
            type: 'track',
            track: payload.currentTrack,
            sharedAudioUrl: this.isPublicSharedAudioUrl(payload.sharedAudioUrl) ? payload.sharedAudioUrl : null,
            nextTrack: payload.nextTrack || null,
            isPlaying: !!payload.isPlaying,
            position: directPos,
            timestamp: payload.timestamp || Date.now(),
          });
        }
        break;
      }

      case 'JOIN_REJECTED': {
        if (this.isHost) return;
        if (payload.targetMemberId !== this.myMemberId) return;

        if (this.joinTimeoutTimer) {
          globalThis.clearInterval(this.joinTimeoutTimer);
          this.joinTimeoutTimer = null;
        }

        this.status = 'error';
        this.errorMessage = payload.reason || 'Party is full or cannot be joined.';
        this.notifyState();
        this.joinReject?.(new Error(this.errorMessage || 'Party is full or cannot be joined.'));
        this.leaveParty();
        break;
      }

      case 'MEMBERS_UPDATE': {
        if (typeof payload.hostEpoch === 'number' && payload.hostEpoch < this.hostEpoch) return;
        const epochAdvanced = typeof payload.hostEpoch === 'number' && payload.hostEpoch > this.hostEpoch;
        const currentHost = this.members.find(m => m.isHost);
        if (!epochAdvanced && (this.isHost || (currentHost && payload.senderId !== currentHost.id))) return;

        if (Array.isArray(payload.members)) {
          const prevIds = new Set(this.members.map(m => m.id));
          const explicitHostId = epochAdvanced
            ? payload.members.find((m: any) => m?.isHost)?.id
            : undefined;
          const changed = this.applyMemberRoster(payload.members, explicitHostId);
          if (epochAdvanced) {
            this.hostEpoch = payload.hostEpoch;
            const amINewHost = !!this.members.find(m => m.id === this.myMemberId)?.isHost;
            this.isHost = amINewHost;
            if (amINewHost) {
              this.startHostHeartbeat();
              this.stopGuestPresence();
            } else if (this.heartbeatTimer) {
              globalThis.clearInterval(this.heartbeatTimer);
              this.heartbeatTimer = null;
              this.startGuestPresence();
            }
          }
          if (changed || epochAdvanced) {
            this.notifyState();
            if (this.status === 'connected') {
              for (const m of this.members) {
                if (m.id !== this.myMemberId && !prevIds.has(m.id)) {
                  this.notifySync({ type: 'memberJoined', member: m });
                }
              }
            }
          }
        }
        break;
      }

      case 'HOST_TRANSFER': {
        const newHostId = typeof payload.newHostId === 'string' ? payload.newHostId : '';
        if (!newHostId) return;
        if (typeof payload.hostEpoch === 'number' && payload.hostEpoch <= this.hostEpoch) return;

        const currentHost = this.members.find(m => m.isHost);
        const epochStep = typeof payload.hostEpoch === 'number' ? payload.hostEpoch - this.hostEpoch : 1;
        // Reject spoofed transfers on the active epoch; allow epoch jumps > 1 to heal missed transfers.
        if (epochStep <= 1 && currentHost && payload.senderId !== currentHost.id) return;

        this.hostEpoch = typeof payload.hostEpoch === 'number' ? payload.hostEpoch : this.hostEpoch + 1;
        if (payload.privacy === 'public' || payload.privacy === 'private') {
          this.privacy = payload.privacy;
        }
        if (Array.isArray(payload.members)) {
          this.applyMemberRoster(payload.members, newHostId);
        } else {
          this.members = this.members.map(m => ({ ...m, isHost: m.id === newHostId }));
        }

        const newHost = this.members.find(m => m.id === newHostId);
        const amINewHost = newHostId === this.myMemberId;
        this.isHost = amINewHost;

        if (amINewHost) {
          this.stopClockSync();
          this.disconnectGuestLan();
          if (payload.currentTrack && !this.currentTrack) {
            this.currentTrack = payload.currentTrack;
          }
          if (typeof payload.isPlaying === 'boolean') {
            this.isPlaying = payload.isPlaying;
          }
          if (typeof payload.position === 'number') {
            this.position = Math.max(0, payload.position);
          }
          this.startHostHeartbeat();
          this.stopGuestPresence();
          void this.startLanHost();
          this.saveRecentParty({
            code: this.partyCode!,
            hostName: this.myName,
            isHost: true,
            timestamp: Date.now(),
          });
        } else {
          if (this.heartbeatTimer) {
            globalThis.clearInterval(this.heartbeatTimer);
            this.heartbeatTimer = null;
          }
          this.stopLanHost();
          this.startGuestPresence();
          this.startClockSync();
          this.startLanProbing();
          this.saveRecentParty({
            code: this.partyCode!,
            hostName: newHost?.name || 'Party Host',
            isHost: false,
            timestamp: Date.now(),
          });
        }

        this.notifyState();
        this.notifySync({
          type: 'hostChanged',
          member: newHost,
          previousHostId: payload.previousHostId,
        });

        if (amINewHost) {
          // Send immediate heartbeat so any straggling peer confirms the new host without waiting 16s.
          const livePos = this.getCurrentPosition();
          this.publish({
            type: 'HEARTBEAT',
            position: livePos,
            isPlaying: this.isPlaying,
            currentTrackId: this.currentTrack?.id || null,
            currentTrack: this.currentTrack,
            membersCount: this.members.length,
            members: this.members,
            privacy: this.privacy,
            hostEpoch: this.hostEpoch,
            timestamp: Date.now(),
            senderId: this.myMemberId,
          });
        }
        break;
      }

      case 'MEMBER_LEAVE': {
        const leftId = payload.memberId;
        const exiting = this.members.find(m => m.id === leftId);
        this.members = this.members.filter(m => m.id !== leftId);
        this.notifyState();
        if (exiting) {
          this.notifySync({ type: 'memberLeft', member: exiting });
        }
        if (this.isHost && exiting) {
          this.broadcastStateSync();
        }
        break;
      }

      case 'HOST_LEAVE': {
        if (this.isHost) return;
        const currentHost = this.members.find(m => m.isHost);
        if (currentHost && payload.senderId && payload.senderId !== currentHost.id) return;
        this.notifySync({ type: 'hostEnded', reason: 'The host has ended the party.' });
        this.leaveParty();
        break;
      }

      case 'KICK_MEMBER': {
        if (payload.targetMemberId === this.myMemberId) {
          this.notifySync({ type: 'kicked', reason: 'You have been removed from the party by the host.' });
          this.leaveParty();
        } else {
          const kicked = this.members.find(m => m.id === payload.targetMemberId);
          this.members = this.members.filter(m => m.id !== payload.targetMemberId);
          this.memberLastSeen.delete(payload.targetMemberId);
          this.notifyState();
          if (kicked) {
            this.notifySync({ type: 'memberLeft', member: kicked });
          }
        }
        break;
      }

      case 'TRACK_CHANGE': {
        if (this.isHost) return;
        if (typeof payload.hostEpoch === 'number' && payload.hostEpoch < this.hostEpoch) return;
        if (payload.track) {
          const directPos = Math.max(0, payload.position || 0);
          this.currentTrack = payload.track;
          this.isPlaying = !!payload.isPlaying;
          this.position = directPos;
          this.notifySync({
            type: 'track',
            track: payload.track,
            sharedAudioUrl: this.isPublicSharedAudioUrl(payload.sharedAudioUrl) ? payload.sharedAudioUrl : null,
            position: directPos,
            isPlaying: !!payload.isPlaying,
            timestamp: payload.timestamp || Date.now(),
          });
        }
        break;
      }

      case 'PLAY_STATE': {
        if (this.isHost) return;
        if (typeof payload.hostEpoch === 'number' && payload.hostEpoch < this.hostEpoch) return;
        const directPos = Math.max(0, payload.position || 0);
        this.isPlaying = !!payload.isPlaying;
        this.position = directPos;
        this.notifySync({
          type: 'playState',
          isPlaying: !!payload.isPlaying,
          position: directPos,
          timestamp: payload.timestamp || Date.now(),
        });
        break;
      }

      case 'SEEK': {
        if (this.isHost) return;
        if (typeof payload.hostEpoch === 'number' && payload.hostEpoch < this.hostEpoch) return;
        const directPos = Math.max(0, payload.position || 0);
        this.position = directPos;
        this.notifySync({
          type: 'seek',
          position: directPos,
          isPlaying: !!payload.isPlaying,
          timestamp: payload.timestamp || Date.now(),
        });
        break;
      }

      case 'TIMELINE_SYNC':
      case 'HEARTBEAT': {
        if (typeof payload.hostEpoch === 'number' && payload.hostEpoch < this.hostEpoch) return;
        const epochAdvanced = typeof payload.hostEpoch === 'number' && payload.hostEpoch > this.hostEpoch;
        if (this.isHost && !epochAdvanced) return;

        let stateDirty = false;
        let promotedByHeartbeat = false;
        let recoveredHost: PartyMember | undefined;

        if (payload.type === 'HEARTBEAT') {
          if (payload.privacy === 'public' || payload.privacy === 'private') {
            if (this.privacy !== payload.privacy) {
              this.privacy = payload.privacy;
              stateDirty = true;
            }
          }
          if (Array.isArray(payload.members)) {
            const explicitHostId = epochAdvanced
              ? (payload.members.find((m: any) => m?.isHost)?.id || payload.senderId)
              : undefined;
            if (this.applyMemberRoster(payload.members, explicitHostId)) {
              stateDirty = true;
            }
            if (epochAdvanced) {
              this.hostEpoch = payload.hostEpoch;
              const amINewHost = !!this.members.find(m => m.id === this.myMemberId)?.isHost;
              this.isHost = amINewHost;
              recoveredHost = this.members.find(m => m.isHost);
              promotedByHeartbeat = true;
              stateDirty = true;
              if (amINewHost) {
                this.startHostHeartbeat();
              } else if (this.heartbeatTimer) {
                globalThis.clearInterval(this.heartbeatTimer);
                this.heartbeatTimer = null;
              }
            }
          }
        }

        if (stateDirty) {
          this.notifyState();
        }
        if (promotedByHeartbeat && recoveredHost) {
          this.notifySync({ type: 'hostChanged', member: recoveredHost });
        }
        if (this.isHost) return;

        const directPos = Math.max(0, payload.position || 0);
        // Self-heal if a guest missed an earlier MQTT QoS 0 TRACK_CHANGE packet:
        // adopt the full track from HEARTBEAT or request a TRACK_CHANGE replay on TIMELINE_SYNC.
        const reportedTrackId =
          typeof payload.currentTrackId === 'string' && payload.currentTrackId
            ? payload.currentTrackId
            : payload.currentTrack?.id || null;
        if (reportedTrackId && reportedTrackId !== this.currentTrack?.id) {
          if (payload.currentTrack && payload.currentTrack.id === reportedTrackId) {
            this.currentTrack = payload.currentTrack;
            this.isPlaying = !!payload.isPlaying;
            this.position = directPos;
            this.notifySync({
              type: 'track',
              track: payload.currentTrack,
              sharedAudioUrl: this.isPublicSharedAudioUrl(payload.sharedAudioUrl) ? payload.sharedAudioUrl : null,
              nextTrack: payload.nextTrack || null,
              position: directPos,
              isPlaying: !!payload.isPlaying,
              timestamp: payload.timestamp || Date.now(),
            });
            break;
          }
          const now = Date.now();
          if (now - this.lastTrackSyncAskAt >= 3000) {
            this.lastTrackSyncAskAt = now;
            this.publish({
              type: 'TRACK_SYNC_REQUEST',
              senderId: this.myMemberId,
            });
          }
        }

        // Monotonic guard: a delayed MQTT copy of an older tick must never
        // seek the guest backwards after a fresher LAN tick already applied.
        const ts = typeof payload.timestamp === 'number' ? payload.timestamp : 0;
        if (ts && ts < this.lastTimelineTs) break;
        if (ts) this.lastTimelineTs = ts;

        this.notifySync({
          type: 'timelineSync',
          nextTrack: payload.nextTrack || null,
          position: directPos,
          isPlaying: !!payload.isPlaying,
          buffering: !!payload.buffering,
          timestamp: payload.timestamp || Date.now(),
        });
        break;
      }

      case 'TRACK_SYNC_REQUEST': {
        if (!this.isHost || !this.currentTrack) return;
        const now = Date.now();
        if (now - this.lastTrackSyncReplyAt < 1000) return;
        this.lastTrackSyncReplyAt = now;
        this.broadcastTrackChange(this.currentTrack, this.getCurrentPosition(), this.isPlaying);
        break;
      }

      case 'LAN_HELLO': {
        if (!this.isHost) return;
        if (payload.partyCode && payload.partyCode !== this.partyCode) return;
        this.pushImmediateSync();
        break;
      }

      case 'LAN_PROBE': {
        if (!this.isHost || !this.lanInfo) return;
        if (payload.partyCode && payload.partyCode !== this.partyCode) return;
        const now = Date.now();
        if (now - this.lanLastProbeReplyAt < 350) return;
        this.lanLastProbeReplyAt = now;
        this.publish({
          type: 'LAN_INFO',
          lan: { ...this.lanInfo },
          hostEpoch: this.hostEpoch,
          timestamp: now,
          senderId: this.myMemberId,
        });
        break;
      }

      case 'LAN_INFO': {
        if (this.isHost) return;
        if (payload.lan) this.handleLanInfo(payload.lan);
        break;
      }

      case 'TIME_PING': {
        if (!this.isHost) return;
        if (typeof payload.t0 !== 'number' || typeof payload.pingId !== 'string') return;
        const t1 = Date.now();
        const t2 = Date.now();
        this.publish(
          {
            type: 'TIME_PONG',
            pingId: payload.pingId,
            t0: payload.t0,
            t1,
            t2,
            timestamp: t2,
            senderId: this.myMemberId,
          },
          transport === 'lan' ? { lanOnly: true } : undefined,
        );
        break;
      }

      case 'TIME_PONG': {
        if (this.isHost) return;
        const pingId = typeof payload.pingId === 'string' ? payload.pingId : '';
        if (!pingId || !this.pendingClockPings.has(pingId)) return;
        if (typeof payload.t0 !== 'number' || typeof payload.t1 !== 'number' || typeof payload.t2 !== 'number') return;
        // Once we are on direct Wi-Fi, never let noisy MQTT samples pollute clock offset.
        if (transport === 'mqtt' && this.isLanDirect()) return;
        const t3 = Date.now();
        // Consume the ping: duplicate/late pongs must not re-enter the estimator.
        this.pendingClockPings.delete(pingId);
        const rtt = Math.max(0, (t3 - payload.t0) - (payload.t2 - payload.t1));
        const offset = ((payload.t1 - payload.t0) + (payload.t2 - t3)) / 2;
        if (!Number.isFinite(offset) || rtt > 4000) return;
        if (transport === 'lan') {
          this.clockSamples = this.clockSamples.filter(s => s.transport === 'lan');
        }
        // Age-based window (15s): a burst of 8 pings can't flush history, and
        // stale samples from a previous network state expire on their own.
        this.clockSamples = this.clockSamples.filter(s => t3 - s.at <= 15000);
        this.clockSamples.push({ offset, rtt, transport, at: t3 });
        while (this.clockSamples.length > 16) this.clockSamples.shift();
        // Median of the lowest-RTT 5 samples rejects Wi-Fi jitter spikes.
        const best = [...this.clockSamples].sort((a, b) => a.rtt - b.rtt).slice(0, 5);
        const offsets = best.map(s => s.offset).sort((a, b) => a - b);
        const mid = Math.floor(offsets.length / 2);
        const rawOffset = offsets.length % 2 === 1 ? offsets[mid] : (offsets[mid - 1] + offsets[mid]) / 2;
        // Slew-limit the applied offset so one asymmetric sample can't jump
        // every seek target by tens of ms. First lock applies raw.
        this.clockOffsetMs = this.clockSynced
          ? this.clockOffsetMs + Math.max(-50, Math.min(50, rawOffset - this.clockOffsetMs))
          : rawOffset;
        this.clockAnchor = {
          hostMs: Date.now() + this.clockOffsetMs,
          perfMs: typeof performance !== 'undefined' ? performance.now() : 0,
        };
        this.clockRttMs = best[0].rtt;
        this.clockSynced = true;
        break;
      }

      case 'PRIVACY_UPDATE': {
        if (this.isHost) return;
        if (typeof payload.hostEpoch === 'number' && payload.hostEpoch < this.hostEpoch) return;
        this.privacy = payload.privacy === 'public' ? 'public' : 'private';
        this.notifyState();
        break;
      }

      case 'REACTION': {
        if (payload.reaction) {
          this.notifySync({
            type: 'reaction',
            reaction: payload.reaction,
          });
        }
        break;
      }

      case 'MEMBER_RENAME': {
        const memberId = typeof payload.memberId === 'string' ? payload.memberId : '';
        const newName = typeof payload.name === 'string' ? payload.name.trim().slice(0, 24) : '';
        if (!memberId || !newName) return;
        const target = this.members.find(m => m.id === memberId);
        if (!target || target.name === newName) return;
        this.members = this.members.map(m => (m.id === memberId ? { ...m, name: newName } : m));
        this.notifyState();
        if (this.isHost) {
          this.broadcastStateSync();
        }
        break;
      }
    }
  }
}

export const partyService = new PartyService();
