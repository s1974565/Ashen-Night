import type { Point } from '../../core/math.ts';
import type { MinHeap } from '../../core/heap.ts';
import type { Pair } from '../terrain.ts';
export interface Goal extends Point { radius?: number; half?: number }
export interface ClosedGate extends Point { radius: number; half: number }
export interface Cells { cols: number; rows: number; blocked: Uint8Array }
export interface Ground extends Cells {
  n: number; cell: number; cost: Float32Array; offset: number[]; exits: (index: number) => number;
}
export interface Flow {
  dist: Float64Array; frontier: MinHeap; goal: number; asked: number;
  shut: Set<number> | null; stamp: number; drawn: Uint32Array; vx: Float32Array; vy: Float32Array;
}
export type Direction = (positionX: number, positionY: number) => Pair;
export interface Route {
  dir: Direction;
  ready(positionX: number, positionY: number): boolean;
  leads(positionX: number, positionY: number): boolean;
}
