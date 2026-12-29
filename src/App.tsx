import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  ChevronDown,
  ChevronUp,
  Compass,
  Heart,
  HelpCircle,
  RotateCcw,
  Shirt,
  Sparkles,
  Users,
  Volume2,
  VolumeX,
  Wifi,
  ArrowRight,
} from 'lucide-react';
import {
  ACTIVITIES,
  DEFAULT_APPEARANCES,
  type ActivityId,
  type CameraMode,
  type CapyAppearance,
  type ConnectionStatus,
  type PlayMode,
  type PlayerId,
  type SharedWorldState,
} from './shared/types';
import { soundEngine } from './game/audio';
import { CapiGameEngine, type EngineViewMode, type HudSnapshot } from './game/gameEngine';
import { CoopNetClient } from './game/netClient';
import { ActivityDrawer } from './components/ActivityDrawer';
import { OnlineRoomModal } from './components/OnlineRoomModal';
import { WardrobePanel } from './components/WardrobePanel';

const STORAGE_KEY = 'capiduo_save_v1';

interface SavedProfile {
  appearances: Record<PlayerId, CapyAppearance>;
  completed: ActivityId[];
  bestScores: Partial<Record<ActivityId, number>>;
}

function loadSavedProfile(): SavedProfile {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return { appearances: DEFAULT_APPEARANCES, completed: [], bestScores: {} };
    }
    const parsed = JSON.parse(raw) as Partial<SavedProfile>;
    return {
      appearances: {
        p1: { ...DEFAULT_APPEARANCES.p1, ...(parsed.appearances?.p1 ?? {}) },
        p2: { ...DEFAULT_APPEARANCES.p2, ...(parsed.appearances?.p2 ?? {}) },
      },
      completed: Array.isArray(parsed.completed) ? parsed.completed : [],
      bestScores: parsed.bestScores ?? {},
    };
  } catch {
    return { appearances: DEFAULT_APPEARANCES, completed: [], bestScores: {} };
  }
}

export default function App() {
  const initialSave = useMemo(() => loadSavedProfile(), []);

  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<CapiGameEngine | null>(null);
  const netRef = useRef<CoopNetClient | null>(null);

  const [viewMode, setViewMode] = useState<EngineViewMode>('menu');
  const [playMode, setPlayMode] = useState<PlayMode>('local');
  const [localRole, setLocalRole] = useState<PlayerId>('p1');
  const [cameraMode, setCameraMode] = useState<CameraMode>('shared');
  const [appearances, setAppearances] = useState<Record<PlayerId, CapyAppearance>>(
    initialSave.appearances,
  );
  const [bestScores, setBestScores] = useState<Partial<Record<ActivityId, number>>>(
    initialSave.bestScores,
  );
  const [savedCompleted, setSavedCompleted] = useState<ActivityId[]>(initialSave.completed);

  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [showActivities, setShowActivities] = useState(false);
  const [showOnlineModal, setShowOnlineModal] = useState(false);
  const [showControlsHelp, setShowControlsHelp] = useState(false);
  const [muted, setMuted] = useState(false);

  // Real online room state
  const [roomCode, setRoomCode] = useState<string | null>(null);
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>('offline');
  const [pingMs, setPingMs] = useState<number | null>(null);
  const [partnerConnected, setPartnerConnected] = useState(false);
  const [roomError, setRoomError] = useState<string | null>(null);

  const [hud, setHud] = useState<HudSnapshot>({
    activity: 'mission_1',
    progressText: 'Baja el puente y cruza a la palanca',
    subPrompt: null,
    completedActivities: initialSave.completed,
    missionJustCompleted: null,
    minigameActive: false,
    minigameTimeLeft: 0,
    minigameScore: 0,
    minigameCombo: 0,
    minigameFinished: false,
    p1Stack: 0,
    p2Stack: 0,
    p1InWater: false,
    p2InWater: false,
  });

  // Persist wardrobe, missions, and minigame high scores to localStorage
  useEffect(() => {
    try {
      const payload: SavedProfile = {
        appearances,
        completed: savedCompleted,
        bestScores,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota issues
    }
  }, [appearances, savedCompleted, bestScores]);

  // Keep refs fresh for callbacks without tearing down Three.js canvas
  const playModeRef = useRef(playMode);
  playModeRef.current = playMode;
  const localRoleRef = useRef(localRole);
  localRoleRef.current = localRole;

  // Mount WebGL Engine & WebSocket Client once
  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const net = new CoopNetClient({
      onStatus: (st) => setConnectionStatus(st),
      onPing: (ms) => setPingMs(ms),
      onError: (msg) => setRoomError(msg),
      onJoined: (role, snapshot) => {
        setRoomError(null);
        setRoomCode(snapshot.code);
        setLocalRole(role);
        setPlayMode('online');
        setPartnerConnected(role === 'p1' ? snapshot.guestConnected : snapshot.hostConnected);
        setAppearances(snapshot.appearances);
        engineRef.current?.setPlayMode('online', role);
        engineRef.current?.applyFullSync(snapshot.appearances, snapshot.transforms, snapshot.world);
        engineRef.current?.setViewMode('playing');
        setViewMode('playing');
      },
      onPresence: (hostConnected, guestConnected) => {
        setPartnerConnected(localRoleRef.current === 'p1' ? guestConnected : hostConnected);
      },
      onSync: (snapshot) => {
        setAppearances(snapshot.appearances);
        setPartnerConnected(
          localRoleRef.current === 'p1' ? snapshot.guestConnected : snapshot.hostConnected,
        );
        engineRef.current?.applyFullSync(snapshot.appearances, snapshot.transforms, snapshot.world);
      },
      onRemoteMove: (playerId, transform) => {
        engineRef.current?.applyRemoteMove(playerId, transform);
      },
      onRemoteCustomize: (playerId, appearance) => {
        setAppearances((prev) => ({ ...prev, [playerId]: appearance }));
        engineRef.current?.setAppearance(playerId, appearance);
      },
      onRemoteEmote: (playerId, until) => {
        engineRef.current?.applyRemoteEmote(playerId, until);
      },
      onWorldUpdate: (world: SharedWorldState) => {
        engineRef.current?.applyWorldUpdate(world);
      },
    });
    netRef.current = net;

    const engine = new CapiGameEngine(mount, initialSave.appearances, {
      onHudUpdate: (nextHud) => setHud(nextHud),
      onLocalMove: (transform) => {
        if (playModeRef.current === 'online') {
          net.sendMove(transform);
        }
      },
      onWorldPatch: (patch) => {
        if (playModeRef.current === 'online') {
          net.sendWorldPatch(patch);
        }
      },
      onLocalEmote: () => {
        if (playModeRef.current === 'online') {
          net.sendEmote();
        }
      },
      onActivityCompleted: (activity, score) => {
        setSavedCompleted((prev) => (prev.includes(activity) ? prev : [...prev, activity]));
        if (typeof score === 'number' && score > 0) {
          setBestScores((prev) => ({
            ...prev,
            [activity]: Math.max(prev[activity] ?? 0, score),
          }));
        }
      },
    });
    engineRef.current = engine;

    return () => {
      net.leaveRoom();
      engine.dispose();
      engineRef.current = null;
      netRef.current = null;
    };
  }, [initialSave.appearances]);

  // Keyboard shortcut 'H' to toggle bottom control dock
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      if (e.code === 'KeyH' && viewMode === 'playing') {
        setDockCollapsed((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [viewMode]);

  const handleStartLocal = useCallback(() => {
    netRef.current?.leaveRoom();
    setRoomCode(null);
    setPlayMode('local');
    setLocalRole('p1');
    engineRef.current?.setPlayMode('local', 'p1');
    engineRef.current?.setViewMode('playing');
    setViewMode('playing');
  }, []);

  const handleOpenWardrobe = useCallback(() => {
    engineRef.current?.setViewMode('wardrobe');
    setViewMode('wardrobe');
  }, []);

  const handleCloseWardrobe = useCallback(() => {
    engineRef.current?.setViewMode('playing');
    setViewMode('playing');
  }, []);

  const handleAppearanceChange = useCallback(
    (playerId: PlayerId, next: CapyAppearance) => {
      setAppearances((prev) => ({ ...prev, [playerId]: next }));
      engineRef.current?.setAppearance(playerId, next);
      if (playMode === 'online' && playerId === localRole) {
        netRef.current?.sendCustomize(next);
      }
    },
    [playMode, localRole],
  );

  const handleToggleCamera = useCallback(() => {
    setCameraMode((prev) => {
      const next: CameraMode = prev === 'shared' ? 'split' : 'shared';
      engineRef.current?.setCameraMode(next);
      return next;
    });
  }, []);

  const handleSelectActivity = useCallback(
    (activity: ActivityId) => {
      engineRef.current?.startActivity(activity, true);
      if (playMode === 'online') {
        netRef.current?.sendActivity(activity);
      }
      if (viewMode !== 'playing') {
        engineRef.current?.setViewMode('playing');
        setViewMode('playing');
      }
    },
    [playMode, viewMode],
  );

  const handleCreateRoom = useCallback(() => {
    setRoomError(null);
    netRef.current?.createRoom(appearances.p1, hud.activity);
  }, [appearances.p1, hud.activity]);

  const handleJoinRoom = useCallback(
    (code: string) => {
      setRoomError(null);
      netRef.current?.joinRoom(code, appearances.p2);
    },
    [appearances.p2],
  );

  const handleLeaveRoom = useCallback(() => {
    netRef.current?.leaveRoom();
    setRoomCode(null);
    setPartnerConnected(false);
    setPlayMode('local');
    setLocalRole('p1');
    engineRef.current?.setPlayMode('local', 'p1');
    setShowOnlineModal(false);
  }, []);

  const handleToggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      soundEngine.setMuted(next);
      return next;
    });
  }, []);

  const activeMeta = useMemo(
    () => ACTIVITIES.find((a) => a.id === hud.activity) ?? ACTIVITIES[0],
    [hud.activity],
  );

  const nextActivity = useMemo(() => {
    const idx = ACTIVITIES.findIndex((a) => a.id === hud.activity);
    return ACTIVITIES[(idx + 1) % ACTIVITIES.length];
  }, [hud.activity]);

  const allCompleted = useMemo(
    () => Array.from(new Set([...savedCompleted, ...hud.completedActivities])),
    [savedCompleted, hud.completedActivities],
  );

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#111b16]">
      {/* Dedicated isolated WebGL canvas container (never re-mounted on React HUD updates) */}
      <div ref={canvasMountRef} className="absolute inset-0 h-full w-full" />

      {/* Split-Screen Center Seam & Subtle Player Labels (Local Split Mode) */}
      {viewMode === 'playing' && playMode === 'local' && cameraMode === 'split' && (
        <div className="pointer-events-none fixed inset-0 z-10">
          <div className="absolute inset-y-0 left-1/2 w-[2px] -translate-x-1/2 bg-[#121c17]/80" />
          <div className="absolute bottom-24 left-4 text-xs font-semibold text-[#f7f5ee] bg-[#121c17]/82 px-2.5 py-1 rounded-md border border-[#f7f5ee]/12">
            {appearances.p1.name} · WASD
          </div>
          <div className="absolute bottom-24 right-4 text-xs font-semibold text-[#f7f5ee] bg-[#121c17]/82 px-2.5 py-1 rounded-md border border-[#f7f5ee]/12">
            {appearances.p2.name} · Flechas
          </div>
        </div>
      )}

      {/* TITLE SCREEN OVER LIVE 3D WETLAND */}
      {viewMode === 'menu' && (
        <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-6 md:p-10">
          <div className="flex items-center justify-between">
            <span className="font-display text-xl font-semibold tracking-tight text-[#111b16] bg-[#f7f5ee]/90 px-3.5 py-1.5 rounded-lg">
              CapiDúo
            </span>
            <button
              type="button"
              onClick={handleToggleMute}
              className="pointer-events-auto flex items-center gap-2 rounded-lg border border-[#f7f5ee]/16 bg-[#131e18]/90 px-3.5 py-2 text-xs font-medium text-[#f7f5ee] hover:bg-[#1d2e25] transition-colors cursor-pointer"
            >
              {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
              {muted ? 'Silenciado' : 'Sonido'}
            </button>
          </div>

          <div className="pointer-events-auto max-w-[520px] rounded-2xl border border-[#f7f5ee]/16 bg-[#121c17]/92 p-7 shadow-2xl">
            <h1 className="font-display text-3xl sm:text-4xl font-semibold leading-tight text-[#f7f5ee] [text-wrap:balance]">
              Aventura de capibaras en pareja
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-[#c6d2c9]">
              Exploren un humedal tropical en 3D juntos, vistan a sus capibaras con sombreros y
              accesorios divertidos, resuelvan puentes y acertijos cooperativos, y compitan en
              minijuegos locales u online.
            </p>

            <div className="mt-6 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleStartLocal}
                className="flex items-center gap-2 rounded-xl bg-[#ea7b2a] px-5 py-3 text-sm font-semibold text-[#111b16] hover:bg-[#f28a3d] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Users className="h-4 w-4" />
                Jugar en Local (2 Jugadores)
              </button>

              <button
                type="button"
                onClick={() => setShowOnlineModal(true)}
                className="flex items-center gap-2 rounded-xl border border-[#f7f5ee]/20 bg-[#1c2d24] px-4 py-3 text-sm font-semibold text-[#f7f5ee] hover:bg-[#263d31] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Wifi className="h-4 w-4 text-[#ea7b2a]" />
                Sala Online con Código
              </button>

              <button
                type="button"
                onClick={handleOpenWardrobe}
                className="flex items-center gap-2 rounded-xl border border-[#f7f5ee]/14 bg-[#16231c] px-4 py-3 text-sm font-medium text-[#e1e8e2] hover:bg-[#1f3127] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Shirt className="h-4 w-4" />
                Vestidor
              </button>
            </div>

            <div className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-[#f7f5ee]/10 pt-4 text-xs text-[#9fb2a6]">
              <span>4 misiones cooperativas</span>
              <span aria-hidden="true">·</span>
              <span>3 minijuegos</span>
              <span aria-hidden="true">·</span>
              <span>10 sombreros y 8 accesorios</span>
              <span aria-hidden="true">·</span>
              <span>Teclado compartido y mandos</span>
            </div>
          </div>
        </div>
      )}

      {/* IN-GAME MINIMAL TOP HUD (ZERO CENTER OCCLUSION) */}
      {viewMode === 'playing' && (
        <div className="pointer-events-none fixed inset-x-0 top-4 z-20 flex items-start justify-between gap-4 px-4">
          {/* Top-Left Mission / Minigame Briefing */}
          <div className="pointer-events-auto max-w-[430px] rounded-xl border border-[#f7f5ee]/14 bg-[#121c17]/90 px-4 py-3 shadow-lg">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-display text-base font-semibold text-[#f7f5ee] truncate">
                {activeMeta.title}
              </h2>
              {activeMeta.kind === 'minigame' && (
                <span className="font-mono-tabular text-sm font-semibold text-[#f2a84b] shrink-0">
                  {Math.ceil(hud.minigameTimeLeft)}s
                </span>
              )}
            </div>
            <p className="mt-1 text-xs leading-relaxed text-[#c2cfc6]">
              {activeMeta.objective}
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-[#e8b878]">
              <span className="font-medium text-[#f7f5ee]">{hud.progressText}</span>
              <span aria-hidden="true" className="text-[#788c7f]">·</span>
              <span className="text-[#9cb0a3]">
                {appearances.p1.name} y {appearances.p2.name}
              </span>
            </div>
          </div>

          {/* Top-Right Compact Connection Info (Only when online) */}
          {playMode === 'online' && roomCode && (
            <button
              type="button"
              onClick={() => setShowOnlineModal(true)}
              className="pointer-events-auto flex items-center gap-2.5 rounded-xl border border-[#f7f5ee]/14 bg-[#121c17]/90 px-3.5 py-2.5 text-xs text-[#f7f5ee] hover:bg-[#1a2921] transition-colors cursor-pointer"
            >
              <Wifi className="h-3.5 w-3.5 text-[#5cd69a]" />
              <span className="font-mono-tabular font-semibold tracking-wider">{roomCode}</span>
              <span aria-hidden="true" className="text-[#6f8376]">·</span>
              <span className="text-[#b6c7bc]">
                {partnerConnected ? '2/2 conectados' : 'Esperando pareja'}
              </span>
              {pingMs !== null && (
                <>
                  <span aria-hidden="true" className="text-[#6f8376]">·</span>
                  <span className="font-mono-tabular text-[#9fb2a6]">{pingMs} ms</span>
                </>
              )}
            </button>
          )}
        </div>
      )}

      {/* Contextual Action Hint (Bottom above dock, never covers center capybaras) */}
      {viewMode === 'playing' && hud.subPrompt && !hud.missionJustCompleted && (
        <div className="pointer-events-none fixed bottom-24 left-1/2 z-20 -translate-x-1/2 px-4">
          <div className="rounded-xl border border-[#ea7b2a]/40 bg-[#17221c]/94 px-4 py-2 text-xs font-medium text-[#fde6cf] shadow-lg whitespace-nowrap">
            {hud.subPrompt}
          </div>
        </div>
      )}

      {/* Mission / Minigame Completion Toast */}
      {viewMode === 'playing' && hud.missionJustCompleted === hud.activity && (
        <div className="pointer-events-auto fixed top-24 left-1/2 z-30 -translate-x-1/2 px-4">
          <div className="flex flex-wrap items-center gap-4 rounded-2xl border border-[#4ec78c]/45 bg-[#12231b]/96 px-5 py-3.5 shadow-2xl">
            <div className="flex items-center gap-3">
              <Sparkles className="h-5 w-5 text-[#f2be4b] shrink-0" />
              <div>
                <p className="font-display text-sm font-semibold text-[#f7f5ee]">
                  {activeMeta.kind === 'mission'
                    ? '¡Misión completada en pareja!'
                    : `¡Minijuego terminado! ${hud.minigameScore} puntos`}
                </p>
                <p className="text-xs text-[#b5c9bc]">
                  {activeMeta.title}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleSelectActivity(hud.activity)}
                className="flex items-center gap-1.5 rounded-lg border border-[#f7f5ee]/16 bg-[#1b3126] px-3 py-1.5 text-xs font-medium text-[#f7f5ee] hover:bg-[#244032] transition-colors whitespace-nowrap cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Repetir
              </button>
              <button
                type="button"
                onClick={() => handleSelectActivity(nextActivity.id)}
                className="flex items-center gap-1.5 rounded-lg bg-[#ea7b2a] px-3.5 py-1.5 text-xs font-semibold text-[#111b16] hover:bg-[#f28a3d] transition-colors whitespace-nowrap cursor-pointer"
              >
                Siguiente: {nextActivity.shortTitle}
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Controls Quick Reference Popover */}
      {viewMode === 'playing' && showControlsHelp && (
        <div className="pointer-events-auto fixed bottom-24 left-1/2 z-30 w-[min(640px,92vw)] -translate-x-1/2 rounded-2xl border border-[#f7f5ee]/16 bg-[#121c17]/96 p-4 shadow-2xl">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 text-xs">
            <div>
              <p className="font-semibold text-[#ea7b2a]">
                Capibara 1 ({appearances.p1.name})
              </p>
              <p className="mt-1.5 text-[#c7d4cb]">
                Moverse: <span className="font-mono-tabular text-[#f7f5ee]">W A S D</span>
              </p>
              <p className="mt-1 text-[#c7d4cb]">
                Interactuar / Cargar: <span className="font-mono-tabular text-[#f7f5ee]">E</span>
              </p>
              <p className="mt-1 text-[#c7d4cb]">
                Saltar / Salpicar: <span className="font-mono-tabular text-[#f7f5ee]">Espacio</span> · Cariño: <span className="font-mono-tabular text-[#f7f5ee]">Q</span>
              </p>
            </div>
            <div className="sm:border-l sm:border-[#f7f5ee]/10 sm:pl-4">
              <p className="font-semibold text-[#5cd69a]">
                Capibara 2 ({appearances.p2.name})
              </p>
              <p className="mt-1.5 text-[#c7d4cb]">
                Moverse: <span className="font-mono-tabular text-[#f7f5ee]">Flechas</span>
              </p>
              <p className="mt-1 text-[#c7d4cb]">
                Interactuar / Cargar: <span className="font-mono-tabular text-[#f7f5ee]">Enter / Shift Der.</span>
              </p>
              <p className="mt-1 text-[#c7d4cb]">
                Saltar: <span className="font-mono-tabular text-[#f7f5ee]">0 / Ctrl Der.</span> · Cariño: <span className="font-mono-tabular text-[#f7f5ee]">M</span>
              </p>
            </div>
          </div>
          <p className="mt-3 border-t border-[#f7f5ee]/10 pt-2.5 text-[11px] text-[#98ab9f]">
            En modo Online también puedes moverte con Flechas o WASD. Los mandos USB/Bluetooth se detectan automáticamente. Pulsa H para ocultar los controles.
          </p>
        </div>
      )}

      {/* UNIFIED COLLAPSIBLE BOTTOM CONTROL DOCK */}
      {viewMode === 'playing' && (
        <div
          className="pointer-events-none fixed bottom-4 left-1/2 z-20 flex flex-col items-center transition-transform duration-200"
          style={{
            transform: dockCollapsed
              ? 'translate(-50%, calc(100% - 26px))'
              : 'translate(-50%, 0)',
          }}
        >
          <button
            type="button"
            onClick={() => setDockCollapsed((prev) => !prev)}
            className="pointer-events-auto flex items-center gap-1 rounded-t-lg border border-b-0 border-[#f7f5ee]/14 bg-[#121c17]/92 px-3 py-1 text-[11px] font-medium text-[#b5c4ba] hover:text-[#f7f5ee] transition-colors whitespace-nowrap cursor-pointer"
          >
            {dockCollapsed ? (
              <>
                <ChevronUp className="h-3.5 w-3.5" />
                Mostrar barra
              </>
            ) : (
              <>
                <ChevronDown className="h-3.5 w-3.5" />
                Ocultar barra (H)
              </>
            )}
          </button>

          <div className="pointer-events-auto flex max-w-[94vw] items-center gap-1.5 overflow-x-auto rounded-2xl border border-[#f7f5ee]/16 bg-[#121c17]/94 p-2 shadow-2xl">
            <button
              type="button"
              onClick={() => setShowActivities(true)}
              className="flex items-center gap-1.5 rounded-xl bg-[#ea7b2a] px-3.5 py-2 text-xs font-semibold text-[#111b16] hover:bg-[#f28a3d] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Compass className="h-3.5 w-3.5" />
              Misiones y Minijuegos
            </button>

            <button
              type="button"
              onClick={handleOpenWardrobe}
              className="flex items-center gap-1.5 rounded-xl border border-[#f7f5ee]/12 bg-[#1a2921] px-3 py-2 text-xs font-medium text-[#f7f5ee] hover:bg-[#23362c] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Shirt className="h-3.5 w-3.5" />
              Vestidor
            </button>

            {playMode === 'local' && (
              <button
                type="button"
                onClick={handleToggleCamera}
                className="flex items-center gap-1.5 rounded-xl border border-[#f7f5ee]/12 bg-[#1a2921] px-3 py-2 text-xs font-medium text-[#f7f5ee] hover:bg-[#23362c] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Camera className="h-3.5 w-3.5 text-[#e6b35a]" />
                {cameraMode === 'shared' ? 'Cámara: Compartida' : 'Cámara: Dividida'}
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowOnlineModal(true)}
              className="flex items-center gap-1.5 rounded-xl border border-[#f7f5ee]/12 bg-[#1a2921] px-3 py-2 text-xs font-medium text-[#f7f5ee] hover:bg-[#23362c] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Wifi className={`h-3.5 w-3.5 ${playMode === 'online' ? 'text-[#5cd69a]' : 'text-[#a8b8ae]'}`} />
              {playMode === 'online' && roomCode ? `Sala ${roomCode}` : 'Sala Online'}
            </button>

            <button
              type="button"
              onClick={() => {
                engineRef.current?.triggerEmote(localRole);
                if (playMode === 'local') engineRef.current?.triggerEmote('p2');
              }}
              className="flex items-center gap-1.5 rounded-xl border border-[#f7f5ee]/12 bg-[#1a2921] px-3 py-2 text-xs font-medium text-[#f7f5ee] hover:bg-[#23362c] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              title="Enviar gesto de cariño"
            >
              <Heart className="h-3.5 w-3.5 text-[#f07693]" />
              Cariño
            </button>

            <button
              type="button"
              onClick={() => handleSelectActivity(hud.activity)}
              className="flex items-center gap-1.5 rounded-xl border border-[#f7f5ee]/12 bg-[#1a2921] px-2.5 py-2 text-xs font-medium text-[#d4ded7] hover:bg-[#23362c] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              title="Reiniciar misión o minijuego actual"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={() => setShowControlsHelp((prev) => !prev)}
              className={`flex items-center gap-1.5 rounded-xl border px-2.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                showControlsHelp
                  ? 'border-[#ea7b2a] bg-[#292117] text-[#f7f5ee]'
                  : 'border-[#f7f5ee]/12 bg-[#1a2921] text-[#d4ded7] hover:bg-[#23362c]'
              }`}
              title="Ver controles"
            >
              <HelpCircle className="h-3.5 w-3.5" />
              Controles
            </button>

            <button
              type="button"
              onClick={handleToggleMute}
              className="flex items-center justify-center rounded-xl border border-[#f7f5ee]/12 bg-[#1a2921] p-2 text-[#d4ded7] hover:bg-[#23362c] transition-colors shrink-0 cursor-pointer"
              aria-label={muted ? 'Activar sonido' : 'Silenciar sonido'}
            >
              {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>
      )}

      {/* LIVE 3D COUPLE WARDROBE PANEL */}
      {viewMode === 'wardrobe' && (
        <WardrobePanel
          appearances={appearances}
          playMode={playMode}
          localRole={localRole}
          onChangeAppearance={handleAppearanceChange}
          onClose={handleCloseWardrobe}
        />
      )}

      {/* MISSIONS & MINIGAMES DRAWER */}
      {showActivities && (
        <ActivityDrawer
          currentActivity={hud.activity}
          completedActivities={allCompleted}
          bestScores={bestScores}
          onSelectActivity={handleSelectActivity}
          onClose={() => setShowActivities(false)}
        />
      )}

      {/* ONLINE ROOM CONNECTION MODAL */}
      {showOnlineModal && (
        <OnlineRoomModal
          playMode={playMode}
          localRole={localRole}
          roomCode={roomCode}
          connectionStatus={connectionStatus}
          pingMs={pingMs}
          partnerConnected={partnerConnected}
          errorMessage={roomError}
          onCreateRoom={handleCreateRoom}
          onJoinRoom={handleJoinRoom}
          onLeaveRoom={handleLeaveRoom}
          onClose={() => setShowOnlineModal(false)}
        />
      )}
    </div>
  );
}
