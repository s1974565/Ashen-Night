// The way down a field: a unit vector for each cell, worked out when it is first asked for.
import { DX, DY, STEP } from './ground.js';

const drop = new Float32Array(8);

/** draw(field, k) makes vx, vy of cell k current. */
export function createWays({ cell, cols, rows, blocked, offset, exits }, settle) {
  /** Blocked cells point to the best adjacent cell. */
  function wayOut(field, k) {
    const { dist } = field, c = k % cols, r = (k - c) / cols;
    let ax = 0, ay = 0, best = Infinity;
    for (let d = 0; d < 8; d++) {
      const nc = c + DX[d], nr = r + DY[d], m = nr * cols + nc;
      if (nc < 0 || nr < 0 || nc >= cols || nr >= rows || blocked[m]) continue;
      settle(field, m);
      const score = dist[m] + STEP[d] * cell;
      if (score < best) { best = score; ax = DX[d]; ay = DY[d]; }
    }
    return [ax, ay];
  }

  /**
   * Free cells follow the steepest downhill neighbour blended with its two angular neighbours (never opposite directions,
   * so saddles in front of obstacles still pick a side).
   */
  function wayDown(field, k) {
    const { dist } = field;
    let ax = 0, ay = 0, best = -1;
    settle(field, k); // whatever is nearer than k is final by then
    if (dist[k] === Infinity) return [0, 0];
    const open = exits(k);
    for (let d = 0; d < 8; d++) {
      const m = k + offset[d];
      drop[d] = (open >> d & 1) && dist[m] < dist[k] ? (dist[k] - dist[m]) / STEP[d] : 0;
      if (drop[d] > 0 && (best < 0 || drop[d] > drop[best])) best = d;
    }
    for (let j = -1; best >= 0 && j <= 1; j++) {
      const d = (best + j + 8) & 7;
      ax += (DX[d] / STEP[d]) * drop[d];
      ay += (DY[d] / STEP[d]) * drop[d];
    }
    return [ax, ay];
  }

  return function draw(field, k) {
    if (field.drawn[k] === field.stamp) return;
    field.drawn[k] = field.stamp;
    const [ax, ay] = blocked[k] || field.shut?.has(k) ? wayOut(field, k) : wayDown(field, k), l = Math.hypot(ax, ay);
    field.vx[k] = l > 1e-9 ? ax / l : 0;
    field.vy[k] = l > 1e-9 ? ay / l : 0;
  };
}
