import type { Tuning } from '../records.ts';
// The positions the player's side left behind in the canyon twelve years ago (world.positions): an outpost with its guns, and two quarries where light machines and a few guns were left standing.
// Whoever holds the switch of one (a side objective, SIDES) wakes it, and it holds that place until all of it is gone. Laid out by sim/worldgen/positions.ts, run by sim/director/positions.ts.
import { T, worded } from '../../text/index.ts';
import { CANYON } from './canyon.ts';

/** `ROUNDS` s of steady fire is what a full gun holds. */
const ROUNDS = 150, gun = <Gun extends { rate: number }>(def: Gun) => ({ ...def, ammo: def.rate * ROUNDS, refills: true });
const [, , POST, , WEST, , , , EAST] = CANYON.rooms.map(([at]) => at);

export const POSITIONS = worded({
  /** Light guns like those of the settlements, and heavier turrets; `refills`: without rounds one goes dark but stays, and a supply station fills it again. */
  guns: {
    light: gun({ gun: 'light', rate: 14, damage: 12, pierce: 1, ap: 2, range: 620, hp: 1000, radius: 38 }),
    turret: gun({ gun: 'gun', rate: 30, damage: 13, pierce: 0, ap: 3, range: 680, hp: 1000, radius: 26 }),
  },
  hull: [0.8, 1], rounds: [0.5, 0.7], // what is left of their hulls and rounds after all these years, each its own share
  screen: {
    at: 58, over: 2.9, lane: 50,
    pieces: [['wall', 4, 'barricade', { hh: [6, 8], h: [20, 26] }], ['sandbag', 1], ['wall', 1, 'junk', { hh: [7, 9], h: [16, 26] }]]
  }, // piled up before each gun, under its barrels: as EMPLACEMENTS.barricade; so far to either side of a way in there is none (lane)
  low: 0.25, again: 0.1, // share of its rounds from which a gun's lamp is amber, and from which an empty one wakes again
  /** at: its middle; r: how far its ground goes. guns: which, from north clockwise, `up` on stands, between `ring` from the middle. crew: who stands there. */
  places: {
    outpost: { at: POST, r: 330, guns: ['light', 'turret', 'light', 'turret', 'light', 'turret', 'light', 'turret', 'light', 'turret'], ring: [185, 100], up: 44, crew: [] },
    quarryWest: { at: WEST, r: 300, guns: ['light', 'turret', 'light'], ring: [205, 110], up: 30, crew: ['launcher', 'launcher', ...Array(8).fill('trooper')] },
    quarryEast: { at: EAST, r: 300, guns: ['light', 'turret', 'light'], ring: [205, 110], up: 30, crew: ['launcher', 'launcher', ...Array(8).fill('trooper')] },
  },
  box: { hw: 11, hh: 6, height: 19, clear: [60, 26] }, // the switch, with that much free ground around it if there is any
  /** The machines: `room` each needs, `clear` of what stands there (a mech gets through) or so `close` to it, `apart` from the next, and how far from the switch. */
  parked: { room: 10, clear: 60, close: [1, 7], apart: 84, step: 12, from: 95, most: 260 },
  /**
   * What was thrown up across the ways in: `off` inside the rim of the room, as far as `half` to both sides, with a `gap` that the flow field gets through, up to `shift` off the middle; and an `inner` row behind it,
   * `at` this share of the way out and so far to the side the gap isn't. gone: share of it that is no longer there; damage: how broken the rest is. least: so many things in all, or more rows stand `any` share of the way out.
   */
  barricade: {
    off: 30, gap: 124, half: 190, shift: 45, inner: { at: 0.68, half: 62, aside: [20, 70] }, least: 7, any: [0.6, 0.85], gone: 0.18, damage: [0.35, 0.8],
    pieces: [['sandbag', 3], ['wall', 3, 'barrier'], ['container', 0.7], ['truck', 0.8]],
  },
  wake: { first: 0.5, each: 0.45 }, // s after the switch until the first of them wakes, and from one to the next
  /** Of the machines that turn up within `reach` of an awake position so large a `share` goes for it, but for whom the player comes nearer than `near`, or shoots at. */
  lure: { share: 0.34, reach: 1500, near: 260 },
} satisfies Tuning, () => ({ guns: { light: T.townGun, turret: T.townGun }, places: T.positions }));
