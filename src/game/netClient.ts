import type {
  ActivityId,
  CapyAppearance,
  ClientMessage,
  ConnectionStatus,
  PlayerId,
  PlayerTransform,
  RoomSnapshot,
  ServerMessage,
  SharedWorldState,
} from '../shared/types';

export interface NetClientCallbacks {
  onStatus: (status: ConnectionStatus) => void;
  onPing: (ms: number | null) => void;
  onJoined: (role: PlayerId, snapshot: RoomSnapshot) => void;
  onError: (message: string) => void;
  onPresence: (hostConnected: boolean, guestConnected: boolean) => void;
  onSync: (snapshot: RoomSnapshot) => void;
  onRemoteMove: (playerId: PlayerId, transform: PlayerTransform) => void;
  onRemoteCustomize: (playerId: PlayerId, appearance: CapyAppearance) => void;
  onRemoteEmote: (playerId: PlayerId, until: number) => void;
  onWorldUpdate: (world: SharedWorldState) => void;
}

export class CoopNetClient {
  private ws: WebSocket | null = null;
  private callbacks: NetClientCallbacks;
  private status: ConnectionStatus = 'offline';
  private activeRoomCode: string | null = null;
  private lastAppearance: CapyAppearance | null = null;
  private reconnectAttempts = 0;
  private reconnectTimer: number | null = null;
  private pingTimer: number | null = null;
  private lastMoveSentAt = 0;
  private manualClose = false;
  private pendingOnOpen: (() => void) | null = null;

  constructor(callbacks: NetClientCallbacks) {
    this.callbacks = callbacks;
  }

  private getWsUrl(): string {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${protocol}//${window.location.host}/ws`;
  }

  private setStatus(next: ConnectionStatus) {
    this.status = next;
    this.callbacks.onStatus(next);
  }

  private ensureSocket(onOpenAction: () => void) {
    this.manualClose = false;
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      onOpenAction();
      return;
    }

    this.pendingOnOpen = onOpenAction;

    if (this.ws && this.ws.readyState === WebSocket.CONNECTING) {
      return;
    }

    this.setStatus(this.reconnectAttempts > 0 ? 'reconnecting' : 'connecting');

    const socket = new WebSocket(this.getWsUrl());
    this.ws = socket;

    socket.onopen = () => {
      this.reconnectAttempts = 0;
      this.setStatus('connected');
      this.startHeartbeat();
      if (this.pendingOnOpen) {
        const fn = this.pendingOnOpen;
        this.pendingOnOpen = null;
        fn();
      } else if (this.activeRoomCode && this.lastAppearance) {
        this.send({
          type: 'room:join',
          code: this.activeRoomCode,
          appearance: this.lastAppearance,
        });
      }
    };

    socket.onmessage = (event) => {
      let msg: ServerMessage;
      try {
        msg = JSON.parse(String(event.data)) as ServerMessage;
      } catch {
        return;
      }

      switch (msg.type) {
        case 'pong': {
          const rtt = Math.max(1, Math.round(Date.now() - msg.ts));
          this.callbacks.onPing(rtt);
          break;
        }
        case 'room:joined':
          this.activeRoomCode = msg.snapshot.code;
          this.callbacks.onJoined(msg.role, msg.snapshot);
          break;
        case 'room:error':
          this.callbacks.onError(msg.message);
          break;
        case 'room:presence':
          this.callbacks.onPresence(msg.hostConnected, msg.guestConnected);
          break;
        case 'room:sync':
          this.callbacks.onSync(msg.snapshot);
          break;
        case 'player:moved':
          this.callbacks.onRemoteMove(msg.playerId, msg.transform);
          break;
        case 'player:customized':
          this.callbacks.onRemoteCustomize(msg.playerId, msg.appearance);
          break;
        case 'player:emoted':
          this.callbacks.onRemoteEmote(msg.playerId, msg.until);
          break;
        case 'world:updated':
          this.callbacks.onWorldUpdate(msg.world);
          break;
      }
    };

    socket.onerror = () => {
      // onclose handles reconnection cleanly
    };

    socket.onclose = () => {
      this.stopHeartbeat();
      this.callbacks.onPing(null);
      if (this.manualClose || !this.activeRoomCode) {
        this.setStatus('offline');
        return;
      }
      this.scheduleReconnect();
    };
  }

  private startHeartbeat() {
    this.stopHeartbeat();
    this.send({ type: 'ping', ts: Date.now() });
    this.pingTimer = window.setInterval(() => {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.send({ type: 'ping', ts: Date.now() });
      }
    }, 3000);
  }

  private stopHeartbeat() {
    if (this.pingTimer !== null) {
      window.clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  private scheduleReconnect() {
    if (this.reconnectTimer !== null) return;
    this.reconnectAttempts += 1;
    this.setStatus('reconnecting');
    const delay = Math.min(5000, 650 * Math.pow(1.6, this.reconnectAttempts - 1));
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      if (!this.manualClose && this.activeRoomCode) {
        this.ensureSocket(() => {
          if (this.activeRoomCode && this.lastAppearance) {
            this.send({
              type: 'room:join',
              code: this.activeRoomCode,
              appearance: this.lastAppearance,
            });
          }
        });
      }
    }, delay);
  }

  private send(msg: ClientMessage) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.ws.send(JSON.stringify(msg));
  }

  public createRoom(appearance: CapyAppearance, activity: ActivityId) {
    this.lastAppearance = appearance;
    this.ensureSocket(() => {
      this.send({ type: 'room:create', appearance, activity });
    });
  }

  public joinRoom(code: string, appearance: CapyAppearance) {
    const clean = code.trim().toUpperCase();
    this.activeRoomCode = clean;
    this.lastAppearance = appearance;
    this.ensureSocket(() => {
      this.send({ type: 'room:join', code: clean, appearance });
    });
  }

  public leaveRoom() {
    this.manualClose = true;
    this.activeRoomCode = null;
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.stopHeartbeat();
    if (this.ws) {
      if (this.ws.readyState === WebSocket.OPEN) {
        this.send({ type: 'room:leave' });
      }
      this.ws.close();
      this.ws = null;
    }
    this.callbacks.onPing(null);
    this.setStatus('offline');
  }

  public sendMove(transform: PlayerTransform) {
    const now = performance.now();
    if (now - this.lastMoveSentAt < 48) return; // ~20 Hz delta sync
    this.lastMoveSentAt = now;
    this.send({ type: 'player:move', transform });
  }

  public sendCustomize(appearance: CapyAppearance) {
    this.lastAppearance = appearance;
    this.send({ type: 'player:customize', appearance });
  }

  public sendEmote() {
    this.send({ type: 'player:emote' });
  }

  public sendActivity(activity: ActivityId) {
    this.send({ type: 'session:activity', activity });
  }

  public sendWorldPatch(patch: Partial<SharedWorldState>) {
    this.send({ type: 'world:patch', patch });
  }

  public getStatus(): ConnectionStatus {
    return this.status;
  }
}
