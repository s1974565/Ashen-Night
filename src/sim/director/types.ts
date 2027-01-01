import type { Variant } from '../../config/records.ts';
import type { Point } from '../../core/math.ts';
import type { Ally, Carrier, CompanyGoal, Enemy, Hull, Muster, Person, Player, Rider, Sentry, Shield, World } from '../types.ts';
import type { Aim, Capital, Circle, Creep, GameMap, Job, Obstacle, Pair, Position, WallPiece } from '../terrain.ts';
import type { Route } from '../nav.ts';
import type { ASSAULT, BASES, BREACH, FINALE, Formation as SpawnFormation, HIVES, HORDE, MissionConfig, NESTS, SIDES } from '../../config/index.ts';
import type { addGroup } from '../squad/state.ts';
import type { createVolleys } from '../enemies.ts';
import type { sendTide } from '../tide.ts';
import type { seekPlace } from './carrierplaces.ts';
import type { createRelief } from './relief.ts';
import type { newPacks } from './packs.ts';
import type { createLullaby } from './lullaby.ts';
import type { missionResult } from './result.ts';
type Row = MissionConfig;
export type Mix = Readonly<Record<string, number>>;
export type ScriptEvent = { t: number; done?: boolean } & (
  | { assault: number; formation: SpawnFormation }
  | { spawn: string; count: number | Record<string, number>; at?: string }
);
export type Mission = Omit<Row, 'events' | 'sides' | 'arena' | 'horde'> & {
  horde?: { budget: number; lead?: number; formation: SpawnFormation };
  capital: Capital | null; arena: Pair; events: ScriptEvent[]; sides: { t: number; kind: string; done?: boolean }[];
};
export type MissionResult = ReturnType<typeof missionResult>;
export type Care = { warnAt: readonly number[] };
interface Target extends Point {
  kind: string; name: string; radius: number; hp: number; maxHp: number; calm: number; warned: number;
  care?: Care; dead?: boolean; sealed?: boolean; flash?: number;
}
export interface Structure extends Target {
  half: number; rot: number; line: number; flash: number; sealed: boolean; door?: boolean; open?: boolean;
  shut?: number; leak?: number; was?: number
}
export interface Train extends Target {
  kind: 'train'; line: number; nose: number; off: number; half: number; rot: number; speed: number;
  n: number; aboard: number; called: number; early: number; stood: number; state: string;
}
export interface PlatformSpot extends Point { door: Pair; side: number; boards: number }
export interface Exodus {
  gone: number; tonight: number; total: number; hall: number; spots: PlatformSpot[][]; flow: number; late: number;
  news: number; out?: number; enter?: number; nextLook: number; rushed?: boolean; after?: { out: number; next: number; quiet: number };
}
export interface Drive extends Point { heading: number; s: number; lat: number; v: number }
export interface Escape { side: number | null; back: boolean; nose?: number | null; kind?: number; turn?: number }
export interface Truck extends Drive, Target {
  hull: Hull;
  kind: 'truck'; half?: never; rot?: never; n: number; side: number; state: string; gun: Sentry | null; yaw: number; push?: number; flash: number;
  flee: { phase: string; plan: Escape | { turn: number; back: boolean; side?: never; nose?: never; kind?: never } | null; think: number; stuck: number } | null;
}
export interface Road { pts: Pair[]; cum: number[]; end: number }
export interface Block { name: string; index: number; heaps: (Enemy & { s: number })[]; wrecks: (Obstacle[] | null)[]; at: number; state: string }
export interface Push { every: number; budget: number; formation: SpawnFormation; special?: { wave: number; formation: SpawnFormation } }
export interface Wave {
  rate: number; size: readonly number[]; formation: SpawnFormation;
  assault?: Push | null;
  big?: { every: number, groups: readonly (readonly (number | string)[])[] } | null
}
export interface Pressure { assaultT: number; assaultN?: number; bigT: number; bigs: number }
export interface Convoy extends Pressure {
  exit?: { way: Route; through: Ally[]; closingAt?: number };
  road: Road; total: number; escorted: Truck[]; blocks: Block[]; index: number; phase: string; t: number; lull: number;
  mid: (Point & { hx: number; hy: number }) | null; length: number; over: boolean; fled: number;
  flanks: Pair[];
  waits: boolean; leg: number; camps: Base[][]; told: Set<string | number>; turnT: number; side: number; lead: number;
}
export interface Site extends Point {
  name: string; size: string; id: number; state: string; lit: number;
  shield: Shield | null;
}
export interface Base extends Site {
  r: number; core: Enemy; furnaces: Enemy[]; def: typeof BASES.sizes[string];
  alarm: boolean; canRaid: boolean;
}
export interface Gate extends Site {
  kind: 'gate'; half: number; rot: number; radius: number; line: number; dead: boolean; sealed: boolean; flash: number;
  hostile: boolean; def: { shield: typeof BREACH.shield & { hp: number }; takes?: number }; furnaces: Enemy[]; hp: number; maxHp: number;
}
export interface Mother extends Site { nest: Enemy; glands: Enemy[]; def: typeof NESTS[string] & { shield: typeof NESTS.mothernest.shield } }
export interface Hive {
  nest: Enemy; parts: Enemy[]; owner: Base | Mother | null; out: typeof HIVES.out[keyof typeof HIVES.out];
  next: number | Muster; // seconds until launch, or the periodic wave still coming out
  met: number; rest: number; warn: number; shield: Shield | null; post: { alarm: boolean } | null;
}
export interface Giant {
  state: string; t: number; chance: number; again?: { chance: number; rest: number } | null;
  enemy: Enemy | null; asleep: Enemy | null; told: number; looks: number; named: boolean; both: boolean; stirred?: boolean;
  volleys: ReturnType<typeof createVolleys> | null; bed?: Pair | null;
  flank?: { left: Enemy; right: Point & { dx: number; dy: number }; due: number };
}
export interface Piece extends WallPiece { wall: Obstacle; housing?: Obstacle[]; harm: Record<string, number>; guns: Sentry[]; down: boolean }
export interface Rampart {
  pieces: Piece[]; inner: Sentry[]; flood: NonNullable<Mission['flood']>[number][]; broken: number; said: Set<string>; brokeT: number;
}
export interface Cutter { e: Enemy; piece: Piece; seen: boolean; marked: boolean; called: boolean; shots: number; fires: boolean; down: boolean }
export interface Line<T = { e: Enemy; down: boolean }> { list: T[]; next: number[] }
export interface Cutters extends Line<Cutter> { glowAt: number | null }
export interface Camp extends Point { line: number; rally: Pair; lost: boolean; swarm: number; calm: number }
export interface Wall { name: string; y: number; gates: Gate[]; bases: Base[] }
export interface Giants { colossusT: number; colossi: number }
export interface Breakthrough extends Pressure, Giants {
  aims?: CompanyGoal[]; lines: Wall[]; index: number; lull: number; base: Base; finalBases: Base[]; dropT: number; opening: number; tankT: number; tankGrants: number;
  spare: ReturnType<typeof createRelief>; due: Gate[]; camps: Camp[]; lookT: number;
  late: boolean; last: Giants | null; fieldT: number; doneT: number;
}
export interface Stand { name: string; sites: Structure[]; heads: Pair[]; crew: readonly (readonly [string, number, number])[]; sentries: Sentry[]; rally: Pair; way?: Route }
export interface Defence { stands: Stand[]; index: number; phase: string; t: number; total: number; shutting: number | null; waits: boolean; late: number; out: boolean }
export interface Crew { jobs: Job[]; at: number; done: number; hands: Person[]; total: number; depot: Point }
export interface Dozer extends Aim { v: number; job: Job; crew: Crew; driver: Person; t: number; blade: number; lane?: number; back?: boolean }
export interface Works {
  pieces: { o: Obstacle; warned: number; gone?: boolean }[]; holes: number; crews: Crew[]; share: number; jobs: number; of: number;
  weight: number; dozers: Dozer[]; cranes: (Person & { cab: Obstacle })[]; stopped: boolean; done: boolean; lost: number; told: boolean; nextHit: number;
}
export interface Bus extends Aim { stop: number; s: number; speed: number; leaves: number; state: string }
export interface Evacuation {
  way: Pair[]; cum: number[]; long: number; stops: number[]; doors: Pair[]; buses: Bus[];
  alarmAt: number | null; boardingTime: number;
}
export interface Drill extends Point { band: Enemy[]; spared: boolean; alarm: boolean; awake: boolean; thrown: boolean; seen: boolean }
export type RestingGun = Position['guns'][number] & { awake: boolean; gun: Sentry | null };
export interface RestingMachine extends Point {
  type: string; face: number; id: number; awake: boolean; asleep: boolean; radius: number; vx: number; vy: number;
  facing: number; aim: number; pitch: number; pose: string; state: string; fireT: number; flash: number; hp: number; maxHp: number;
}
export interface PositionState extends Circle {
  door?: Position['door'];
  joinAt?: number;
  kind: string; name: string; box: Point; guns: RestingGun[]; crew: RestingMachine[]; state: string; t: number;
  left: (RestingGun | RestingMachine | (Point & { type: string }))[]; members: { t: Sentry | Ally; kind: string }[]; holds: boolean; way: Route | null; group?: ReturnType<typeof addGroup>;
}
export interface Side extends Circle {
  crew?: RestingMachine[];
  id: number; name: string; kind: string; state: string; progress: number; t: number; total: number;
  holding: boolean; linger: number; reward: Variant<typeof SIDES[string]["reward"]>;
}
export interface Lay { sites: (world: World, assault: Assault) => Pair[]; place: (world: World) => Pair; most: number }
export interface Assault extends Point {
  form: Variant<typeof ASSAULT | typeof HORDE>; a: number; n: number; mix: Mix; phase: string; t: number; total: number;
  crowd: Muster | null; lay: Lay | null; sites: Pair[] | null;
}
export interface Endless {
  wave: number; phase: string; t: number; rate: number; ph: { rate: number }; introduced: Set<string>; pushT: number;
  surged: boolean; assaults: number[]; warned: boolean; bigN: number; next: Record<string, number>;
}
export interface Lift extends Circle {
  z: number; state: string; t: number; waits: boolean; waited: number; board: number; holding: boolean; carrier: Carrier;
  from: (Point & { z: number }) | null; mode: string | null; fade: number;
}
export interface Load {
  job: string; crew: Ally[]; waited: number; carrier: Carrier | null; state?: string; t?: number; last?: number;
  flattened?: boolean; ground?: number; way?: Route; lanes?: { taken: number; last: Rider | null }[];
}
export interface Ferry {
  queue: Load[]; out: Load[]; next: number; lifts: number; look: number; called: boolean;
  sought: { load: Load; seeks: ReturnType<typeof seekPlace> | null; crowded: boolean } | null;
}
export interface Spot extends Point { t: number; row: number; sees: string[]; sector: number; kept: boolean; by: Ally | null }
export interface Formation { spots: Spot[]; goals: Record<number, Spot>; ways: Record<number, Route> }
export interface Stands { tick: number; plan: Formation | null; n: Record<string, number>; tanks: number; group: ReturnType<typeof addGroup> }
export type Stage = Variant<typeof FINALE.stages[number]>;
export interface Finale {
  index: number; flow: ReturnType<typeof sendTide> | null; lost: number | null; step: number; held: number; filled: boolean;
  rings: { posts: Aim[]; great: Sentry[]; guns: Sentry[] }[]; stage: Stage; t: number; over: boolean; waiting: boolean; since: number;
  sent: number[]; due: number[]; events: (Variant<NonNullable<Stage['events']>[number]> & { done?: boolean })[];
}

export interface DirectorState {
  structures: Structure[]; trucks: Truck[]; platforms: (Point & { yaw: number; at: number; held: number })[]; convoy: Convoy | null; trains: Train[]; exodus: Exodus | null;
  boss: Enemy | null; bossNext: Record<string, number>; endless: Endless | null; heads: Pair[] | null; rally: Pair | null; held: number;
  front: number | null; packs: ReturnType<typeof newPacks> | null; assault: Assault | null;
  horde: { wave: number; of: number; each: number; sent: number; n: number } | null;
  musters: Muster[]; burrows: (Point & { t: number; mix: Mix; count: number })[];
  bases: Base[]; garrisons: { core: Point & { dead?: boolean }; members: Enemy[] }[]; hives: Hive[]; giant: Giant | null;
  relief: ReturnType<typeof createRelief> | null; defence: Defence | null; breach: Breakthrough | null;
  works: Works | null; rampart: Rampart | null; cutters: Cutters | null; colossi: Line<{ e: Enemy; side: number; down: boolean }> | null;
  prelude: { stage: string; until: number; next: number; told: boolean; drill: Drill | null } | null;
  evacuation: Evacuation | null; creep: Creep | null; mother: Mother | null; prowler: { e: Enemy; sent: number; next: number | null } | null;
  told: Set<string> | null; prizes: Enemy[] | null; landed: boolean; headsAt: number; positions: PositionState[] | null;
  signal: (NonNullable<GameMap['signal']> & { state: 'calls' | 'clearing' | 'open' | 'found' | 'aboard'; left: number; quiet: number;
    next: number; at: number; voice: number; heard: number; near: boolean; progress: number; holding: boolean; foundAt: number | null }) | null;
  returning: { crew: string[]; tanks: number; at: number; n: number; told: { n: number; reserve: number; short: boolean } } | null;
  finale: Finale | null; stands: Stands | null; lullaby: (ReturnType<typeof createLullaby> & { guns?: number }) | null; barriers: Gate[]; frontier: number | null;
  roof: { up: boolean[]; south: number } | null; falls: (Point & { panel: number; far: number; t: number; met: Set<Player | Ally | Enemy> })[];
  sides: Side[]; metAt: number | null; dawn: { t: number; left: number; quiet: number } | null;
  after: { at: number; still: number; calm: boolean } | null; lift: Lift | null; ferry: Ferry | null; fetched: Record<string, number>;
  extract: (Circle & { t: number; total: number; state: string; board: number; holding: boolean; linger: number }) | null;
  canExtract: boolean; extractRetry: number; picks: { options: { id: string; name: string; desc: string; level?: number }[]; t: number } | null;
}
