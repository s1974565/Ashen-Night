import type { Arena, Point } from '../../core/math.ts';
import type { Rng } from '../../core/rng.ts';
import type { BIOME_DEFS } from '../../config/world/worldgen.ts';
import type { DEFENCE, DEFENCE_RECIPE } from '../../config/missions/defence.ts';
import type { BREACH, BREACH_RECIPE } from '../../config/missions/breach.ts';
import type { RAMPART } from '../../config/missions/rampart.ts';
import type { CANYON } from '../../config/missions/canyon.ts';
import type { RINGS } from '../../config/missions/finale.ts';
import type { Variant } from '../../config/records.ts';
import type { Anchors, Bridge, Capital, Circle, Creep, Decor, Footprint, GameMap, Grid, Layout, Pair, Pass, Placed, Prop } from '../terrain.ts';
export interface SkirmishOptions { biome?: string; settlement?: string; size?: string; weather?: string; time?: string }
export interface MapMission { defendTarget?: string; capital?: Capital | null }
export type Coordinates = readonly number[];
export type Points = readonly Coordinates[];
export interface AnchorPlan {
  player: Coordinates; allies?: Points; bases?: readonly (readonly (number | string)[])[]; structures?: Record<string, Coordinates>;
  nests?: readonly (readonly (number | string)[])[]; road?: Points; rooms?: Anchors['rooms'];
  landing?: Coordinates; again?: Coordinates; bossSpawn?: Coordinates; pickup?: Coordinates;
}
export interface SiteSpec {
  type: string; at?: Coordinates; r?: number; axis?: number; rot?: number; main?: boolean; small?: boolean;
  surrounds?: number;
  infill?: readonly number[]; noMouth?: boolean; tower?: boolean; rich?: boolean; deserted?: boolean; refinery?: boolean;
}
export interface Sweep { ahead: number; r: number; turn: number }
export interface RoadSpec {
  kind: string; from?: Coordinates; via?: Points; to?: string | Coordinates; exit?: string; site?: number;
  convoy?: boolean; link?: boolean; sweep?: Sweep; steep?: number;
}
export interface Setpiece { kind: string; on?: number; at?: Coordinates; near?: string; rot?: number }
export type Pit = typeof BREACH_RECIPE.special.pit;
export type Valley = Variant<typeof CANYON | typeof DEFENCE_RECIPE.special.valley>;
export type Stronghold = (typeof DEFENCE & { roof?: never }) | (typeof BREACH & { core?: never });
export interface Special {
  stronghold?: Stronghold; valley?: typeof DEFENCE_RECIPE.special.valley; canyon?: typeof CANYON; pit?: Pit;
  plateau?: { at: Coordinates; bends: Points; round: number; felled: Coordinates }; rampart?: { damage: number };
  overrun?: { least: number }; rings?: typeof RINGS.rows; slag?: Points; positions?: boolean; signal?: boolean;
  powerplant?: boolean; station?: boolean; ward?: boolean; arrival?: boolean; roadblocks?: boolean; quarters?: boolean;
  convoyRiver?: boolean; pall?: boolean; landingField?: { at: Coordinates; r: number }; mesas?: number;
}
export interface MapRecipe {
  name?: string; place?: string; biome: string; time?: string; moon?: GameMap['moon']; apart?: boolean; poles?: boolean | 'outsideClearings';
  weather?: { kind?: string; intensity?: number; open?: boolean }; water?: { lakes?: number; rivers?: number };
  anchors: AnchorPlan; sites: readonly SiteSpec[]; roads?: readonly RoadSpec[]; clear?: readonly { at: Coordinates; r: number }[];
  bases?: readonly string[]; setpieces?: readonly Setpiece[]; valleys?: readonly (readonly (string | number)[])[];
  relief?: Partial<Relief>; special?: Special; debug?: boolean; country?: boolean; skirmish?: boolean; hidesNothing?: boolean;
}
type BiomeRow = typeof BIOME_DEFS[string];
export type Biome = Omit<BiomeRow, 'nature'> & { nature: Variant<BiomeRow['nature']> };
export type Relief = Variant<Biome['relief']>;
export type Shape = Point & Footprint & { rot?: number; group?: number; kind?: string };
export type ObjectSpec = Point & Partial<Omit<Placed, 'shape'>> & { shots?: boolean; turn?: boolean; group?: number };
export type PieceSpec = Partial<ObjectSpec>;
export type Scenery = Placed & { group: number; _tick?: number; level?: number; fixedPad?: boolean; baseSet?: boolean };
export interface Placement { forbid?: number; gap?: number; margin?: number; outside?: boolean; ignore?: ReadonlySet<Scenery> }
export interface Compound {
  group: number; parts: Scenery[]; decor: Decor[];
  add(kind: string, spec: ObjectSpec): Scenery;
  deco(kind: string, positionX: number, positionY: number, rot?: number, extra?: Partial<Decor>): void;
}
export interface Occupancy { cell: number; buckets: Map<number, Scenery[]>; tick: number }
export interface FieldPatch extends Point { rot: number; hw: number; hh: number; style: string }
export interface Pad extends Circle { level?: number; blend?: number }
export type Frame = (offsetX: number, offsetY: number) => Pair;
export interface CityBlock extends Point { cu: number; cv: number; bw: number; bh: number; riverside: boolean }
export interface TownBlock { i: number; j: number; side: number; cu: number; cv: number; bw: number; bh: number }
export interface Lot { cu: number; cv: number; hw: number; hh: number; side: number; use: string; tracks?: number[]; x?: number; y?: number }
export interface Settlement<Block = CityBlock | TownBlock> extends Circle {
  type: string; rot: number; axis: number | null; main: boolean | Street; def: SiteSpec; allowRiver: boolean; pads: Pad[]; name: string;
  ports: Pair[]; place?: string; through?: string; metro?: boolean; inner?: Circle; band: number; chord?: Pair[]; passBy?: Pair;
  at: Frame; frameRot: number; hw: number; hh: number; research: boolean; blocks: Block[];
  us: number[]; vs: number[]; yard: { hw: number; hh: number }; lots: Lot[]; track: Street; lane: Street;
  grid: { cols: number; rowsSide: number; bw: number; bh: number; total: number; vMax: number; u0: number; gapU: number };
  church?: Scenery | null;
}
export interface ExitPoint extends Pass { on?: boolean }
export interface Leg { kind: string; way: Pair[]; exits: ExitPoint[]; steep?: number; straight?: boolean; convoy?: boolean; link?: boolean; sweep?: Pair[]; spec?: RoadSpec }
export interface StreetOptions { half?: number; sidewalk?: number; site?: Settlement | null; lamps?: boolean; avenue?: boolean }
export interface Street extends StreetOptions { kind: string; half: number; pts: Pair[]; leg?: Leg; convoy?: boolean }
export interface Lake extends Circle { kind: string; poly: Pair[]; seed: number; level: number; frozen?: boolean }
export interface River { kind: string; half: number; pts: number[][]; level: number; depth?: number; frozen?: boolean; ford?: boolean; ends?: boolean[]; wild?: number }
export interface Door extends Point { line: number; half: number; rot: number; head: number[] }
export type Ring = Variant<typeof RAMPART.outer | typeof RAMPART.inner>;
export interface Context extends Arena {
  recipe: MapRecipe; rng: Rng; mission: MapMission; seed: number; grid: Layout; onward: number; anchors: Anchors;
  biomeId: string; biome: Biome; relief: Relief; height: Float32Array; surface: Uint8Array; top: Float32Array; mask: Uint8Array;
  lock: Uint8Array; wclass: Uint8Array; hgrid: Grid; wcone: Float32Array; weather?: GameMap['weather']; time?: string;
  keepouts: { ax: number; ay: number; bx: number; by: number; r: number }[];
  sites: Settlement[]; pads: Pad[]; legs: Leg[]; rivers: River[]; lakes: Lake[]; passes: (Pass & { half: number })[];
  exits: ExitPoint[]; roads: Street[]; bridges: (Bridge & { kind: string })[]; zones: GameMap['zones']; fields: FieldPatch[];
  why: (Record<string, number | (number | string)[][]> & { _fails?: (number | string)[][] }) | null;
  obstacles: Scenery[]; decor: Decor[]; rubble: Prop[]; caches: GameMap['caches']; emplacements: GameMap['emplacements'];
  strongpoint: GameMap['strongpoint']; fixed: Set<Scenery>; occ: Occupancy; groupSeq: number; forests: Scenery[];
  hills: (Circle & { h: number })[]; mounds: (Circle & { h: number })[]; heaps: (Circle & { h: number })[];
  craters: (Circle & { depth: number })[]; fort: Circle | null; plateau: GameMap['plateau']; crown?: GameMap['crown'];
  breaches?: GameMap['breaches']; signal?: GameMap['signal']; decks?: GameMap['decks']; growth?: Grid;
  valley?: { d: Float32Array; gates: Door[]; def: Valley; curtains: number[][][] };
  overrun?: { depth: number[][]; spots: number[][]; creep: Creep | null }; farmAngle?: number; lastHit?: Scenery;
  doors?: Pair[]; gates?: number[]; pieces?: Map<Ring, Map<number, Scenery>>;
}
