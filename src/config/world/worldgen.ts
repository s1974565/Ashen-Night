import type { Catalog, Tuning } from '../records.ts';
// Procedural world generation: biomes, relief, water, roads, nature, settlement templates, set pieces, names,
// night recipes and skirmish options. Every tuning number used by src/sim/worldgen/** lives here.
// Units are sim units (~10 cm). Fractions (`at`, anchors) are of the arena size. Ranges [a, b] are picked uniformly.
import { T, worded } from '../../text/index.ts';
import { CANYON, canyonAt } from '../missions/canyon.ts';
import { CONVOY } from '../missions/convoy.ts';
import { RINGS } from '../missions/finale.ts';

/** Grid and global rules. */
export const WORLDGEN = {
  margin: 1400, // height/surface grids reach this far outside the arena
  onward: 1500, // and that much farther south where the capital lies there, so that roads and tracks to it do not end in sight, or a lake behind a dam
  cell: 20, // grid cell size
  refSide: 2800, // counts given per map (craters, rocks, wrecks, lakes, zones) are meant for an arena this big and grow with it
  maxSlope: 0.3, // slope clamp target inside the arena (chamfer metric; true gradient stays under ~0.33)
  edge: 50, // obstacle footprints stay this far inside the arena unless outside: true
  maskReach: 0.72, // footprint mask tests reach this share of a cell past the edge (thin pieces always touch a cell centre)
  cornerInset: 28, // block-edge buildings stay this far from the cross streets at block corners
  courtyard: [3, 6], // pieces tried in a block's inner yard
  lotGap: [64, 96], // side gap between neighbouring lots on one block edge when they do not share a wall
  passage: 112, // openings meant for walking through (gates, yard mouths, alleys into courtyards): wide enough for the nav grid
  occCell: 160, // occupancy bucket size for placement tests
  decorClear: 3, // decor deeper than this inside an obstacle footprint is dropped unless it is meant to sit there
  floorHeight: 34, // obstacle.floors = round(height / floorHeight) for buildings
  outsideGap: 0, // gap rule outside the arena + outsideFree (nobody walks there)
  outsideFree: 260, // beyond this distance outside the arena the gap rule relaxes
  cacheReach: 180, // a cache that lands in a blocked nav cell moves to the nearest reachable cell within this distance
} satisfies Tuning;

/** Kinds whose footprint gets a flattened pad (obstacle.base is the pad height). */
export const PAD_KINDS = ['house', 'barn', 'church', 'shop', 'apartment', 'highrise', 'building', 'greenhouse', 'gasstation',
  'warehouse', 'factory', 'silo', 'watertower', 'tank', 'tower', 'bunker', 'watchtower', 'rig', 'kiosk', 'crane', 'ruin', 'chimney'];
export const PAD = { border: 8, skirt: 36, skirtSlope: 0.24 }; // pad grows by border; blends back over max(skirt, |dh|/skirtSlope)
/** Kinds that get obstacle.floors. */
export const FLOOR_KINDS = ['house', 'shop', 'apartment', 'highrise', 'building', 'church'];

/** Default footprint (r or hw/hh ranges), height range and shot blocking per obstacle kind. */
const obstacleSizeData = {
  rock: { r: [22, 60], h: [40, 110] }, crag: { r: [60, 60], h: [400, 400] }, cliff: { r: [70, 110], h: [180, 300] }, tree: { r: [10, 16], h: [120, 220] },
  bush: { r: [16, 24], h: [22, 34], shots: false }, boulder: { r: [40, 66], h: [50, 90] }, mesa: { r: [150, 240], h: [220, 330] },
  icewall: { hw: [60, 140], hh: [14, 22], h: [60, 110] },
  pillar: { r: [38, 62], h: [120, 340] }, spire: { r: [22, 34], h: [230, 380] }, eggs: { r: [20, 32], h: [26, 40] }, rib: { r: [18, 18], h: [300, 300] },
  scutes: { hw: [24, 36], hh: [9, 11], h: [18, 24] },
  house: { hw: [44, 66], hh: [34, 50], h: [60, 92] }, barn: { hw: [70, 95], hh: [46, 60], h: [80, 110] },
  church: { hw: [46, 58], hh: [80, 104], h: [120, 160] }, shop: { hw: [36, 56], hh: [30, 42], h: [44, 66] },
  apartment: { hw: [80, 130], hh: [44, 62], h: [150, 260] }, highrise: { hw: [60, 92], hh: [60, 92], h: [380, 780] },
  building: { hw: [66, 104], hh: [52, 82], h: [100, 200] }, ruin: { hw: [36, 66], hh: [28, 48], h: [24, 80] },
  greenhouse: { hw: [48, 72], hh: [22, 30], h: [30, 40] }, kiosk: { hw: [14, 20], hh: [10, 14], h: [26, 32] },
  gasstation: { hw: [80, 96], hh: [50, 62], h: [45, 60] }, silo: { r: [28, 40], h: [140, 210] },
  watertower: { r: [30, 38], h: [190, 250] }, tank: { r: [44, 78], h: [60, 110] }, tower: { r: [30, 36], h: [300, 360] },
  pylon: { r: [14, 18], h: [220, 280], shots: false }, turbine: { r: [12, 16], h: [380, 440], shots: false },
  chimney: { r: [18, 26], h: [300, 420] }, warehouse: { hw: [120, 190], hh: [70, 105], h: [100, 140] },
  factory: { hw: [140, 210], hh: [96, 140], h: [140, 200] }, crane: { hw: [14, 17], hh: [14, 17], h: [340, 420] },
  piperack: { hw: [80, 170], hh: [12, 15], h: [50, 70], shots: false }, wagon: { hw: [62, 70], hh: [14, 16], h: [40, 50] },
  container: { hw: [46, 50], hh: [20, 22], h: [48, 52] }, rig: { hw: [40, 58], hh: [34, 46], h: [110, 160] },
  conveyor: { hw: [50, 120], hh: [12, 15], h: [30, 44], shots: false }, minemouth: { hw: [330, 330], hh: [110, 110], h: [360, 420] },
  floodgate: { hw: [62, 62], hh: [135, 135], h: [330, 330] }, dam: { hw: [80, 80], hh: [1750, 1750], h: [3400, 3400] },
  coolingtower: { r: [124, 124], h: [470, 470] }, transformer: { hw: [24, 24], hh: [17, 17], h: [44, 44] },
  excavator: { hw: [700, 700], hh: [175, 175], h: [780, 780] },
  wreck: { hw: [40, 120], hh: [18, 42], h: [30, 90] }, car: { hw: [20, 24], hh: [10, 12], h: [14, 18] },
  bus: { hw: [52, 58], hh: [13, 15], h: [32, 36] }, truck: { hw: [36, 44], hh: [13, 15], h: [34, 40] },
  wall: { hw: [30, 60], hh: [6, 9], h: [26, 34] }, fence: { hw: [30, 60], hh: [3, 4], h: [20, 26], shots: false },
  sandbag: { hw: [24, 36], hh: [7, 9], h: [12, 16] }, bunker: { hw: [44, 56], hh: [36, 44], h: [30, 38] },
  watchtower: { hw: [16, 20], hh: [16, 20], h: [130, 150] }, crate: { hw: [14, 20], hh: [14, 20], h: [16, 26] },
  haystack: { r: [16, 24], h: [18, 26], shots: false }, billboard: { hw: [46, 56], hh: [5, 7], h: [80, 100] },
} satisfies Tuning;
export const OBSTACLE_SIZE = obstacleSizeData as Catalog<typeof obstacleSizeData>;

/** Decor scale ranges per kind. */
export const DECOR_SCALE: Record<string, [number, number]> = {
  lamp: [0.9, 1.1], barrel: [0.8, 1.2], debris: [0.6, 1.6], stump: [0.7, 1.3], sign: [0.9, 1.1], cable: [1, 1], grass: [0.6, 1.5],
  rubble: [0.7, 1.5], crop: [0.85, 1.15], flowers: [0.7, 1.3], bench: [1, 1], hydrant: [1, 1], trafficlight: [1, 1], mailbox: [1, 1],
  trash: [0.8, 1.2], puddle: [0.6, 1.8], neon: [0.8, 1.3], powerpole: [0.95, 1.1], haybale: [0.8, 1.2], log: [0.7, 1.3],
  skeleton: [0.95, 1.05], cone: [0.9, 1.1], tire: [0.8, 1.2], reeds: [0.7, 1.4],
  egg: [0.7, 1.4], resin: [0.6, 1.7], root: [0.7, 1.5], husk: [0.8, 1.3], shroud: [0.9, 1.2], vine: [0.8, 1.6], floodmast: [0.9, 1.15], busstop: [1, 1], shed: [1, 1], platform: [1, 1], buffer: [1, 1], boards: [0.9, 1.15], shelter: [0.92, 1.12], campfire: [1, 1], aid: [1, 1], desk: [1, 1], cistern: [1, 1], leftbehind: [0.95, 1.1], leftcar: [1, 1], speaker: [1, 1], laundry: [1, 1], swings: [1, 1], bed: [0.9, 1.1], stopwreck: [1, 1], luggage: [0.9, 1.1], doorlight: [1, 1], canopy: [1, 1], blaze: [0.8, 1.3], catenary: [1, 1],
};

// ---------- biomes ----------

/**
 * Per biome: relief (inside the arena: amp, scale, warp, terraces; outside: mountain heights, rise, ridge share,
 * foothill start, scale), surfaces (base, noise patches [surface, threshold, scale], banks, steep/high ground, snowline),
 * nature (tree styles, forest coverage and threshold, outside forest density, bushes, rocks), water counts and river width,
 * road kinds, settlements a skirmish can pick, weather and time choices. What the hive grows instead of trees: HIVE.
 */
const biomeDefsData = {
  ashplain: {
    relief: { amp: 18, scale: 1100, warp: 500, terrace: 0, mountain: [240, 460], rise: 700, ridge: 0.55, start: 40, mscale: 760, craters: 16 },
    surface: {
      base: 'ash', patches: [['gravel', 0.63, 260], ['dirt', 0.66, 520], ['rock', 0.73, 200]], bank: 'mud', steep: 'rock', high: 'rock',
      snowline: Infinity,
    },
    nature: {
      trees: ['dead'], forest: 0.3, forestAt: 0.6, outside: 0.3, bush: 'dry', bushes: 0.3, rock: 'ash', outcrops: 9, boulders: 8, grass: 0.4,
      outsideRocks: 22, wrecks: 10,
    },
    water: { lakes: [0, 1], rivers: [0, 0], half: [50, 70], bank: 46, frozen: false },
    road: 'dirt', settlements: ['outpost', 'ruins', 'mining'], weather: ['ash', 'fog', 'clear'], time: ['dusk', 'night', 'predawn'],
  },
  township: {
    relief: { amp: 28, scale: 900, warp: 420, terrace: 0, mountain: [200, 420], rise: 680, ridge: 0.45, start: 60, mscale: 700 },
    surface: { base: 'grass', patches: [['dirt', 0.66, 380], ['gravel', 0.74, 220]], bank: 'mud', steep: 'rock', high: 'rock', snowline: Infinity },
    nature: {
      trees: ['broad', 'birch', 'pine'], forest: 0.7, forestAt: 0.52, outside: 0.75, bush: 'green', bushes: 0.6, rock: 'granite', outcrops: 3,
      boulders: 4, grass: 1, outsideRocks: 6, wrecks: 2,
    },
    water: { lakes: [0, 1], rivers: [0, 1], half: [46, 66], bank: 44, frozen: false },
    road: 'street', settlements: ['town', 'village', 'farmstead'], weather: ['rain', 'clear', 'fog', 'storm'], time: ['dusk', 'night', 'predawn'],
  },
  badlands: {
    relief: { amp: 26, scale: 700, warp: 360, terrace: 12, mountain: [280, 520], rise: 420, ridge: 0.35, start: 20, mscale: 520, mesa: 70, craters: 3 },
    surface: {
      base: 'sand', patches: [['dirt', 0.6, 300], ['rock', 0.68, 240], ['gravel', 0.72, 180]], bank: 'sand', steep: 'rock', high: 'rock',
      snowline: Infinity,
    },
    nature: {
      trees: ['dead'], forest: 0.2, forestAt: 0.66, outside: 0.08, bush: 'dry', bushes: 0.45, rock: 'red', outcrops: 12, boulders: 12,
      grass: 0.25, outsideRocks: 40, wrecks: 5,
    },
    water: { lakes: [0, 0], rivers: [0, 0], half: [40, 60], bank: 40, frozen: false },
    road: 'dirt', settlements: ['mining', 'outpost', 'ruins'], weather: ['clear', 'fog', 'ash'], time: ['dusk', 'night', 'predawn'],
  },
  farmland: {
    relief: { amp: 34, scale: 1000, warp: 450, terrace: 0, mountain: [200, 420], rise: 720, ridge: 0.4, start: 80, mscale: 760 },
    surface: { base: 'grass', patches: [['dirt', 0.68, 420]], bank: 'mud', steep: 'rock', high: 'rock', snowline: Infinity },
    nature: {
      trees: ['broad', 'birch', 'pine'], forest: 0.75, forestAt: 0.52, outside: 0.8, bush: 'green', bushes: 0.7, rock: 'granite', outcrops: 3,
      boulders: 5, grass: 1.2, outsideRocks: 6, wrecks: 2,
    },
    water: { lakes: [1, 1], rivers: [1, 1], half: [62, 84], bank: 52, frozen: false },
    road: 'dirt', settlements: ['village', 'farmstead', 'ruins'], weather: ['storm', 'rain', 'fog', 'clear'], time: ['dusk', 'night', 'predawn'],
  },
  industrial: {
    relief: { amp: 12, scale: 900, warp: 300, terrace: 0, mountain: [260, 480], rise: 600, ridge: 0.5, start: 40, mscale: 640, heaps: 5, craters: 5 },
    surface: {
      base: 'dirt', patches: [['gravel', 0.58, 260], ['ash', 0.62, 420], ['concrete', 0.78, 300]], bank: 'mud', steep: 'rock', high: 'rock',
      snowline: Infinity,
    },
    nature: {
      trees: ['dead', 'pine'], forest: 0.3, forestAt: 0.62, outside: 0.35, bush: 'dry', bushes: 0.3, rock: 'granite', outcrops: 4,
      boulders: 4, grass: 0.4, outsideRocks: 12, wrecks: 7,
    },
    water: { lakes: [0, 0], rivers: [0, 0], half: [50, 70], bank: 44, frozen: false },
    road: 'street', settlements: ['industrial', 'mining', 'outpost'], weather: ['ash', 'fog', 'rain'], time: ['predawn', 'night', 'dusk'],
  },
  metro: {
    relief: { amp: 8, scale: 1400, warp: 300, terrace: 0, mountain: [160, 320], rise: 800, ridge: 0.4, start: 520, mscale: 900 },
    surface: { base: 'grass', patches: [['dirt', 0.7, 300]], bank: 'concrete', steep: 'rock', high: 'rock', snowline: Infinity },
    nature: {
      trees: ['broad', 'birch'], forest: 0.4, forestAt: 0.6, outside: 0.6, bush: 'green', bushes: 0.4, rock: 'granite', outcrops: 0,
      boulders: 0, grass: 0.3, outsideRocks: 0, wrecks: 0,
    },
    water: { lakes: [0, 0], rivers: [1, 1], half: [80, 100], bank: 36, frozen: false },
    road: 'street', settlements: ['city'], weather: ['rain', 'clear', 'fog', 'storm'], time: ['night', 'dusk', 'predawn'],
  },
  frost: {
    relief: { amp: 36, scale: 900, warp: 480, terrace: 0, mountain: [320, 620], rise: 640, ridge: 0.6, start: 40, mscale: 680 },
    surface: { base: 'snow', patches: [['rock', 0.7, 240], ['gravel', 0.76, 200]], bank: 'snow', steep: 'rock', high: 'snow', snowline: 0 },
    nature: {
      trees: ['snowpine', 'snowpine', 'pine', 'dead'], forest: 0.75, forestAt: 0.52, outside: 0.85, bush: 'snow', bushes: 0.4, rock: 'ice',
      outcrops: 6, boulders: 6, grass: 0.1, outsideRocks: 18, wrecks: 3,
    },
    water: { lakes: [1, 1], rivers: [0, 0], half: [50, 60], bank: 40, frozen: true },
    road: 'dirt', settlements: ['outpost', 'village', 'ruins'], weather: ['snow', 'fog', 'clear', 'storm'], time: ['night', 'predawn', 'dusk'],
  },
  hive: {
    relief: { amp: 16, scale: 760, warp: 460, terrace: 0, mountain: [260, 500], rise: 460, ridge: 0.6, start: 20, mscale: 460, craters: 0 },
    surface: {
      base: 'dirt', patches: [['sand', 0.6, 230], ['ash', 0.64, 380], ['rock', 0.74, 170]], bank: 'mud', steep: 'rock', high: 'rock',
      snowline: Infinity,
    },
    nature: {
      trees: ['dead'], bush: 'dry', forest: 0, forestAt: Infinity, outside: 0, bushes: 0, outcrops: 3, boulders: 6, grass: 0, outsideRocks: 30, wrecks: 0,
      groves: 5, clutches: 7, creep: 150, outsideSpires: 22,
    },
    water: { lakes: [0, 0], rivers: [0, 0], half: [40, 60], bank: 40, frozen: false },
    road: 'dirt', settlements: ['ruins', 'mining'], weather: ['ash', 'fog', 'clear'], time: ['night', 'predawn', 'dusk'],
  },
} satisfies Tuning;
export const BIOME_DEFS = biomeDefsData as Catalog<typeof biomeDefsData>;

/** Weather intensity range and wind speed range per kind. */
export const WEATHER_DEFS: Record<string, { intensity: [number, number]; wind: [number, number] }> = {
  clear: { intensity: [0.1, 0.3], wind: [4, 14] }, ash: { intensity: [0.4, 0.8], wind: [8, 22] }, rain: { intensity: [0.5, 0.85], wind: [10, 26] },
  snow: { intensity: [0.4, 0.8], wind: [6, 20] }, fog: { intensity: [0.45, 0.8], wind: [2, 8] }, storm: { intensity: [0.7, 1], wind: [24, 44] },
};

// ---------- terrain ----------

/** Heightfield shaping shared by every biome. */
export const RELIEF = {
  octaves: 4, mountainOctaves: 4, foothill: 0.18, // foothills: share of mountain height in the first 25% of the rise
  passWidth: 260, passFloor: 0.08, passReach: 2200, // mountain passes where roads and rivers leave: half width, remaining height share
  heapRadius: [140, 260], heapHeight: [40, 90], heapOffset: [260, 700], // slag/spoil heaps outside industrial arenas
  hill: { minAmp: 20, count: [1, 2], r: [320, 480], h: [24, 40] }, // broad hills inside the arena (vantage points, 'hill' zones)
  crater: { r: [45, 120], depth: 0.11, rim: 0.4, clear: 320 }, // shell craters: depth and rim as shares of the radius
  mesaSharp: 0.3, // badlands mesas outside (step = biome relief.mesa): edge sharpness (0 smooth .. 0.5 cliff)
  terraceSharp: 0.18, // badlands terraces inside the arena (kept gentle by the slope clamp)
  // settlement pads pull the ground this much toward the pad height, up to this share of their radius, blending over skirt
  padBlend: 0.85, padLevel: 0.75, padSkirt: 220,
} satisfies Tuning;

/**
 * An open-pit mine in place of the mountains (recipe.special.pit, sim/worldgen/pitwalls.ts). A low step runs along the edge of the arena, `start` outside it (step: about so high and wide, ragged: how far it strays; heaps: of what lies
 * behind it). The great walls begin farther out. outline: how far they stand back in the middle of each side (`bulge`), less and less toward the corners (round: the higher, the squarer), and how they wind there (each scale and amount), so that from
 * above nothing of the arena's rectangle is left. They climb by a slope between the two of `steep` from place to place, but steeply enough to be at the rim within `reach`, in benches of one of two heights whose faces take from face[0] to
 * face[1] of the way from one to the next. `wave` moves their edges (wide and small), `tilt` their levels, `slide` lets some go down in scree (at: noise from where to where; most: how far), `rimRough` the rim, and spoil: flat heaps tipped on it.
 * bend, wander: how the steps of the floor lag behind at the sides and stray. pass: how steeply a way out climbs. bay: its corners, how ragged its edge is, share of the bulge that is left behind it.
 * haul: half-width of a haul road and of the bank beside it, units between its lamps,
 * trucks at these shares of its length. foot: how high the first face climbs. mouth: the gate of the mine at the end of a cut `cut` long, its block. litter: puddles, trucks left within `edge` of
 * the sides, stones within `scatter`. paint: slopes from which a face or a step inside is bare, noise from which a bench is dirt or dust; track: the way the trucks took over the floor, half as wide as that, and share of it that the ash has left.
 */
export const PIT = {
  start: 12, foot: 70, step: { high: 52, wide: 90, ragged: 340, heaps: 170 }, outline: {
    bulge: { w: 400, e: 400, n: 170, s: 560 }, round: 2.4,
    winds: [{ scale: 1300, amount: 260 }, { scale: 470, amount: 90 }]
  },
  steep: [0.7, 1.05], reach: 1550, benches: [165, 235], face: [0.24, 0.44], rimRough: 170, tilt: 150, bend: 90, wander: { scale: 620, amount: 150 }, pass: 0.05,
  wave: [{ scale: 560, amount: 260 }, { scale: 150, amount: 90 }], slide: { scale: 330, at: [0.55, 0.7], most: 0.9 }, spoil: { scale: 620, at: [0.52, 0.62], high: 80 },
  bay: { corner: 190, ragged: 170, behind: 0.35 },
  haul: { half: 44, bank: 44, lamps: [210, 430], trucks: [0.1, 0.22, 0.31, 0.58, 0.8] },
  mouth: { cut: 170, hw: 215, hh: 880, height: 860 },
  litter: { puddles: 34, trucks: 9, edge: [90, 460], stones: 230, scatter: 620 },
  paint: { face: 0.62, step: 0.15, dirt: 0.5, dust: 0.63, track: { half: 34, left: 0.5 } },
  // of the swarm's roof (sim/worldgen/pillars.ts): how many in the field under each section, at least `apart`, `lip` from its ends and `edge` from the sides; one `every` so far beside it, `out` beyond its edge. How thick and how high
  // the stump is that outlasts the roof: OBSTACLE_SIZE.pillar, half as high for a share `low`; twin, steel: shares that are two, that have grown round old steel
  pillars: { field: [6, 9], apart: 420, lip: 110, edge: 150, every: [300, 520], out: [70, 250], low: 0.25, twin: 0.35, steel: 0.3 },
  // what stands in for the groves and clutches of the swarm's land where nothing of it grows, weights; masts of floodlights to both sides of the way down, as far as y `to`
  bare: { relics: { truck: 3, container: 2, spoil: 4 } }, masts: { every: [330, 520], off: 330, to: 5700 },
} satisfies Tuning;

/**
 * The swarm's growth over a land it takes over (sim/worldgen/growth.ts). wander: how much its border strays; climb: up to `from` above the floor it goes with
 * the ground, higher it loses 1 per so many units (weakest, strongest); coarse: cells of the height grid to one of map.growth. patch, vein: size of its patches
 * and strands on the ground, how soft and torn their edges are. rock: stone is overgrown from this value on. shroud: chance by the value that something left there is grown over, and spires and vines
 * on the walls per edge of the arena.
 */
export const GROWTH = {
  wander: { scale: 520, amount: 0.5 }, climb: { from: 60, per: [160, 1700] }, coarse: 4,
  patch: { scale: 250, fine: 46, edge: 0.07, torn: 0.2 }, vein: { scale: 330, width: 0.017 },
  rock: 0.34, shroud: { from: 0.32, full: 0.75 }, walls: { vines: 46, off: [60, 760] },
  left: ['truck', 'container', 'tank', 'silo', 'factory', 'warehouse', 'conveyor', 'rig', 'crane', 'wagon', 'excavator', 'watertower', 'wreck'], // what it drapes itself over
  homes: ['house', 'barn', 'church', 'shop', 'apartment', 'building', 'ruin', 'bunker', 'watchtower'], // and what it climbs, in a valley people lived in (OVERRUN)
} satisfies Tuning;

/**
 * What the years have made of a valley the swarm has driven its people out of (sim/worldgen/abandoned.ts), by its growth there [at 0, at 1]: fallen: chance that one of `falls` has
 * fallen in, and to which share of its height (stump); worn: damage of what stands, `most` at most. Then how many groves and heaps of eggs stand where the growth is at `least` that,
 * and how much creeps over the ground (counted like rocks).
 */
export const OVERRUN = {
  falls: ['house', 'shop', 'barn', 'greenhouse', 'apartment', 'building'], fallen: [0.12, 0.6], stump: [0.55, 0.85], worn: [0.42, 0.95], most: 0.85,
  least: { grove: 0.5, clutch: 0.42 }, groves: 9, clutches: 12, creep: 130,
} satisfies Tuning;

/** Surface painting outside the arena: slope for bare rock, height for high ground and snow, noise on both edges. thins: the biome's patches grow rare between two distances from the arena, torn by so much over `size` units; by: added to the noise a patch takes. */
export const SURFACE_PAINT = {
  steep: 0.75, steepNoise: 0.4, high: 300, highNoise: 120, snowMin: 380, snowNoise: 140, highScale: 300,
  thins: { at: [-100, 1000], torn: 900, size: 520, by: 0.4 }
} satisfies Tuning;

/** Rivers and lakes. */
export const WATER = {
  step: 40, // river centreline sample spacing
  carveStep: 140, reachIn: 320, reachOut: 760, // carve stamping: segment length, valley reach inside / outside the arena
  meander: [110, 220], wavelength: [900, 1400], // lateral swing amplitude and wavelength
  pinTaper: 420, // a pinned crossing (the convoy's bridge) straightens the river over this distance
  rim: 26, // shallow band inside the water edge
  depth: 22, ford: 9, lakeDepth: 34, // bed depth below the water level at the middle
  bankRise: 4, // ground at the water edge stands this high above the level
  innerSlope: 0.28, outerSlope: 1.1, // valley wall slope inside / outside the arena
  lakeRadius: [220, 420], lakeLobes: 0.32, lakePoints: 40, pondShrink: 0.55, // crowded maps settle for a pond
  levelDrop: 5, // water level sits this far under the lowest bank point
  iceRidges: [3, 6], iceRidgeOff: [20, 70], // frozen lakes: pressure ridges (icewall) along the shore
  allyClear: 120, // from the squad's posts (more than MAP_RULES.allyClear, so that nobody starts on a bank)
  courses: 8, // the convoy river takes the best of this many
  // a bridge reaches this far past the banks, stands this high over them and is at least this wide (half; nav cells must pass between the
  // barriers at any angle)
  bridgeEnd: 70, bridgeRise: 6, bridgeHalf: 56,
  barrier: { inset: 6, hh: 5, height: 14 },
} satisfies Tuning;

/** Roads: widths, routing (A* on a coarse grid), smoothing and furniture. */
export const ROADS = {
  half: { highway: 56, street: 42, dirt: 26, rail: 16 }, shoulder: { highway: 14, street: 0, dirt: 8, rail: 10 },
  surface: { highway: 'asphalt', street: 'asphalt', dirt: 'dirt', rail: 'gravel' },
  sidewalk: 22, // concrete band beyond town and city streets
  gridCell: 60, slopeCost: 40, riverCost: 9, siteCost: 30, edgeCost: 3, // A* costs (per unit length)
  chaikin: 2, simplify: 2, // smoothing passes, keep every n-th path node
  profileSmooth: 9, profileSlope: 0.12, // road height profile: moving-average half window (samples), max slope along
  blend: 30, // cross-section blend width beyond the road edge
  exitOut: 1500, // roads leave the arena this far along their pass
  lampStep: 150, lampOffset: 12, // street lamps along town and city streets, offset beyond the curb
  poleStep: 220, poleOffset: 26, poleChance: 0.85, // power poles with cables along highways and country roads
};

/** Coarse layout planning. */
export const PLAN = {
  siteTries: 60, siteGap: 140, siteEdge: 160, // random site placement: tries, gap between sites, stay inside the edge
  fromSwarm: 100, // sites stay this much farther from nests and the boss's spawn than other things have to
  wideKeepout: 300, // keep-outs with a larger radius count for sites too (smaller ones may lie inside a settlement)
  endless: { player: [0.5, 0.55], allies: [[0.45, 0.52], [0.55, 0.52], [0.5, 0.61]] },
} satisfies Tuning;

/**
 * Sites for the swarm's bases (BASES in config/combat/swarm.ts says what a base is): `apart` from the start, defended structures,
 * nests and each other, fromRoad from the convoy road, fromBoss from the boss's spawn, gap to settlements, edge to the border.
 * `ease`: these distances shrink by this factor, step by step, while a crowded map has no room. Points are tried `tries` times;
 * `spread` weighs different sides of the map, `chance` luck. The rest is their look: torn ground and wrecks around the rim.
 */
export const BASE_SITES = {
  apart: 1250, fromRoad: 700, fromBoss: 800, fromWater: 60, gap: 60, edge: 70, ease: [1, 0.9, 0.8, 0.65, 0.5], tries: 160,
  spread: 0.6, chance: 0.5,
  ground: { default: 'dirt', badlands: 'rock', frost: 'gravel', metro: 'gravel', industrial: 'ash', hive: 'ash' },
  torn: [0.55, 0.9], scars: 9, scarR: [50, 90], wrecks: 5, wreckOff: [50, 150],
} satisfies Tuning;

/**
 * What fills the country between the places of a recipe, per biome: one settlement per `area` of arena (kinds are weights,
 * radius by type) and one landmark per `landmark` (kinds: OPEN and ROADSIDE in setpieces.ts). Settlements stay fromStart away
 * from the start; both look for the emptiest spots: `room` is emptiness enough, `chance` luck in units.
 */
export const COUNTRY = {
  area: 2.1e6, fromStart: 700, edge: 110, room: 700, chance: 260,
  radius: { village: [270, 340], farmstead: [260, 330], ruins: [250, 360], outpost: [250, 310], mining: [290, 360], industrial: [430, 560] },
  kinds: {
    ashplain: { ruins: 3, outpost: 2, mining: 2, industrial: 1 }, township: { village: 3, farmstead: 3, ruins: 1.5, industrial: 1 },
    badlands: { mining: 3, outpost: 2, ruins: 2 }, farmland: { farmstead: 3, village: 2.5, ruins: 1 },
    industrial: { industrial: 3, mining: 2, outpost: 1, ruins: 1 }, frost: { outpost: 2, village: 2, ruins: 1.5, mining: 1 },
    hive: { ruins: 3, mining: 1 },
  },
  landmark: 1.9e6,
  landmarks: {
    ashplain: ['battery', 'mast', 'wreckfield', 'drill', 'laststand', 'fuelstop'], township: ['chapel', 'fuelstop', 'orchard', 'mast', 'turbines', 'battery'],
    badlands: ['drill', 'mast', 'battery', 'wreckfield', 'fuelstop', 'laststand'],
    farmland: ['orchard', 'chapel', 'turbines', 'fuelstop', 'orchard', 'laststand'],
    industrial: ['depot', 'wreckfield', 'mast', 'drill', 'depot', 'battery'], frost: ['turbines', 'mast', 'battery', 'chapel', 'drill', 'wreckfield'],
    hive: ['wreckfield', 'laststand', 'drill', 'battery'],
  },
} satisfies Tuning;

/** Sizes of the landmarks (sim/worldgen/landmarks.ts). */
export const LANDMARKS = {
  orchard: { rows: 4, trees: 5, step: 118, height: [80, 110], missing: 0.12 },
  turbines: { count: [3, 4], step: 270 },
  wreckfield: { count: [5, 8] },
} satisfies Tuning;

// ---------- nature ----------

/** Forests, rocks, bushes, grass and water plants. */
export const NATURE = {
  treeStep: 110, treeJitter: 0.08, // jittered hex lattice for trees inside the arena (gap rule keeps >= minGap between trunks)
  outsideRockR: [40, 85],
  outsideStep: 54, outsideReach: 900, outsideMaxSlope: 1.1, // dense framing forest outside the arena
  treeline: 360, // no trees above this height
  densityScale: 900, densityWarp: 500, // forest density noise
  clearingScale: 260, clearingAt: 0.72, // small clearings inside forests
  siteFade: 120, // forests fade this far around settlements
  bushStep: 140, // bushes around forest edges and here and there
  outcropRocks: [2, 5], outcropSpread: 70, // rock outcrops: overlapping rocks
  boulderR: [40, 66],
  grassStep: 70, grassAt: 0.45, flowersAt: 0.86, // grass tufts on grass/field surfaces
  reedsStep: 34, reedsBand: 30, // reeds along shallow water edges
  puddleChance: 0.08, stumpChance: 0.12,
  wreck: { hw: [26, 60], hh: [12, 28], h: [18, 50] }, craterDebris: [2, 5], // battlefield leftovers
} satisfies Tuning;

/** What the hive grows (sim/worldgen/hive.ts); how much of it: BIOME_DEFS.hive.nature, counted like rocks and wrecks. */
export const HIVE = {
  grove: { spires: [2, 3], lean: 0.8, eggs: [1, 4], shrink: [0.55, 0.8] }, // spires standing against each other (lean: share of their radii), each next one smaller, eggs at their feet
  clutch: { eggs: [3, 6], near: 0.85, strewn: [2, 5] }, // eggs in a heap (near: share of their radii), small ones around it
  creep: { egg: 1, resin: 2.5, root: 3, husk: 1 }, // what lies about, weights
  outside: { off: [120, 760], r: [30, 52], h: [340, 640], least: 0.45 }, // least: growth of the land they need
} satisfies Tuning;

/** Crop fields (decor 'crop' rows), their fences and hay. */
export const FIELDS = {
  size: [[130, 260], [100, 190]], rowGap: 34, rowLen: 110, rowJitter: 6, // field half sizes are picked from these ranges
  fenceChance: 0.55, fenceGap: 140, // fences on some field edges, with an opening of this width
  hayChance: 0.45, haystacks: [2, 5], haybales: [3, 8],
  styles: { wheat: 4, corn: 3, cabbage: 2, dead: 1.5 },
  windbreak: 0.5, // chance of a tree row along a field edge
  margin: 30, // fields keep this far from roads and water
  tries: 25, shrink: [1, 0.75, 0.55], forestEdge: 0.02, alignReach: 700, // patchwork filling
  perArea: 6e5, townFields: 4, // farmland gets one field per this much arena area, townships a few
} satisfies Tuning;

// ---------- settlements ----------

/** Village: houses along roads with yards and gardens, a church square, a water tower, lanes. */
export const VILLAGE = {
  radius: [420, 620], lanes: [3, 4], laneLen: [300, 520], branch: 0.6, branchLen: [200, 320], laneKind: 'dirt',
  hamlet: { lanes: [2, 3], infill: [1, 3] }, // a small village
  frontage: 170, setback: 30, // house spacing along a road, front yard depth
  houseHw: [40, 56], houseHh: [32, 44], infill: [4, 8], // village house size; extra cottages off the lanes
  yard: 70, yardChance: 0.7, garden: 0.6, fence: ['picket', 'wood', 'wood'], styles: ['cottage', 'timber', 'brick', 'farmhouse', 'cottage'],
  churchChance: 0.85, squareHalf: 150, waterTowerChance: 0.8, treeChance: 0.6,
} satisfies Tuning;

/** Farmstead: farmhouse, barn, silos, greenhouses, vehicles and fields around a yard. */
export const FARMSTEAD = {
  radius: [320, 420], silos: [1, 3], greenhouses: [0, 2], fields: [2, 4], vehicles: [1, 2], haystacks: [2, 5],
  yardHalf: [240, 280], smallYard: 0.78, gap: 70, barnStyle: ['red', 'red', 'metal'],
} satisfies Tuning;

/** Town: a main street of shopfronts, a plaza, a gas station, apartments on back streets, parked cars. */
export const TOWN = {
  radius: [650, 900], block: [[300, 380], [280, 340]], cols: [3, 4], rows: [1, 2], richRows: [2, 2], rot: [-0.25, 0.25],
  mainHalf: 56, streetHalf: 40, shopSetback: 44,
  shopStyles: ['diner', 'store', 'garage', 'pharmacy', 'bar', 'store'], neon: 0.7, apartmentChance: 0.45,
  houseStyles: ['brick', 'prefab', 'cottage', 'timber'], parkedCar: 0.5, gasStation: 0.9,
  carStyles: ['sedan', 'hatch', 'pickup', 'van', 'sedan', 'police'],
} satisfies Tuning;

/** City: street grid, highrise core, apartment rings, plazas, parks, parking lots, bus stops. */
export const CITY = {
  radius: [900, 2400], block: [300, 380], streetHalf: 46, avenueHalf: 58, avenueEvery: 3, rot: [-0.12, 0.12], outsideBand: 520,
  alley: 112, splitDepth: [2, 3], minLot: 170, setback: [16, 44], coreSetback: 16,
  core: 0.42, mid: 0.72, midHighrise: 0.2, // district bands by normalised distance from the centre
  park: 0.12, plaza: 0.06, parking: 0.09, // block use chances outside the core
  highriseStyles: ['glass', 'concrete', 'tiered', 'glass'], apartmentStyles: ['panel', 'brick', 'balcony'],
  buildingStyles: ['office', 'block', 'hall', 'office'], parkedCar: 0.45, busStop: 0.35, billboard: 0.3,
} satisfies Tuning;

/** Industrial: lots with warehouses, a factory with chimneys, tank farms, cranes over container yards, rail yards. */
export const INDUSTRIAL = {
  radius: [700, 1000], lot: [[170, 230], [140, 190]], fence: 'chain',
  tankR: [40, 54], tankGap: 70, containerRows: [2, 4], wagonsPerTrack: [3, 6], tracks: [2, 4], trackStep: 104,
  chimneys: [1, 3], pylonStep: 360,
} satisfies Tuning;

/** Outpost: walled compound with gates on its axis, corner watchtowers and an interior of bunkers, huts, vehicles and crates. */
export const OUTPOST = {
  radius: [260, 380], half: [[240, 320], [200, 280]], gate: 150, wallStyle: ['concrete', 'barrier'], towerChance: 0.9, crates: [3, 7],
} satisfies Tuning;

/** Mining camp: rigs, conveyors to a silo, mine wagons on a short track, huts and spoil. */
export const MINING = {
  radius: [340, 460], rigs: [2, 3], rigDist: [200, 250], wagons: [3, 5], huts: [2, 3], crates: [3, 5],
  spoil: { count: 2, dist: 1.15, r: [110, 160], h: [18, 28] },
} satisfies Tuning;

/** Ruins: a hamlet that already fell: broken walls, burned cars, rubble, dead trees. */
export const RUINS = { radius: [320, 520], ruins: [6, 12], shell: 0.55, styles: ['brick', 'concrete', 'stone'], wrecks: [1, 3] } satisfies Tuning;

/** Set pieces (environmental storytelling). */
export const SETPIECES = {
  dropship: { hull: [120, 42, 90], wing: [70, 18, 30], tail: [40, 30, 60], trail: 520, crates: [4, 7] },
  convoy: { vehicles: [4, 7], spacing: [70, 110], burned: 0.4, skeletons: 0.5 },
  barricade: { cars: [2, 3], sandbags: [2, 4], openLane: 120 },
  bus: { debris: [4, 8] },
  fuelstop: { off: 100, tries: 12 },
  laststand: { radius: 90, sandbags: 6, gapArc: 1.2, skeletons: [2, 4] },
  carSkeleton: 0.12, // chance a parked or abandoned car carries a skeleton
} satisfies Tuning;

/** Supply caches hidden in settlements. */
export const CACHES = {
  kinds: { salvage: 4, ammo: 3, medkit: 2 }, perSite: { village: 1, farmstead: 1, town: 2, city: 3, industrial: 2, outpost: 2, mining: 1, ruins: 1 },
  clear: 34, // free radius a cache needs (nav inflate + a little)
  tuck: 110, // ...and it sits within this distance of an obstacle (tucked behind something)
  spacing: 200, tries: 40,
};

/** Named zones: river label radius, forest and field clustering (radius, min members, separation, max zones), wastes radius. */
export const ZONES = { river: 300, forest: { r: 380, min: 8, sep: 900, max: 3 }, field: { r: 450, min: 2, sep: 900, max: 2 }, waste: 450 };

// ---------- night recipes ----------

/**
 * Reedwater, the fortress town on the road to the city, for an arena of 5400 x 7200: everything of a recipe that is the place and not the night. It stands on high
 * ground; the enemy climbs up out of the plain in the north, the city lies in the south; its rampart (special.rampart, RAMPART) has a gate wherever a road goes
 * through.
 */
const REEDWATER = {
  biome: 'township', water: { lakes: 0, rivers: 0 }, relief: { amp: 6 },
  sites: [
    { type: 'farmstead', at: [0.8, 0.1], r: 260, small: true, deserted: true }, // no gun out on the plain: whoever comes from the horizon would turn aside to it
  ],
  roads: [
    { kind: 'highway', from: [0.5, 0.93], exit: 's' },
    // out of the north gate straight down the slope, then in one wide bend to the west, where the villages are
    { kind: 'street', from: [0.5, 0.93], via: [[0.5, 0.72], [0.5, 0.565]], sweep: { ahead: 700, r: 1500, turn: -62 }, steep: 0.23 },
    { kind: 'dirt', from: [0.8, 0.1], to: [0.17, 0.211] }],
  special: {
    // the town on top, the rampart (r 2450) where it gets steep, the plain 680 below; felled: no trees between these distances, for the guns and for the view of the city from the yard
    plateau: { at: [0.5, 0.895], bends: [[1000, 0.12], [2560, 0.27], [3700, 0.15], [4960, 0]], round: 120, felled: [500, 5300] },
    landingField: { at: [0.705, 0.93], r: 250 }, quarters: true, // the settlement within the walls (QUARTERS)
  },
} satisfies Tuning;

/**
 * Night recipes keyed by mission id. Anchors are fractions of the arena. `sites` are the settlements a night is about
 * ({type, at, r?, style?, main?}); planCountry settles the land around them. `roads` lists explicit roads ({kind, pts as
 * fractions} or {kind, through: true}; sweep {ahead, r, turn}: from its last point the road runs straight on for `ahead`, turns by `turn` degrees (< 0: to the left) on a curve of radius r and leaves the field that way; steep: how steeply it may climb, where not as ROADS.profileSlope); `setpieces` ({kind, at, rot?}); `clear` extra open circles; `special` drives
 * night-specific pieces; `bases` lists the sizes (BASES.sizes) of the swarm bases to find a place for; anchors.bases [[x, y, size]] sets one down itself.
 */
const nightRecipesData = worded({
  1: { // Reedwater as it was built
    ...REEDWATER, weather: { kind: 'ash', intensity: 0.4 }, time: 'night', bases: [], country: false, poles: false,
    // the shelter before the town: what the night is lost with; pickup: the edge of the square, among the people one has saved
    anchors: { player: [0.4815, 0.832], again: [0.546, 0.5625], structures: { refuge: [0.5325, 0.7964] }, pickup: [0.566, 0.819] },
    setpieces: [], special: { ...REEDWATER.special, rampart: { damage: 0 } },
  },
  2: { // Newfield, a village around the last station before the city
    biome: 'township', weather: { kind: 'rain', intensity: 0.55 }, time: 'night', relief: { amp: 10 },
    // landing: at the back of the ground one holds, clear of the crowd, which stands all the way from there to the station
    anchors: {
      player: [0.5, 0.318], landing: [0.398, 0.68], structures: { clinic: [0.5, 0.415] },
      allies: [[0.455, 0.325], [0.545, 0.325], [0.5, 0.34]],
      bases: [[0.1, 0.17, 'small'], [0.9, 0.17, 'small']],
    },
    sites: [
      { type: 'village', at: [0.2, 0.44], r: 400, main: true },
      { type: 'village', at: [0.8, 0.42], r: 400 },
      { type: 'farmstead', at: [0.3, 0.78], r: 240, small: true },
      { type: 'industrial', at: [0.76, 0.74], r: 380, small: true }, // the goods yard
    ],
    roads: [
      { kind: 'highway', exit: 'w', via: [[0.2, 0.31], [0.5, 0.26], [0.8, 0.3]], to: 'e' },
      { kind: 'street', from: [0.2, 0.44], link: true },
      { kind: 'street', from: [0.8, 0.42], link: true },
      { kind: 'dirt', from: [0.3, 0.78], link: true },
      { kind: 'dirt', from: [0.76, 0.74], link: true },
      { kind: 'dirt', from: [0.5, 0.26], exit: 'n' }, { kind: 'street', from: [0.5, 0.3], to: [0.5, 0.26] }],
    setpieces: [{ kind: 'bus' }, { kind: 'convoy', on: 0 }],
    special: { station: true, ward: true }, water: { lakes: 0, rivers: 0 },
  },
  3: { // the canyon the swarm has held for years: ash hangs over it like a lid (special.pall, ASHPALL), and its growth creeps over the hamlets people fled from (special.overrun)
    biome: 'badlands', place: 'ashvalley', weather: { kind: 'ash', intensity: 0.75 }, time: 'night', country: false, poles: 'outsideClearings' as const,
    anchors: { player: canyonAt(2500, 5100), rooms: CANYON.rooms,
      nests: [
        [...canyonAt(1875, 3310), 'nest'], [...canyonAt(3125, 3310), 'nest'], [...canyonAt(710, 3960), 'nest'], [...canyonAt(4320, 4010), 'nest'],
        [...canyonAt(840, 1930), 'greatnest'], [...canyonAt(4160, 1930), 'greatnest'], [...canyonAt(2500, 1725), 'mothernest']
      ],
      allies: [canyonAt(2350, 4980), canyonAt(2650, 4980), canyonAt(2500, 5280)] },
    sites: [
      { type: 'village', at: canyonAt(2500, 4080), r: 290, small: true, main: true, deserted: true, infill: [6, 9] },
      { type: 'mining', at: canyonAt(1360, 4030), r: 230 },
      { type: 'mining', at: canyonAt(3640, 4080), r: 230 },
      { type: 'outpost', at: canyonAt(2500, 3150), r: 285 },
      { type: 'village', at: canyonAt(800, 3010), r: 260, small: true, deserted: true, infill: [6, 9] }, // on the way to each of the great nests
      { type: 'village', at: canyonAt(4210, 3050), r: 260, small: true, deserted: true, infill: [6, 9] },
      { type: 'village', at: canyonAt(2300, 2470), r: 190, small: true, deserted: true, infill: [5, 7] },
      { type: 'farmstead', at: canyonAt(3950, 4950), r: 220, small: true, deserted: true },
    ],
    roads: [
      { kind: 'dirt', from: canyonAt(2500, 5300), via: [canyonAt(2500, 5060), canyonAt(2390, 4650), canyonAt(2500, 4080), canyonAt(2610, 3670), canyonAt(2500, 3150)], to: canyonAt(2420, 2680) },
      { kind: 'dirt', from: canyonAt(2500, 4080), via: [canyonAt(1900, 4010), canyonAt(1330, 4030), canyonAt(1010, 3520)], to: canyonAt(800, 3010) },
      { kind: 'dirt', from: canyonAt(2500, 4080), via: [canyonAt(3110, 4120), canyonAt(3670, 4080), canyonAt(4010, 3560)], to: canyonAt(4210, 3050) },
      { kind: 'dirt', from: canyonAt(800, 3010), to: canyonAt(840, 2500) }, { kind: 'dirt', from: canyonAt(4210, 3050), to: canyonAt(4170, 2510) },
      { kind: 'dirt', from: canyonAt(850, 5100), via: [canyonAt(1460, 5420), canyonAt(1940, 5140), canyonAt(2500, 5060), canyonAt(3000, 4860), canyonAt(3510, 4770)], to: canyonAt(3950, 4950) },
      { kind: 'dirt', from: canyonAt(850, 5100), via: [canyonAt(880, 4640), canyonAt(1030, 4440)], to: canyonAt(1330, 4030) },
      { kind: 'dirt', from: canyonAt(3950, 4950), via: [canyonAt(3800, 4580)], to: canyonAt(3670, 4080) },
    ],
    setpieces: [{ kind: 'convoy', on: 0 }],
    special: { canyon: CANYON, positions: true, pall: true, signal: true, overrun: { least: 0.17 } },
    water: { lakes: 0, rivers: 0 },
  },
  5: {
    biome: 'farmland', weather: { kind: 'storm', intensity: 0.7 }, time: 'night', bases: [],
    anchors: { player: [CONVOY.start, 0.5], landing: [CONVOY.start, 0.645], /* beside the road, the column in view */ road: CONVOY.way, bases: CONVOY.bases.map(({ at, size }) => [...at, size]), allies: [[0.13, 0.47], [0.13, 0.53], [0.095, 0.45]] },
    sites: [
      { type: 'village', at: [0.05, 0.22], r: 460, main: true }, // where they come from
      { type: 'village', at: [0.2, 0.74], r: 480 },
      { type: 'farmstead', at: [0.325, 0.18], r: 340 },
      { type: 'farmstead', at: [0.6, 0.17], r: 330 },
      { type: 'village', at: [0.565, 0.84], r: 440 },
      { type: 'village', at: [0.855, 0.18], r: 440 }],
    roads: [{ kind: 'highway', convoy: true }, ...[[0.05, 0.22], [0.2, 0.74], [0.325, 0.18], [0.6, 0.17], [0.565, 0.84], [0.855, 0.18]].map((from) => ({ kind: 'dirt', from, link: true })),
      { kind: 'dirt', from: [0.2, 0.74], exit: 's' }],
    setpieces: [{ kind: 'laststand', at: [0.38, 0.72] }],
    clear: [{ at: [0.135, 0.56], r: 300 }, { at: [0.175, 0.62], r: 300 }], // no wood between the start and the lights of the city
    special: { convoyRiver: true, roadblocks: true, arrival: true },
    water: { lakes: 1, rivers: 1 },
  },
  7: { // Reedwater dug in behind its mended rampart and two rings more
    ...REEDWATER, weather: { kind: 'clear', intensity: 0.3 }, time: 'predawn', moon: { dir: [-0.62, 0.46, -0.64], gain: 1.7 }, bases: [], country: false, poles: false, // moon: over the lowland, so that it lies on the broken face of the wall
    anchors: { player: [0.5, 0.6225], bossSpawn: [0.5, 0.28], allies: [[0.464, 0.62], [0.536, 0.62], [0.5, 0.648]] },
    clear: [{ at: [0.5, 0.42], r: 420 }, { at: [0.5, 0.7145], r: 300 }, { at: [0.5, 0.8048], r: 230 }], // in front, and where everybody falls back to
    setpieces: [], hidesNothing: true, special: { ...REEDWATER.special, rampart: { damage: 1 }, rings: RINGS.rows }, // nobody looks for supplies any more
  },
}, () => T.maps.nights);
export const NIGHT_RECIPES = nightRecipesData as Catalog<typeof nightRecipesData>;

/** The maps of a night by the building the player chose to stand by (mission.defendTarget). */
export const NIGHT_PLACES = {
  2: {
    clinic: NIGHT_RECIPES[2],
    generator: worded({ // the power complex, out in the fields
      biome: 'farmland', weather: { kind: 'clear', intensity: 0.4 }, time: 'night', relief: { amp: 10 },
      anchors: {
        player: [0.5, 0.294], structures: { generator: [0.5, 0.56] }, allies: [[0.44, 0.34], [0.56, 0.34]],
        bases: [[0.1, 0.1, 'small'], [0.9, 0.1, 'small']],
      },
      sites: [
        { type: 'farmstead', at: [0.11, 0.76], r: 240, small: true },
        { type: 'village', at: [0.29, 0.93], r: 320, small: true },
        { type: 'farmstead', at: [0.9, 0.78], r: 240, small: true },
      ],
      roads: [
        { kind: 'highway', exit: 'w', via: [[0.36, 0.88], [0.5, 0.86], [0.72, 0.87]], to: 'e' },
        { kind: 'street', from: [0.5, 0.63], to: [0.5, 0.86] },
        { kind: 'dirt', from: [0.11, 0.76], link: true },
        { kind: 'dirt', from: [0.29, 0.93], link: true },
        { kind: 'dirt', from: [0.9, 0.78], link: true }],
      setpieces: [{ kind: 'convoy', on: 0 }],
      special: { powerplant: true, ward: true }, water: { lakes: 1, rivers: 0 },
    }, () => T.maps.complex),
  },
} satisfies Tuning;

/** Walls with gates and what stands around these (sim/worldgen/stronghold.ts); where the lines run is DEFENCE's and BREACH's business. */
export const STRONGHOLD = {
  cliffR: [70, 100], jitter: 0.12,
  way: 300, // half-width of the open ground in front of a gate and around the mast
  /**
   * A flood door of the player's side (sim/worldgen/doors.ts). way: half-width of the open ground toward the enemy. abutment: the wall that holds the hill back from the river, `hh` half its thickness, `behind` its length
   * behind the bridge; wing: the walls beside the opening, `hw` half their depth, `long` their length, their tops `over` the bridge surface under the firing platforms; piers: the legs of the tower at their ends, `at` so far behind the line. post: what stands behind it, [beyond the end of the opening, behind the line]; foot: radius of the open ground before a ramp.
   */
  door: {
    way: 170, abutment: {
      hh: 13, behind: 170, parts: 5, kerb: 9, wing: { hw: 11, long: 323, over: -12 },
      spur: { from: 211, hw: 38, hh: 10 }, piers: { at: [-11, 141], hw: 17, hh: 22, height: 356 }
    },
    post: { foot: 110, shelter: [248, 560], stores: [248, 625], lamps: [[210, 124], [210, 300], [216, 470]] },
  },
  // cover: [beside the gate's middle, in front of the wall, length]; arches of ribs: so far beside the middle, at these distances in front of
  // the wall and behind it, and `apart` along the way from the next line's gates, only where the swarm's growth is at `least` so strong
  approach: {
    cover: [[-365, 400, 120], [365, 400, 120], [-350, 610, 90], [350, 610, 90]], litter: 10, clear: 560, arches: { off: 415, apart: 650, at: [250, 530, 810, -330, -610], least: 0.45 },
  },
  barricade: { hw: 27, hh: 8, height: 16, style: 'barricade', shots: false }, // a piece of those a camp is given (BREACH.camps)
} satisfies Tuning;

// ---------- skirmish ----------

/** Arena sizes for skirmish (square). */
export const SKIRMISH_SIZES: Record<string, number> = { small: 3600, medium: 4800, large: 6000 };
/** Swarm bases (their sizes) per arena size. */
export const SKIRMISH_BASES: Record<string, string[]> = { small: ['medium', 'small'], medium: ['large', 'medium', 'small'], large: ['large', 'medium', 'small', 'small'] };

/** Choices the skirmish menu offers; 'random' picks per map. */
export const SKIRMISH_OPTIONS: Record<string, string[]> = {
  biome: ['random', 'ashplain', 'township', 'badlands', 'farmland', 'industrial', 'metro', 'frost', 'hive'],
  settlement: ['random', 'village', 'farmstead', 'town', 'city', 'industrial', 'outpost', 'mining', 'ruins'],
  size: ['small', 'medium', 'large'],
  weather: ['random', 'clear', 'ash', 'rain', 'snow', 'fog', 'storm'],
  time: ['random', 'dusk', 'night', 'predawn'],
};

/** Set pieces a skirmish picks two or three of, besides the landmarks of its country. */
export const SKIRMISH_SETPIECES: Record<string, string[]> = {
  ashplain: ['dropship', 'laststand', 'convoy'], township: ['barricade', 'bus', 'convoy'], badlands: ['convoy', 'laststand', 'dropship'],
  farmland: ['convoy', 'laststand'], industrial: ['convoy', 'laststand', 'barricade'], metro: ['barricade', 'bus', 'bus', 'convoy', 'laststand'],
  frost: ['dropship', 'laststand', 'convoy'], hive: ['dropship', 'laststand', 'convoy'],
};

/** Skirmish: how far the main settlement sits from the start, in its own radii (small sites stand beside the player). */
export const SKIRMISH_SITE_OFFSET: Record<string, number> = { city: 0, town: 0, industrial: 0, village: 0.7, farmstead: 1.3, outpost: 1.4, mining: 1.3, ruins: 1.1 };

/** Main settlement radius per type as a share of the arena size (skirmish), clamped by its template radius. */
export const SKIRMISH_SITE_R: Record<string, number> = { city: 0.5, town: 0.3, industrial: 0.28, village: 0.2, farmstead: 0.14, outpost: 0.1, mining: 0.13, ruins: 0.15 };
