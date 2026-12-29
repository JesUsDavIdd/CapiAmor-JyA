import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import {
  type ActivityId,
  type CapyAppearance,
  type ClientMessage,
  type PlayerId,
  type PlayerTransform,
  type RoomSnapshot,
  type ServerMessage,
  type SharedWorldState,
  DEFAULT_APPEARANCES,
  createDefaultTransforms,
  createInitialWorldState,
} from './src/shared/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

interface Room {
  code: string;
  sockets: Record<PlayerId, WebSocket | null>;
  appearances: Record<PlayerId, CapyAppearance>;
  transforms: Record<PlayerId, PlayerTransform>;
  world: SharedWorldState;
  lastActiveAt: number;
}

const rooms = new Map<string, Room>();
const socketMeta = new WeakMap<WebSocket, { code: string; role: PlayerId }>();

function generateRoomCode(): string {
  for (let attempt = 0; attempt < 25; attempt++) {
    let code = '';
    for (let i = 0; i < 6; i++) {
      code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
    }
    if (!rooms.has(code)) return code;
  }
  return `C${Date.now().toString(36).slice(-5).toUpperCase()}`;
}

function sendJson(ws: WebSocket | null, msg: ServerMessage) {
  if (!ws || ws.readyState !== WebSocket.OPEN) return;
  ws.send(JSON.stringify(msg));
}

function makeSnapshot(room: Room): RoomSnapshot {
  return {
    code: room.code,
    hostConnected: Boolean(room.sockets.p1 && room.sockets.p1.readyState === WebSocket.OPEN),
    guestConnected: Boolean(room.sockets.p2 && room.sockets.p2.readyState === WebSocket.OPEN),
    appearances: {
      p1: { ...room.appearances.p1 },
      p2: { ...room.appearances.p2 },
    },
    transforms: {
      p1: { ...room.transforms.p1 },
      p2: { ...room.transforms.p2 },
    },
    world: {
      ...room.world,
      islandReached: { ...room.world.islandReached },
      watermelonPos: { ...room.world.watermelonPos },
      watermelonCarriers: [...room.world.watermelonCarriers],
      rockPositions: room.world.rockPositions.map((r) => ({ ...r })),
      valvesActivated: { ...room.world.valvesActivated },
      collectedFruits: [...room.world.collectedFruits],
      collectedTokens: [...room.world.collectedTokens],
      completedActivities: [...room.world.completedActivities],
    },
  };
}

function broadcastPresence(room: Room) {
  const msg: ServerMessage = {
    type: 'room:presence',
    hostConnected: Boolean(room.sockets.p1 && room.sockets.p1.readyState === WebSocket.OPEN),
    guestConnected: Boolean(room.sockets.p2 && room.sockets.p2.readyState === WebSocket.OPEN),
  };
  sendJson(room.sockets.p1, msg);
  sendJson(room.sockets.p2, msg);
}

function sanitizeAppearance(input: Partial<CapyAppearance>, fallback: CapyAppearance): CapyAppearance {
  const cleanName =
    typeof input.name === 'string' && input.name.trim().length > 0
      ? input.name.trim().slice(0, 16)
      : fallback.name;
  return {
    name: cleanName,
    coat: input.coat ?? fallback.coat,
    hat: input.hat ?? fallback.hat,
    accessory: input.accessory ?? fallback.accessory,
  };
}

function mergeWorldPatch(current: SharedWorldState, patch: Partial<SharedWorldState>): SharedWorldState {
  const next: SharedWorldState = { ...current };

  if (typeof patch.bridgeLeverLocked === 'boolean') {
    next.bridgeLeverLocked = current.bridgeLeverLocked || patch.bridgeLeverLocked;
  }
  if (typeof patch.bridgeProgress === 'number') {
    next.bridgeProgress = Math.max(0, Math.min(1, patch.bridgeProgress));
  }
  if (patch.islandReached) {
    next.islandReached = {
      p1: current.islandReached.p1 || Boolean(patch.islandReached.p1),
      p2: current.islandReached.p2 || Boolean(patch.islandReached.p2),
    };
  }
  if (patch.watermelonPos) {
    next.watermelonPos = {
      x: Number(patch.watermelonPos.x) || 0,
      y: Number(patch.watermelonPos.y) || 0.75,
      z: Number(patch.watermelonPos.z) || 0,
    };
  }
  if (Array.isArray(patch.watermelonCarriers)) {
    next.watermelonCarriers = Array.from(new Set(patch.watermelonCarriers)).filter(
      (id): id is PlayerId => id === 'p1' || id === 'p2',
    );
  }
  if (typeof patch.watermelonDelivered === 'boolean') {
    next.watermelonDelivered = current.watermelonDelivered || patch.watermelonDelivered;
  }
  if (Array.isArray(patch.rockPositions)) {
    next.rockPositions = patch.rockPositions.slice(0, 4).map((r) => ({
      id: String(r.id),
      x: Number(r.x) || 0,
      z: Number(r.z) || 0,
      locked: Boolean(r.locked),
    }));
  }
  if (patch.valvesActivated) {
    next.valvesActivated = {
      v1: current.valvesActivated.v1 || Boolean(patch.valvesActivated.v1),
      v2: current.valvesActivated.v2 || Boolean(patch.valvesActivated.v2),
    };
  }
  if (typeof patch.springsFilled === 'boolean') {
    next.springsFilled = current.springsFilled || patch.springsFilled;
  }
  if (Array.isArray(patch.collectedFruits)) {
    next.collectedFruits = Array.from(new Set([...current.collectedFruits, ...patch.collectedFruits]));
  }
  if (typeof patch.minigameActive === 'boolean') {
    next.minigameActive = patch.minigameActive;
  }
  if (typeof patch.minigameTimeLeft === 'number') {
    next.minigameTimeLeft = Math.max(0, patch.minigameTimeLeft);
  }
  if (typeof patch.minigameScore === 'number') {
    next.minigameScore = Math.max(current.minigameScore, patch.minigameScore);
  }
  if (typeof patch.minigameBestCombo === 'number') {
    next.minigameBestCombo = Math.max(current.minigameBestCombo, patch.minigameBestCombo);
  }
  if (Array.isArray(patch.collectedTokens)) {
    next.collectedTokens = Array.from(new Set([...current.collectedTokens, ...patch.collectedTokens])).slice(-48);
  }
  if (Array.isArray(patch.completedActivities)) {
    next.completedActivities = Array.from(
      new Set([...current.completedActivities, ...patch.completedActivities]),
    ) as ActivityId[];
  }
  if (patch.missionBanner !== undefined) {
    next.missionBanner = patch.missionBanner;
  }

  return next;
}

function detachSocket(ws: WebSocket) {
  const meta = socketMeta.get(ws);
  if (!meta) return;
  socketMeta.delete(ws);

  const room = rooms.get(meta.code);
  if (!room) return;
  if (room.sockets[meta.role] === ws) {
    room.sockets[meta.role] = null;
    room.lastActiveAt = Date.now();
    // Release watermelon carry if disconnected player was carrying
    if (room.world.watermelonCarriers.includes(meta.role)) {
      room.world.watermelonCarriers = room.world.watermelonCarriers.filter((id) => id !== meta.role);
      const partner: PlayerId = meta.role === 'p1' ? 'p2' : 'p1';
      sendJson(room.sockets[partner], { type: 'world:updated', world: makeSnapshot(room).world });
    }
    broadcastPresence(room);
  }
}

async function startServer() {
  const app = express();
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, activeRooms: rooms.size });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 32 * 1024 });

  wss.on('connection', (ws) => {
    ws.on('message', (raw) => {
      let msg: ClientMessage;
      try {
        msg = JSON.parse(raw.toString()) as ClientMessage;
      } catch {
        return;
      }

      if (msg.type === 'ping') {
        sendJson(ws, { type: 'pong', ts: Number(msg.ts) || Date.now() });
        return;
      }

      if (msg.type === 'room:create') {
        detachSocket(ws);
        const code = generateRoomCode();
        const activity: ActivityId = msg.activity ?? 'mission_1';
        const room: Room = {
          code,
          sockets: { p1: ws, p2: null },
          appearances: {
            p1: sanitizeAppearance(msg.appearance ?? {}, DEFAULT_APPEARANCES.p1),
            p2: { ...DEFAULT_APPEARANCES.p2 },
          },
          transforms: createDefaultTransforms(),
          world: createInitialWorldState(activity),
          lastActiveAt: Date.now(),
        };
        rooms.set(code, room);
        socketMeta.set(ws, { code, role: 'p1' });
        sendJson(ws, { type: 'room:joined', role: 'p1', snapshot: makeSnapshot(room) });
        return;
      }

      if (msg.type === 'room:join') {
        detachSocket(ws);
        const code = String(msg.code ?? '')
          .trim()
          .toUpperCase()
          .replace(/[^A-Z0-9]/g, '');
        const room = rooms.get(code);
        if (!room) {
          sendJson(ws, {
            type: 'room:error',
            message: 'No encontramos ninguna sala con ese código. Verifica las 6 letras o números.',
          });
          return;
        }

        let assignedRole: PlayerId | null = null;
        if (!room.sockets.p2 || room.sockets.p2.readyState !== WebSocket.OPEN) {
          assignedRole = 'p2';
        } else if (!room.sockets.p1 || room.sockets.p1.readyState !== WebSocket.OPEN) {
          assignedRole = 'p1';
        }

        if (!assignedRole) {
          sendJson(ws, {
            type: 'room:error',
            message: 'Esta sala ya tiene a sus 2 capibaras conectados.',
          });
          return;
        }

        room.sockets[assignedRole] = ws;
        room.appearances[assignedRole] = sanitizeAppearance(
          msg.appearance ?? {},
          room.appearances[assignedRole],
        );
        room.lastActiveAt = Date.now();
        socketMeta.set(ws, { code, role: assignedRole });

        const snap = makeSnapshot(room);
        sendJson(ws, { type: 'room:joined', role: assignedRole, snapshot: snap });

        const partnerRole: PlayerId = assignedRole === 'p1' ? 'p2' : 'p1';
        sendJson(room.sockets[partnerRole], {
          type: 'player:customized',
          playerId: assignedRole,
          appearance: room.appearances[assignedRole],
        });
        broadcastPresence(room);
        return;
      }

      const meta = socketMeta.get(ws);
      if (!meta) return;
      const room = rooms.get(meta.code);
      if (!room) return;
      room.lastActiveAt = Date.now();
      const partnerRole: PlayerId = meta.role === 'p1' ? 'p2' : 'p1';

      if (msg.type === 'room:leave') {
        detachSocket(ws);
        return;
      }

      if (msg.type === 'room:sync_request') {
        sendJson(ws, { type: 'room:sync', snapshot: makeSnapshot(room) });
        return;
      }

      if (msg.type === 'player:move' && msg.transform) {
        room.transforms[meta.role] = {
          x: Number(msg.transform.x) || 0,
          y: Number(msg.transform.y) || 0,
          z: Number(msg.transform.z) || 0,
          rotY: Number(msg.transform.rotY) || 0,
          speed: Number(msg.transform.speed) || 0,
          swimming: Boolean(msg.transform.swimming),
          jumping: Boolean(msg.transform.jumping),
          carryingId: msg.transform.carryingId ?? null,
          emoteUntil: Number(msg.transform.emoteUntil) || 0,
          tangerineStack: Number(msg.transform.tangerineStack) || 0,
        };
        sendJson(room.sockets[partnerRole], {
          type: 'player:moved',
          playerId: meta.role,
          transform: room.transforms[meta.role],
        });
        return;
      }

      if (msg.type === 'player:customize' && msg.appearance) {
        room.appearances[meta.role] = sanitizeAppearance(msg.appearance, room.appearances[meta.role]);
        const update: ServerMessage = {
          type: 'player:customized',
          playerId: meta.role,
          appearance: room.appearances[meta.role],
        };
        sendJson(room.sockets.p1, update);
        sendJson(room.sockets.p2, update);
        return;
      }

      if (msg.type === 'player:emote') {
        const until = Date.now() + 2200;
        room.transforms[meta.role].emoteUntil = until;
        const update: ServerMessage = { type: 'player:emoted', playerId: meta.role, until };
        sendJson(room.sockets.p1, update);
        sendJson(room.sockets.p2, update);
        return;
      }

      if (msg.type === 'session:activity' && msg.activity) {
        const completed = [...room.world.completedActivities];
        room.world = {
          ...createInitialWorldState(msg.activity),
          completedActivities: completed,
        };
        room.transforms = createDefaultTransforms();
        const syncMsg: ServerMessage = { type: 'room:sync', snapshot: makeSnapshot(room) };
        sendJson(room.sockets.p1, syncMsg);
        sendJson(room.sockets.p2, syncMsg);
        return;
      }

      if (msg.type === 'world:patch' && msg.patch) {
        room.world = mergeWorldPatch(room.world, msg.patch);
        const worldMsg: ServerMessage = { type: 'world:updated', world: makeSnapshot(room).world };
        sendJson(room.sockets[partnerRole], worldMsg);
        return;
      }
    });

    ws.on('close', () => {
      detachSocket(ws);
    });
  });

  // Periodic cleanup for inactive empty rooms
  setInterval(() => {
    const now = Date.now();
    for (const [code, room] of rooms.entries()) {
      const p1Alive = Boolean(room.sockets.p1 && room.sockets.p1.readyState === WebSocket.OPEN);
      const p2Alive = Boolean(room.sockets.p2 && room.sockets.p2.readyState === WebSocket.OPEN);
      if (!p1Alive && !p2Alive && now - room.lastActiveAt > 5 * 60 * 1000) {
        rooms.delete(code);
      }
    }
  }, 60_000);

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`CapiDúo server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start CapiDúo server:', err);
  process.exit(1);
});
