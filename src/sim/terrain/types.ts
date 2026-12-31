import type { Arena, Point } from '../../core/math.ts';
import type { CACHES, POSITIONS, WORKS } from '../../config/index.ts';
export type Pair = [number, number];
export type Box = { x0: number; y0: number; x1: number; y1: number };
export interface Layout { x0: number; y0: number; cell: number; cols: number; rows: number }
export interface Grid<Data extends ArrayLike<number> = Float32Array> extends Layout { data: Data }
export interface Zone extends Point { kind: string; r: number; place?: string }
export interface Cache extends Point { kind: keyof typeof CACHES.kinds; id: number; taken: boolean }
export interface Deck extends Point { half: number; rot: number; top: number; whole: boolean; far: number }
export interface Crown extends Point { outer: boolean[]; inner: boolean[]; free: { outer: boolean; inner: boolean } }
export interface Slab extends Point { hw: number; hh: number; rot: number; top: number; east: number; south: number; paved: boolean }
export interface Breach extends Point { k: number; a: number; box: Box; slabs: Slab[] }
export type Footprint = { shape: 'circle'; r: number; hw?: never; hh?: never } | { shape: 'box'; hw: number; hh: number; r?: never };
export interface Prop extends Point {
  kind: string; style?: string; rot: number; height: number; swept?: boolean;
  hw?: number; hh?: number; r?: number;
}
export interface Decor extends Point {
  kind: string; rot: number; scale: number; style?: string; len?: number; keep?: boolean;
  height?: number; side?: number; end?: Pair; damage?: number;
}
export interface Blast { radius: number; damage: number; delay: number; stands?: boolean }
export type Placed = Prop & Footprint & {
  id: number; blocksShots: boolean; base: number; floors?: number; camp?: string | number; block?: number;
  piled?: boolean; damage?: number; brim?: number; crest?: number; posts?: number[]; vital?: boolean;
  fuel?: string; side?: number;
};
export type Obstacle = Placed & {
  hp: number; maxHp: number; explosive: boolean; gnawed: boolean; seals: boolean;
  scars?: number[]; off?: number[]; dead?: boolean; foot?: number; by?: string; blast?: Blast; topple?: { dir: number; len: number };
};
export interface ObstacleIndex extends Layout {
  geo: Float64Array; pad: number; start: Int32Array; count: Int32Array; items: Int32Array;
  objs: Obstacle[]; slotOf: Map<number, number>; alive: Uint8Array; stamp: Uint32Array;
  scratch: Int32Array; tick: number; log: number[];
}

export interface Aim extends Point { aim: number }
export interface WallPiece extends Aim { k: number; gate?: boolean }
export interface Mount extends WallPiece { ring: number; post: string; up?: number; level?: number; wrecked?: boolean }
export interface Gun extends Aim { up?: number; stand?: boolean; gatling?: boolean }
export interface Position extends Point {
  door?: Point & { face: number };
  kind: string; r: number; box: Point; guns: (Gun & { kind: keyof typeof POSITIONS.guns; up: number })[]; parking: (Point & { face: number })[];
}
export interface Job extends Aim { kind: string; takes: number; done: number; camps: string[] }
export interface Circle extends Point { r: number }
export interface WorksPlan {
  ring: Circle; crews: { work: number; jobs: Job[] }[]; core: (Circle & { kind: typeof WORKS.core[number][0] })[];
  exits: Pair[]; heads: Pair[]; posts: Aim[];
}
export interface Pass extends Point { dx: number; dy: number; road?: boolean }
export interface Anchors {
  core?: Pair; lines?: { gates: Pair[]; heads: Pair[] }[];
  player: Pair; allies: Pair[]; bases: [number, number, string][]; landing?: Pair; again?: Pair; bossSpawn?: Pair; pickup?: Pair;
  structures?: Record<string, Pair>; structure?: Pair; rooms?: readonly (readonly [readonly number[], number])[];
  nests?: [number, number, string?][]; road?: { pts: Pair[]; blocks: (Pass & { block: number })[] };
  rings?: Aim[][]; works?: WorksPlan; evacuation?: { way: Pair[]; stops: number[]; doors: Pair[] };
  rampart?: WallPiece[]; bulwark?: WallPiece[]; lair?: Point & { facing: number }; gate?: Aim & { way: number };
  guns?: Mount[]; turrets?: Mount[]; refit?: boolean; afield?: Pair[]; rails?: Point[]; station?: Pair; line?: Pair[];
  camps?: Pair[]; keepout?: (Point & { hw: number; hh: number; top: number; under?: boolean })[]; positions?: Position[];
}
export interface Plateau extends Point { bends: readonly (readonly number[])[]; round: number; felled: readonly number[] }
export interface Capital { km: number; az: number; half: number; turn: number }
export interface Creep extends Circle { turn: number; lobes: readonly (readonly number[])[] }
export interface Weather { kind: string; intensity: number; wind: Pair; open: boolean }
export interface Bridge extends Point { rot: number; len: number; half: number; top: number }
export type Water = { level: number; frozen?: boolean } & (
  { kind: 'lake'; poly: Pair[] } | { kind: 'river'; half: number; pts: number[][]; wild?: number; sluice?: boolean }
);
export interface GameMap {
  seed: number; biome: string; place?: string; name: string; arena: Arena; weather: Weather; time: string;
  moon: { dir: readonly number[]; gain: number } | null; capital: Capital | null;
  height: Grid; surface: Grid<Uint8Array>; growth?: Grid; top: Grid | null; water: Water[];
  outflow: readonly (readonly number[])[] | null; reservoir: { line: readonly (readonly number[])[]; level: number } | null;
  roads: { kind: string; half: number; pts: Pair[] }[]; bridges: Bridge[]; passes: Pass[]; zones: Zone[];
  obstacles: Obstacle[]; decor: Decor[]; rubble: Prop[]; caches: Cache[]; plateau: Plateau | null;
  crown: Crown | null; breaches: Breach[] | null; pall: boolean | null; creep: Creep | null;
  signal: (Circle & { house: Point; echo: Point & { up: number } }) | null; steep: boolean; decks: Deck[] | null;
  emplacements: (Aim & { place?: string })[]; strongpoint: Gun[]; anchors: Anchors; rev: number;
  index: ObstacleIndex; stowed?: Obstacle[]; regraded?: Box[];
}
export type GeneratedMap = Omit<GameMap, 'index' | 'obstacles'> & { obstacles: Placed[] };
