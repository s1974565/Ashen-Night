// Procedural world generation: biomes, relief, water, roads, nature, settlement templates, set pieces, names,
// night recipes and skirmish options. Every tuning number used by src/sim/worldgen/** lives here.
// Units are sim units (~10 cm). Fractions (`at`, anchors) are of the arena size. Ranges [a, b] are picked uniformly.
import { T, worded } from '../text/index.js';

/** Grid and global rules. */
export const WORLDGEN = {
  margin: 1400, // height/surface grids reach this far outside the arena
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
};

/** Kinds whose footprint gets a flattened pad (obstacle.base is the pad height). */
export const PAD_KINDS = ['house', 'barn', 'church', 'shop', 'apartment', 'highrise', 'building', 'greenhouse', 'gasstation',
  'warehouse', 'factory', 'silo', 'watertower', 'tank', 'tower', 'bunker', 'watchtower', 'rig', 'kiosk', 'crane', 'ruin', 'chimney'];
export const PAD = { border: 8, skirt: 36, skirtSlope: 0.24 }; // pad grows by border; blends back over max(skirt, |dh|/skirtSlope)
/** Kinds that get obstacle.floors. */
export const FLOOR_KINDS = ['house', 'shop', 'apartment', 'highrise', 'building', 'church'];

/** Default footprint (r or hw/hh ranges), height range and shot blocking per obstacle kind. */
export const OBSTACLE_SIZE = {
  rock: { r: [22, 60], h: [40, 110] }, cliff: { r: [70, 110], h: [180, 300] }, tree: { r: [10, 16], h: [120, 220] },
  bush: { r: [16, 24], h: [22, 34], shots: false }, boulder: { r: [40, 66], h: [50, 90] }, mesa: { r: [150, 240], h: [220, 330] },
  icewall: { hw: [60, 140], hh: [14, 22], h: [60, 110] },
  spire: { r: [22, 34], h: [230, 380] }, eggs: { r: [20, 32], h: [26, 40] }, rib: { r: [18, 18], h: [300, 300] },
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
  factory: { hw: [140, 210], hh: [96, 140], h: [140, 200] }, crane: { hw: [26, 32], hh: [26, 32], h: [340, 420] },
  piperack: { hw: [80, 170], hh: [12, 15], h: [50, 70], shots: false }, wagon: { hw: [62, 70], hh: [14, 16], h: [40, 50] },
  container: { hw: [46, 50], hh: [20, 22], h: [48, 52] }, rig: { hw: [40, 58], hh: [34, 46], h: [110, 160] },
  conveyor: { hw: [50, 120], hh: [12, 15], h: [30, 44], shots: false }, minemouth: { hw: [330, 330], hh: [110, 110], h: [360, 420] },
  wreck: { hw: [40, 120], hh: [18, 42], h: [30, 90] }, car: { hw: [20, 24], hh: [10, 12], h: [14, 18] },
  bus: { hw: [52, 58], hh: [13, 15], h: [32, 36] }, truck: { hw: [36, 44], hh: [13, 15], h: [34, 40] },
  wall: { hw: [30, 60], hh: [6, 9], h: [26, 34] }, fence: { hw: [30, 60], hh: [3, 4], h: [20, 26], shots: false },
  sandbag: { hw: [24, 36], hh: [7, 9], h: [12, 16] }, bunker: { hw: [44, 56], hh: [36, 44], h: [30, 38] },
  watchtower: { hw: [16, 20], hh: [16, 20], h: [130, 150] }, crate: { hw: [14, 20], hh: [14, 20], h: [16, 26] },
  haystack: { r: [16, 24], h: [18, 26], shots: false }, billboard: { hw: [46, 56], hh: [5, 7], h: [80, 100] },
};

/** Decor scale ranges per kind. */
export const DECOR_SCALE = {
  lamp: [0.9, 1.1], barrel: [0.8, 1.2], debris: [0.6, 1.6], stump: [0.7, 1.3], sign: [0.9, 1.1], cable: [1, 1], grass: [0.6, 1.5],
  rubble: [0.7, 1.5], crop: [0.85, 1.15], flowers: [0.7, 1.3], bench: [1, 1], hydrant: [1, 1], trafficlight: [1, 1], mailbox: [1, 1],
  trash: [0.8, 1.2], puddle: [0.6, 1.8], neon: [0.8, 1.3], powerpole: [0.95, 1.1], haybale: [0.8, 1.2], log: [0.7, 1.3],
  skeleton: [0.95, 1.05], cone: [0.9, 1.1], tire: [0.8, 1.2], reeds: [0.7, 1.4],
  egg: [0.7, 1.4], resin: [0.6, 1.7], root: [0.7, 1.5], husk: [0.8, 1.3],
};

// ---------- biomes ----------

/**
 * Per biome: relief (inside the arena: amp, scale, warp, terraces; outside: mountain heights, rise, ridge share,
 * foothill start, scale), surfaces (base, noise patches [surface, threshold, scale], banks, steep/high ground, snowline),
 * nature (tree styles, forest coverage and threshold, outside forest density, bushes, rocks), water counts and river width,
 * road kinds, settlements a skirmish can pick, weather and time choices. What the hive grows instead of trees: HIVE.
 */
export const BIOME_DEFS = {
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
};

/** Weather intensity range and wind speed range per kind. */
export const WEATHER_DEFS = {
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
};

/** Surface painting outside the arena: slope for bare rock, height for high ground and snow, noise on both edges. */
export const SURFACE_PAINT = { steep: 0.75, steepNoise: 0.4, high: 300, highNoise: 120, snowMin: 380, snowNoise: 140, highScale: 300 };

/** Rivers and lakes. */
export const WATER = {
  step: 40, // river centreline sample spacing
  carveStep: 140, reachIn: 320, reachOut: 760, // carve stamping: segment length, valley reach inside / outside the arena
  meander: [110, 220], wavelength: [900, 1400], // lateral swing amplitude and wavelength
  pinTaper: 420, // a pinned crossing (night 4 bridge) straightens the river over this distance
  rim: 26, // shallow band inside the water edge
  depth: 22, lakeDepth: 34, // bed depth below the water level at the middle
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
};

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
};

/**
 * Sites for the swarm's bases (BASES in config/swarm.js says what a base is): `apart` from the start, defended structures,
 * nests and each other, fromRoad from the convoy road, fromBoss from the boss's spawn, gap to settlements, edge to the border.
 * `ease`: these distances shrink by this factor, step by step, while a crowded map has no room. Points are tried `tries` times;
 * `spread` weighs different sides of the map, `chance` luck. The rest is their look: torn ground and wrecks around the rim.
 */
export const BASE_SITES = {
  apart: 1250, fromRoad: 700, fromBoss: 800, fromWater: 60, gap: 60, edge: 70, ease: [1, 0.9, 0.8, 0.65, 0.5], tries: 160,
  spread: 0.6, chance: 0.5,
  ground: { default: 'dirt', badlands: 'rock', frost: 'gravel', metro: 'gravel', industrial: 'ash', hive: 'ash' },
  torn: [0.55, 0.9], scars: 9, scarR: [50, 90], wrecks: 5, wreckOff: [50, 150],
};

/**
 * What fills the country between the places of a recipe, per biome: one settlement per `area` of arena (kinds are weights,
 * radius by type) and one landmark per `landmark` (kinds: OPEN and ROADSIDE in setpieces.js). Settlements stay fromStart away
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
};

/** Sizes of the landmarks (sim/worldgen/landmarks.js). */
export const LANDMARKS = {
  orchard: { rows: 4, trees: 5, step: 118, height: [80, 110], missing: 0.12 },
  turbines: { count: [3, 4], step: 270 },
  wreckfield: { count: [5, 8] },
};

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
};

/** What the hive grows (sim/worldgen/hive.js); how much of it: BIOME_DEFS.hive.nature, counted like rocks and wrecks. */
export const HIVE = {
  grove: { spires: [2, 3], lean: 0.8, eggs: [1, 4], shrink: [0.55, 0.8] }, // spires standing against each other (lean: share of their radii), each next one smaller, eggs at their feet
  clutch: { eggs: [3, 6], near: 0.85, strewn: [2, 5] }, // eggs in a heap (near: share of their radii), small ones around it
  creep: { egg: 1, resin: 2.5, root: 3, husk: 1 }, // what lies about, weights
  outside: { off: [120, 760], r: [30, 52], h: [340, 640] },
};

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
};

// ---------- settlements ----------

/** Village: houses along roads with yards and gardens, a church square, a water tower, lanes. */
export const VILLAGE = {
  radius: [420, 620], lanes: [3, 4], laneLen: [300, 520], branch: 0.6, branchLen: [200, 320], laneKind: 'dirt',
  hamlet: { lanes: [2, 3], infill: [1, 3] }, // a small village
  frontage: 170, setback: 30, // house spacing along a road, front yard depth
  houseHw: [40, 56], houseHh: [32, 44], infill: [4, 8], // village house size; extra cottages off the lanes
  yard: 70, yardChance: 0.7, garden: 0.6, fence: ['picket', 'wood', 'wood'], styles: ['cottage', 'timber', 'brick', 'farmhouse', 'cottage'],
  churchChance: 0.85, squareHalf: 150, waterTowerChance: 0.8, treeChance: 0.6,
};

/** Farmstead: farmhouse, barn, silos, greenhouses, vehicles and fields around a yard. */
export const FARMSTEAD = {
  radius: [320, 420], silos: [1, 3], greenhouses: [0, 2], fields: [2, 4], vehicles: [1, 2], haystacks: [2, 5],
  yardHalf: [240, 280], smallYard: 0.78, gap: 70, barnStyle: ['red', 'red', 'metal'],
};

/** Town: a main street of shopfronts, a plaza, a gas station, apartments on back streets, parked cars. */
export const TOWN = {
  radius: [650, 900], block: [[300, 380], [280, 340]], cols: [3, 4], rows: [1, 2], richRows: [2, 2], rot: [-0.25, 0.25],
  mainHalf: 56, streetHalf: 40, shopSetback: 44,
  shopStyles: ['diner', 'store', 'garage', 'pharmacy', 'bar', 'store'], neon: 0.7, apartmentChance: 0.45,
  houseStyles: ['brick', 'prefab', 'cottage', 'timber'], parkedCar: 0.5, gasStation: 0.9,
  carStyles: ['sedan', 'hatch', 'pickup', 'van', 'sedan', 'police'],
};

/** City: street grid, highrise core, apartment rings, plazas, parks, parking lots, bus stops. */
export const CITY = {
  radius: [900, 2400], block: [300, 380], streetHalf: 46, avenueHalf: 58, avenueEvery: 3, rot: [-0.12, 0.12], outsideBand: 520,
  alley: 112, splitDepth: [2, 3], minLot: 170, setback: [16, 44], coreSetback: 16,
  core: 0.42, mid: 0.72, midHighrise: 0.2, // district bands by normalised distance from the centre
  park: 0.12, plaza: 0.06, parking: 0.09, // block use chances outside the core
  highriseStyles: ['glass', 'concrete', 'tiered', 'glass'], apartmentStyles: ['panel', 'brick', 'balcony'],
  buildingStyles: ['office', 'block', 'hall', 'office'], parkedCar: 0.45, busStop: 0.35, billboard: 0.3,
};

/** Industrial: lots with warehouses, a factory with chimneys, tank farms, cranes over container yards, rail yards. */
export const INDUSTRIAL = {
  radius: [700, 1000], lot: [[170, 230], [140, 190]], lotGap: 112, fence: 'chain',
  tankR: [40, 54], tankGap: 70, containerRows: [2, 4], wagonsPerTrack: [3, 6], tracks: [2, 4], trackStep: 104,
  chimneys: [1, 3], pylonStep: 360,
};

/** Outpost: walled compound with gates on its axis, corner watchtowers and an interior of bunkers, huts, vehicles and crates. */
export const OUTPOST = {
  radius: [260, 380], half: [[240, 320], [200, 280]], gate: 150, wallStyle: ['concrete', 'barrier'], towerChance: 0.9, crates: [3, 7],
};

/** Mining camp: rigs, conveyors to a silo, mine wagons on a short track, huts and spoil. */
export const MINING = {
  radius: [340, 460], rigs: [2, 3], rigDist: [200, 250], wagons: [3, 5], huts: [2, 3], crates: [3, 5],
  spoil: { count: 2, dist: 1.15, r: [110, 160], h: [18, 28] },
};

/** Ruins: a hamlet that already fell: broken walls, burned cars, rubble, dead trees. */
export const RUINS = { radius: [320, 520], ruins: [6, 12], shell: 0.55, styles: ['brick', 'concrete', 'stone'], wrecks: [1, 3] };

/** Set pieces (environmental storytelling). */
export const SETPIECES = {
  dropship: { hull: [120, 42, 90], wing: [70, 18, 30], tail: [40, 30, 60], trail: 520, crates: [4, 7] },
  convoy: { vehicles: [4, 7], spacing: [70, 110], burned: 0.4, skeletons: 0.5 },
  barricade: { cars: [2, 3], sandbags: [2, 4], openLane: 120 },
  bus: { debris: [4, 8] },
  fuelstop: { off: 100, tries: 12 },
  laststand: { radius: 90, sandbags: 6, gapArc: 1.2, skeletons: [2, 4] },
  carSkeleton: 0.12, // chance a parked or abandoned car carries a skeleton
  conveyor: { seg: 110, run: 3, gap: 130 }, // night-5 conveyor line: segment length, segments per run, gap between runs
};

/** Supply caches hidden in settlements. */
export const CACHES = {
  kinds: { salvage: 4, ammo: 3, medkit: 2, intel: 1 }, perSite: { village: 1, farmstead: 1, town: 2, city: 3, industrial: 2, outpost: 2, mining: 1, ruins: 1 },
  clear: 34, // free radius a cache needs (nav inflate + a little)
  tuck: 110, // ...and it sits within this distance of an obstacle (tucked behind something)
  spacing: 200, tries: 40,
};

/** Named zones: river label radius, forest and field clustering (radius, min members, separation, max zones), wastes radius. */
export const ZONES = { river: 300, forest: { r: 380, min: 8, sep: 900, max: 3 }, field: { r: 450, min: 2, sep: 900, max: 2 }, waste: 450 };

// ---------- night recipes ----------

/**
 * Night recipes keyed by mission id. Anchors are fractions of the arena. `sites` are the settlements a night is about
 * ({type, at, r?, style?, main?}); planCountry settles the land around them. `roads` lists explicit roads ({kind, pts as
 * fractions} or {kind, through: true}); `setpieces` ({kind, at, rot?}); `clear` extra open circles; `special` drives
 * night-specific pieces; `bases` lists the sizes (BASES.sizes) of the swarm bases to find a place for; anchors.bases [[x, y, size]] sets one down itself.
 */
export const NIGHT_RECIPES = worded({
  1: {
    biome: 'ashplain', weather: { kind: 'ash', intensity: 0.55 }, time: 'dusk', bases: ['small'],
    anchors: { player: [0.5, 0.52], allies: [[0.464, 0.496], [0.536, 0.496], [0.5, 0.568]] },
    relief: { amp: 12 },
    sites: [{ type: 'outpost', at: [0.65, 0.38], r: 260, main: true, tower: true }, { type: 'ruins', at: [0.32, 0.66], r: 360 }],
    roads: [
      { kind: 'dirt', exit: 'e', via: [[0.65, 0.38]] },
      { kind: 'dirt', from: [0.5, 0.52], to: [0.65, 0.38] },
      { kind: 'dirt', from: [0.32, 0.66], exit: 's' },
      { kind: 'dirt', from: [0.32, 0.66], exit: 'w' }],
    setpieces: [{ kind: 'dropship', at: [0.36, 0.36], rot: 0.42 }, { kind: 'laststand', at: [0.38, 0.555] }, { kind: 'convoy', on: 2 }],
    special: { landingPad: { r: 200 } },
    water: { lakes: 0, rivers: 0 },
  },
  2: {
    biome: 'township', weather: { kind: 'rain', intensity: 0.7 }, time: 'night', bases: ['medium', 'small'],
    anchors: {
      player: [0.5, 0.512], structures: { clinic: [0.418, 0.429], generator: [0.588, 0.583] },
      allies: [[0.464, 0.488], [0.536, 0.536], [0.5, 0.464]],
    },
    sites: [
      { type: 'town', at: [0.5, 0.5], r: 900, main: true, rich: true },
      { type: 'farmstead', at: [0.27, 0.74], r: 240, small: true },
      { type: 'village', at: [0.72, 0.29], r: 380 },
    ],
    roads: [
      { kind: 'highway', exit: 'w', via: [[0.5, 0.5]], to: 'e' },
      { kind: 'dirt', from: [0.27, 0.74], link: true },
      { kind: 'dirt', from: [0.72, 0.29], link: true },
      { kind: 'dirt', from: [0.72, 0.29], exit: 'n' }],
    setpieces: [{ kind: 'barricade', near: 'player' }, { kind: 'bus' }, { kind: 'convoy', on: 0 }],
    water: { lakes: 1, rivers: 0 },
  },
  3: {
    biome: 'badlands', weather: { kind: 'fog', intensity: 0.5 }, time: 'night', bases: ['medium', 'small'],
    anchors: { player: [0.5, 0.8], nests: [[0.19, 0.22], [0.82, 0.25], [0.5, 0.16]], allies: [[0.47, 0.776], [0.53, 0.776], [0.5, 0.836]] },
    sites: [
      { type: 'mining', at: [0.35, 0.6], r: 300, main: true },
      { type: 'mining', at: [0.65, 0.63], r: 280 },
      { type: 'outpost', at: [0.5, 0.48], r: 230 },
    ],
    roads: [
      { kind: 'dirt', exit: 's', via: [[0.5, 0.8], [0.5, 0.48]], to: [0.5, 0.27] },
      { kind: 'dirt', from: [0.35, 0.6], link: true },
      { kind: 'dirt', from: [0.65, 0.63], link: true },
      { kind: 'dirt', from: [0.35, 0.6], to: [0.21, 0.31] }, { kind: 'dirt', from: [0.65, 0.63], to: [0.8, 0.34] }],
    setpieces: [{ kind: 'convoy', on: 0 }, { kind: 'laststand', at: [0.572, 0.752] }],
    special: { canyon: { ridges: [[[0.3, 1.03], [0.25, 0.68], [0.36, 0.42], [0.3, -0.03]], [[0.7, 1.03], [0.75, 0.7], [0.64, 0.44], [0.71, -0.03]]],
      gaps: [[0.2, 0.27], [0.42, 0.5], [0.69, 0.75]], cliffR: [62, 96], pocketR: 270, pocketOpen: 1.5 }, mesas: 10 },
    water: { lakes: 0, rivers: 0 },
  },
  5: {
    biome: 'farmland', weather: { kind: 'storm', intensity: 0.7 }, time: 'night', bases: ['medium', 'small'],
    anchors: { player: [0.415, 0.561], road: { y: 0.5, x0: 0.08, x1: 0.92 }, allies: [[0.439, 0.537], [0.39, 0.543], [0.451, 0.585]] },
    sites: [
      { type: 'village', at: [0.317, 0.348], r: 520, main: true },
      { type: 'village', at: [0.67, 0.658], r: 480 },
      { type: 'farmstead', at: [0.67, 0.33], r: 360 },
      { type: 'farmstead', at: [0.293, 0.683], r: 320 }],
    roads: [{ kind: 'highway', convoy: true }, { kind: 'dirt', from: [0.317, 0.348], link: true }, { kind: 'dirt', from: [0.67, 0.658], link: true },
      { kind: 'dirt', from: [0.67, 0.33], link: true },
      { kind: 'dirt', from: [0.293, 0.683], link: true },
      { kind: 'dirt', from: [0.317, 0.348], exit: 'n' },
      { kind: 'dirt', from: [0.67, 0.658], exit: 's' }],
    setpieces: [{ kind: 'convoy', on: 0, side: 'east' }, { kind: 'laststand', at: [0.537, 0.573] }],
    special: { convoyRiver: true },
    water: { lakes: 1, rivers: 1 },
  },
  7: {
    biome: 'industrial', weather: { kind: 'ash', intensity: 0.85 }, time: 'predawn', bases: ['large', 'medium'],
    anchors: { player: [0.5, 0.5], bossSpawn: [0.5, 0.104], allies: [[0.464, 0.476], [0.536, 0.476], [0.5, 0.536]] },
    clear: [{ at: [0.5, 0.3], r: 420 }],
    sites: [{ type: 'industrial', at: [0.308, 0.31], r: 520, main: true, refinery: true }, { type: 'industrial', at: [0.692, 0.322], r: 500 },
      { type: 'mining', at: [0.3, 0.1], r: 300, noMouth: true }],
    roads: [{ kind: 'street', exit: 's', via: [[0.5, 0.5]], to: [0.5, 0.12] }, { kind: 'rail', exit: 'w', via: [[0.32, 0.536], [0.68, 0.536]], to: 'e' },
      { kind: 'street', from: [0.308, 0.31], link: true },
      { kind: 'street', from: [0.692, 0.322], link: true },
      { kind: 'dirt', from: [0.3, 0.1], link: true }],
    setpieces: [{ kind: 'convoy', on: 0 }, { kind: 'laststand', at: [0.416, 0.45] }],
    special: {
      minemouth: { at: [0.5, 0.015] }, conveyor: [[0.44, 0.042], [0.38, 0.072], [0.344, 0.18]],
      slag: [[0.38, 0.192, 150, 26], [0.632, 0.18, 170, 30], [0.572, 0.468, 130, 22], [0.25, 0.7, 170, 28], [0.75, 0.8, 160, 26]],
    },
    water: { lakes: 0, rivers: 0 },
  },
}, () => T.maps.nights);

/** Walls with gates and what stands around these (sim/worldgen/stronghold.js); where the lines run is DEFENCE's and BREACH's business. */
export const STRONGHOLD = {
  cliffR: [70, 100], jitter: 0.12,
  way: 300, // half-width of the open ground in front of a gate and around the mast
  // [beside the gate's middle, behind the wall]
  yard: { bunker: [215, 205], sandbags: { x: [70, 150], y: 96 }, lamp: [150, 130], stores: [300, 260], litter: 9 },
  // cover: [beside the gate's middle, in front of the wall, length]; arches of ribs: so far beside the middle, at these distances in front of
  // the wall and behind it, and `apart` along the way from the next line's gates
  approach: {
    cover: [[-230, 400, 120], [230, 400, 120], [0, 610, 180]], litter: 10, clear: 560, arches: { off: 285, apart: 650, at: [250, 530, 810, -330, -610] },
  },
  barricade: { hw: 27, hh: 8, height: 16, style: 'barricade', shots: false }, // a piece of those a camp is given (BREACH.camps)
};

// ---------- skirmish ----------

/** Arena sizes for skirmish (square). */
export const SKIRMISH_SIZES = { small: 3600, medium: 4800, large: 6000 };
/** Swarm bases (their sizes) per arena size. */
export const SKIRMISH_BASES = { small: ['medium', 'small'], medium: ['large', 'medium', 'small'], large: ['large', 'medium', 'small', 'small'] };

/** Choices the skirmish menu offers; 'random' picks per map. */
export const SKIRMISH_OPTIONS = {
  biome: ['random', 'ashplain', 'township', 'badlands', 'farmland', 'industrial', 'metro', 'frost', 'hive'],
  settlement: ['random', 'village', 'farmstead', 'town', 'city', 'industrial', 'outpost', 'mining', 'ruins'],
  size: ['small', 'medium', 'large'],
  weather: ['random', 'clear', 'ash', 'rain', 'snow', 'fog', 'storm'],
  time: ['random', 'dusk', 'night', 'predawn'],
};

/** Set pieces a skirmish picks two or three of, besides the landmarks of its country. */
export const SKIRMISH_SETPIECES = {
  ashplain: ['dropship', 'laststand', 'convoy'], township: ['barricade', 'bus', 'convoy'], badlands: ['convoy', 'laststand', 'dropship'],
  farmland: ['convoy', 'laststand'], industrial: ['convoy', 'laststand', 'barricade'], metro: ['barricade', 'bus', 'bus', 'convoy', 'laststand'],
  frost: ['dropship', 'laststand', 'convoy'], hive: ['dropship', 'laststand', 'convoy'],
};

/** Skirmish: how far the main settlement sits from the start, in its own radii (small sites stand beside the player). */
export const SKIRMISH_SITE_OFFSET = { city: 0, town: 0, industrial: 0, village: 0.7, farmstead: 1.3, outpost: 1.4, mining: 1.3, ruins: 1.1 };

/** Main settlement radius per type as a share of the arena size (skirmish), clamped by its template radius. */
export const SKIRMISH_SITE_R = { city: 0.5, town: 0.3, industrial: 0.28, village: 0.2, farmstead: 0.14, outpost: 0.1, mining: 0.13, ruins: 0.15 };
