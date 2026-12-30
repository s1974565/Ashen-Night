import * as swatch from '../../theme/materials.ts';
import type { GateSite } from './gates.ts';
import type { GameMap, Obstacle } from '../../sim/terrain.ts';
import type { Builder } from './builder.ts';
// What makes a gate the swarm's (gates.ts builds and runs it like any other): claws of dark iron in place of the armoured pylons, and along
// the wall on both sides iron spikes with an ember on top, so that the rock between the gates reads as theirs from afar.
import { PROPS } from '../../config/index.ts';

const sceneGate = PROPS.gate, lamps = sceneGate.hostile.lamps, SIDES = [-1, 1];
const IRON = { tint: swatch.clay601 }, DARK = { tint: swatch.clay506 }, SMALL = { cast: false };

/** What stands to the end: a slab of slag and iron with a mouth of embers toward the opening. */
export function clawFoot(builder: Builder) {
  builder.add('metalDark', builder.U.taper, -4, 10, 0, 82, 40, 88, DARK);
  builder.box('rust', -6, 18, 0, 44, 20, 50, DARK);
  builder.box('enemyGlow', 23, 8, 0, 2, 12, 26, SMALL);
  for (let index = -1; index <= 1; index++) builder.box('metalDark', 25, 4, index * 9, 4, 20, 3, IRON);
  for (const side of SIDES) {
    builder.beam('metalDark', -36, 0, side * 34, -14, 58, side * 13, 8, IRON);
    builder.beam('rust', 14, 0, side * 40, 30, 46, side * 46, 9, { geo: builder.U.cone });
  }
}

/** The claw: plated iron that bends over the opening, thorns down its back, the seam the light hangs from glowing. */
export function clawMast(builder: Builder) {
  const height = sceneGate.pylon.height;
  builder.box('metalDark', -4, 30, 0, 24, height - 42, 28, DARK);
  builder.box('enemyGlow', 9, 36, 0, 2, height - 56, 5, SMALL);
  for (const side of SIDES) {
    for (let index = 0; index < 3; index++) builder.box('metalDark', -4, 42 + index * 33, side * 15.5, 28 - index * 2, 30, 5, IRON);
    builder.beam('metalDark', -10, height - 16, side * 9, 34, height + 22, side * 4, 9, { ...IRON, geo: builder.U.cone });
  }
  for (let index = 0; index < 4; index++) builder.beam('rust', -14, 46 + index * 28, 0, -44 + index * 3, 66 + index * 30, 0, 9 - index, { geo: builder.U.cone });
  builder.add('metalDark', builder.U.taper, -4, height - 6, 0, 38, 20, 44, IRON);
  builder.beam('metalDark', -6, height + 2, 0, -14, height + 44, 0, 10, { ...IRON, geo: builder.U.cone });
  builder.add('enemyGlow', builder.U.ball6, 18, height - 4, 0, 11, 11, 11, SMALL);
  builder.halo(18, height - 4, 0, lamps.halo, lamps.color);
}

/** A spike on a cliff `height` high, its frame at the cliff's foot. */
export function wallSpike(builder: Builder, height: number) {
  const from = height * lamps.foot, top = height + lamps.over;
  builder.beam('metalDark', 0, from, 0, 0, top, 0, 9, DARK);
  builder.box('rust', 0, top - 4, 0, 18, 5, 18, DARK);
  for (const side of SIDES) builder.beam('metalDark', side * 8, top - 6, 0, side * 13, top + 26, 0, 6, { ...IRON, geo: builder.U.cone });
  builder.add('enemyGlow', builder.U.ball6, 0, top + 9, 0, lamps.size, lamps.size, lamps.size, SMALL);
  builder.halo(0, top + 9, 0, lamps.halo, lamps.color);
}

/** The cliffs that carry a spike of this gate's: every so many along its wall, each with the nearest gate. */
export function spikesOf(map: GameMap, gates: GateSite[], gate: GateSite) {
  if (!gate.hostile) return [];
  const mates = gates.filter((geometry) => geometry.line === gate.line);
  const nearest = (obstacle: Obstacle) => mates.reduce((angle, geometry) => (Math.abs(geometry.x - obstacle.x) < Math.abs(angle.x - obstacle.x) ? geometry : angle));
  return (map.obstacles ?? []).filter((obstacle) => obstacle.kind === 'cliff' && Math.abs(obstacle.y - gate.y) < lamps.off).sort((obstacle, inputObstacle) => obstacle.x - inputObstacle.x)
    .filter((obstacle, index) => index % lamps.every === 0 && nearest(obstacle) === gate);
}
