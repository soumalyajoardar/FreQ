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
  type: 'track' | 'playState' | 'seek' | 'timelineSync' | 'reaction' | 'memberJoined' | 'memberLeft' | 'kicked' | 'hostEnded';
  track?: MediaTrack;
  /** Host's upcoming track, sent ahead in the last 30s so guests can pre-resolve its stream. */
  nextTrack?: MediaTrack | null;
  isPlaying?: boolean;
  position?: number;
  timestamp?: number;
  reaction?: PartyReaction;
  member?: PartyMember;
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

  private heartbeatTimer: number | null = null;
  private joinTimeoutTimer: number | null = null;
  private activeBroker: string = PRIMARY_BROKER;
  private positionGetter: (() => number) | null = null;
  private nextTrackGetter: (() => MediaTrack | null) | null = null;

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
    // If in party, update our own member entry
    const me = this.members.find(m => m.id === this.myMemberId);
    if (me) {
      me.name = clean;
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
    this.status = 'connecting';
    this.errorMessage = null;
    this.notifyState();

    try {
      await this.connectMqtt(cleanCode);

      // Send JOIN_REQUEST to room
      this.sendJoinRequest();

      // Wait up to 6 seconds for host acceptance
      await new Promise<void>((resolve, reject) => {
        let attempts = 0;
        const retryInterval = window.setInterval(() => {
          if (this.status === 'connected') {
            clearInterval(retryInterval);
            resolve();
            return;
          }
          if (this.status === 'error') {
            clearInterval(retryInterval);
            reject(new Error(this.errorMessage || 'Failed to join party.'));
            return;
          }
          attempts++;
          if (attempts > 3) {
            clearInterval(retryInterval);
            this.leaveParty();
            const msg = 'Party not found or Host is offline. Check the 4-digit code and try again.';
            this.errorMessage = msg;
            this.status = 'error';
            this.notifyState();
            reject(new Error(msg));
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
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    if (this.joinTimeoutTimer) {
      clearInterval(this.joinTimeoutTimer);
      this.joinTimeoutTimer = null;
    }

    if (this.client && this.partyCode) {
      try {
        if (this.isHost) {
          this.publish({ type: 'HOST_LEAVE', senderId: this.myMemberId });
        } else {
          this.publish({ type: 'MEMBER_LEAVE', memberId: this.myMemberId, senderId: this.myMemberId });
        }
      } catch {
        // Ignored
      }
      try {
        this.client.end(true);
      } catch {}
      this.client = null;
    }

    this.partyCode = null;
    this.isHost = false;
    this.status = 'idle';
    this.errorMessage = null;
    this.members = [];
    this.notifyState();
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
  public broadcastTrackChange(track: MediaTrack, position = 0, isPlaying = true) {
    if (!this.isHost || !this.partyCode || this.status !== 'connected') return;
    this.currentTrack = track;
    this.position = position;
    this.isPlaying = isPlaying;
    this.publish({
      type: 'TRACK_CHANGE',
      track,
      position,
      isPlaying,
      timestamp: Date.now(),
      senderId: this.myMemberId,
    });
  }

  public broadcastPlayState(isPlaying: boolean, position?: number) {
    if (!this.isHost || !this.partyCode || this.status !== 'connected') return;
    const finalPos = typeof position === 'number' ? position : this.getCurrentPosition();
    this.isPlaying = isPlaying;
    this.position = finalPos;
    this.publish({
      type: 'PLAY_STATE',
      isPlaying,
      position: finalPos,
      timestamp: Date.now(),
      senderId: this.myMemberId,
    });
  }

  public broadcastSeek(position: number) {
    if (!this.isHost || !this.partyCode || this.status !== 'connected') return;
    this.position = position;
    this.publish({
      type: 'SEEK',
      position,
      isPlaying: this.isPlaying,
      timestamp: Date.now(),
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

  // --- Host Heartbeat & Periodic Sync ---
  private startHostHeartbeat() {
    if (this.heartbeatTimer) clearInterval(this.heartbeatTimer);
    let syncTick = 0;
    // Continuous 2.0s timeline sync — provides real-time phase alignment with negligible bandwidth (~0.05 KB/s)
    this.heartbeatTimer = window.setInterval(() => {
      if (!this.isHost || !this.partyCode || this.status !== 'connected') return;
      syncTick++;
      const now = Date.now();
      const currentPos = this.getCurrentPosition();

      // When host is playing, broadcast timeline sync every 2.0s
      if (this.isPlaying) {
        this.publish({
          type: 'TIMELINE_SYNC',
          position: currentPos,
          isPlaying: true,
          currentTrackId: this.currentTrack?.id || null,
          nextTrack: this.getNextTrackHint(currentPos),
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
          currentTrackId: this.currentTrack?.id || null,
          membersCount: this.members.length,
          privacy: this.privacy,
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
      senderId: this.myMemberId,
    });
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
            this.handleIncomingMessage(payload);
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

  private publish(payload: any) {
    if (!this.client || !this.partyCode) return;
    const topic = this.getTopic(this.partyCode);
    const msg = JSON.stringify(payload);
    this.client.publish(topic, msg, { qos: 0 });
  }

  // --- Inbound Message Handler ---
  private handleIncomingMessage(payload: any) {
    if (!payload || !payload.type) return;

    // Ignore packets from self
    if (payload.senderId === this.myMemberId) return;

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

        // Add member if not already present
        if (!this.members.some(m => m.id === newMember.id)) {
          this.members.push(newMember);
          this.notifyState();
          this.notifySync({ type: 'memberJoined', member: newMember });
        }

        // Accept and send current state
        const livePos = this.getCurrentPosition();
        this.publish({
          type: 'JOIN_ACCEPTED',
          targetMemberId: newMember.id,
          members: this.members,
          currentTrack: this.currentTrack,
          isPlaying: this.isPlaying,
          position: livePos,
          nextTrack: this.getNextTrackHint(livePos),
          privacy: this.privacy,
          timestamp: Date.now(),
          senderId: this.myMemberId,
        });
        break;
      }

      case 'JOIN_ACCEPTED': {
        if (this.isHost) return;
        // Verify this acceptance is for me
        if (payload.targetMemberId !== this.myMemberId) return;

        if (this.joinTimeoutTimer) {
          clearInterval(this.joinTimeoutTimer);
          this.joinTimeoutTimer = null;
        }

        this.status = 'connected';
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
          clearInterval(this.joinTimeoutTimer);
          this.joinTimeoutTimer = null;
        }

        this.status = 'error';
        this.errorMessage = payload.reason || 'Party is full or cannot be joined.';
        this.notifyState();
        this.leaveParty();
        break;
      }

      case 'MEMBERS_UPDATE': {
        if (this.isHost) return;
        if (Array.isArray(payload.members)) {
          this.members = payload.members;
          this.notifyState();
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
        break;
      }

      case 'HOST_LEAVE': {
        if (this.isHost) return;
        this.notifySync({ type: 'hostEnded', reason: 'The host has ended the party.' });
        this.leaveParty();
        break;
      }

      case 'KICK_MEMBER': {
        if (payload.targetMemberId === this.myMemberId) {
          this.notifySync({ type: 'kicked', reason: 'You have been removed from the party by the host.' });
          this.leaveParty();
        } else {
          this.members = this.members.filter(m => m.id !== payload.targetMemberId);
          this.notifyState();
        }
        break;
      }

      case 'TRACK_CHANGE': {
        if (this.isHost) return;
        if (payload.track) {
          const directPos = Math.max(0, payload.position || 0);
          this.currentTrack = payload.track;
          this.isPlaying = !!payload.isPlaying;
          this.position = directPos;
          this.notifySync({
            type: 'track',
            track: payload.track,
            position: directPos,
            isPlaying: !!payload.isPlaying,
            timestamp: payload.timestamp || Date.now(),
          });
        }
        break;
      }

      case 'PLAY_STATE': {
        if (this.isHost) return;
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
        if (this.isHost) return;
        // Host privacy can change mid-party; the heartbeat keeps stragglers
        // (and anyone who joined before the change) in sync.
        if (payload.type === 'HEARTBEAT' && (payload.privacy === 'public' || payload.privacy === 'private')) {
          if (this.privacy !== payload.privacy) {
            this.privacy = payload.privacy;
            this.notifyState();
          }
        }
        const directPos = Math.max(0, payload.position || 0);
        this.notifySync({
          type: 'timelineSync',
          nextTrack: payload.nextTrack || null,
          position: directPos,
          isPlaying: !!payload.isPlaying,
          timestamp: payload.timestamp || Date.now(),
        });
        break;
      }

      case 'PRIVACY_UPDATE': {
        if (this.isHost) return;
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
    }
  }
}

export const partyService = new PartyService();
