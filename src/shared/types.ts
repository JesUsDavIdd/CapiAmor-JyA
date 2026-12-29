export type PlayerId = 'p1' | 'p2';

export type CoatId = 'cinnamon' | 'chocolate' | 'caramel' | 'sandy' | 'espresso';

export type HatId =
  | 'none'
  | 'tangerine'
  | 'crown'
  | 'straw'
  | 'beret'
  | 'frog'
  | 'cowboy'
  | 'flower_crown'
  | 'chef'
  | 'pirate';

export type AccessoryId =
  | 'none'
  | 'sunglasses'
  | 'bowtie'
  | 'scarf'
  | 'backpack'
  | 'lei'
  | 'ducky'
  | 'bandana';

export type CameraMode = 'shared' | 'split';
export type PlayMode = 'local' | 'online';

export type ActivityId =
  | 'mission_1'
  | 'mission_2'
  | 'mission_3'
  | 'mission_4'
  | 'mini_tangerine'
  | 'mini_river'
  | 'mini_spa';

export interface CapyAppearance {
  name: string;
  coat: CoatId;
  hat: HatId;
  accessory: AccessoryId;
}

export interface PlayerTransform {
  x: number;
  y: number;
  z: number;
  rotY: number;
  speed: number;
  swimming: boolean;
  jumping: boolean;
  carryingId: string | null;
  emoteUntil: number;
  tangerineStack: number;
}

export interface SharedWorldState {
  activity: ActivityId;
  // Mission 1: Drawbridge
  bridgeLeverLocked: boolean;
  bridgeProgress: number; // 0..1
  islandReached: Record<PlayerId, boolean>;
  // Mission 2: Giant Watermelon
  watermelonPos: { x: number; y: number; z: number };
  watermelonCarriers: PlayerId[];
  watermelonDelivered: boolean;
  // Mission 3: Thermal Geysers
  rockPositions: Array<{ id: string; x: number; z: number; locked: boolean }>;
  valvesActivated: { v1: boolean; v2: boolean };
  springsFilled: boolean;
  // Mission 4: Wetland Picnic
  collectedFruits: string[];
  // Minigame shared state
  minigameActive: boolean;
  minigameTimeLeft: number;
  minigameScore: number;
  minigameBestCombo: number;
  collectedTokens: string[];
  // General progress
  completedActivities: ActivityId[];
  missionBanner: string | null;
}

export interface RoomSnapshot {
  code: string;
  hostConnected: boolean;
  guestConnected: boolean;
  appearances: Record<PlayerId, CapyAppearance>;
  transforms: Record<PlayerId, PlayerTransform>;
  world: SharedWorldState;
}

export type ConnectionStatus = 'offline' | 'connecting' | 'connected' | 'reconnecting';

export interface CoatOption {
  id: CoatId;
  label: string;
  baseHex: string;
  darkHex: string;
  bellyHex: string;
}

export interface CosmeticOption<T extends string> {
  id: T;
  label: string;
  tagline: string;
  swatchHex: string;
}

export interface ActivityMeta {
  id: ActivityId;
  kind: 'mission' | 'minigame';
  order: number;
  title: string;
  shortTitle: string;
  objective: string;
  hint: string;
  durationSec?: number;
}

export const COAT_OPTIONS: CoatOption[] = [
  { id: 'cinnamon', label: 'Canela Clásico', baseHex: '#946846', darkHex: '#5c3c24', bellyHex: '#b88e68' },
  { id: 'chocolate', label: 'Chocolate Río', baseHex: '#63432d', darkHex: '#3b2416', bellyHex: '#876246' },
  { id: 'caramel', label: 'Caramelo Sol', baseHex: '#b87f47', darkHex: '#7d4f24', bellyHex: '#d4a674' },
  { id: 'sandy', label: 'Arena Termal', baseHex: '#bfa17c', darkHex: '#846949', bellyHex: '#d9c3a5' },
  { id: 'espresso', label: 'Espresso Selva', baseHex: '#4b3629', darkHex: '#281b14', bellyHex: '#6e5240' },
];

export const HAT_OPTIONS: CosmeticOption<HatId>[] = [
  { id: 'none', label: 'Sin sombrero', tagline: 'Al natural', swatchHex: '#7c7669' },
  { id: 'tangerine', label: 'Mandarina', tagline: 'Clásico zen', swatchHex: '#ea7b2a' },
  { id: 'crown', label: 'Corona Real', tagline: 'Realeza del río', swatchHex: '#e5b53b' },
  { id: 'straw', label: 'Sombrero Paja', tagline: 'Tarde de campo', swatchHex: '#d8be7f' },
  { id: 'beret', label: 'Boina Roja', tagline: 'Artista fluvial', swatchHex: '#b8383b' },
  { id: 'frog', label: 'Gorro de Rana', tagline: 'Amigo anfibio', swatchHex: '#4d9a54' },
  { id: 'cowboy', label: 'Vaquero', tagline: 'Ranchero', swatchHex: '#7e4e2d' },
  { id: 'flower_crown', label: 'Corona Floral', tagline: 'Lotos del humedal', swatchHex: '#e27b9d' },
  { id: 'chef', label: 'Gorro de Chef', tagline: 'Maestro frutal', swatchHex: '#f4f1ea' },
  { id: 'pirate', label: 'Sombrero Pirata', tagline: 'Capitán de balsa', swatchHex: '#2d3138' },
];

export const ACCESSORY_OPTIONS: CosmeticOption<AccessoryId>[] = [
  { id: 'none', label: 'Sin accesorio', tagline: 'Estilo limpio', swatchHex: '#7c7669' },
  { id: 'sunglasses', label: 'Lentes de Sol', tagline: 'Actitud relajada', swatchHex: '#252930' },
  { id: 'bowtie', label: 'Corbatín', tagline: 'Cita elegante', swatchHex: '#c83e4d' },
  { id: 'scarf', label: 'Bufanda Tejida', tagline: 'Calor termal', swatchHex: '#d96b38' },
  { id: 'backpack', label: 'Mochila', tagline: 'Lista para explorar', swatchHex: '#4b7a57' },
  { id: 'lei', label: 'Collar Floral', tagline: 'Brisa tropical', swatchHex: '#eb8db1' },
  { id: 'ducky', label: 'Patito en Lomo', tagline: 'Compañero fiel', swatchHex: '#f0c636' },
  { id: 'bandana', label: 'Bandana', tagline: 'Espíritu libre', swatchHex: '#336c8a' },
];

export const ACTIVITIES: ActivityMeta[] = [
  {
    id: 'mission_1',
    kind: 'mission',
    order: 1,
    title: '01. El Puente de los Nenúfares',
    shortTitle: 'Misión 1 · Puente',
    objective: 'Uno pisa la losa de piedra para bajar el puente mientras el otro cruza y activa la palanca en la isla.',
    hint: 'Acérquense a la palanca de bambú en la isla central y pulsen Interactuar (E / Enter). Luego reúnanse ambos en la isla.',
  },
  {
    id: 'mission_2',
    kind: 'mission',
    order: 2,
    title: '02. La Sandía Gigante',
    shortTitle: 'Misión 2 · Sandía',
    objective: 'Carguen juntos la sandía gigante desde el huerto norte hasta la cesta del santuario sur.',
    hint: 'Ambos capibaras deben acercarse a la sandía y pulsar Interactuar (E / Enter) para levantarla entre los dos.',
  },
  {
    id: 'mission_3',
    kind: 'mission',
    order: 3,
    title: '03. Los Géiseres Termales',
    shortTitle: 'Misión 3 · Termas',
    objective: 'Empujen las 2 rocas volcánicas a sus pedestales y giren ambas válvulas de bambú para llenar las aguas termales.',
    hint: 'Caminen contra cada roca hacia los círculos iluminados y luego activen las dos válvulas al borde del termal.',
  },
  {
    id: 'mission_4',
    kind: 'mission',
    order: 4,
    title: '04. El Gran Picnic del Humedal',
    shortTitle: 'Misión 4 · Picnic',
    objective: 'Recolecten las 6 frutas tropicales repartidas por el río, el puente y las termas, y celebren en la poza termal.',
    hint: 'Divídanse para cubrir ambas orillas o naden juntos. Al recoger las 6 frutas, entren juntos al agua termal.',
  },
  {
    id: 'mini_tangerine',
    kind: 'minigame',
    order: 5,
    title: 'Torre de Mandarinas',
    shortTitle: 'Minijuego · Mandarinas',
    objective: 'Recojan mandarinas doradas durante 45s sin chocarse fuerte ni caerse rápido para apilar la torre más alta.',
    hint: 'Nadar o saltar bruscamente hace temblar la torre. Muévanse con calma y coordinen las rutas.',
    durationSec: 45,
  },
  {
    id: 'mini_river',
    kind: 'minigame',
    order: 6,
    title: 'Corriente de Nenúfares',
    shortTitle: 'Minijuego · Río',
    objective: 'Naden en pareja recogiendo flores de loto doradas por el canal del río mientras esquivan troncos a la deriva.',
    hint: 'Las flores de loto reaparecen a lo largo del río. ¡Usen el salto para esquivar los troncos!',
    durationSec: 45,
  },
  {
    id: 'mini_spa',
    kind: 'minigame',
    order: 7,
    title: 'Armonía Termal',
    shortTitle: 'Minijuego · Termal',
    objective: 'En las aguas termales, entren en los aros dorados de vapor y pulsen Cariño (Q / M) o Salto al mismo tiempo.',
    hint: 'Cuando ambos capibaras coinciden dentro de un aro de burbujas doradas y envían cariño, el combo se multiplica.',
    durationSec: 40,
  },
];

export const DEFAULT_APPEARANCES: Record<PlayerId, CapyAppearance> = {
  p1: { name: 'Mateo', coat: 'cinnamon', hat: 'tangerine', accessory: 'scarf' },
  p2: { name: 'Luna', coat: 'caramel', hat: 'flower_crown', accessory: 'ducky' },
};

export function createInitialWorldState(activity: ActivityId = 'mission_1'): SharedWorldState {
  return {
    activity,
    bridgeLeverLocked: false,
    bridgeProgress: 0,
    islandReached: { p1: false, p2: false },
    watermelonPos: { x: -12, y: 0.75, z: -14 },
    watermelonCarriers: [],
    watermelonDelivered: false,
    rockPositions: [
      { id: 'rock_1', x: 11.5, z: -8.5, locked: false },
      { id: 'rock_2', x: 16.5, z: -3.5, locked: false },
    ],
    valvesActivated: { v1: false, v2: false },
    springsFilled: false,
    collectedFruits: [],
    minigameActive: activity.startsWith('mini_'),
    minigameTimeLeft: ACTIVITIES.find((a) => a.id === activity)?.durationSec ?? 0,
    minigameScore: 0,
    minigameBestCombo: 0,
    collectedTokens: [],
    completedActivities: [],
    missionBanner: null,
  };
}

export function createDefaultTransforms(): Record<PlayerId, PlayerTransform> {
  return {
    p1: {
      x: -11.5,
      y: 0.4,
      z: 6.5,
      rotY: 0.6,
      speed: 0,
      swimming: false,
      jumping: false,
      carryingId: null,
      emoteUntil: 0,
      tangerineStack: 0,
    },
    p2: {
      x: -8.5,
      y: 0.4,
      z: 8.5,
      rotY: 0.4,
      speed: 0,
      swimming: false,
      jumping: false,
      carryingId: null,
      emoteUntil: 0,
      tangerineStack: 0,
    },
  };
}

// Client -> Server WebSocket Messages
export type ClientMessage =
  | { type: 'room:create'; appearance: CapyAppearance; activity: ActivityId }
  | { type: 'room:join'; code: string; appearance: CapyAppearance }
  | { type: 'room:leave' }
  | { type: 'room:sync_request' }
  | { type: 'player:move'; transform: PlayerTransform }
  | { type: 'player:customize'; appearance: CapyAppearance }
  | { type: 'player:emote' }
  | { type: 'session:activity'; activity: ActivityId }
  | { type: 'world:patch'; patch: Partial<SharedWorldState> }
  | { type: 'ping'; ts: number };

// Server -> Client WebSocket Messages
export type ServerMessage =
  | { type: 'room:joined'; role: PlayerId; snapshot: RoomSnapshot }
  | { type: 'room:error'; message: string }
  | { type: 'room:presence'; hostConnected: boolean; guestConnected: boolean }
  | { type: 'room:sync'; snapshot: RoomSnapshot }
  | { type: 'player:moved'; playerId: PlayerId; transform: PlayerTransform }
  | { type: 'player:customized'; playerId: PlayerId; appearance: CapyAppearance }
  | { type: 'player:emoted'; playerId: PlayerId; until: number }
  | { type: 'world:updated'; world: SharedWorldState }
  | { type: 'pong'; ts: number };
