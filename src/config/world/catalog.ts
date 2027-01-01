// Shared world vocabulary: the ids every module agrees on. Tuning for each id lives beside its users' numbers
// (worldgen.ts for generation, maps.ts for collision/destruction, render.ts / visuals.ts / fx.ts for looks, audio in audio.ts).

/** Biomes: the look and generation recipe of a whole battlefield. */
export const BIOMES = ['ashplain', 'township', 'badlands', 'farmland', 'industrial', 'metro', 'frost', 'hive'];

/** Settlement types worldgen can lay out (roads, buildings, yards, props). */
export const SETTLEMENTS = ['outpost', 'village', 'town', 'city', 'industrial', 'farmstead', 'mining', 'ruins'];

/** Weather and time of day (render, audio). */
export const WEATHER = ['clear', 'ash', 'rain', 'snow', 'fog', 'storm'];
export const TIME_OF_DAY = ['dusk', 'night', 'predawn'];

/** Ground surface ids stored per cell in map.surface.data (Uint8). Index = id. */
export const SURFACE = ['ash', 'grass', 'dirt', 'field', 'asphalt', 'concrete', 'sand', 'rock', 'snow', 'mud', 'gravel', 'shallow', 'water', 'ice', 'bridge'];
export const SURFACE_ID = Object.fromEntries(SURFACE.map((surface, index) => [surface, index]));

/** Road kinds in map.roads (rail is a road kind so worldgen can route it the same way). */
export const ROAD_KINDS = ['highway', 'street', 'dirt', 'rail'];

/**
 * Obstacle kinds (collision). shape is fixed per kind. destructible kinds carry hp in config/world/maps.ts OBSTACLE_TUNING.
 * `style` on an obstacle picks a visual variant (render decides the look; unknown styles draw the kind's default).
 */
export const OBSTACLE_SHAPES: Record<string, 'circle' | 'box'> = {
  // nature
  rock: 'circle', cliff: 'circle', crag: 'circle', tree: 'circle', bush: 'circle', boulder: 'circle', mesa: 'circle', icewall: 'box',
  // homes and shops
  house: 'box', barn: 'box', church: 'box', shop: 'box', apartment: 'box', highrise: 'box', building: 'box', ruin: 'box',
  greenhouse: 'box', kiosk: 'box', gasstation: 'box',
  // tall round things
  silo: 'circle', watertower: 'circle', tank: 'circle', tower: 'circle', pylon: 'circle', turbine: 'circle', chimney: 'circle', coolingtower: 'circle',
  // industry and transport
  warehouse: 'box', factory: 'box', crane: 'box', piperack: 'box', wagon: 'box', container: 'box', rig: 'box', conveyor: 'box',
  minemouth: 'box', excavator: 'box', floodgate: 'box', dam: 'box', transformer: 'box', wreck: 'box', car: 'box', bus: 'box', truck: 'box',
  // walls and cover
  wall: 'box', fence: 'box', sandbag: 'box', bunker: 'box', watchtower: 'box', crate: 'box', haystack: 'circle', billboard: 'box',
  // grown by the swarm: pillar is the stump of one that held up its roof, rib is one foot of an arch over a way (only the foot stands in it), scutes a low row of plates to hide behind
  pillar: 'circle', spire: 'circle', eggs: 'circle', rib: 'circle', scutes: 'box',
};

/**
 * What each obstacle kind is made of, and the styles that are made of something else: what breaks off it (`FX.materials`) and how it sounds
 * (`SOUND.materials`) both follow from this.
 */
export const OBSTACLE_MATERIAL: { kind: Record<string, string>; style: Record<string, Record<string, string>> } = {
  kind: {
    rock: 'rock', cliff: 'rock', crag: 'rock', boulder: 'rock', mesa: 'rock', icewall: 'ice', tree: 'wood', bush: 'foliage', haystack: 'hay',
    house: 'brick', barn: 'wood', church: 'stone', shop: 'brick', apartment: 'concrete', highrise: 'concrete', building: 'concrete',
    ruin: 'brick', greenhouse: 'glass', kiosk: 'metal', gasstation: 'metal', silo: 'metal', watertower: 'metal', tank: 'metal',
    tower: 'metal', pylon: 'metal', turbine: 'metal', chimney: 'brick', warehouse: 'metal', factory: 'metal', crane: 'metal',
    piperack: 'metal', wagon: 'metal', container: 'metal', rig: 'metal', conveyor: 'metal', minemouth: 'rock', excavator: 'metal', floodgate: 'metal', dam: 'concrete', transformer: 'metal', coolingtower: 'concrete', wreck: 'metal',
    car: 'metal', bus: 'metal', truck: 'metal', wall: 'concrete', fence: 'wood', sandbag: 'sand', bunker: 'concrete',
    watchtower: 'wood', crate: 'wood', billboard: 'metal', pillar: 'rock', spire: 'chitin', eggs: 'ichor', rib: 'chitin', scutes: 'chitin',
  },
  style: {
    house: { cottage: 'wood', timber: 'wood', prefab: 'metal', farmhouse: 'wood', torn: 'wood', open: 'wood' }, barn: { metal: 'metal' }, church: { wood: 'wood' },
    apartment: { brick: 'brick' }, highrise: { glass: 'glass' }, ruin: { concrete: 'concrete', stone: 'stone' }, warehouse: { brick: 'brick' },
    factory: { smelter: 'brick' }, silo: { cement: 'concrete' }, wall: {
      stone: 'stone', brick: 'brick', plant: 'metal', plantgate: 'metal', inner: 'metal', bank: 'sand',
      rigcrane: 'metal', junk: 'wood'
    }, fence: { chain: 'metal', barbed: 'metal' },
    bunker: { sandbag: 'sand' }, sandbag: { shield: 'metal' }, crate: { locker: 'metal', shells: 'metal' }, building: { quarters: 'metal', repair: 'metal', motorpool: 'metal', tent: 'foliage' },
  },
};

/** The material of an obstacle (concrete for what is no obstacle, like a structure of a mission). */
export const obstacleMaterial = (kind: string, style?: string) => OBSTACLE_MATERIAL.style[kind]?.[style ?? ''] ?? OBSTACLE_MATERIAL.kind[kind] ?? 'concrete';

/** Decor kinds (no collision, drawn only). */
export const DECOR_LIST = [
  'lamp', 'barrel', 'debris', 'stump', 'sign', 'cable', 'grass', 'rubble', 'crop', 'flowers', 'bench', 'hydrant',
  'trafficlight', 'mailbox', 'trash', 'puddle', 'neon', 'powerpole', 'haybale', 'log', 'skeleton', 'cone', 'tire', 'reeds',
  'egg', 'resin', 'root', 'husk', 'shroud', 'vine', 'floodmast', 'doorlight', 'canopy', 'catenary', 'shed', 'platform', 'buffer', 'boards', 'shelter', 'campfire', 'aid', 'desk', 'cistern', 'leftbehind', 'leftcar', 'blaze', 'busstop', 'speaker', 'laundry', 'swings', 'bed', 'stopwreck', 'luggage',
];

/** Zone kinds in map.zones (kinds of ground, for the ambience and the radio). */
export const ZONE_KINDS = [...SETTLEMENTS, 'forest', 'lake', 'river', 'field', 'canyon', 'hill', 'wasteland'];

/** Visual variants per kind (obstacle.style / decor.style). Worldgen picks from these; render draws each one. */
export const STYLES: Record<string, string[]> = {
  pillar: ['grown', 'steel'],
  house: ['cottage', 'timber', 'brick', 'prefab', 'farmhouse', 'torn', 'open'],
  barn: ['red', 'metal'],
  church: ['stone', 'wood'],
  shop: ['diner', 'store', 'garage', 'pharmacy', 'bar'],
  apartment: ['panel', 'brick', 'balcony'],
  highrise: ['glass', 'concrete', 'tiered'],
  building: ['office', 'block', 'hall', 'clinic', 'command', 'quarters', 'mess', 'school', 'laundry', 'repair', 'tent', 'wing', 'guardhouse', 'motorpool'],
  ruin: ['brick', 'concrete', 'stone'],
  warehouse: ['metal', 'brick', 'hangar'],
  factory: ['plant', 'refinery', 'smelter', 'turbines'],
  tank: ['fuel', 'water', 'gas'],
  silo: ['grain', 'cement'],
  tree: ['pine', 'broad', 'birch', 'dead', 'snowpine'],
  bush: ['green', 'dry', 'snow'],
  rock: ['ash', 'red', 'granite', 'ice'], cliff: ['stone'], boulder: ['stone'],
  car: ['sedan', 'hatch', 'pickup', 'van', 'police'],
  truck: ['cargo', 'tanker', 'military', 'haul'],
  minemouth: ['ridge', 'great'],
  wagon: ['box', 'tanker', 'hopper', 'flat'],
  fence: ['wood', 'chain', 'picket', 'barbed'],
  wall: [
    'concrete', 'stone', 'brick', 'barrier', 'roadblock', 'barricade', 'roadTunnel', 'mineTunnel', 'rampart', 'gatehouse', 'bulwark', 'gatetower',
    'opengate', 'barbette', 'cradle', 'patch', 'plant', 'plantgate', 'inner', 'bank', 'rigcrane', 'solid',
    'junk', 'gunstand', 'scrapstand', 'powerbox'
  ],
  bunker: ['concrete', 'sandbag', 'shelter'],
  sandbag: ['bags', 'roadblock'],
  floodgate: ['wing', 'spur', 'head', 'back', 'pier', 'platform'], crag: ['brow', 'sheer'],
  crate: ['stores', 'locker', 'shells'],
  billboard: ['ad', 'warning', 'colony'],
  container: ['red', 'blue', 'green', 'rust', 'white'],
  crop: ['wheat', 'corn', 'cabbage', 'dead'],
  leftcar: ['dark', 'lit'],
  neon: ['pink', 'cyan', 'amber', 'green'],
};

/** Styles that stand only where they are asked for by name. */
const ASKED = ['shelter', 'locker', 'command', 'quarters', 'mess', 'school', 'laundry', 'repair', 'tent', 'shells', 'junk', 'torn', 'gunstand', 'scrapstand', 'powerbox', 'open', 'guardhouse', 'motorpool', 'roadblock', 'roadTunnel', 'mineTunnel'];
/** The styles to pick from for a thing of this kind that has none of its own, or undefined. */
export const usualStyles = (kind: string) => STYLES[kind]?.filter((style) => !ASKED.includes(style));

/** Supply caches worldgen hides in settlements (map.caches); the sim grants the reward on touch. */
export const CACHE_KINDS = ['salvage', 'ammo', 'medkit'];
