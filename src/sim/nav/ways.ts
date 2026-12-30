import type { Flow, Ground } from './types.ts';
// The way down a field: a unit vector for each cell, worked out when it is first asked for.
import { DX, DY, STEP } from './ground.ts';

const drop = new Float32Array(8);

/** draw(field, k) makes vx, vy of cell k current. */
export function createWays({ cell, cols, rows, blocked, offset, exits }: Ground, settle: (field: Flow, index: number) => void) {
  /** Blocked cells point to the best adjacent cell. */
  function wayOut(field: Flow, slot: number) {
    const { dist } = field, column = slot % cols, row = (slot - column) / cols;
    let ax = 0, ay = 0, best = Infinity;
    for (let direction = 0; direction < 8; direction++) {
      const nc = column + DX[direction], nr = row + DY[direction], middle = nr * cols + nc;
      if (nc < 0 || nr < 0 || nc >= cols || nr >= rows || blocked[middle]) continue;
      settle(field, middle);
      const score = dist[middle] + STEP[direction] * cell;
      if (score < best) { best = score; ax = DX[direction]; ay = DY[direction]; }
    }
    return [ax, ay];
  }

  /**
   * Free cells follow the steepest downhill neighbour blended with its two angular neighbours (never opposite directions,
   * so saddles in front of obstacles still pick a side).
   */
  function wayDown(field: Flow, slot: number) {
    const { dist } = field;
    let ax = 0, ay = 0, best = -1;
    settle(field, slot); // whatever is nearer than k is final by then
    if (dist[slot] === Infinity) return [0, 0];
    const open = exits(slot);
    for (let direction = 0; direction < 8; direction++) {
      const middle = slot + offset[direction];
      drop[direction] = (open >> direction & 1) && dist[middle] < dist[slot] ? (dist[slot] - dist[middle]) / STEP[direction] : 0;
      if (drop[direction] > 0 && (best < 0 || drop[direction] > drop[best])) best = direction;
    }
    for (let offset = -1; best >= 0 && offset <= 1; offset++) {
      const distance = (best + offset + 8) & 7;
      ax += (DX[distance] / STEP[distance]) * drop[distance];
      ay += (DY[distance] / STEP[distance]) * drop[distance];
    }
    return [ax, ay];
  }

  return function draw(field: Flow, slot: number) {
    if (field.drawn[slot] === field.stamp) return;
    field.drawn[slot] = field.stamp;
    const [ax, ay] = blocked[slot] || field.shut?.has(slot) ? wayOut(field, slot) : wayDown(field, slot), distance = Math.hypot(ax, ay);
    field.vx[slot] = distance > 1e-9 ? ax / distance : 0;
    field.vy[slot] = distance > 1e-9 ? ay / distance : 0;
  };
}
