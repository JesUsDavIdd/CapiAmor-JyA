import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  type ActivityId,
  type CameraMode,
  type CapyAppearance,
  type PlayMode,
  type PlayerId,
  type PlayerTransform,
  type SharedWorldState,
  ACTIVITIES,
  createDefaultTransforms,
  createInitialWorldState,
} from '../shared/types';
import { soundEngine } from './audio';
import { type CapybaraRig, createCapybaraRig } from './capybaraModel';
import {
  LANDMARKS,
  WATER_LEVEL,
  WORLD_PLAY_RADIUS,
  type WorldHandles,
  buildWetlandWorld,
  groundHeightAt,
  isInHotSpring,
  isOnBridgeArea,
  isOnIslandPlateau,
  riverCenterX,
} from './worldGeometry';

export type EngineViewMode = 'menu' | 'wardrobe' | 'playing';

export interface HudSnapshot {
  activity: ActivityId;
  progressText: string;
  subPrompt: string | null;
  completedActivities: ActivityId[];
  missionJustCompleted: ActivityId | null;
  minigameActive: boolean;
  minigameTimeLeft: number;
  minigameScore: number;
  minigameCombo: number;
  minigameFinished: boolean;
  p1Stack: number;
  p2Stack: number;
  p1InWater: boolean;
  p2InWater: boolean;
}

export interface GameEngineCallbacks {
  onHudUpdate: (hud: HudSnapshot) => void;
  onLocalMove: (transform: PlayerTransform) => void;
  onWorldPatch: (patch: Partial<SharedWorldState>) => void;
  onLocalEmote: () => void;
  onActivityCompleted: (activity: ActivityId, score?: number) => void;
}

interface DynamicToken {
  id: string;
  mesh: THREE.Group;
  x: number;
  y: number;
  z: number;
  active: boolean;
  kind: 'tangerine' | 'lotus';
}

interface DriftLog {
  mesh: THREE.Mesh;
  z: number;
  xOffset: number;
  speed: number;
}

// Pre-allocated math helpers (zero GC inside render loop)
const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();
const _camGoal = new THREE.Vector3();
const _lookGoal = new THREE.Vector3();

function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function angleLerp(current: number, target: number, factor: number): number {
  let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * factor;
}

export class CapiGameEngine {
  private container: HTMLElement;
  private callbacks: GameEngineCallbacks;
  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camShared: THREE.PerspectiveCamera;
  private camP1: THREE.PerspectiveCamera;
  private camP2: THREE.PerspectiveCamera;
  private worldHandles: WorldHandles;
  private rigs: Record<PlayerId, CapybaraRig>;

  private viewMode: EngineViewMode = 'menu';
  private playMode: PlayMode = 'local';
  private localRole: PlayerId = 'p1';
  private cameraMode: CameraMode = 'shared';

  private appearances: Record<PlayerId, CapyAppearance>;
  private transforms: Record<PlayerId, PlayerTransform>;
  private remoteTarget: Record<PlayerId, PlayerTransform>;
  private velY: Record<PlayerId, number> = { p1: 0, p2: 0 };
  private prevRotY: Record<PlayerId, number> = { p1: 0.6, p2: 0.4 };
  private wasSwimming: Record<PlayerId, boolean> = { p1: false, p2: false };
  private worldState: SharedWorldState;

  // Input tracking
  private keys = new Set<string>();
  private justPressed = new Set<string>();
  private prevPadButtons: Record<number, boolean[]> = { 0: [], 1: [] };

  // Camera smooth state
  private sharedCamPos = new THREE.Vector3(-8, 11, 20);
  private sharedLookPos = new THREE.Vector3(-4, 1, 2);
  private p1CamPos = new THREE.Vector3(-12, 8, 16);
  private p1LookPos = new THREE.Vector3(-11, 1, 6);
  private p2CamPos = new THREE.Vector3(-8, 8, 18);
  private p2LookPos = new THREE.Vector3(-8, 1, 8);

  // Minigame entities
  private tokens: DynamicToken[] = [];
  private logs: DriftLog[] = [];
  private spaRingMesh: THREE.Mesh | null = null;
  private spaRingPos = new THREE.Vector3(LANDMARKS.hotSpringCenter.x, 0.34, LANDMARKS.hotSpringCenter.z);
  private spaRingTimer = 0;
  private spaPulseTime: Record<PlayerId, number> = { p1: -10, p2: -10 };
  private spaCombo = 0;
  private minigameFinished = false;
  private missionJustCompleted: ActivityId | null = null;
  private subPrompt: string | null = null;

  private clock = new THREE.Clock();
  private elapsed = 0;
  private frameId = 0;
  private disposed = false;
  private lastHudPush = 0;
  private lastPatchPush = 0;
  private maxAnisotropy = 4;

  constructor(
    container: HTMLElement,
    initialAppearances: Record<PlayerId, CapyAppearance>,
    callbacks: GameEngineCallbacks,
  ) {
    this.container = container;
    this.callbacks = callbacks;
    this.appearances = {
      p1: { ...initialAppearances.p1 },
      p2: { ...initialAppearances.p2 },
    };
    this.transforms = createDefaultTransforms();
    this.remoteTarget = createDefaultTransforms();
    this.worldState = createInitialWorldState('mission_1');

    this.isSoftwareGl = detectSoftwareGl();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.maxAnisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());

    const w = Math.max(container.clientWidth, 320);
    const h = Math.max(container.clientHeight, 240);
    this.renderer.setSize(w, h);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    // Scene & Tropical Horizon Atmosphere
    this.scene = new THREE.Scene();
    const skyColor = new THREE.Color(0xc5dfd6);
    this.scene.background = skyColor;
    this.scene.fog = new THREE.FogExp2(0xc5dfd6, 0.0112);

    // Studio/Natural Environment Reflections via RoomEnvironment
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // Warm/Cool 3-Point Tropical Outdoor Rig
    const hemi = new THREE.HemisphereLight(0xb8e6f5, 0x3b522c, 0.95);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff0d4, 2.25);
    sun.position.set(24, 34, 18);
    sun.castShadow = !this.isSoftwareGl;
    sun.shadow.mapSize.width = 2048;
    sun.shadow.mapSize.height = 2048;
    sun.shadow.camera.near = 6;
    sun.shadow.camera.far = 90;
    const d = 30;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.025;
    this.scene.add(sun);

    const rim = new THREE.DirectionalLight(0xffd7ad, 0.55);
    rim.position.set(-22, 14, -20);
    this.scene.add(rim);

    // Cameras
    const aspect = w / h;
    this.camShared = new THREE.PerspectiveCamera(46, aspect, 0.15, 190);
    this.camP1 = new THREE.PerspectiveCamera(48, aspect * 0.5, 0.15, 190);
    this.camP2 = new THREE.PerspectiveCamera(48, aspect * 0.5, 0.15, 190);

    // Build Wetland World & Both Capybaras
    this.worldHandles = buildWetlandWorld(this.scene, this.maxAnisotropy, this.isSoftwareGl);
    this.rigs = {
      p1: createCapybaraRig(this.appearances.p1, this.maxAnisotropy),
      p2: createCapybaraRig(this.appearances.p2, this.maxAnisotropy),
    };
    this.scene.add(this.rigs.p1.root);
    this.scene.add(this.rigs.p2.root);

    this.setupActivityScene('mission_1', false);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camShared);
    }

    // Event listeners
    window.addEventListener('resize', this.onResize);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLost);

    this.clock.start();
    this.tick();
  }

  private onContextLost = (e: Event) => {
    e.preventDefault();
  };

  private onResize = () => {
    if (this.disposed) return;
    const w = Math.max(this.container.clientWidth, 320);
    const h = Math.max(this.container.clientHeight, 240);
    this.renderer.setSize(w, h);
    this.camShared.aspect = w / h;
    this.camShared.updateProjectionMatrix();
    this.camP1.aspect = (w * 0.5) / h;
    this.camP1.updateProjectionMatrix();
    this.camP2.aspect = (w * 0.5) / h;
    this.camP2.updateProjectionMatrix();
  };

  private onKeyDown = (e: KeyboardEvent) => {
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
    if (
      ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code) &&
      this.viewMode === 'playing'
    ) {
      e.preventDefault();
    }
    if (!this.keys.has(e.code)) {
      this.justPressed.add(e.code);
    }
    this.keys.add(e.code);
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  public setViewMode(mode: EngineViewMode) {
    this.viewMode = mode;
    if (mode === 'playing') {
      soundEngine.startAmbientRiver();
    }
  }

  public setPlayMode(playMode: PlayMode, localRole: PlayerId = 'p1') {
    this.playMode = playMode;
    this.localRole = localRole;
  }

  public setCameraMode(mode: CameraMode) {
    this.cameraMode = mode;
  }

  public setAppearance(playerId: PlayerId, appearance: CapyAppearance) {
    this.appearances[playerId] = { ...appearance };
    this.rigs[playerId].updateAppearance(appearance, this.maxAnisotropy);
  }

  public applyRemoteMove(playerId: PlayerId, transform: PlayerTransform) {
    this.remoteTarget[playerId] = { ...transform };
  }

  public applyRemoteEmote(playerId: PlayerId, until: number) {
    this.transforms[playerId].emoteUntil = until;
    this.remoteTarget[playerId].emoteUntil = until;
    this.spaPulseTime[playerId] = this.elapsed;
    soundEngine.playCapyChirp();
  }

  public applyFullSync(
    appearances: Record<PlayerId, CapyAppearance>,
    transforms: Record<PlayerId, PlayerTransform>,
    world: SharedWorldState,
  ) {
    const activityChanged = this.worldState.activity !== world.activity;
    this.setAppearance('p1', appearances.p1);
    this.setAppearance('p2', appearances.p2);
    this.worldState = { ...world };
    if (activityChanged) {
      this.setupActivityScene(world.activity, true);
    }
    const partner: PlayerId = this.localRole === 'p1' ? 'p2' : 'p1';
    this.remoteTarget[partner] = { ...transforms[partner] };
    if (activityChanged) {
      this.transforms.p1 = { ...transforms.p1 };
      this.transforms.p2 = { ...transforms.p2 };
      this.remoteTarget.p1 = { ...transforms.p1 };
      this.remoteTarget.p2 = { ...transforms.p2 };
    }
    this.pushHud(true);
  }

  public applyWorldUpdate(world: SharedWorldState) {
    const prevCompleted = this.worldState.completedActivities.length;
    this.worldState = { ...world };
    if (world.completedActivities.length > prevCompleted) {
      soundEngine.playMissionComplete();
      this.missionJustCompleted = world.activity;
    }
    this.pushHud(true);
  }

  public triggerEmote(playerId: PlayerId) {
    const until = Date.now() + 2200;
    this.transforms[playerId].emoteUntil = until;
    this.spaPulseTime[playerId] = this.elapsed;
    soundEngine.playCapyChirp();
    if (this.playMode === 'online' && playerId === this.localRole) {
      this.callbacks.onLocalEmote();
    }
  }

  public startActivity(activity: ActivityId, preserveCompleted = true) {
    const completed = preserveCompleted ? [...this.worldState.completedActivities] : [];
    this.worldState = {
      ...createInitialWorldState(activity),
      completedActivities: completed,
    };
    this.missionJustCompleted = null;
    this.minigameFinished = false;
    this.spaCombo = 0;
    this.subPrompt = null;
    this.setupActivityScene(activity, false);
    this.pushHud(true);
  }

  private clearMinigameEntities() {
    while (this.worldHandles.minigameGroup.children.length > 0) {
      const child = this.worldHandles.minigameGroup.children[0];
      this.worldHandles.minigameGroup.remove(child);
      child.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material.dispose();
        }
      });
    }
    this.tokens = [];
    this.logs = [];
    this.spaRingMesh = null;
  }

  private setupActivityScene(activity: ActivityId, keepWorldPositions: boolean) {
    this.clearMinigameEntities();

    // Position players cleanly for each activity unless syncing mid-session
    if (!keepWorldPositions) {
      const setSpawn = (id: PlayerId, x: number, z: number, rotY = 0) => {
        const y = Math.max(groundHeightAt(x, z, this.worldState.bridgeProgress), WATER_LEVEL);
        this.transforms[id] = {
          x,
          y,
          z,
          rotY,
          speed: 0,
          swimming: y <= WATER_LEVEL + 0.05,
          jumping: false,
          carryingId: null,
          emoteUntil: 0,
          tangerineStack: 0,
        };
        this.remoteTarget[id] = { ...this.transforms[id] };
        this.velY[id] = 0;
      };

      if (activity === 'mission_1') {
        setSpawn('p1', -12.2, -0.5, 1.3);
        setSpawn('p2', -12.0, -4.0, 1.5);
      } else if (activity === 'mission_2') {
        this.worldState.bridgeLeverLocked = true;
        this.worldState.bridgeProgress = 1;
        setSpawn('p1', -14.2, -13.5, 0.9);
        setSpawn('p2', -10.8, -13.5, -0.9);
      } else if (activity === 'mission_3') {
        this.worldState.bridgeLeverLocked = true;
        this.worldState.bridgeProgress = 1;
        setSpawn('p1', 10.5, -5.5, 0.7);
        setSpawn('p2', 14.5, -5.5, 0.2);
      } else if (activity === 'mission_4') {
        this.worldState.bridgeLeverLocked = true;
        this.worldState.bridgeProgress = 1;
        this.worldState.springsFilled = true;
        setSpawn('p1', -11.5, 4.5, 1.1);
        setSpawn('p2', -9.2, 6.2, 0.9);
      } else if (activity === 'mini_tangerine') {
        this.worldState.bridgeLeverLocked = true;
        this.worldState.bridgeProgress = 1;
        setSpawn('p1', -13.5, 2.0, 0.8);
        setSpawn('p2', -13.5, -6.5, 1.2);
      } else if (activity === 'mini_river') {
        setSpawn('p1', riverCenterX(12) - 1.3, 12, Math.PI);
        setSpawn('p2', riverCenterX(12) + 1.3, 12, Math.PI);
      } else if (activity === 'mini_spa') {
        this.worldState.springsFilled = true;
        setSpawn('p1', LANDMARKS.hotSpringCenter.x - 1.5, LANDMARKS.hotSpringCenter.z, 1.5);
        setSpawn('p2', LANDMARKS.hotSpringCenter.x + 1.5, LANDMARKS.hotSpringCenter.z, -1.5);
      }
    }

    // Build activity-specific minigame props
    if (activity === 'mini_tangerine') {
      const coords: Array<[number, number]> = [
        [-16, -9], [-11, -11], [-15, 7], [-11, 11], [-18, -1],
        [-10, 2], [10, -8], [13, 10], [11, 0], [1.5, -3.5],
      ];
      coords.forEach(([x, z], idx) => {
        this.spawnToken(`tang_${idx}`, x, z, 'tangerine');
      });
    } else if (activity === 'mini_river') {
      for (let i = 0; i < 8; i++) {
        const z = -16 + i * 4.5;
        const x = riverCenterX(z) + (i % 2 === 0 ? -1.4 : 1.4);
        this.spawnToken(`lotus_${i}`, x, z, 'lotus');
      }
      const logMat = new THREE.MeshStandardMaterial({ color: 0x5c3e26, roughness: 0.9 });
      for (let i = 0; i < 5; i++) {
        const logMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 2.7, 10), logMat);
        logMesh.rotation.z = Math.PI / 2;
        logMesh.castShadow = true;
        const z = -18 + i * 8.5;
        const xOffset = (i % 3 - 1) * 1.6;
        logMesh.position.set(riverCenterX(z) + xOffset, WATER_LEVEL + 0.08, z);
        this.worldHandles.minigameGroup.add(logMesh);
        this.logs.push({ mesh: logMesh, z, xOffset, speed: 2.3 + (i % 2) * 0.7 });
      }
    } else if (activity === 'mini_spa') {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(1.75, 0.1, 10, 32),
        new THREE.MeshStandardMaterial({
          color: 0xf4c642,
          emissive: 0xea9c24,
          emissiveIntensity: 0.85,
          roughness: 0.25,
        }),
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.copy(this.spaRingPos);
      this.worldHandles.minigameGroup.add(ring);
      this.spaRingMesh = ring;
      this.spaRingTimer = 5.0;
    }

    this.rigs.p1.setTangerineStack(this.transforms.p1.tangerineStack);
    this.rigs.p2.setTangerineStack(this.transforms.p2.tangerineStack);
  }

  private spawnToken(id: string, x: number, z: number, kind: 'tangerine' | 'lotus') {
    const g = new THREE.Group();
    const y =
      kind === 'lotus'
        ? WATER_LEVEL + 0.28
        : Math.max(groundHeightAt(x, z, 1), WATER_LEVEL) + 0.45;
    g.position.set(x, y, z);

    if (kind === 'tangerine') {
      const fruit = new THREE.Mesh(
        new THREE.SphereGeometry(0.32, 14, 12),
        new THREE.MeshStandardMaterial({
          color: 0xf58a24,
          emissive: 0x6b3204,
          emissiveIntensity: 0.35,
          roughness: 0.38,
        }),
      );
      fruit.scale.set(1.1, 0.85, 1.1);
      fruit.castShadow = true;
      g.add(fruit);

      const leaf = new THREE.Mesh(
        new THREE.ConeGeometry(0.1, 0.22, 5),
        new THREE.MeshStandardMaterial({ color: 0x4ca33c, roughness: 0.6 }),
      );
      leaf.position.y = 0.34;
      g.add(leaf);
    } else {
      const petalMat = new THREE.MeshStandardMaterial({
        color: 0xf7c948,
        emissive: 0xc28114,
        emissiveIntensity: 0.45,
        roughness: 0.35,
      });
      for (let p = 0; p < 6; p++) {
        const a = (p / 6) * Math.PI * 2;
        const petal = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), petalMat);
        petal.scale.set(1.3, 0.4, 0.65);
        petal.position.set(Math.cos(a) * 0.28, 0.08, Math.sin(a) * 0.28);
        petal.rotation.y = -a;
        g.add(petal);
      }
      const core = new THREE.Mesh(
        new THREE.SphereGeometry(0.18, 10, 8),
        new THREE.MeshStandardMaterial({ color: 0xfff3c4, emissive: 0xe8b532, emissiveIntensity: 0.6 }),
      );
      core.position.y = 0.14;
      g.add(core);
    }

    this.worldHandles.minigameGroup.add(g);
    this.tokens.push({ id, mesh: g, x, y, z, active: true, kind });
  }

  private readPlayerInput(playerId: PlayerId) {
    let moveX = 0;
    let moveZ = 0;
    let jump = false;
    let interact = false;
    let emote = false;

    const useBothForOnline = this.playMode === 'online' && playerId === this.localRole;

    if (playerId === 'p1' || useBothForOnline) {
      if (this.keys.has('KeyW')) moveZ -= 1;
      if (this.keys.has('KeyS')) moveZ += 1;
      if (this.keys.has('KeyA')) moveX -= 1;
      if (this.keys.has('KeyD')) moveX += 1;
      if (this.justPressed.has('Space')) jump = true;
      if (this.justPressed.has('KeyE')) interact = true;
      if (this.justPressed.has('KeyQ')) emote = true;
    }

    if ((playerId === 'p2' && this.playMode === 'local') || useBothForOnline) {
      if (this.keys.has('ArrowUp')) moveZ -= 1;
      if (this.keys.has('ArrowDown')) moveZ += 1;
      if (this.keys.has('ArrowLeft')) moveX -= 1;
      if (this.keys.has('ArrowRight')) moveX += 1;
      if (this.justPressed.has('ControlRight') || this.justPressed.has('Digit0') || this.justPressed.has('Numpad0') || this.justPressed.has('Slash')) {
        jump = true;
      }
      if (this.justPressed.has('Enter') || this.justPressed.has('ShiftRight')) {
        interact = true;
      }
      if (this.justPressed.has('KeyM')) emote = true;
    }

    // Gamepad API support (pad 0 -> p1, pad 1 -> p2)
    if (typeof navigator !== 'undefined' && navigator.getGamepads) {
      const pads = navigator.getGamepads();
      const padIdx = this.playMode === 'online' ? 0 : playerId === 'p1' ? 0 : 1;
      const pad = pads[padIdx];
      if (pad) {
        const ax = Math.abs(pad.axes[0] ?? 0) > 0.2 ? pad.axes[0] : 0;
        const az = Math.abs(pad.axes[1] ?? 0) > 0.2 ? pad.axes[1] : 0;
        moveX += ax;
        moveZ += az;
        const prev = this.prevPadButtons[padIdx] ?? [];
        const b0 = Boolean(pad.buttons[0]?.pressed);
        const b2 = Boolean(pad.buttons[2]?.pressed);
        const b3 = Boolean(pad.buttons[3]?.pressed);
        if (b0 && !prev[0]) jump = true;
        if (b2 && !prev[2]) interact = true;
        if (b3 && !prev[3]) emote = true;
        this.prevPadButtons[padIdx] = [b0, Boolean(pad.buttons[1]?.pressed), b2, b3];
      }
    }

    const len = Math.hypot(moveX, moveZ);
    if (len > 1) {
      moveX /= len;
      moveZ /= len;
    }
    return { moveX, moveZ, jump, interact, emote };
  }

  private stepLocalPlayer(playerId: PlayerId, dt: number) {
    const t = this.transforms[playerId];
    const inp = this.readPlayerInput(playerId);

    if (inp.emote) {
      this.triggerEmote(playerId);
    }

    // Carrying speed factor (Giant Watermelon requires 2 capybaras!)
    const isCarryingMelon = this.worldState.watermelonCarriers.includes(playerId);
    let speedLimit = t.swimming ? 4.4 : 6.1;
    if (isCarryingMelon) {
      speedLimit = this.worldState.watermelonCarriers.length >= 2 ? 4.4 : 1.55;
    }

    const desiredVx = inp.moveX * speedLimit;
    const desiredVz = inp.moveZ * speedLimit;
    const moveMag = Math.hypot(desiredVx, desiredVz);

    const prevX = t.x;
    const prevZ = t.z;
    let nextX = t.x + desiredVx * dt;
    let nextZ = t.z + desiredVz * dt;

    // Gentle downstream current during River Race minigame
    if (this.worldState.activity === 'mini_river' && t.swimming) {
      nextZ += 0.65 * dt;
    }

    // Keep within natural playable wetland perimeter
    const rad = Math.hypot(nextX, nextZ);
    if (rad > WORLD_PLAY_RADIUS) {
      const k = WORLD_PLAY_RADIUS / rad;
      nextX *= k;
      nextZ *= k;
    }

    // Prevent climbing straight up the steep central island stone cliff from river water (must use drawbridge!)
    const curGround = groundHeightAt(prevX, prevZ, this.worldState.bridgeProgress);
    const nextGround = groundHeightAt(nextX, nextZ, this.worldState.bridgeProgress);
    if (nextGround - t.y > 0.52 && !isOnBridgeArea(nextX, nextZ, this.worldState.bridgeProgress)) {
      nextX = prevX;
      nextZ = prevZ;
    }

    // Keep players softly separated from overlapping each other
    const otherId: PlayerId = playerId === 'p1' ? 'p2' : 'p1';
    const other = this.transforms[otherId];
    const dx = nextX - other.x;
    const dz = nextZ - other.z;
    const dist = Math.hypot(dx, dz);
    if (dist > 0.001 && dist < 1.05) {
      const push = (1.05 - dist) * 0.48;
      nextX += (dx / dist) * push;
      nextZ += (dz / dist) * push;
    }

    // If both are carrying the giant watermelon, gently tether them within 3.2m
    if (isCarryingMelon && this.worldState.watermelonCarriers.length === 2) {
      const dmx = nextX - other.x;
      const dmz = nextZ - other.z;
      const dMelon = Math.hypot(dmx, dmz);
      if (dMelon > 3.15) {
        const pull = (dMelon - 3.15) * 0.6;
        nextX -= (dmx / dMelon) * pull;
        nextZ -= (dmz / dMelon) * pull;
      }
    }

    t.x = nextX;
    t.z = nextZ;

    // Surface height & swimming physics
    const floorY = groundHeightAt(t.x, t.z, this.worldState.bridgeProgress);
    const inSpring = isInHotSpring(t.x, t.z);
    const waterSurface = inSpring ? 0.28 : WATER_LEVEL;
    const isWater = floorY < waterSurface - 0.14;
    const targetSurface = isWater ? waterSurface : floorY;

    if (inp.jump && (!t.jumping || isWater)) {
      this.velY[playerId] = isWater ? 4.4 : 6.1;
      t.jumping = true;
      this.spaPulseTime[playerId] = this.elapsed;
      if (isWater) soundEngine.playSplash();
      else soundEngine.playJump();

      // Jumping sharply in Tangerine Tower shakes off 1 tangerine!
      if (this.worldState.activity === 'mini_tangerine' && t.tangerineStack > 1) {
        t.tangerineStack = Math.max(0, t.tangerineStack - 1);
      }
    }

    this.velY[playerId] -= 15.8 * dt;
    t.y += this.velY[playerId] * dt;
    if (t.y <= targetSurface) {
      t.y = targetSurface;
      this.velY[playerId] = 0;
      t.jumping = false;
    }

    t.swimming = isWater && t.y <= waterSurface + 0.12;
    if (t.swimming && !this.wasSwimming[playerId]) {
      soundEngine.playSplash();
      if (this.worldState.activity === 'mini_tangerine' && t.tangerineStack > 0) {
        t.tangerineStack = Math.max(0, t.tangerineStack - 2);
      }
    }
    this.wasSwimming[playerId] = t.swimming;

    // Facing rotation & actual speed
    t.speed = Math.hypot(t.x - prevX, t.z - prevZ) / Math.max(dt, 0.001);
    if (moveMag > 0.12) {
      const targetRot = Math.atan2(inp.moveX, inp.moveZ);
      t.rotY = angleLerp(t.rotY, targetRot, 1 - Math.exp(-11 * dt));
    }

    // Handle cooperative interactions on Interact button
    if (inp.interact) {
      this.handleInteract(playerId);
    }

    // Mission 3: Push volcanic rocks gently on body contact
    if (this.worldState.activity === 'mission_3') {
      let rockMoved = false;
      this.worldState.rockPositions.forEach((rock, idx) => {
        if (rock.locked) return;
        const rx = rock.x - t.x;
        const rz = rock.z - t.z;
        const rDist = Math.hypot(rx, rz);
        if (rDist > 0.01 && rDist < 1.25) {
          const push = (1.25 - rDist) * 0.72;
          rock.x += (rx / rDist) * push;
          rock.z += (rz / rDist) * push;
          rockMoved = true;

          const ped = LANDMARKS.pedestals[idx];
          if (ped && Math.hypot(rock.x - ped.x, rock.z - ped.z) < 1.15) {
            rock.x = ped.x;
            rock.z = ped.z;
            rock.locked = true;
            soundEngine.playCollect(3);
          }
        }
      });
      if (rockMoved) {
        this.emitWorldPatch({ rockPositions: this.worldState.rockPositions }, true);
      }
    }
  }

  private handleInteract(playerId: PlayerId) {
    const t = this.transforms[playerId];
    const act = this.worldState.activity;

    // Mission 1: Island Bamboo Lock Lever
    if (act === 'mission_1' && !this.worldState.bridgeLeverLocked) {
      const dLever = Math.hypot(t.x - LANDMARKS.islandLever.x, t.z - LANDMARKS.islandLever.z);
      if (dLever < 2.2) {
        this.worldState.bridgeLeverLocked = true;
        this.worldState.bridgeProgress = 1;
        soundEngine.playInteract();
        this.emitWorldPatch({ bridgeLeverLocked: true, bridgeProgress: 1 }, true);
        return;
      }
    }

    // Mission 2: Grab / Drop Giant Watermelon
    if (act === 'mission_2' && !this.worldState.watermelonDelivered) {
      const m = this.worldState.watermelonPos;
      const dMelon = Math.hypot(t.x - m.x, t.z - m.z);
      const already = this.worldState.watermelonCarriers.includes(playerId);
      if (already) {
        this.worldState.watermelonCarriers = this.worldState.watermelonCarriers.filter((id) => id !== playerId);
        t.carryingId = null;
        soundEngine.playInteract();
        this.emitWorldPatch({ watermelonCarriers: this.worldState.watermelonCarriers }, true);
        return;
      } else if (dMelon < 2.4) {
        this.worldState.watermelonCarriers = [...this.worldState.watermelonCarriers, playerId];
        t.carryingId = 'watermelon';
        soundEngine.playInteract();
        this.emitWorldPatch({ watermelonCarriers: this.worldState.watermelonCarriers }, true);
        return;
      }
    }

    // Mission 3: Bamboo Thermal Valves
    if (act === 'mission_3') {
      const dV1 = Math.hypot(t.x - LANDMARKS.valves[0].x, t.z - LANDMARKS.valves[0].z);
      const dV2 = Math.hypot(t.x - LANDMARKS.valves[1].x, t.z - LANDMARKS.valves[1].z);
      if (dV1 < 2.3 && !this.worldState.valvesActivated.v1) {
        this.worldState.valvesActivated.v1 = true;
        soundEngine.playInteract();
        this.emitWorldPatch({ valvesActivated: { ...this.worldState.valvesActivated } }, true);
        return;
      }
      if (dV2 < 2.3 && !this.worldState.valvesActivated.v2) {
        this.worldState.valvesActivated.v2 = true;
        soundEngine.playInteract();
        this.emitWorldPatch({ valvesActivated: { ...this.worldState.valvesActivated } }, true);
        return;
      }
    }
  }

  private emitWorldPatch(patch: Partial<SharedWorldState>, force = false) {
    if (this.playMode !== 'online') return;
    const now = performance.now();
    if (!force && now - this.lastPatchPush < 90) return;
    this.lastPatchPush = now;
    this.callbacks.onWorldPatch(patch);
  }

  private markActivityComplete(activity: ActivityId, score?: number) {
    if (this.missionJustCompleted === activity) return;
    this.missionJustCompleted = activity;
    if (!this.worldState.completedActivities.includes(activity)) {
      this.worldState.completedActivities = [...this.worldState.completedActivities, activity];
    }
    soundEngine.playMissionComplete();
    this.emitWorldPatch({ completedActivities: this.worldState.completedActivities }, true);
    this.callbacks.onActivityCompleted(activity, score);
    this.pushHud(true);
  }

  private stepMissionsAndMinigames(dt: number) {
    const p1 = this.transforms.p1;
    const p2 = this.transforms.p2;
    const w = this.worldState;
    const act = w.activity;
    this.subPrompt = null;

    // 1. Pressure Pad & Drawbridge Physics (always visible, central to Mission 1)
    const p1OnPad = Math.hypot(p1.x - LANDMARKS.pressurePad.x, p1.z - LANDMARKS.pressurePad.z) < 1.35;
    const p2OnPad = Math.hypot(p2.x - LANDMARKS.pressurePad.x, p2.z - LANDMARKS.pressurePad.z) < 1.35;
    const padActive = p1OnPad || p2OnPad;

    const targetBridge = w.bridgeLeverLocked || padActive ? 1 : 0;
    const prevBridge = w.bridgeProgress;
    w.bridgeProgress = THREE.MathUtils.damp(w.bridgeProgress, targetBridge, 4.5, dt);
    if (Math.abs(w.bridgeProgress - prevBridge) > 0.02) {
      this.emitWorldPatch({ bridgeProgress: w.bridgeProgress });
    }

    // Animate Bridge & Pressure Pad meshes
    this.worldHandles.bridgePivot.rotation.z = THREE.MathUtils.lerp(1.16, 0, w.bridgeProgress);
    const padBaseY = groundHeightAt(LANDMARKS.pressurePad.x, LANDMARKS.pressurePad.z) + 0.08;
    this.worldHandles.pressurePadCap.position.y = padBaseY + (padActive || w.bridgeLeverLocked ? 0.06 : 0.14);
    const padRingMat = this.worldHandles.pressurePadRing.material as THREE.MeshStandardMaterial;
    padRingMat.color.setHex(padActive || w.bridgeLeverLocked ? 0x3d9970 : 0xea7b2a);
    padRingMat.emissive.setHex(padActive || w.bridgeLeverLocked ? 0x3d9970 : 0xea7b2a);

    this.worldHandles.leverArm.rotation.z = THREE.MathUtils.damp(
      this.worldHandles.leverArm.rotation.z,
      w.bridgeLeverLocked ? -0.52 : 0.48,
      7,
      dt,
    );
    const leverMat = this.worldHandles.leverBeacon.material as THREE.MeshStandardMaterial;
    leverMat.color.setHex(w.bridgeLeverLocked ? 0x3d9970 : 0xea7b2a);
    leverMat.emissive.setHex(w.bridgeLeverLocked ? 0x3d9970 : 0xea7b2a);

    if (act === 'mission_1') {
      const p1Island = isOnIslandPlateau(p1.x, p1.z);
      const p2Island = isOnIslandPlateau(p2.x, p2.z);
      if (p1Island || p2Island) {
        w.islandReached.p1 = p1Island;
        w.islandReached.p2 = p2Island;
      }
      if (!w.bridgeLeverLocked) {
        const nearLever =
          Math.hypot(p1.x - LANDMARKS.islandLever.x, p1.z - LANDMARKS.islandLever.z) < 2.2 ||
          Math.hypot(p2.x - LANDMARKS.islandLever.x, p2.z - LANDMARKS.islandLever.z) < 2.2;
        if (nearLever) {
          this.subPrompt = 'Pulsa E o Enter para trabar la palanca del puente';
        } else if (padActive) {
          this.subPrompt = '¡Puente bajado! El segundo capibara puede cruzar y activar la palanca';
        }
      } else if (p1Island && p2Island) {
        this.markActivityComplete('mission_1');
      } else {
        this.subPrompt = '¡Puente fijado! Reúnanse ambos capibaras en la isla central';
      }
    }

    // 2. Mission 2: Giant Watermelon visibility & cooperative carry
    const showMelon = act === 'mission_2';
    this.worldHandles.watermelonMesh.visible = showMelon;
    this.worldHandles.basketBeacon.visible = showMelon && !w.watermelonDelivered;

    if (showMelon) {
      if (!w.watermelonDelivered && w.watermelonCarriers.length > 0) {
        let tx = w.watermelonPos.x;
        let tz = w.watermelonPos.z;
        let ty = w.watermelonPos.y;
        if (w.watermelonCarriers.length === 2) {
          tx = (p1.x + p2.x) * 0.5;
          tz = (p1.z + p2.z) * 0.5;
          ty = Math.max(p1.y, p2.y) + 1.05;
        } else {
          const cid = w.watermelonCarriers[0];
          const carrier = this.transforms[cid];
          tx = carrier.x + Math.sin(carrier.rotY) * 1.1;
          tz = carrier.z + Math.cos(carrier.rotY) * 1.1;
          ty = carrier.y + 0.9;
          this.subPrompt = 'La sandía es pesada: ¡tu pareja debe pulsar E / Enter cerca para ayudar!';
        }
        w.watermelonPos.x = THREE.MathUtils.damp(w.watermelonPos.x, tx, 9, dt);
        w.watermelonPos.y = THREE.MathUtils.damp(w.watermelonPos.y, ty, 9, dt);
        w.watermelonPos.z = THREE.MathUtils.damp(w.watermelonPos.z, tz, 9, dt);
        this.emitWorldPatch({ watermelonPos: { ...w.watermelonPos } });

        // Check delivery to sanctuary basket
        const dBasket = Math.hypot(
          w.watermelonPos.x - LANDMARKS.sanctuaryBasket.x,
          w.watermelonPos.z - LANDMARKS.sanctuaryBasket.z,
        );
        if (dBasket < 2.2) {
          w.watermelonDelivered = true;
          w.watermelonCarriers = [];
          w.watermelonPos = {
            x: LANDMARKS.sanctuaryBasket.x,
            y: groundHeightAt(LANDMARKS.sanctuaryBasket.x, LANDMARKS.sanctuaryBasket.z) + 0.72,
            z: LANDMARKS.sanctuaryBasket.z,
          };
          this.emitWorldPatch(
            { watermelonDelivered: true, watermelonCarriers: [], watermelonPos: w.watermelonPos },
            true,
          );
          this.markActivityComplete('mission_2');
        }
      } else if (!w.watermelonDelivered) {
        const nearM =
          Math.hypot(p1.x - w.watermelonPos.x, p1.z - w.watermelonPos.z) < 2.4 ||
          Math.hypot(p2.x - w.watermelonPos.x, p2.z - w.watermelonPos.z) < 2.4;
        if (nearM) {
          this.subPrompt = 'Ambos pulsen E / Enter junto a la sandía gigante para cargarla juntos';
        }
      }
      this.worldHandles.watermelonMesh.position.set(
        w.watermelonPos.x,
        w.watermelonPos.y,
        w.watermelonPos.z,
      );
    }

    // 3. Mission 3: Volcanic Rocks & Bamboo Valves
    const showRocks = act === 'mission_3';
    this.worldHandles.pedestalRings.forEach((ring, idx) => {
      ring.visible = showRocks;
      const locked = Boolean(w.rockPositions[idx]?.locked);
      const rm = ring.material as THREE.MeshStandardMaterial;
      rm.color.setHex(locked ? 0x3d9970 : 0xea7b2a);
      rm.emissive.setHex(locked ? 0x3d9970 : 0xea7b2a);
    });
    w.rockPositions.forEach((rock) => {
      const mesh = this.worldHandles.rockMeshes.get(rock.id);
      if (mesh) {
        mesh.visible = showRocks;
        mesh.position.set(rock.x, groundHeightAt(rock.x, rock.z, 1), rock.z);
      }
    });

    // Spin valves when activated
    if (w.valvesActivated.v1) this.worldHandles.valveWheels[0].rotation.y += dt * 2.5;
    if (w.valvesActivated.v2) this.worldHandles.valveWheels[1].rotation.y += dt * 2.5;

    if (showRocks) {
      const bothRocks = w.rockPositions.every((r) => r.locked);
      const bothValves = w.valvesActivated.v1 && w.valvesActivated.v2;
      const nearValve =
        Math.hypot(p1.x - LANDMARKS.valves[0].x, p1.z - LANDMARKS.valves[0].z) < 2.3 ||
        Math.hypot(p2.x - LANDMARKS.valves[0].x, p2.z - LANDMARKS.valves[0].z) < 2.3 ||
        Math.hypot(p1.x - LANDMARKS.valves[1].x, p1.z - LANDMARKS.valves[1].z) < 2.3 ||
        Math.hypot(p2.x - LANDMARKS.valves[1].x, p2.z - LANDMARKS.valves[1].z) < 2.3;
      if (nearValve && !bothValves) {
        this.subPrompt = 'Pulsa E / Enter para abrir la válvula de agua termal';
      }
      if (bothRocks && bothValves && !w.springsFilled) {
        w.springsFilled = true;
        this.emitWorldPatch({ springsFilled: true }, true);
        this.markActivityComplete('mission_3');
      }
    }

    // 4. Mission 4: 6 Tropical Picnic Fruits + Hot Spring Celebration
    const showFruits = act === 'mission_4';
    LANDMARKS.picnicFruits.forEach((f) => {
      const fg = this.worldHandles.fruitMeshes.get(f.id);
      if (!fg) return;
      const collected = w.collectedFruits.includes(f.id);
      fg.visible = showFruits && !collected;
      if (showFruits && !collected) {
        const d1 = Math.hypot(p1.x - f.pos.x, p1.z - f.pos.z);
        const d2 = Math.hypot(p2.x - f.pos.x, p2.z - f.pos.z);
        if (d1 < 1.35 || d2 < 1.35) {
          w.collectedFruits = [...w.collectedFruits, f.id];
          soundEngine.playCollect(w.collectedFruits.length);
          this.emitWorldPatch({ collectedFruits: w.collectedFruits }, true);
        }
      }
    });

    if (showFruits && w.collectedFruits.length >= LANDMARKS.picnicFruits.length) {
      if (isInHotSpring(p1.x, p1.z) && isInHotSpring(p2.x, p2.z)) {
        this.markActivityComplete('mission_4');
      } else {
        this.subPrompt = '¡Todas las frutas listas! Entren juntos a la poza termal para celebrar';
      }
    }

    // 5. Minigames Logic
    if (act.startsWith('mini_') && w.minigameActive && !this.minigameFinished) {
      // Only host (or local) ticks down the authoritative timer
      if (this.playMode === 'local' || this.localRole === 'p1') {
        w.minigameTimeLeft = Math.max(0, w.minigameTimeLeft - dt);
        if (w.minigameTimeLeft <= 0) {
          w.minigameActive = false;
          this.minigameFinished = true;
          this.emitWorldPatch({ minigameActive: false, minigameTimeLeft: 0, minigameScore: w.minigameScore }, true);
          this.markActivityComplete(act, w.minigameScore);
        }
      }

      if (act === 'mini_tangerine') {
        this.tokens.forEach((tok) => {
          tok.mesh.rotation.y += dt * 2.1;
          tok.mesh.position.y = tok.y + Math.sin(this.elapsed * 3 + tok.x) * 0.1;
          if (!tok.active) return;

          (['p1', 'p2'] as PlayerId[]).forEach((pid) => {
            const pt = this.transforms[pid];
            if (Math.hypot(pt.x - tok.x, pt.z - tok.z) < 1.25) {
              pt.tangerineStack = Math.min(10, pt.tangerineStack + 1);
              w.minigameScore += 15 + pt.tangerineStack * 4;
              soundEngine.playCollect(pt.tangerineStack);
              // Respawn tangerine at another scenic meadow coordinate
              const angle = Math.random() * Math.PI * 2;
              const side = Math.random() > 0.45 ? -1 : 1;
              tok.x = side * (9.5 + Math.random() * 10);
              tok.z = (Math.random() - 0.5) * 26;
              tok.y = Math.max(groundHeightAt(tok.x, tok.z, 1), WATER_LEVEL) + 0.45;
              tok.mesh.position.set(tok.x, tok.y, tok.z);
              this.emitWorldPatch({ minigameScore: w.minigameScore }, true);
            }
          });
        });
      }

      if (act === 'mini_river') {
        // Drift wooden logs down the meandering river
        this.logs.forEach((log) => {
          log.z += log.speed * dt;
          if (log.z > 22) log.z = -22;
          const lx = riverCenterX(log.z) + log.xOffset;
          log.mesh.position.set(lx, WATER_LEVEL + 0.08 + Math.sin(this.elapsed * 3 + log.z) * 0.04, log.z);

          (['p1', 'p2'] as PlayerId[]).forEach((pid) => {
            const pt = this.transforms[pid];
            if (pt.jumping && pt.y > WATER_LEVEL + 0.45) return;
            if (Math.abs(pt.z - log.z) < 0.72 && Math.abs(pt.x - lx) < 1.45) {
              pt.z += 2.2 * dt;
            }
          });
        });

        this.tokens.forEach((tok) => {
          tok.mesh.rotation.y += dt * 1.6;
          if (!tok.active) return;
          (['p1', 'p2'] as PlayerId[]).forEach((pid) => {
            const pt = this.transforms[pid];
            if (Math.hypot(pt.x - tok.x, pt.z - tok.z) < 1.45) {
              w.minigameScore += 20;
              soundEngine.playCollect(2);
              tok.z = -18 + Math.random() * 36;
              tok.x = riverCenterX(tok.z) + (Math.random() - 0.5) * 4.4;
              tok.mesh.position.set(tok.x, WATER_LEVEL + 0.28, tok.z);
              this.emitWorldPatch({ minigameScore: w.minigameScore }, true);
            }
          });
        });
      }

      if (act === 'mini_spa' && this.spaRingMesh) {
        this.spaRingTimer -= dt;
        const pulseScale = 1 + Math.sin(this.elapsed * 5) * 0.06;
        this.spaRingMesh.scale.set(pulseScale, pulseScale, 1);

        const p1In = Math.hypot(p1.x - this.spaRingPos.x, p1.z - this.spaRingPos.z) < 2.05;
        const p2In = Math.hypot(p2.x - this.spaRingPos.x, p2.z - this.spaRingPos.z) < 2.05;
        if (p1In && p2In) {
          this.subPrompt = '¡Ambos dentro del aro! Pulsen Cariño (Q / M) o Salto al mismo tiempo';
          const recentP1 = this.elapsed - this.spaPulseTime.p1 < 1.4;
          const recentP2 = this.elapsed - this.spaPulseTime.p2 < 1.4;
          if (recentP1 && recentP2) {
            this.spaCombo += 1;
            w.minigameBestCombo = Math.max(w.minigameBestCombo, this.spaCombo);
            w.minigameScore += 30 * this.spaCombo;
            this.spaPulseTime.p1 = -10;
            this.spaPulseTime.p2 = -10;
            this.spaRingTimer = 0; // immediately move ring to next spot
            soundEngine.playCollect(this.spaCombo + 2);
            this.emitWorldPatch(
              { minigameScore: w.minigameScore, minigameBestCombo: w.minigameBestCombo },
              true,
            );
          }
        }

        if (this.spaRingTimer <= 0) {
          const a = Math.random() * Math.PI * 2;
          const r = 0.6 + Math.random() * 2.1;
          this.spaRingPos.set(
            LANDMARKS.hotSpringCenter.x + Math.cos(a) * r,
            0.34,
            LANDMARKS.hotSpringCenter.z + Math.sin(a) * r,
          );
          this.spaRingMesh.position.copy(this.spaRingPos);
          this.spaRingTimer = 5.2;
        }
      }
    }

    // Update tangerine stack visuals
    this.rigs.p1.setTangerineStack(p1.tangerineStack);
    this.rigs.p2.setTangerineStack(p2.tangerineStack);
  }

  private updateCameras(dt: number) {
    if (this.viewMode === 'menu') {
      // Serene scenic orbit overlooking both capybaras by the river
      const a = this.elapsed * 0.14;
      _camGoal.set(-10.5 + Math.cos(a) * 5.2, 4.1 + Math.sin(a * 0.7) * 0.35, 11.8 + Math.sin(a) * 3.8);
      _lookGoal.set(-10.2, 1.15, 6.2);
      this.sharedCamPos.lerp(_camGoal, 1 - Math.exp(-3.5 * dt));
      this.sharedLookPos.lerp(_lookGoal, 1 - Math.exp(-4.5 * dt));
      this.camShared.position.copy(this.sharedCamPos);
      this.camShared.lookAt(this.sharedLookPos);
      return;
    }

    if (this.viewMode === 'wardrobe') {
      // Close-up sunlit dock portrait of the couple side by side
      _camGoal.set(-10.0, 2.1, 10.6);
      _lookGoal.set(-10.0, 1.18, 7.1);
      this.sharedCamPos.lerp(_camGoal, 1 - Math.exp(-6.5 * dt));
      this.sharedLookPos.lerp(_lookGoal, 1 - Math.exp(-6.5 * dt));
      this.camShared.position.copy(this.sharedCamPos);
      this.camShared.lookAt(this.sharedLookPos);
      return;
    }

    const p1 = this.transforms.p1;
    const p2 = this.transforms.p2;

    if (this.playMode === 'online') {
      const me = this.transforms[this.localRole];
      _camGoal.set(me.x, me.y + 7.2, me.z + 9.4);
      _lookGoal.set(me.x, me.y + 0.85, me.z);
      this.sharedCamPos.lerp(_camGoal, 1 - Math.exp(-6 * dt));
      this.sharedLookPos.lerp(_lookGoal, 1 - Math.exp(-7 * dt));
      this.camShared.position.copy(this.sharedCamPos);
      this.camShared.lookAt(this.sharedLookPos);
      return;
    }

    if (this.cameraMode === 'shared') {
      const midX = (p1.x + p2.x) * 0.5;
      const midY = (p1.y + p2.y) * 0.5;
      const midZ = (p1.z + p2.z) * 0.5;
      const sep = Math.hypot(p1.x - p2.x, p1.z - p2.z);
      const zoom = THREE.MathUtils.clamp(sep * 0.65, 0, 14);
      _camGoal.set(midX, midY + 7.6 + zoom * 0.62, midZ + 10.2 + zoom * 0.78);
      _lookGoal.set(midX, midY + 0.7, midZ);
      this.sharedCamPos.lerp(_camGoal, 1 - Math.exp(-5.5 * dt));
      this.sharedLookPos.lerp(_lookGoal, 1 - Math.exp(-6.5 * dt));
      this.camShared.position.copy(this.sharedCamPos);
      this.camShared.lookAt(this.sharedLookPos);
    } else {
      // Split-screen dual follow cameras
      _vA.set(p1.x, p1.y + 6.4, p1.z + 8.6);
      _vB.set(p1.x, p1.y + 0.85, p1.z);
      this.p1CamPos.lerp(_vA, 1 - Math.exp(-6.5 * dt));
      this.p1LookPos.lerp(_vB, 1 - Math.exp(-7.5 * dt));
      this.camP1.position.copy(this.p1CamPos);
      this.camP1.lookAt(this.p1LookPos);

      _vA.set(p2.x, p2.y + 6.4, p2.z + 8.6);
      _vB.set(p2.x, p2.y + 0.85, p2.z);
      this.p2CamPos.lerp(_vA, 1 - Math.exp(-6.5 * dt));
      this.p2LookPos.lerp(_vB, 1 - Math.exp(-7.5 * dt));
      this.camP2.position.copy(this.p2CamPos);
      this.camP2.lookAt(this.p2LookPos);
    }
  }

  private renderScene() {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;

    if (this.viewMode === 'playing' && this.playMode === 'local' && this.cameraMode === 'split') {
      const halfW = Math.floor(w * 0.5);
      this.renderer.setScissorTest(true);

      this.renderer.setViewport(0, 0, halfW, h);
      this.renderer.setScissor(0, 0, halfW, h);
      this.renderer.render(this.scene, this.camP1);

      this.renderer.setViewport(halfW, 0, w - halfW, h);
      this.renderer.setScissor(halfW, 0, w - halfW, h);
      this.renderer.render(this.scene, this.camP2);

      this.renderer.setScissorTest(false);
    } else {
      this.renderer.setViewport(0, 0, w, h);
      this.renderer.setScissorTest(false);
      this.renderer.render(this.scene, this.camShared);
    }
  }

  private computeProgressText(): string {
    const w = this.worldState;
    switch (w.activity) {
      case 'mission_1':
        if (w.completedActivities.includes('mission_1')) return 'Isla alcanzada juntos';
        return w.bridgeLeverLocked ? 'Palanca trabada · Reúnanse en la isla' : 'Baja el puente y cruza a la palanca';
      case 'mission_2':
        if (w.watermelonDelivered) return 'Sandía entregada en la cesta';
        return `Portadores: ${w.watermelonCarriers.length}/2`;
      case 'mission_3': {
        const rocks = w.rockPositions.filter((r) => r.locked).length;
        const valves = (w.valvesActivated.v1 ? 1 : 0) + (w.valvesActivated.v2 ? 1 : 0);
        return `Rocas ${rocks}/2 · Válvulas ${valves}/2`;
      }
      case 'mission_4':
        return `Frutas ${w.collectedFruits.length}/${LANDMARKS.picnicFruits.length}`;
      case 'mini_tangerine':
        return `Puntaje ${w.minigameScore} · Torres ${this.transforms.p1.tangerineStack} y ${this.transforms.p2.tangerineStack}`;
      case 'mini_river':
        return `Puntaje ${w.minigameScore} · Lotos dorados`;
      case 'mini_spa':
        return `Puntaje ${w.minigameScore} · Combo x${Math.max(1, this.spaCombo)}`;
    }
  }

  private pushHud(force = false) {
    const now = performance.now();
    if (!force && now - this.lastHudPush < 110) return;
    this.lastHudPush = now;
    this.callbacks.onHudUpdate({
      activity: this.worldState.activity,
      progressText: this.computeProgressText(),
      subPrompt: this.subPrompt,
      completedActivities: [...this.worldState.completedActivities],
      missionJustCompleted: this.missionJustCompleted,
      minigameActive: this.worldState.minigameActive,
      minigameTimeLeft: this.worldState.minigameTimeLeft,
      minigameScore: this.worldState.minigameScore,
      minigameCombo: this.spaCombo,
      minigameFinished: this.minigameFinished,
      p1Stack: this.transforms.p1.tangerineStack,
      p2Stack: this.transforms.p2.tangerineStack,
      p1InWater: this.transforms.p1.swimming,
      p2InWater: this.transforms.p2.swimming,
    });
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = () => {
    if (this.disposed) return;

    const dt = Math.min(this.clock.getDelta(), 0.08);
    this.elapsed += dt;

    if (this.viewMode === 'menu' || this.viewMode === 'wardrobe') {
      // Pose both capybaras side-by-side in scenic spot for live wardrobe/title showcase
      const y1 = groundHeightAt(-11.1, 7.1, 0);
      const y2 = groundHeightAt(-8.9, 7.1, 0);
      const sway = this.viewMode === 'wardrobe' ? Math.sin(this.elapsed * 0.75) * 0.25 : 0;
      this.rigs.p1.root.position.set(-11.1, y1, 7.1);
      this.rigs.p1.root.rotation.y = 0.28 + sway;
      this.rigs.p2.root.position.set(-8.9, y2, 7.1);
      this.rigs.p2.root.rotation.y = -0.28 + sway;

      const showHeart = this.viewMode === 'menu' && Math.sin(this.elapsed * 0.8) > 0.75;
      this.rigs.p1.animate(dt, this.elapsed, 0, false, false, showHeart, 0);
      this.rigs.p2.animate(dt, this.elapsed + 1.1, 0, false, false, showHeart, 0);
    } else {
      if (this.playMode === 'local') {
        this.stepLocalPlayer('p1', dt);
        this.stepLocalPlayer('p2', dt);
      } else {
        this.stepLocalPlayer(this.localRole, dt);
        this.callbacks.onLocalMove({ ...this.transforms[this.localRole] });

        // Smoothly damp remote partner transform for jitter-free online play
        const remoteId: PlayerId = this.localRole === 'p1' ? 'p2' : 'p1';
        const cur = this.transforms[remoteId];
        const tgt = this.remoteTarget[remoteId];
        cur.x = THREE.MathUtils.damp(cur.x, tgt.x, 12, dt);
        cur.y = THREE.MathUtils.damp(cur.y, tgt.y, 12, dt);
        cur.z = THREE.MathUtils.damp(cur.z, tgt.z, 12, dt);
        cur.rotY = angleLerp(cur.rotY, tgt.rotY, 1 - Math.exp(-12 * dt));
        cur.speed = THREE.MathUtils.damp(cur.speed, tgt.speed, 10, dt);
        cur.swimming = tgt.swimming;
        cur.jumping = tgt.jumping;
        cur.tangerineStack = tgt.tangerineStack;
      }

      this.stepMissionsAndMinigames(dt);

      const nowMs = Date.now();
      (['p1', 'p2'] as PlayerId[]).forEach((pid) => {
        const pt = this.transforms[pid];
        const rig = this.rigs[pid];
        rig.root.position.set(pt.x, pt.y, pt.z);
        rig.root.rotation.y = pt.rotY;
        const turnRate = (pt.rotY - this.prevRotY[pid]) / Math.max(dt, 0.001);
        this.prevRotY[pid] = pt.rotY;
        rig.animate(
          dt,
          this.elapsed + (pid === 'p2' ? 0.9 : 0),
          pt.speed,
          pt.swimming,
          pt.jumping,
          nowMs < pt.emoteUntil,
          turnRate,
        );
      });
    }

    this.justPressed.clear();
    this.worldHandles.update(dt, this.elapsed, this.worldState.springsFilled);
    this.updateCameras(dt);
    this.renderScene();
    this.pushHud(false);

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  public getCurrentActivityMeta() {
    return ACTIVITIES.find((a) => a.id === this.worldState.activity) ?? ACTIVITIES[0];
  }

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLost);

    this.clearMinigameEntities();
    this.rigs.p1.dispose();
    this.rigs.p2.dispose();
    this.worldHandles.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
