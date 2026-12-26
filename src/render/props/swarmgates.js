// What makes a gate the swarm's (gates.js builds and runs it like any other): claws of dark iron in place of the armoured pylons, and along
// the wall on both sides iron spikes with an ember on top, so that the rock between the gates reads as theirs from afar.
import { PROPS } from '../../config/index.js';

const G = PROPS.gate, L = G.hostile.lamps, SIDES = [-1, 1];
const IRON = { tint: 0x8d7d72 }, DARK = { tint: 0x6e625c }, SMALL = { cast: false };

/** What stands to the end: a slab of slag and iron with a mouth of embers toward the opening. */
export function clawFoot(b) {
  b.add('metalDark', b.U.taper, -4, 10, 0, 82, 40, 88, DARK);
  b.box('rust', -6, 18, 0, 44, 20, 50, DARK);
  b.box('enemyGlow', 23, 8, 0, 2, 12, 26, SMALL);
  for (let i = -1; i <= 1; i++) b.box('metalDark', 25, 4, i * 9, 4, 20, 3, IRON);
  for (const s of SIDES) {
    b.beam('metalDark', -36, 0, s * 34, -14, 58, s * 13, 8, IRON);
    b.beam('rust', 14, 0, s * 40, 30, 46, s * 46, 9, { geo: b.U.cone });
  }
}

/** The claw: plated iron that bends over the opening, thorns down its back, the seam the light hangs from glowing. */
export function clawMast(b) {
  const H = G.pylon.height;
  b.box('metalDark', -4, 30, 0, 24, H - 42, 28, DARK);
  b.box('enemyGlow', 9, 36, 0, 2, H - 56, 5, SMALL);
  for (const s of SIDES) {
    for (let i = 0; i < 3; i++) b.box('metalDark', -4, 42 + i * 33, s * 15.5, 28 - i * 2, 30, 5, IRON);
    b.beam('metalDark', -10, H - 16, s * 9, 34, H + 22, s * 4, 9, { ...IRON, geo: b.U.cone });
  }
  for (let i = 0; i < 4; i++) b.beam('rust', -14, 46 + i * 28, 0, -44 + i * 3, 66 + i * 30, 0, 9 - i, { geo: b.U.cone });
  b.add('metalDark', b.U.taper, -4, H - 6, 0, 38, 20, 44, IRON);
  b.beam('metalDark', -6, H + 2, 0, -14, H + 44, 0, 10, { ...IRON, geo: b.U.cone });
  b.add('enemyGlow', b.U.ball6, 18, H - 4, 0, 11, 11, 11, SMALL);
  b.halo(18, H - 4, 0, L.halo, L.color);
}

/** A spike on a cliff `height` high, its frame at the cliff's foot. */
export function wallSpike(b, height) {
  const from = height * L.foot, top = height + L.over;
  b.beam('metalDark', 0, from, 0, 0, top, 0, 9, DARK);
  b.box('rust', 0, top - 4, 0, 18, 5, 18, DARK);
  for (const s of SIDES) b.beam('metalDark', s * 8, top - 6, 0, s * 13, top + 26, 0, 6, { ...IRON, geo: b.U.cone });
  b.add('enemyGlow', b.U.ball6, 0, top + 9, 0, L.size, L.size, L.size, SMALL);
  b.halo(0, top + 9, 0, L.halo, L.color);
}

/** The cliffs that carry a spike of this gate's: every so many along its wall, each with the nearest gate. */
export function spikesOf(map, gates, gate) {
  if (!gate.hostile) return [];
  const mates = gates.filter((g) => g.line === gate.line);
  const nearest = (o) => mates.reduce((a, g) => (Math.abs(g.x - o.x) < Math.abs(a.x - o.x) ? g : a));
  return (map.obstacles ?? []).filter((o) => o.kind === 'cliff' && Math.abs(o.y - gate.y) < L.off).sort((a, b) => a.x - b.x)
    .filter((o, i) => i % L.every === 0 && nearest(o) === gate);
}
