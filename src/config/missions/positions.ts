import type { Tuning } from '../records.ts';
// Each switch powers the entire post, including its guns on the surrounding slopes.
import { T, worded } from '../../text/index.ts';
import { CANYON } from './canyon.ts';
import { GATLING_TURRET, ROCKET_TURRET } from '../turrets.ts';
import { EMPLACEMENTS } from './emplacements.ts';

const magazineSeconds = 90;
const withMagazine = <Gun extends { rate: number }>(gun: Gun) => ({
  ...gun, ammo: Math.round(gun.rate * magazineSeconds), refills: true,
});
const guns = {
  light: withMagazine(EMPLACEMENTS.gun),
  gun: withMagazine(GATLING_TURRET),
  rocket: withMagazine(ROCKET_TURRET),
};
type PostGun = keyof typeof guns;
const battery: PostGun[] = ['gun', 'light', 'light', 'gun'];
const reinforced: PostGun[] = [...battery, 'rocket'];
const checkpoint = CANYON.rooms[2];
// Abandoned under heavy ash. A damaged repair bay has no work lights or sparks.
const guardhouse = { style: 'guardhouse', hw: 24, hh: 30, height: 46, damage: 0.5 };
const workshop = { style: 'repair', hw: 42, hh: 46, height: 88, damage: 0.6 };
const quarry = {
  ridge: true, guns: reinforced, ring: [210, 105], up: 30,
  lots: [guardhouse, workshop], crew: { walker: 2, launcher: 4, trooper: 8 },
};
const hillPost = {
  ridge: false, guns: battery, ring: [175, 105], up: 30,
  lots: [guardhouse], crew: { walker: 2, launcher: 2, trooper: 6 },
};
const northPost = {
  ...hillPost, guns: ['rocket', ...battery] satisfies PostGun[], up: 44, overlook: CANYON.rooms[3][0],
};
const roadPost = {
  road: true, r: 390, ridge: false,
  guns: ['gun', 'rocket', 'gun', 'gun', 'rocket', 'gun'] satisfies PostGun[],
  ring: [255, 110], up: 44, lots: [guardhouse], crew: { walker: 4, launcher: 4, trooper: 8 },
};
const site = ([at, r]: typeof checkpoint) => ({ at, r });

export const POSITIONS = worded({
  guns,
  ridge: { guns: ['gun', 'gun'] satisfies PostGun[], up: 36, minRise: 24, maxRise: 135, reach: 650 },
  screen: {
    at: 58, over: 2.9, lane: 50,
    pieces: [['wall', 4, 'barricade', { hh: [6, 8], h: [20, 26] }], ['sandbag', 1], ['wall', 1, 'junk', { hh: [7, 9], h: [16, 26] }]]
  }, // piled up before each gun, under its barrels: as EMPLACEMENTS.barricade; so far to either side of a way in there is none (lane)
  /** at: its middle; r: how far its ground goes. guns: which, from north clockwise, `up` on stands, between `ring` from the middle. crew: who stands there. */
  places: {
    outpost: {
      ...site(checkpoint), guns: ['gun', 'gun', 'light', 'light', 'gun', 'gun', 'rocket'] satisfies PostGun[],
      ring: [255, 110], up: 44, ridge: true, lots: [guardhouse, workshop], crew: { walker: 4, launcher: 4, trooper: 12 },
    },
    quarryWest: { ...site(CANYON.rooms[4]), ...quarry },
    quarryEast: { ...site(CANYON.rooms[8]), ...quarry },
    rearPost: {
      ...site(CANYON.rooms[16]), ...hillPost, switchAt: [2500, 5570], guns: reinforced,
      crew: { walker: 2, launcher: 2, trooper: 8 },
    },
    ridgeWest: { ...site(CANYON.rooms[17]), ...hillPost },
    ridgeEast: { ...site(CANYON.rooms[18]), ...hillPost },
    northWest: { ...site(CANYON.rooms[19]), ...northPost },
    northCrest: { ...site(CANYON.rooms[20]), ...northPost },
    northEast: { ...site(CANYON.rooms[21]), ...northPost },
    westSpur: { ...site(CANYON.rooms[22]), ...hillPost },
    eastSpur: { ...site(CANYON.rooms[23]), ...hillPost },
    bridgePost: { ...roadPost, at: [4650, 2650] },
    roadPost: { ...roadPost, at: [7660, 720] },
  },
  road: { lane: 245, nest: 270, cache: 90 },
  motorpool: { building: { ...workshop, style: 'motorpool' }, apron: 75, half: 22, door: 22 },
  box: { hw: 11, hh: 6, height: 19, clear: [90, 50, 26] },
  buildings: { from: 112, clear: [26, 10], uneven: 9 },
  parked: { room: 16, shoulder: 10, apart: 48, step: 12, from: 104, most: 340 },
  /**
   * What was thrown up across the ways in: `off` inside the rim of the room, as far as `half` to both sides, with a `gap` that the flow field gets through, up to `shift` off the middle; and an `inner` row behind it,
   * `at` this share of the way out and so far to the side the gap isn't. gone: share of it that is no longer there; damage: how broken the rest is. least: so many things in all, or more rows stand `any` share of the way out.
   */
  barricade: {
    off: 30, gap: 128, half: 235, shift: 26, inner: { at: 0.68, half: 62, aside: [65, 115] }, least: 12, any: [0.6, 0.85], gone: 0.05, damage: [0.15, 0.4],
    pieces: [['sandbag', 3, 'roadblock'], ['wall', 3, 'roadblock'], ['container', 0.7], ['truck', 0.8]],
  },
  wake: { first: 0.5, each: 0.25 },
  /** Of the machines that turn up within `reach` of an awake position so large a `share` goes for it, but for whom the player comes nearer than `near`, or shoots at. */
  lure: { share: 0.34, reach: 1500, near: 260 },
} satisfies Tuning, () => ({ guns: { light: T.townGun, gun: T.calledTurrets.gun, rocket: T.calledTurrets.rocket }, places: T.positions }));
