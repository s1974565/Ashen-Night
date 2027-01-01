// Shared battle state. All imports here are erased before the simulation runs.
import type { StrikeByKind, ALLIES, SIDES, DIFFICULTY, ENEMIES, STRIKES, WEAPONS, MissionId } from '../config/index.ts';
import type { Arena, Point } from '../core/math.ts';
import type { MissionMods as Mods } from '../core/campaign/progress.ts';
import type { EventQueue } from '../core/events.ts';
import type { SpatialGrid } from '../core/spatial.ts';
import type { JumpShip } from '../core/flight/ship.ts';
import type { Rng } from '../core/rng.ts';
import type { DirectorState, Mission, Structure, Train, Truck, PlatformSpot, Spot, Base, Mother, Gate } from './director.ts';
import type { GameMap, Obstacle, Zone, Cache } from './terrain.ts';
import type { Navigation, Route } from './nav.ts';
import type { SkirmishOptions } from './worldgen/index.ts';

export type Pair = [number, number];
export type Triple = [number, number, number];
export type Position = Point & { z: number };
export type Mix = Record<string, number>;
export type EnemyType = keyof typeof ENEMIES & string;
export type AllyType = keyof typeof ALLIES & string;
export type EnemyDef<Kind extends EnemyType = EnemyType> = typeof ENEMIES[Kind];
export type AllyDef = typeof ALLIES[AllyType];
export type StrikeDef = Omit<typeof STRIKES[string], 'dome'> & { dome?: typeof STRIKES.resupply.dome | null };
export type Weapon = typeof WEAPONS[string];
export type Owner = 'player' | 'ally' | 'strike' | 'sentry' | 'wing' | 'env';

export type { Mods };

export interface WorldOptions {
  seed?: number; mods?: Mods; swarm?: number; difficulty?: keyof typeof DIFFICULTY; weapon?: string;
  loadout?: readonly string[]; abilities?: readonly string[]; upgrades?: Mix; strikeLevels?: Mix;
  map?: GameMap; skirmish?: SkirmishOptions; again?: boolean; replay?: boolean; giant?: boolean;
}

export interface Input {
  mx: number; my: number; ax: number; ay: number; tx: number | undefined; ty: number | undefined;
  yaw: number; pitch: number; fire: boolean; alt: boolean; dash: boolean; jump: boolean;
  firePressed: boolean; altPressed: boolean; codes: string[]; throwPressed: boolean; cancel: boolean;
  extract: boolean; pick: number; mapHeld?: boolean;
}

export interface Player {
  mode: 'mech' | 'pilot' | 'dropping'; x: number; y: number; vx: number; vy: number; aim: number; z: number;
  vz: number; air: boolean; perch: Obstacle | null; barred: Obstacle | GameMap['anchors']['keepout'] | null; atEdge: boolean; jumpT: number;
  boosted: boolean; slips: boolean; slip?: Pair | null; high: boolean; thrusts: number; slamCd: number; radius: number; hp: number;
  maxHp: number; iframes: number; medkitTime: number; flinch: number; regenTimer: number; dashT: number; dashCd: number; dashX: number;
  dashY: number; fireCd: number; side: number; rounds: number; reload: number; gunAsk: number; rocketAsk: number;
  rocketCd: number; rocketBoost: number; rocketQueue: number; rocketTimer: number; rocketPrey: Enemy[]; overcharge: number;
  atStation: boolean; walk: number; fireT: number; stepAt: number; shoved: Enemy[];
}

export interface Stance {
  phase: number; state: string; stateT: number; age: number; turned: number | null; lean: number; atk: number;
  act: string; open: number; crouch: number; bow: number; wade: number; stride: number; lift: number; x: number;
  y: number; z: number; over: number; under: number; yaw: number; pitch: number; roll: number; sx: number;
  sy: number; amp: number; sag: number; glow: number | null;
}

export type Site = Structure | Truck | Train;
export interface WallTarget extends Point {
  kind: 'wall'; wall: boolean; o: Obstacle | Dome | null; radius: number; seals: boolean;
}
export type Target = (Player | Ally | Sentry | Site | Resident | Person | WallTarget | Obstacle) & {
  z?: number;
  hp?: number; open?: boolean; vx?: number; vy?: number; radius?: number; dead?: boolean; door?: boolean; half?: number; seals?: boolean; wall?: boolean;
  o?: Obstacle | Dome | null; up?: number; type?: string; kind?: string; name?: string; state?: string;
};
export type TargetKind = 'player' | 'ally' | 'sentry' | 'site' | 'resident' | 'person' | 'wall';
export interface SpawnOptions {
  emerge?: number; flank?: number; march?: boolean; post?: Enemy['post']; abroad?: boolean; walked?: boolean;
  from?: Enemy | null; asleep?: boolean; worth?: number; grudge?: number; pay?: number;
}

interface DamageableUnit extends Point {
  id: number;
  hp: number;
  maxHp: number;
  dead: boolean;
}

interface CombatUnit<Kind extends string> extends DamageableUnit {
  type: Kind;
  vx: number;
  vy: number;
  facing: number;
  flash: number;
  state: string;
}

export interface Enemy extends CombatUnit<EnemyType> {
  height?: number;
  fires?: boolean; turns?: Target | null; afield?: boolean; under?: Structure | null; objective?: boolean;
  z: number; kx: number; ky: number;
  guard: { left: number; at: number } | null;
  spent: boolean; slow: number; rapt: number; stun: number; stunned: boolean; bare: number;
  felledBy: Owner | 'dawn' | null; glanced: boolean; blocked: Obstacle | Dome | true | null; burns: Flame | null;
  through: Point | null; batters: Pair | null; atWall: boolean; told: Hazard | true | null; st: number;
  stT: number; cd: number; atkCd: number; spawnT: number; target: Target | null; tk: TargetKind;
  grip: Target | null; gripAt: number; wall: WallTarget | null; sees: boolean; retarget: number; dirX: number;
  retaliationUntil: number;
  dirY: number; tx: number; ty: number; sx: number; sy: number; airT: number; shots: number; orbit: number;
  wob: number; hits: Target[] | null; cds: Mix | null; worth: number; lure: import('./director.ts').PositionState | null; grudge: number;
  flank: number; emerge: number; march: boolean; post: { alarm: boolean; spared?: boolean } | null;
  screened: boolean; sheltered: boolean; within: Dome | null | undefined; scutes: number[] | null;
  prowl: { way: Pair[]; pace: number } | null; abroad: boolean; walked: boolean; gait: number; party: { here: boolean; told: boolean; far: { enemy: EnemyType; n: number; as: string } | null } | null;
  siege: Structure | null; after: string | null; minds: number; site: Structure | null; row: number | null;
  headway: Timed | null; rests: number; leant: number; waits: Enemy | null; onGround: Pair | null; slabs: number;
  stance: Stance | null; whole: boolean; scales: boolean; foughtAt: number; cover: boolean; coverT: number;
  covered: boolean; cx: number; cy: number;
}

// A shield offers a stationary mark with a mite's dimensions, but no body or facing.
export type ShieldMark = Pick<Enemy, 'id' | 'x' | 'y' | 'z' | 'vx' | 'vy' | 'hp' | 'bare' | 'dead'> & {
  type: 'mite'; screened?: never; sheltered?: never;
};
export type GunTarget = Enemy | ShieldMark;

export interface AllyMind {
  second?: { target: Enemy | null; cd: number; lookT: number };
  rng: Rng; role: string; group: number; slot: number; way: Route | null; stand: Spot | null; booked: boolean;
  boards: boolean; nears: boolean; stray: boolean; lane: number; fit: number; fitT: number; postX: number;
  postY: number; paceK: number; tol: number; offLat: number; offDep: number; think: number; engaged: boolean;
  target: GunTarget | null | undefined; threat: Enemy | null; threatD: number; close: number; awayX: number; awayY: number;
  react: number; seenAt: number; gx: number; gy: number; qx: number; qy: number; queued: boolean;
  moveDelay: number; pace: number; tactic: string; far: boolean; kiteT: number; restT: number; mag: number;
  reloadT: number; burstLeft: number; weak: boolean; high: boolean; burstCd: number; cd: number; aimX: number;
  aimY: number; aimD: number; ox: number; oy: number; side: number; stuckT: number; stuckN: number;
  detourT: number; useNav: boolean; back: boolean; round: number; out: number; settled: boolean; backs: boolean;
  idleT: number; lookA: number | null; lookT: number; callT: number;
}

export type AllyMode = 'follow' | 'hold' | 'push' | 'escort' | 'stand';
export interface AllyOptions {
  restingId?: number;
  mode?: AllyMode; name?: string; group?: number; face?: number; crew?: boolean;
  returned?: boolean; called?: boolean; guard?: boolean; woken?: boolean;
}

export interface Ally extends CombatUnit<AllyType> {
  aim: number; radius: number; damage: number;
  crew: boolean; returned: boolean; guard: boolean; called: boolean;
  pose: string; speed: number; fireT: number;
  mode: AllyMode; overcharge: number; name: string; ai: AllyMind; up?: number; pitch?: number;
}

export interface Group {
  company?: Company;
  cx: number; cy: number; engaged: boolean; calmT: number; spotter: Ally | null;
}
export interface Squad {
  through?: Map<string, Route>;
  escort?: number; ways?: Map<Point, Route>; musterT?: number;
  groups: Map<number, Group>; nextGroup: number; form: Point & { hx: number; hy: number };
  claims: Map<number, number>; spotted: Set<number>; calls: { any: number; kind: Mix };
}
interface SentryBaseDef {
  name?: string; damage: number; ap: number; ammo?: number; refills?: boolean;
  hp?: number; radius?: number; arc?: number; spared?: boolean;
  plates?: { n: number; over: number; share: number };
}
export interface AutoSentryDef extends SentryBaseDef {
  gun: 'gun' | 'light' | 'turret' | 'rocket';
  range: number; rate: number; prefers?: number; plain?: boolean;
  speed?: number; spread?: number; fall?: number; pierce?: number;
  rocketSpeed?: number; splash?: number; source?: string;
}
export interface SiegeGunDef extends SentryBaseDef {
  gun: 'siege'; rate?: never; range?: never;
  every: number; worn: { below: number; every: number };
  rest: number; last: number; lay: number; turn: number;
  reach: readonly [number, number]; clear: readonly [number, number]; heavy: number;
  favours: { crowd: number; far: readonly [number, number]; near: number };
  muzzle: { up: number; ahead: number; beside: number }; pitch: readonly [number, number];
  speed: number; gravity: number; spread: number;
  blast: number; apBlast: number; splash: number; knock: number;
}
export type SentryDef = AutoSentryDef | SiegeGunDef;
export interface SentryOptions {
  aim?: number; up?: number; stand?: boolean; town?: boolean; place?: string | null;
  post?: string | null; patched?: boolean; brow?: boolean; given?: boolean;
}
export type SiegeMark = {
  high: number; clear: number; r: number; vx: number; vy: number;
} & ({ e: Enemy; x?: never; y?: never } | { e: null; x: number; y: number });

interface SentryBase extends DamageableUnit {
  half?: number;
  mount?: Truck; alone?: boolean;
  up: number; stand: boolean; radius: number;
  ammo: number; maxAmmo: number; town: boolean; place: string | null; post: string | null; patched: boolean;
  given: boolean; aim: number; front: number; spin: number; firing: boolean; kills: number; target: GunTarget | null | undefined;
  cd: number; empty: boolean; overcharge: number; look: number; end: string | null;
  plateHp: number; plates: { a: number; hp: number }[];
  brow: boolean; walls: Obstacle[];
}
export interface AutoSentry extends SentryBase {
  kind: AutoSentryDef['gun']; def: AutoSentryDef; weakAim: boolean; side?: number; pitch?: number; load?: never;
}
export interface SiegeGun extends SentryBase {
  kind: SiegeGunDef['gun']; def: SiegeGunDef; side: number; pitch: number;
  laid: number; mark: SiegeMark | null; load?: number; shells?: Shell[];
}
export type Sentry = AutoSentry | SiegeGun;

export interface Resident {
  held?: string; carries?: Resident; look?: number;
  after?: { does: string; rest: number; aim: number }; waves?: boolean; home?: Pair; left?: boolean; train?: Train;
  x: number; y: number; aim: number; v: number; pace: number; path: Pair[]; there: boolean; run: number;
  rx: number; ry: number; down: number; dead: boolean; hp: number; radius: number; child: boolean; tall: number;
  coat: number; bag: boolean; id: number; tag: { t: Train; spot: PlatformSpot; going?: boolean } | string | null;
  kin?: Resident | null; side?: number; how?: string; lift?: number; pram?: boolean; sits?: boolean;
}

export interface Person {
  x: number; y: number; state: string; face: number; v: number; step: number; pose: number; coat: number;
  tall: number; post: Point & { face: number }; to: Point | null; group: number; walk: number; fast: number;
  wait: number; t: number; ax: number; ay: number; calm: number; least: number; up: number; from: Point | null;
  cover: (Point & { there?: boolean }) | null; hide: number; trip: number; hunt: number; fell: number; fellA: number; exit: Exit | null;
  dead: boolean; hp: number; radius: number;
  shun?: Alarm | null; hauls?: boolean; laden?: boolean; rest?: number; home?: string;
}

export interface Alarm extends Point { r: number; until: number }
export interface Exit extends Point { ready?: boolean; way: Route | null }
export interface People { list: Person[]; exits: Exit[]; lost: number; panic: boolean; turn: number }
export interface Residents {
  list: Resident[]; dead: number; alarms: Alarm[]; bags: Pair[]; prams: Triple[]; next: number;
}
export interface TideSend {
  left: number; over: number; rate: number; mix: Mix; from: number; to: number; r: number; due: number; worth: number;
}
export interface Tide {
  clock: number; pace: number; left: number; came: number;
  limit: number; // Exclusive upper bound of live slots. There may be holes before it.
  x0: Float32Array; y0: Float32Array; ux: Float32Array; uy: Float32Array;
  born: Float32Array; worth: Float32Array; lead: Float32Array; ran: number;
  kind: Uint8Array; alive: Uint8Array; free: number[]; home: Uint8Array | null; sends: TideSend[];
  setOff: number; lost: number; turn: number; wait: number; sentAt: number;
}
export interface Collision { part: string; scute: number }
export interface Encounter { i: number; born: number; at: number }

export interface Bullet {
  x: number; y: number; vx: number; vy: number; damage: number; ap: number; apBlast?: number; radius: number;
  life: number; knock: number; owner: Owner; splash: number; blast: number; prey?: Enemy | null; source: string;
  tx?: number; ty?: number; rocket: boolean; gun?: string; pierce: number; through: boolean; struck: Enemy[] | null;
  met: Enemy | null; metPart?: string; intercepted?: Shield;
  shot?: Position & { side: number; goal: number }; unarmed: number; from: Sentry | Wing | undefined; x0: number;
  y0: number; z?: number; vz: number; fall: number; skims: number; dives?: { z: number; t: number }; low: boolean; fades?: readonly number[];
  full: number; flown: number; far: Encounter[] | null;
}

export interface Wing {
  beacon: Point;
  id: number; def: StrikeByKind['wing']; life: number; maxLife: number; up: boolean; gone: boolean; yaw: number; x: number;
  y: number; z: number; eye: number; vx: number; vy: number; kills: number; craft: Craft[];
}

export interface Craft {
  pitch?: number;
  id: number; slot: readonly number[]; phase: string; t: number; x: number; y: number; z: number; vx: number;
  vy: number; vz: number; aim: number; jumps: number; rise: number; target: GunTarget | null | undefined; owed: number;
  passed: GunTarget | null; passedT: number; look: number; cd: number; firing: boolean; spot: string; worth: number;
  round: boolean;
}


export interface EnemyShot extends Position {
  vx: number; vy: number; vz: number; damage: number; radius: number; life: number;
  kind: string; enemy: EnemyType; knock: number; ox: number; oy: number;
}
export interface Purse { left: number; pace: number }
export interface Hazard extends Point {
  ox?: number; oy?: number; oz?: number; as?: number; up: number; look: number; low?: boolean;
  ring?: { speed: number; width: number; reach: number; damage: number; clear: number; knock: number };
  no: number; kind: 'circle' | 'line' | 'ring'; source: string; t: number; total: number;
  damage: number; r: number; w: number; x2: number; y2: number; active: number; tick: number; lasts: number;
  knock: number; owner?: Enemy; by?: EnemyType; big?: boolean; visualOnly?: boolean; firing?: boolean;
  purse?: Purse | 0; dps: number; brood?: { type: EnemyType; count: number }; follow: number; runs?: boolean; once?: boolean;
  at?: string; gate?: boolean; wall?: Obstacle; clear: number; batter: number; maul: number; top: number;
  burnt: number; since: number; from?: Triple; spot: Position; till: Position; rests?: boolean;
  stop?: (Position & { dome?: Dome }) | null; met: (Target | Dome)[]; mark: Point | null;
  lit: { t: Target; kind: BeamVictim; all: number; over: number; left: number }[];
}
export interface DomeHull extends Point {
  r: number; h: number; hp: number; maxHp: number; most: number; ground: number; hitAt: number; mends: boolean;
}
export interface Dome extends DomeHull { tellAt: number; dead?: boolean; open?: boolean; seals?: false; hw?: never; hh?: never; rot?: never }
export interface Shield extends DomeHull { touchT: number; locked: boolean; foughtAt: number }
export type Shielded = (Base | Mother | Gate) & { alarm?: boolean; furnaces?: Enemy[] };
export interface Station extends Point {
  kind: 'resupply' | 'mech'; def: StrikeDef; life: number; maxLife?: number; dome?: Dome | null;
}
export interface Call {
  entered: string[]; ready: string | null; loadout: string[]; cooldowns: Mix;
  ask: { id: string; t: number; n: number } | null; spentT: number; failFlash: number; entryT: number;
}
export type Delivery = {
  ship?: number; mode?: AllyMode; returned?: boolean; guard?: boolean;
} & ({ force: Mix; pods: number; guns?: never } | { guns: string[]; pods?: never; force?: never });
export interface Aimed extends Point { dirX: number; dirY: number }
export type Pod = Point & { after: number; landed?: boolean } & (
  | { crew: string[]; gun?: never }
  | { gun: string; crew?: never }
);

interface BeaconState extends Aimed {
  id: string; tx: number; ty: number; t: number; timer: number; delay: number;
  own?: boolean; late?: number; top?: number; brings?: Delivery | null; pods?: Pod[];
  salvo?: Strike; prey?: GunTarget | null; spot?: Point & { h: number; r: number }; fired?: number;
  h?: number; r?: number;
}
export interface ThrownBeacon extends BeaconState {
  free?: false; landed: boolean; sx: number; sy: number; z: number; flight: number; apex: number; from: number;
}
export type Beacon = ThrownBeacon | (BeaconState & { free: true; landed: true; flight?: never });

export type JetDef = StrikeByKind['strafe' | 'airstrike'];
export type PackedDef = StrikeByKind['carpet'];
export type SalvoDef = JetDef | PackedDef | StrikeByKind['fire' | 'barrage'];
export type FieldDef = StrikeByKind['fire' | 'lance' | 'emp'];
export interface Field extends Point {
  id: string; def: FieldDef; t: number; own?: boolean; prey?: GunTarget | null; pools?: Pair[];
}
export interface Strike extends Aimed {
  id: string; def: SalvoDef; t: number; own?: boolean; points: number[][]; n: number;
  pools?: Pair[] | null; jets: number; passes: number[]; top?: number;
}
export interface Rider {
  a: Ally; beside: number; s: number; place: number; before: Rider | null; dx: number; dy: number;
}
export interface Carrier extends Position {
  high?: number; hang?: number; ride?: number;
  job: 'bring' | 'home' | 'grip' | 'hold'; type: AllyType | null; face: number; t: number;
  down: boolean; jumps: number; rest: number; rise: number; mode?: AllyMode; returned?: boolean;
  holds?: boolean; hovered?: number; from?: (Position & { face: number; aim: number }) | null;
  ramp?: number; slope?: number; riders?: Rider[]; hovers?: boolean;
}
export interface Bearing extends Position { yaw: number; reach: number }
export interface ShipPose extends Position {
  yaw: number; home: Bearing; swing: { q: number; v: number }; ports: Record<string, Position[]>;
}
export interface GunShip extends JumpShip {
  goal: number; then: { at: number; goal: number } | null; there: number; places: Bearing[]; place: number;
  jumps: number; past: ShipPose | null; turned?: number;
  orders: (Point & { until: number; down: number; guns: boolean })[];
  leap: { at: number; to: number; q: number; fires: boolean; begun: boolean; done: boolean } | null;
}
export interface Timed extends Point { t: number }
export interface Fleet {
  t0: number; arrive: number; seen: boolean; firing: boolean; ships: number; called: boolean;
  waits: number; waitT: number; t: number; line: number; focus: Point | null; call: (Timed & { firstShell?: Timed }) | null;
  ark: { t: number; shots: number; mark: Point | null; was: Point | null };
  wave: { points: (Point & { at: number; ship: number })[]; t: number; n: number } | null;
  fronts: (Timed & { met?: Set<Enemy> })[]; squads: number; squadT: number; passT: number; beyondT: number;
  rounds: (Timed & { kind: 'shell' | 'bomb' | 'ark' })[];
  rails: { ship: number; t: number; fired: number; prey: Enemy | null }[];
}
export type Inside = (x: number, y: number) => boolean;
export interface Ward {
  cores: WardCore[]; inside: Inside; limit: Mix; event: 'outerBroken' | 'stationBroken';
  inNow: number; broken: boolean; brokenAt: Timed | null; since: number; look: number; within: Point | null;
  struck: number; told: number; over: { id: string; struck: number; t: number } | null; wait?: number;
}
export interface OwnFire extends Point {
  me: number; allies: Set<Ally>; turrets: Set<Sentry>; sites: Set<Site>; fallen: number;
  from: number; t: number; site: boolean; lostMech: number;
}
export interface Queue {
  n: number; reserve: number; kinds: Record<string, { place: () => Pair; opts: SpawnOptions }[]>;
}
export type PendingBlast = Timed & { obstacle: string } & (
  { kind: 'chain'; radius: number; damage: number } | { kind: 'topple'; x2: number; y2: number; w: number }
);
export interface Stats {
  kills: number; killsBy: Record<Owner, number>; salvage: Mix; damageTaken: number; strikesCalled: number;
  ejects: number; allyLosses: number; wrecked: number; caches: number; bases: number; sides: number;
  sideScore: number; peopleLost: number; peopleStruck: number;
}

export interface World extends DirectorState {
  onGunContact?(shot: NonNullable<Bullet['shot']>, enemyId: number | null): void;
  missionId: MissionId; mission: Mission; mods: Mods; rng: Rng; map: GameMap; nav: Navigation;
  replay: boolean; again: boolean; arena: Arena; difficulty: keyof typeof DIFFICULTY;
  diff: typeof DIFFICULTY[keyof typeof DIFFICULTY]; time: number; status: 'running' | 'won' | 'lost';
  nextId: number; turn: number; reinforce: number; respawn: (Timed & { total: number }) | null;
  opening: { t: number; yaw: number; extra: number; open: number; clear: boolean } | null;
  player: Player; enemies: Enemy[]; bigEnemies: Enemy[]; rising: Enemy[]; enemyShots: EnemyShot[];
  allies: Ally[]; squad?: Squad | null; bullets: Bullet[]; hazards: Hazard[]; telegraphs: number;
  call: Call; arsenal: Record<string, StrikeByKind[keyof StrikeByKind]>; ship: GunShip; beacons: Beacon[]; strikes: Strike[];
  fields: Field[]; sentries: Sentry[]; wings: Wing[]; carriers: Carrier[]; pickups: Station[];
  toBring: { list: (Point & { type: AllyType; ahead: number; mode: AllyMode; returned: boolean })[]; from: number; n: number };
  decals: (Point & { r: number; enemy?: boolean })[]; embers: Timed[]; residents: Residents | null;
  playerMarked: number; wreck: Timed | null; mechPending: boolean; pendingBlasts: PendingBlast[];
  obstacleHits: Map<number, number>; zone: { t: number; current: Zone | null; seen: Map<Zone, number> };
  queue: Queue; draws: WeakMap<Mix, { total: number; owed: Mix }>;
  domes: Dome[]; shielded: Shielded[]; holes: number; ward: Ward | null; people: People | null;
  lost: string | null; ending: number; ownFire: OwnFire; lostBy: 'own' | 'swarm' | null;
  gunsAwake: boolean; tide: Tide | null; fleet: Fleet | null; lifeline: boolean;
  trance: (Position & { t: number; speed: number; until: number }) | null;
  remains: (Point & { type: EnemyType; id: number; r: number; since: number; until: number })[];
  perks: Mix; events: EventQueue<EventPayloads>; grid: SpatialGrid<Enemy>; stats: Stats; weapon: Weapon;
  abilities: Set<string>; mechMaxHp: number; cannonMult: number; rocketCooldown: number; cooldownMult: number;
  swarm: number; critMult: number; cannonRateMult: number; speedMult: number;
  dashCdMult: number; squadBonus: number; rocketCount: number;
  inArena(x: number, y: number, margin?: number): boolean;
  forEnemiesNear(x: number, y: number, radius: number, visit: (enemy: Enemy) => void): void;
}

// The event name is assigned by the queue, never by the emitter.
export interface BaseEvent extends Point { id: number; name: string; size: string }
export interface PlaneRun extends Aimed {
  n: number; apart: number; back: number; length: number; lead: number; dur: number; top: number;
  bombs: (Point & { side: number; at: number })[];
}
export interface EventPayloads {
  allyCallout: { id: number; kind: string; x: number; y: number; name: string; allyType: AllyType };
  allyDown: { x: number; y: number; id: number; allyType: AllyType; name: string; friendly: boolean };
  allyDrop: { x: number; y: number; n: number };
  allyHit: Point;
  allyReload: { x: number; y: number; ally: number; allyType: AllyType };
  allyReturn: { x: number; y: number; n: number; reserve: number; short: boolean };
  allyShot: { x: number; y: number; z: number; ally: number; allyType: AllyType; aim: number; pitch?: number; second?: boolean };
  allySpawn: { x: number; y: number; allyType: AllyType; id: number; name: string };
  allyTank: Point;
  arkShot: { x: number; y: number; r: number; delay: number; first: boolean };
  ashBeacons: object;
  ashVoice: object;
  assault: { phase: string; x: number; y: number; a: number; n: number; t: number; pour: number; horde: boolean };
  barrierTouch: Point;
  baseAlert: BaseEvent;
  baseDown: BaseEvent & { r: number; salvage: number; score: number };
  beacon: { id: string; x: number; y: number; dirX: number; dirY: number; top?: number; delay: number; flight: number; free?: boolean };
  bombard: { x: number; y: number; dirX: number; dirY: number };
  bossArrive: { x: number; y: number; enemy: EnemyType; spots: Pair[] };
  breather: { n: number; t: number };
  burrow: { x: number; y: number; r: number; t?: number; phase: string; n: number };
  busLeaves: { x: number; y: number; n: number };
  cache: { id: number; kind: Cache['kind']; x: number; y: number; amount: number };
  campUp: { x: number; y: number; ids: number[]; dur?: number; works?: boolean };
  carrierDown: { x: number; y: number; job: string };
  chainBlast: { x: number; y: number; radius: number; kind: string };
  charge: { x: number; y: number; enemy: EnemyType; phase: string };
  chargersRam: Point;
  codeCancel: object;
  codeFail: object;
  codeKey: { dir: string; step: number };
  codeOk: { id: string };
  collapse: {
    id: number; kind: string; style: string | undefined; x: number; y: number; rot: number;
    r: number | undefined; hw: number | undefined; hh: number | undefined; height: number; explosive: boolean;
    stands: boolean; topple: Topple | null | undefined; by: string
  };
  complexStart: object;
  convoyFlees: { x: number; y: number; n: number };
  convoyGateClosing: object;
  convoyGo: { index: number; name: string; left: number; halted: boolean; x: number; y: number };
  postJoined: { name: string };
  convoyHalt: { index: number; name: string; x: number; y: number };
  convoyLost: Point;
  convoyWaits: Point;
  coreBared: BaseEvent;
  coreLost: { name: string; x: number; y: number; left: number };
  damBreaks: object;
  dash: { x: number; y: number; mode: string };
  dawn: { left: number };
  domeDown: { x: number; y: number; r: number; h: number };
  domeHit: { x: number; y: number; z: number; amount: number; left: number };
  domeUp: { x: number; y: number; r: number; h: number };
  doorFalls: Point & { name: string; t: number };
  doorShut: Point & { name: string };
  doorWaits: Point & { name: string };
  dropBrake: Point & { mode: string; surface: string };
  dropClouds: Point & { mode: string; surface: string };
  dropFree: Point;
  dropLand: Point & { mode: string; surface: string };
  dropRelease: Point & { mode: string; surface: string };
  dropView: Point & { mode: string; surface: string };
  eject: { x: number; y: number; own: boolean };
  embark: Point;
  emp: { id: string; x: number; y: number; r: number };
  enemyShot: { x: number; y: number; z: number; enemy: EnemyType; lob?: boolean; tx?: number; ty?: number; source?: string };
  evacDone: { left: number };
  evacHalf: { left: number };
  evacMost: { left: number };
  evacStart: { left: number };
  explosion: { x: number; y: number; radius: number; big: boolean; source: string; owner: string; lift: number; roof?: boolean };
  extractArrive: { x: number; y: number; t: number; r: number };
  extractCall: { x: number; y: number; t: number; r: number };
  extractFail: { x: number; y: number; retry: number };
  extracted: { score: number; mult: number; x: number; y: number };
  ferryCall: { n: number };
  fewComing: object;
  field: { id: string; x: number; y: number };
  fieldEdge: Point;
  fieldEnd: { id: string; x: number; y: number };
  fieldQuiet: object;
  flank: { x: number; y: number; n: number; side: number };
  fleetArrive: object;
  fleetCall: { t: number };
  fleetSalvo: { ship: number; x: number; y: number; kind: string; delay: number; lift: number };
  fleetSeen: object;
  fleetWaits: { n: number };
  fleetWave: { x: number; y: number; dirX: number; dirY: number; length: number; width: number; roll: number };
  footstep: { x: number; y: number; mode: string; height: number; surface: string; material: string };
  furnaceDown: { name: string; x: number; y: number; left: number; of: number; takes: number };
  fuse: { x: number; y: number; enemy: EnemyType; r: number; t: number };
  gateOpen: { name: string; x: number; y: number };
  gateStruck: { name: string; x: number; y: number; share: number; source: string };
  gateWarn: { name: string; share: number; x: number; y: number };
  giantAims: { x: number; y: number; t: number };
  giantFallsEarly: Point;
  giantFallsToGuns: Point;
  giantFallsToStrike: Point;
  giantFallsToYou: Point;
  giantHurt: { x: number; y: number; enemy: EnemyType; slabs: number; left: number };
  giantInAsh: Point;
  giantMarked: Point;
  giantMore: Point;
  giantNear: Point;
  giantRises: { x: number; y: number; t: number; whole?: boolean };
  giantSeen: Point;
  giantStir: { t: number; x?: number; y?: number };
  glandDown: { x: number; y: number; left: number };
  gunEmpty: Point & { id: number; up: number };
  gunLost: { left: number };
  gunPlate: { id: number; x: number; y: number; up: number; kind: string; i: number; a: number; patched: boolean; left: number };
  gunRefilled: Point & { id: number; up: number };
  gunsWake: Point;
  heapDown: { index: number; left: number; x: number; y: number };
  herdSeen: Point & { n: number; enemy: EnemyType; as: string };
  hit: {
    x: number; y: number; z: number | undefined; owner?: string; enemy?: EnemyType; crit?: boolean;
    part?: boolean; bounce?: boolean; scute?: boolean; rocket?: boolean; wall?: boolean; ground?: boolean;
    off?: Pair; pierced?: Pair; shell?: boolean
  };
  hurt: { amount: number; frac: number; x: number; y: number; friendly: boolean; own: boolean; fromX?: number; fromY?: number };
  impact: { x: number; y: number; r: number; source: string; kind?: string; lift?: number; by?: string };
  innerFalls: Point;
  jet: { id: string; pass: number; top: number; x0: number; y0: number; x1: number; y1: number; dur: number; lead: number };
  jump: { x: number; y: number; mode: string; height: number; boost: boolean };
  kill: { x: number; y: number; id: number; enemy: EnemyType; radius: number; owner: string; crit: boolean; source?: number; kx: number; ky: number; stays: boolean };
  land: { x: number; y: number; mode: string; height: number; impact: number; surface: string; material: string };
  lastBus: Point;
  lastStand: object;
  launch: { n: number };
  leap: { x: number; y: number; tx: number; ty: number };
  legQuiet: Point & { leg: number };
  liftAway: object;
  liftCall: { x: number; y: number; t: number };
  liftGrab: Point;
  liftHere: Point;
  liftLatch: Point;
  lineBreak: { index: number; name: string; next: string | undefined; x: number; y: number; left: number; last: boolean };
  lineFall: { line: number; name: string; next: string | undefined; x: number; y: number; t: number };
  lineReady: { line: number; name: string };
  lullaby: { x: number; y: number; t: number; hush: number; song: number; seconds: number };
  lullabyCharge: object;
  lullabyEnd: object;
  manGuns: Point;
  massSeen: Point;
  mechSpent: { left: number };
  missionWon: { extracted?: boolean; lifted?: boolean };
  motherSeen: Point;
  motherShield: Point;
  nestPlates: Point;
  nestPours: { id: number; x: number; y: number; enemy: EnemyType; n: number };
  nestStirs: { id: number; x: number; y: number; enemy: EnemyType; t: number };
  nightWon: { left: number };
  objectiveMet: object;
  obstacleHit: { id: number; kind: string; x: number; y: number; amount: number };
  onHorizon: Point & { n: number; enemy: EnemyType; as: string };
  otherPosts: object;
  outerBroken: Point;
  outerHole: { x: number; y: number; n: number };
  outerWarn: { x: number; y: number; share: number };
  ownFire: { x: number; y: number; me: boolean; allies: number; turrets: number; sites: Site[]; fallen: number };
  pack: { a: number; x: number; y: number; n: number };
  peopleFlee: object;
  personDown: { x: number; y: number; n: number; struck: boolean };
  picked: { id: string; name: string; level: number };
  picksOffer: { options: { id: string; name: string; desc: string; level?: number }[]; t: number };
  pilotDown: { x: number; y: number; own: boolean };
  planeRun: PlaneRun;
  plantHit: { name: string; x: number; y: number };
  plateFalls: { id: number; third: number; part: number; x: number; y: number; aim: number };
  plea: object;
  pod: { id: string; x: number; y: number; big: boolean };
  positionLost: { kind: string; name: string; x: number; y: number };
  positionOn: { kind: string; name: string; x: number; y: number; first: boolean };
  positionWakes: { x: number; y: number; up: number; gun: boolean };
  raid: BaseEvent & { a: number; n: number };
  rail: { id: string; x: number; y: number; n: number; h: number; r: number };
  rampMoves: Point;
  reinforce: { x: number; y: number; left: number };
  reinforceGain: { left: number; n: number };
  reload: { x: number; y: number; gun: string };
  reloaded: { x: number; y: number; gun: string };
  residentsHit: { x: number; y: number; n: number; by: string };
  resupplied: Point;
  roadBase: Point & { name: string };
  rocketSalvo: { x: number; y: number; count: number };
  roofBarred: { x: number; y: number; height: number };
  roofCrack: { panel: number; x: number; y: number; t: number };
  roofFall: { panel: number; x: number; y: number };
  roofGroan: { panel: number; x: number; y: number; n: number; of: number };
  roofHit: { id: string; x: number; y: number; r: number };
  scream: Point;
  screamAnswer: Point;
  scuteOff: { id: number; enemy: EnemyType; i: number; x: number; y: number; left: number; of: number };
  sentryEnd: { id: number; x: number; y: number; up?: number; aim: number; name: string; kind: string; kills: number; town: boolean; place: string | null; cause: string | null };
  sentryShot: Point & { id: number; up: number; aim: number; pitch: number; spin: number; town: boolean } & (
    | { kind: 'siege'; side: number; tx: number; ty: number; high: number; delay: number }
    | { kind: 'gun' | 'light' | 'rocket' | 'turret'; side?: number }
  );
  shellsBounce: Point;
  shieldDown: { id: number; name: string; size: string; x: number; y: number; r: number; h: number };
  shieldTouch: { id: number; x: number; y: number; z: number };
  shieldWear: { id: number; x: number; y: number; z: number; owner: string; amount: number; left: number; locked: boolean };
  shipComes: Point & { h: number };
  shipLeaps: Point & { h: number; fires: boolean };
  shot: { x: number; y: number; mode: string; side: number; gun: string };
  shove: { x: number; y: number; enemy: EnemyType; blocked: boolean };
  shutOut: Point;
  sideDone: { id: number; kind: string; name: string; x: number; y: number; reward: { name: string; kind: string } };
  sideFail: { id: number; kind: string; name: string; x: number; y: number };
  sideStart: { id: number; kind: string; name: string; x: number; y: number; r: number; t: number; reward: typeof SIDES[string]['reward'] };
  siegeHit: { id: number; enemy: EnemyType; x: number; y: number; lift: number; weak: boolean };
  signal: { x: number; y: number; voice: number; clear: number };
  signal1: Point;
  signal2: Point;
  signal3: Point;
  signal4: Point;
  signal5: Point;
  signalAboard: Point;
  signalMasked: Point;
  signalFound: Point;
  signalLeft: Point;
  signalNear: Point;
  siren: { x: number; y: number; t: number };
  spawn: { x: number; y: number; enemy: EnemyType };
  squadFill: { left: number; x: number; y: number };
  squadOut: Point;
  squadReady: { left: number };
  squadSent: Point;
  stage: { id: string; index: number };
  stationBroken: Point;
  stillComing: object;
  strafe: { id: string; x: number; y: number; lift: number };
  strafingDone: Point;
  strikeAsk: { id: string; x: number; y: number; n: number };
  strikeDenied: { id: string; x: number; y: number; share: number; why: string };
  strikeHitPeople: { n: number };
  strikeMissedPeople: object;
  strikeOff: { id: string };
  strikeSirens: { id: string; x: number; y: number; n: number };
  structureDown: { x: number; y: number; kind: string; name: string; own?: boolean };
  structureHit: { x: number; y: number; kind: string; name: string };
  summon: { x: number; y: number; enemy: EnemyType; n: number };
  supplyEnd: { x: number; y: number; r: number };
  surge: { n?: number | undefined };
  tankWarn: { id: number; x: number; y: number; kind: string; t: number; r: number };
  telegraph: { kind: string; x: number; y: number; r: number | undefined; source: string; t: number; enemy: EnemyType | undefined; at: string | undefined; gate: boolean };
  throw: { late?: number; top?: number; id: string; x: number; y: number; tx: number; ty: number; dirX: number; dirY: number; flight: number };
  titanAgain: Point;
  titanWarn: Point;
  trainDown: { x: number; y: number; line: number; aboard: number; open: number };
  trainHit: { x: number; y: number; line: number; left: number };
  trainIn: Point & { n: number; line: number; aboard: number };
  trainOut: Point & { n: number; line: number; aboard: number };
  truck: { n: number; x: number; y: number };
  truckLost: { x: number; y: number; n: number };
  truckSafe: { n: number };
  tryStrafing: Point;
  villageLanded: object;
  volley: { x: number; y: number; kind: string; tx: number; ty: number; t: number };
  wallBreaks: { x: number; y: number; aim: number; n: number };
  wallCracks: Point;
  wallHolds: object;
  wallRam: Point;
  wallReached: Point;
  wallWorn: Point;
  wave: { spawn?: string; count?: number; n?: number; phase?: string };
  waveIncoming: { n: number; t: number };
  weakSpotSeen: Point;
  wingLeave: { id: number; name: string; kills: number };
  wingRun: PlaneRun;
  wingShot: { id: number; x: number; y: number; z: number; aim: number; pitch: number };
  wingUp: { id: number; name: string; count: number };
  worksDone: object;
  worksGun: Point;
  worksStep: { kind: string; x: number; y: number; n: number; of: number };
  wreckGoes: { id: number; x: number; y: number; enemy: EnemyType; t: number };
  yardFalls: object;
  zoneEnter: { kind: string; place: string | undefined; x: number; y: number; r: number };
}

export type EventName = keyof EventPayloads;
export type SimEvent<Name extends EventName = EventName> = {
  [Kind in Name]: EventPayloads[Kind] & { type: Kind }
}[Name];
export type GameEvent<Name extends EventName = EventName> = SimEvent<Name>;

type PlayerConfig = typeof import('../config/index.ts').PLAYER;
export type PlayerKit = PlayerConfig['mech' | 'pilot'] & {
  jump: { air?: number; drag?: number; ahead?: number };
  dash: { shove?: PlayerConfig['mech']['dash']['shove'] };
  gun?: PlayerConfig['pilot']['gun'];
  rockets?: PlayerConfig['mech']['rockets'];
};
export type Falloff = import('../core/battle/falloff.ts').Falloff;
export interface Telegraph extends Point, Partial<Omit<Hazard, 'x' | 'y'>> {
  kind: Hazard['kind']; source: string; t: number; damage?: number;
}
export type AttackSource = Point & { by?: EnemyType; source?: string; ox?: number; oy?: number; owner?: Enemy; from?: Triple; low?: boolean; purse?: Purse | 0 };
export type AttackShape = AttackSource & {
  kind: string; x2?: number; y2?: number; w?: number; r?: number; top?: number;
};
export interface HitOptions {
  friendly?: boolean; friendlyFrac?: number; own?: boolean; crushed?: boolean; contact?: boolean;
  kx?: number; ky?: number; fromX?: number; fromY?: number;
}
export interface BlastSettings { own?: boolean; fall?: Falloff; blast?: number; spareFuel?: boolean; airburstZ?: number }
export interface BlastOptions extends BlastSettings {
  round?: Bullet;
  damage?: number; ap?: number; apBlast?: number; knock?: number; source?: string; lift?: number; size?: number;
  friendly?: boolean; friendlyFrac?: number; noSelf?: boolean; hitsStructures?: boolean; spares?: boolean;
  struck?: Enemy | null; owner?: Owner; from?: Wing | Sentry; wear?: number;
}
export interface Topple { dir: number; t: number; len: number }
export type BulletSpec = Pick<Bullet, 'x' | 'y' | 'vx' | 'vy' | 'damage' | 'life'> & Partial<Bullet> & { shoulder?: boolean };
export type SendOptions = Pick<TideSend, 'mix' | 'from' | 'to'> & { n?: number; over?: number; rate?: number; r?: number };
export type TideFormation = 'van' | 'herd' | 'assault' | 'host' | 'late';
export interface MusterOptions {
  n: number; over: number; mix: Mix; place: (index: number) => Pair; opts?: SpawnOptions;
  waits?: boolean; most?: number; batch?: number;
}
export interface Muster extends Required<MusterOptions> { sent: number; t: number }
export interface DomeSpec extends Point { r: number; h: number; hp: number; mends?: boolean }
export interface Hull { half: number; wide: number; top: number }
export interface Vehicle extends Point, Hull { c: number; s: number; speed: number }
export interface FlightRun { x0: number; y0: number; x1: number; y1: number; dur: number }
export type CarrierLaunch = Pick<Carrier, 'job' | 'x' | 'y' | 'face'> & Partial<Carrier>;
export type PersonOptions = Point & Partial<Pick<Person, 'face' | 'state' | 'pose' | 'coat' | 'tall' | 'to' | 'group'>>;
export type SiteSpec = Pick<Structure, 'kind' | 'name' | 'x' | 'y' | 'radius' | 'hp'> & Partial<Structure>;
export interface AllyGroup {
  count: number; mode: AllyMode; spread: number; at: string; type: AllyType; index?: number;
}
export type Trance = NonNullable<World['trance']>;
export interface WardCore extends Point {
  live?: (world: World) => boolean;
  r?: number; hh?: number; hw?: number; rot?: number; why?: string; lasts?: boolean; wary?: boolean;
}
export interface WardOptions { cores: WardCore[]; inside: Inside; limit?: Mix; event?: 'outerBroken' | 'stationBroken' }
export type BeamVictim = 'site' | 'sentry' | 'gate' | 'gun' | 'wall';
export type Mark = { t: Target; kind: TargetKind };
export interface Volley {
  next: number; kind: string; round: number; last: string; at: Target | null; purse: Purse | null | undefined;
}
export interface VolleyKind {
  count: number; gap: number; rounds: number; r: number; damage: number; stagger: number;
  ring?: number[]; scatter?: number; apart?: number; step?: number; turn?: number;
  burn?: { time: number; dps: number }; brood?: { type: string; count: number };
}
export interface Squadron {
  n?: number; apart?: number; back?: number; each: number; scatter: readonly number[]; length: number;
  speed: number; lead: number; stick?: number; seeks?: boolean;
}
export interface Shell extends Timed { high: number; boost: number }
export interface Flame extends Point {
  range: number; w: number; windup: number; time: number; rest: number; dps: number; wait: number;
  wall: Obstacle; shot?: Hazard;
}
export interface CompanyState { lag: number; busy: number; pressed: number; crew: number }
export interface Company {
  goal: (Point & { kind?: string }) | null; way: Route | null; going: boolean; hx: number; hy: number; n: number;
  back: { left: number; gave: number; lookT: number; calmT: number; stoodT: number; n: number; countT: number; lost: number };
}
export interface Danger {
  x0: number; y0: number; x1: number; y1: number; r: number; must: boolean; no: number | null;
}
