// Shared world vocabulary: the ids every module agrees on. Tuning for each id lives beside its users' numbers
// (worldgen.js for generation, maps.js for collision/destruction, render.js / visuals.js / fx.js for looks, audio in audio.js).

/** Biomes: the look and generation recipe of a whole battlefield. */
export const BIOMES = ['ashplain', 'township', 'badlands', 'farmland', 'industrial', 'metro', 'frost', 'hive'];

/** Settlement types worldgen can lay out (roads, buildings, yards, props). */
export const SETTLEMENTS = ['outpost', 'village', 'town', 'city', 'industrial', 'farmstead', 'mining', 'ruins'];

/** Weather and time of day (render, audio; storm also drives sim lightning). */
export const WEATHER = ['clear', 'ash', 'rain', 'snow', 'fog', 'storm'];
export const TIME_OF_DAY = ['dusk', 'night', 'predawn'];

/** Ground surface ids stored per cell in map.surface.data (Uint8). Index = id. */
export const SURFACE = ['ash', 'grass', 'dirt', 'field', 'asphalt', 'concrete', 'sand', 'rock', 'snow', 'mud', 'gravel', 'shallow', 'water', 'ice', 'bridge'];
export const SURFACE_ID = Object.fromEntries(SURFACE.map((k, i) => [k, i]));

/** Road kinds in map.roads (rail is a road kind so worldgen can route it the same way). */
export const ROAD_KINDS = ['highway', 'street', 'dirt', 'rail'];

/**
 * Obstacle kinds (collision). shape is fixed per kind. destructible kinds carry hp in config/maps.js OBSTACLE_TUNING.
 * `style` on an obstacle picks a visual variant (render decides the look; unknown styles draw the kind's default).
 */
export const OBSTACLE_SHAPES = {
  // nature
  rock: 'circle', cliff: 'circle', tree: 'circle', bush: 'circle', boulder: 'circle', mesa: 'circle', icewall: 'box',
  // homes and shops
  house: 'box', barn: 'box', church: 'box', shop: 'box', apartment: 'box', highrise: 'box', building: 'box', ruin: 'box',
  greenhouse: 'box', kiosk: 'box', gasstation: 'box',
  // tall round things
  silo: 'circle', watertower: 'circle', tank: 'circle', tower: 'circle', pylon: 'circle', turbine: 'circle', chimney: 'circle',
  // industry and transport
  warehouse: 'box', factory: 'box', crane: 'box', piperack: 'box', wagon: 'box', container: 'box', rig: 'box', conveyor: 'box',
  minemouth: 'box', wreck: 'box', car: 'box', bus: 'box', truck: 'box',
  // walls and cover
  wall: 'box', fence: 'box', sandbag: 'box', bunker: 'box', watchtower: 'box', crate: 'box', haystack: 'circle', billboard: 'box',
  // grown by the swarm: rib is one foot of an arch over a way (only the foot stands in it), scutes a low row of plates to hide behind
  spire: 'circle', eggs: 'circle', rib: 'circle', scutes: 'box',
};

/**
 * What each obstacle kind is made of, and the styles that are made of something else: what breaks off it (`FX.materials`) and how it sounds
 * (`SOUND.materials`) both follow from this.
 */
export const OBSTACLE_MATERIAL = {
  kind: {
    rock: 'rock', cliff: 'rock', boulder: 'rock', mesa: 'rock', icewall: 'ice', tree: 'wood', bush: 'foliage', haystack: 'hay',
    house: 'brick', barn: 'wood', church: 'stone', shop: 'brick', apartment: 'concrete', highrise: 'concrete', building: 'concrete',
    ruin: 'brick', greenhouse: 'glass', kiosk: 'metal', gasstation: 'metal', silo: 'metal', watertower: 'metal', tank: 'metal',
    tower: 'metal', pylon: 'metal', turbine: 'metal', chimney: 'brick', warehouse: 'metal', factory: 'metal', crane: 'metal',
    piperack: 'metal', wagon: 'metal', container: 'metal', rig: 'metal', conveyor: 'metal', minemouth: 'rock', wreck: 'metal',
    car: 'metal', bus: 'metal', truck: 'metal', wall: 'concrete', fence: 'wood', sandbag: 'sand', bunker: 'concrete',
    watchtower: 'wood', crate: 'wood', billboard: 'metal', spire: 'chitin', eggs: 'ichor', rib: 'chitin', scutes: 'chitin',
  },
  style: {
    house: { cottage: 'wood', timber: 'wood', prefab: 'metal', farmhouse: 'wood' }, barn: { metal: 'metal' }, church: { wood: 'wood' },
    apartment: { brick: 'brick' }, highrise: { glass: 'glass' }, ruin: { concrete: 'concrete', stone: 'stone' }, warehouse: { brick: 'brick' },
    factory: { smelter: 'brick' }, silo: { cement: 'concrete' }, wall: { stone: 'stone', brick: 'brick' }, fence: { chain: 'metal', barbed: 'metal' },
    bunker: { sandbag: 'sand' },
  },
};

/** The material of an obstacle (concrete for what is no obstacle, like a structure of a mission). */
export const obstacleMaterial = (kind, style) => OBSTACLE_MATERIAL.style[kind]?.[style] ?? OBSTACLE_MATERIAL.kind[kind] ?? 'concrete';

/** Decor kinds (no collision, drawn only). */
export const DECOR_LIST = [
  'lamp', 'barrel', 'debris', 'stump', 'sign', 'cable', 'grass', 'rubble', 'crop', 'flowers', 'bench', 'hydrant',
  'trafficlight', 'mailbox', 'trash', 'puddle', 'neon', 'powerpole', 'haybale', 'log', 'skeleton', 'cone', 'tire', 'reeds',
  'egg', 'resin', 'root', 'husk',
];

/** Zone kinds in map.zones (named areas for HUD popups, minimap labels, audio ambience). */
export const ZONE_KINDS = [...SETTLEMENTS, 'forest', 'lake', 'river', 'field', 'canyon', 'hill', 'wasteland'];

/** Visual variants per kind (obstacle.style / decor.style). Worldgen picks from these; render draws each one. */
export const STYLES = {
  house: ['cottage', 'timber', 'brick', 'prefab', 'farmhouse'],
  barn: ['red', 'metal'],
  church: ['stone', 'wood'],
  shop: ['diner', 'store', 'garage', 'pharmacy', 'bar'],
  apartment: ['panel', 'brick', 'balcony'],
  highrise: ['glass', 'concrete', 'tiered'],
  building: ['office', 'block', 'hall', 'clinic'],
  ruin: ['brick', 'concrete', 'stone'],
  warehouse: ['metal', 'brick', 'hangar'],
  factory: ['plant', 'refinery', 'smelter'],
  tank: ['fuel', 'water', 'gas'],
  silo: ['grain', 'cement'],
  tree: ['pine', 'broad', 'birch', 'dead', 'snowpine'],
  bush: ['green', 'dry', 'snow'],
  rock: ['ash', 'red', 'granite', 'ice'],
  car: ['sedan', 'hatch', 'pickup', 'van', 'police'],
  truck: ['cargo', 'tanker', 'military'],
  wagon: ['box', 'tanker', 'hopper', 'flat'],
  fence: ['wood', 'chain', 'picket', 'barbed'],
  wall: ['concrete', 'stone', 'brick', 'barrier', 'barricade'],
  bunker: ['concrete', 'sandbag'],
  billboard: ['ad', 'warning', 'colony'],
  container: ['red', 'blue', 'green', 'rust', 'white'],
  crop: ['wheat', 'corn', 'cabbage', 'dead'],
  neon: ['pink', 'cyan', 'amber', 'green'],
};

/** Supply caches worldgen hides in settlements (map.caches); the sim grants the reward on touch. */
export const CACHE_KINDS = ['salvage', 'ammo', 'medkit', 'intel'];
