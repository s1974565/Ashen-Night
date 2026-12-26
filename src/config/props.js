// Static and dynamic prop looks: buildings, nature, street furniture, vehicles, structures, bridges, destruction,
// smoke and fire. Colours are sRGB hex; heights and sizes in sim units (~10 cm).
export const PROPS = {
  tile: 1200, // static props are merged per material in square chunks this big (frustum culling per chunk)
  wideTiles: 2, // pieces without a shadow (flat paint, light cones) go to chunks this many tiles a side
  blink: { period: 1.6, on: 0.18, color: 0xff3424 },
  windowLit: 0.2, // share of windows that are lit when map.time is unknown
  window: { color: 0xffb35c, intensity: 1.35 },
  lamp: { color: 0xffc27a, height: 70, coneSpread: 0.42, coneGain: 0.14, // light cone radius / pole height, cone brightness
    // street lamp types picked per pole: sodium, warm LED, cool LED, old mercury; weights; share of dead lamps
    kinds: [0xffa654, 0xffd2a0, 0xe4ecff, 0xd8f0e0], weights: [0.45, 0.25, 0.2, 0.1], dead: 0.12 },
  halo: { size: 0.7, alpha: 0.65 }, // every glow halo is scaled by these (restrained bloom)
  smoke: { max: 420, rate: 14, life: 5, rise: 46, size: [18, 110], color: 0x5e5c5a, alpha: 0.45 },
  wind: [16, 0, 7], // drift of smoke and fire (units/s, three.js X Y Z) when the map has no weather.wind
  fire: { max: 280, rate: 30, life: 0.8, rise: 60, size: [30, 8], color: 0xff7a2a, alpha: 0.9, glow: 1.6 },
  // damaged obstacles: smoke above `smokeAbove` damage, fire above `fireAbove`; `range`: only plumes near the camera are fed
  // (structures and trucks: below these shares of their hp); plume and light: place and size by the object's height and radius
  damage: { smokeBelow: 0.6, fireBelow: 0.3, smokeAbove: 0.45, fireAbove: 0.75, range: 2600,
    plume: { height: 0.9, spread: 0.7, maxSpread: 90, base: 0.3 }, light: { height: 0.6, intensity: 1.2, distance: 1.1 } },
  // A hit lights the whole object up for a moment (fade: per second): fully when it takes `full` of the object's hp at once, so a burst
  // on a tall building hardly shows and a car jumps; `structure`: what is defended or attacked answers this much to every hit, and everything that goes down
  flash: { color: 0xff6a4a, intensity: 1, fade: 14, full: 0.4, structure: 0.7 },
  turbine: { speed: 2.4 },
  // The gates of the defence and of the swarm's walls (render/props/gates.js, gatecurtain.js). Units; gains are brightness of the additive light.
  gate: {
    pylon: { outside: 12, height: 156, foot: 40, spread: 26, rubble: { hw: 46, hh: 42, height: 26 } }, // outside: past the end of the opening
    curtain: {
      height: 132, segments: 12, colors: { full: 0x2f9dff, mid: 0xffa80a, low: 0xff2a14 },
      turns: [[0.2, 0.34], 0.5], blend: 0.12, // shares of its hp: red up to [0], amber from [1]; amber up to the second, then `blend` more to blue
      cell: 17, line: 0.045, fill: 0.02, mesh: [0.036, 0.19], // hexagons: width, line (share of it), veil; line brightness low down and at the top
      scan: { gap: 66, speed: 0.22, gain: 0.07 }, rim: { top: 0.9, foot: 0.55, side: 0.9 },
      ripple: { every: 0.45, life: 0.7, speed: 300, width: 16, height: 34, gain: 0.05, mesh: 0.5 }, // every: s between two at least
      standby: 0.35, flicker: 0.45, ease: 2.5, near: [20, 110], // near: fades out this close to the eye, so nobody is blinded walking through
      ground: { reach: 70, lift: 2.5, gain: 0.3, fade: 20 },
    },
    gauge: { width: 9, from: 46, to: 136, out: 18.6, steps: 10, dim: 0.05, gain: 0.55 },
    fall: { masts: [0, 0.3], dur: 1.5, curtain: 0.9, flare: 1.6 }, // s until each mast goes, how long it takes, life of the bursting curtain
    smoke: { worn: 0.5, wornFire: 0.5, settle: 30, last: 0.25, fire: 0.8 },
    light: { height: 70, intensity: 0.55, distance: 1.1 },
    /**
     * The swarm's own (world.barriers), fed by furnaces that have to show through them: colours, strength × the light of the mesh, near: how
     * much of it is left right before the eye (nobody walks through one that stands), touch: units from it within which somebody leans on it;
     * sealed: while its line's turn has not come, how far a sheet hides what is behind, the sheet's light and its shade (× the colour); lag: s
     * the other gates of a line hold on after the one that opened. lamps: iron spikes with an ember on every `every`-th cliff of the wall (off:
     * how far from its line a cliff may stand; foot × its height, over: units above it), which go down one after another, `speed` units a second.
     */
    hostile: {
      colors: { full: 0xff7a1c, mid: 0xff5212, low: 0xff2c10 },
      strength: 1.25, near: 0.6, touch: 80,
      sealed: { cover: 0.84, gain: 0.2, shade: 0.05 },
      lag: 0.35,
      lamps: { every: 2, off: 45, foot: 0.7, over: 64, size: 13, halo: 150, color: 0xff6a24, speed: 1900, dur: 0.9, tilt: 0.7 } },
  },
  clinicSign: 0x5ff0dc,
  homing: { color: 0x46d8ff, light: 0.5, ring: 1.2 }, // the big relay at the end of the defence
  // sparks: bursts from pylon insulators and damaged structures (every: mean seconds between bursts, range: only near the camera)
  spark: { max: 220, every: 2.6, count: 9, life: 0.7, rise: 70, scatter: 120, gravity: 260, size: [5, 1.5], color: 0xbfe4ff, alpha: 1, glow: 3, range: 2200 },
  // neon boards and wall signs: glyph-like strokes on a dark board
  neon: { chance: 0.45, colors: [0xff4fa8, 0x45e6ff, 0xffa63a, 0x9dff5c],
    styles: { pink: 0xff4fa8, cyan: 0x45e6ff, amber: 0xffa63a, green: 0x9dff5c } },
  roofBeaconAbove: 240, // buildings at least this tall get a blinking roof light
  truck: { headlight: 0xfff1c8, beamLength: 260, scale: 1 },
  wreck: { fireLight: 0xff7a30, flicker: 9 },
  bridge: { extra: 70, side: 22, deck: 7, pillarEvery: 140, lampEvery: 160, railHeight: 11, girder: 16 },

  // ---------- shading (render/props/shader.js) ----------
  // surfaces: [colour, roughness, metalness, pattern]; pieces tint the colour. Patterns are drawn in the fragment shader.
  surfaces: {
    plaster: [0xb5ab9b, 0.92, 0, 'plain'], plasterWin: [0xb5ab9b, 0.92, 0, 'winPlaster'],
    brick: [0x8a4a37, 0.9, 0, 'brick'], brickWin: [0x8a4a37, 0.9, 0, 'winBrick'],
    siding: [0x8b9ca3, 0.85, 0, 'siding'], plank: [0x6b5038, 0.86, 0, 'plank'], timber: [0x4a3626, 0.88, 0, 'plank'],
    shingle: [0x3b3537, 0.9, 0, 'shingle'], tile: [0x8c4532, 0.8, 0, 'tile'], roofMetal: [0x5f666e, 0.5, 0.5, 'corrugated'],
    corrugated: [0x7b838a, 0.55, 0.45, 'corrugated'], concrete: [0x85827b, 0.92, 0, 'plain'], concreteDark: [0x53514d, 0.93, 0, 'plain'],
    panel: [0x9a968c, 0.9, 0, 'panel'], panelWin: [0x9a968c, 0.9, 0, 'winPanel'], officeWin: [0x7d7f80, 0.8, 0.05, 'winOffice'],
    curtain: [0x26303a, 0.12, 0.75, 'curtain'], stone: [0x7b766c, 0.9, 0, 'stone'], stoneWin: [0x7b766c, 0.9, 0, 'winStone'],
    metal: [0x5a626b, 0.55, 0.55, 'metal'], metalDark: [0x2f3339, 0.6, 0.5, 'metal'], metalLight: [0x9aa3ac, 0.45, 0.55, 'metal'],
    steel: [0xc4c9cd, 0.4, 0.55, 'metal'], rust: [0x7a4529, 0.85, 0.25, 'rust'], paint: [0xffffff, 0.5, 0.15, 'plain'],
    glass: [0x0c131c, 0.08, 0.85, 'plain'], window: [0x0c131c, 0.12, 0.75, 'litwin'], shopfront: [0x0c131c, 0.1, 0.75, 'shopfront'],
    wood: [0x6b5038, 0.85, 0, 'plank'], bark: [0x3a2e24, 0.95, 0, 'bark'], birch: [0xcfcabd, 0.8, 0, 'birch'],
    foliage: [0x3e5634, 0.85, 0, 'foliage'], needles: [0x2c4630, 0.88, 0, 'foliage'], dry: [0x6e6238, 0.9, 0, 'foliage'],
    leaf: [0x46603a, 0.75, 0, 'leaf'], needle: [0x34482f, 0.8, 0, 'needle'], twig: [0x4a3e32, 0.95, 0, 'bark'],
    crop: [0x7d8a3e, 0.85, 0, 'crop'], hay: [0xb59a55, 0.95, 0, 'hay'], canvas: [0x4c5a40, 0.9, 0, 'canvas'],
    sandbag: [0x8a7b5a, 0.95, 0, 'sandbag'], rock: [0x6e6d6a, 0.88, 0.02, 'rock'], asphalt: [0x2b2a2b, 0.85, 0, 'plain'],
    rubber: [0x161617, 0.8, 0, 'plain'], hazard: [0xd8ae2e, 0.6, 0.1, 'stripes'], snow: [0xdfe6ee, 0.8, 0, 'plain'],
    soil: [0x4a3c30, 0.97, 0, 'plain'], rubble: [0x5d5952, 0.95, 0, 'rock'], charred: [0x171615, 0.95, 0.1, 'plain'],
    bone: [0xcdc5b0, 0.7, 0, 'plain'], ice: [0xaabdc6, 0.18, 0.05, 'rock'], chain: [0x9aa3ab, 0.5, 0.6, 'chainlink'],
    // grown by the swarm
    chitin: [0x6e4644, 0.42, 0.1, 'plain'], sinew: [0x8a6a5c, 0.6, 0, 'bark'], eggshell: [0xa09a68, 0.38, 0, 'plain'], resin: [0x6a5a20, 0.14, 0.1, 'plain'],
    billboard: [0xffffff, 0.6, 0, 'billboard'], ceramic: [0xe8e6e0, 0.25, 0, 'plain'],
    // glows: emissive (colour x intensity), drawn in the same material so they cost no extra draw calls
    lamp: [0xffc27a, 0, 0, 'glow', 5], warmGlow: [0xffb35c, 0, 0, 'glow', 2.4], coolGlow: [0xcfe4ff, 0, 0, 'glow', 2.6],
    neon: [0xffffff, 0, 0, 'neon', 3.2], beacon: [0xff3424, 0, 0, 'blink', 6], headlight: [0xfff1c8, 0, 0, 'glow', 3],
    tail: [0xff3020, 0, 0, 'glow', 2.6], medical: [0x5ff0dc, 0, 0, 'glow', 2.2], allyGlow: [0x46d8ff, 0, 0, 'glow', 3.2],
    enemyGlow: [0xff7a1f, 0, 0, 'glow', 3.4], traffic: [0xffffff, 0, 0, 'traffic', 4], screen: [0xffffff, 0.3, 0, 'billboard', 1.4],
    fireGlow: [0xff7a2a, 0, 0, 'glow', 3], cacheGlow: [0x59e6ff, 0, 0, 'pulse', 3.4],
    hiveGlow: [0x8ca62c, 0, 0, 'glow', 0.32], broodGlow: [0xb4c84a, 0, 0, 'pulse', 1.1],
  },
  // procedural pattern scales (units): brick course, siding board, rib pitch, panel grid, roof rows, plank width
  pattern: { brick: [5, 2], siding: 2.6, rib: 2.2, panel: [36, 28], shingle: [4, 2.8], tile: [3.6, 3.2], plank: 3.4, stone: [9, 5],
    bump: 0.55, // bump strength of the patterns
    // facade windows: [spacing, floor height, window width, window height, sill height] per facade pattern
    windows: { winPlaster: [26, 30, 12, 15, 9], winBrick: [24, 30, 10, 16, 9], winStone: [28, 34, 9, 18, 11],
      winPanel: [22, 28, 12, 13, 9], winOffice: [14, 32, 12, 17, 8], curtain: [9, 32, 8, 26, 3] },
    winAA: [0.25, 0.7], // window grid fades to its average colour when one cell covers fewer pixels than this
    tvShare: 0.12, // share of lit windows with a flickering bluish screen
    winColors: [0xffa45a, 0xffc386, 0xffdcb4, 0xe4ecff], // lit window tints: 2700 K, 3000 K, 3800 K, cool fluorescent
    // interior mapping behind lit glass: room depth, curtain share, blind share (offices), brightness spread [min, max]
    room: { depth: 26, curtains: 0.45, blinds: 0.5, spread: [0.3, 1.25], flicker: 0.02, recess: 2.2 },
    officeFloors: 1.4, // offices light whole floors: share of floors lit = lit share x this
    bevel: 0.7, // width (units) of the fake rounded vertical edges on box faces
  },
  // windows lit by time of day (map.time); a map without a time uses windowLit
  litByTime: { dusk: 0.24, night: 0.16, predawn: 0.08 },
  // weathering on walls: dirt rising from the ground (height), streak strength, height AO (height, darkest), eave shadow
  weather: {
    dirt: [26, 0.62], dirtColor: 0x4a3f33, streaks: 0.22, ao: [70, 0.8], eave: [9, 0.72], edgeWear: 0.18,
    moss: { township: 0.35, farmland: 0.45, frost: 0.1, metro: 0.12, industrial: 0.05 },
  },
  // texture library layers (render/textures.js) packed into two texture arrays for the prop shader; size: layers in use by quality
  // (0 = procedural only; their pixels come from the library); surfaces map prop surfaces to layers; replace: patterns whose own look the texture replaces
  textures: {
    layers: [
      'plaster', 'brick', 'siding', 'concrete', 'roofTile', 'roofMetal', 'wood', 'metal', 'paintedMetal', 'rust', 'bark', 'rock', 'leaves',
      'fabric', 'asphalt',
    ],
    size: { low: 0, medium: 512, high: 1024 },
    detail: 0.55, // albedo variation where the texture only adds detail over a procedural pattern
    leafRepeat: 4, // leaf texture tiles across one leaf card
    strength: { paintedMetal: 0.3, plaster: 0.65, metal: 0.7, siding: 0.8 }, // per-layer texture strength (default 1)
    normal: 0.9,
    surfaces: { plaster: 'plaster', plasterWin: 'plaster', brick: 'brick', brickWin: 'brick', siding: 'siding', plank: 'wood', timber: 'wood',
      wood: 'wood', shingle: 'roofTile', tile: 'roofTile', roofMetal: 'roofMetal', corrugated: 'roofMetal', concrete: 'concrete',
      concreteDark: 'concrete', panel: 'concrete', panelWin: 'concrete', officeWin: 'concrete', stone: 'concrete', stoneWin: 'concrete',
      metal: 'metal', metalDark: 'metal', metalLight: 'metal', steel: 'metal', rust: 'rust', paint: 'paintedMetal', bark: 'bark',
      twig: 'bark', rock: 'rock', rubble: 'rock', charred: 'rock', canvas: 'fabric', sandbag: 'fabric', asphalt: 'asphalt', leaf: 'leaves', needle: 'leaves' },
    replace: ['plain', 'brick', 'siding', 'corrugated', 'tile', 'plank', 'metal', 'rust', 'canvas', 'rock', 'bark', 'winPlaster', 'winBrick'],
  },
  // biome cover on up-facing surfaces (snow, dust, ash) and grime: [colour, amount]
  cover: { frost: [0xe3eaf2, 0.9], badlands: [0xa6825a, 0.5], ashplain: [0x8b8b8d, 0.42], township: [0x77736c, 0.18],
    farmland: [0x7b7056, 0.15], industrial: [0x5d5a55, 0.3], metro: [0x6a6a6c, 0.15], hive: [0x5c5a34, 0.3],
    legacy: [0x7d7c7c, 0.28] },
  coverSnowWeather: 0.6, snowCover: [0.78, 0.8, 0.84], // extra cover when it is snowing, and its colour (linear)
  wetWeather: { rain: 1, storm: 1.2 }, // wetness (darker, glossier) per weather kind x intensity
  traffic: { period: 9, amber: 0.12 }, // traffic lights cycle green -> amber -> red; amber share of the cycle
  swayScale: 0.012, // wind sway: map wind speed (units/s) -> sway strength
  swayDefault: 0.25,

  // ---------- destruction (render/props/destruction.js) ----------
  // crumble: buildings sink and break apart (dur × √(height / refHeight), clamped to durScale); topple: tall thin things fall along
  // topple.dir; burst: vehicles hop, roll and burn
  collapse: {
    crumble: { dur: 1.6, refHeight: 150, durScale: [0.7, 2.2], tilt: 0.22, spread: 0.32, shake: 1.8, smallDur: 0.6, smallBelow: 40 },
    topple: { dur: 1.35, refHeight: 200, durScale: [0.7, 1.6], linger: 6, sink: 2.5,
      kinds: ['tree', 'watertower', 'pylon', 'turbine', 'chimney', 'crane', 'silo', 'spire', 'rib'], lying: ['tree'] }, // lying: stay where they land
    burst: { dur: 0.9, hop: 16, roll: 0.42, kinds: ['car', 'bus', 'truck', 'wreck'] },
    appear: { dur: 0.9, crumbleDelay: 0.55, toppleDelay: 1.1, burstDelay: 0.5 }, // rubble rises while the object goes down (delays × its duration)
    raise: { dur: 0.7, apart: 0.08 }, // what a camp is given comes up out of the ground, one piece after another
    // seconds a fresh rubble pile smokes / burns (plainFire: share of it for kinds that are not explosive); rate: smoke at the
    // start and the end; never: kinds that leave no smoke; height, spread × the pile's
    smolder: { smoke: 25, fire: 9, plainFire: 0.4, rate: [1, 0.3], fireRate: 0.8, height: 0.8, spread: 0.8, maxSpread: 120,
      light: { height: 20, intensity: 1.3, distance: 1.2 }, never: ['tree', 'bush', 'fence', 'pylon', 'sandbag', 'crate', 'kiosk', 'wall', 'spire', 'eggs', 'rib', 'scutes'] },
    forget: 10, // seconds a collapse waits for its rubble entry
    poll: 0.2, // seconds in which every obstacle's hp is polled once (for damage without an event)
    // rubble is written into preallocated meshes ("pages") per chunk: pages made while loading and vertices per page, per kind;
    // pileRoom: vertices the builder reserves for one pile;
    // piles modelled per frame at least, and frames in which a backlog is roughly worked off (a pile is always ready before it rises)
    rubble: { pages: { lit: 6, flat: 4 }, room: { lit: 16384, flat: 4096 }, pileRoom: 4096, perFrame: 2, spread: 12 },
  },

  // ---------- instancing (render/props/instances.js) ----------
  // repeated small things are InstancedMesh templates; cull + LOD at most every `every` s, once the camera moved by `moved` or
  // turned past the cosine `turned`, and at least `stale` s after that is due; margin: added to each bounding radius. dist: [full detail, low detail / hide]
  instances: { every: 0.18, moved: 30, turned: 0.985, stale: 1, margin: 60, decorRadius: 20,
    lod: { tree: [1700, 7000], bush: [1400, 3600], crop: [1300, 3000], vehicle: [1500, 5200], small: [700, 1900], lamp: [1600, 5200] } },

  // per renderer quality: lod scales the instance LOD ranges, bump turns on pattern relief, cones the additive lamp cones
  // cards: leaf-card trees and bushes (else the cheaper blob canopies); interior: window interior mapping and recesses
  quality: { low: { lod: 0.6, bump: false, cones: false, cards: false, interior: false },
    medium: { lod: 0.85, bump: true, cones: true, cards: true, interior: true }, high: { lod: 1, bump: true, cones: true, cards: true, interior: true } },

  // ---------- light pool (render/props/lights.js) ----------
  lightPool: { color: 0xffb46a, intensity: 650, distance: 520, decay: 1.5, retarget: 0.25, range: 1800 },
  // sink: seconds a taken cache takes to go under
  cache: { colors: { salvage: 0xffb347, ammo: 0xffe066, medkit: 0x5ff0dc, intel: 0x9d8cff }, pulse: 2.2, beam: 70, height: 30, sink: 0.35 },
  // foliage: per-instance canopy tints (multiplied over each cluster's own colour) and cluster colours per tree / bush style
  foliage: {
    tints: { broad: [0xffffff, 0xeef2d8, 0xdfe6c4, 0xf4e6b8], birch: [0xffffff, 0xf2f0c8, 0xe6ecc0, 0xfff0b0],
      pine: [0xffffff, 0xe4ece0, 0xd2dccc], snowpine: [0xffffff, 0xdce4dc], green: [0xffffff, 0xe6ecd0, 0xd8e0c0], dry: [0xffffff, 0xe8dcc0],
      snow: [0xffffff] },
    leaves: { broad: [0x4a6a34, 0x557538, 0x5e7a3a, 0x46602f], birch: [0x7a9640, 0x8aa246, 0x96a84a, 0x6e8a3c],
      pine: [0x2f4a30, 0x35502f, 0x2a422c], green: [0x405c30, 0x4a6634, 0x3a5230], dry: [0x7a6c44, 0x857650, 0x6e6440], snow: [0x2e4a34, 0x34503a] },
  },
  // what the swarm grows (render/props/hive.js). tones: of the shells, bone: of the ribs; half sizes and height the instanced models are made at;
  // the rib: how far it reaches over the way, how far it swings out first
  hive: {
    tones: [0xffffff, 0xc8b4c0, 0xe6d8c4, 0xb4a4b4], shells: [0xffffff, 0xe8dcc0, 0xd8dcb0], bone: 0xf0dcc8, husk: 0xc8a488,
    spire: { W: 28, D: 28, H: 300 }, eggs: { W: 26, D: 26, H: 33 }, rib: { W: 18, D: 18, H: 300, reach: 272, belly: 70 },
  },
  // object slots (state texture): decor that sways gets one each, so the sway is measured from its own foot
  slots: { swayDecor: ['crop', 'grass', 'reeds', 'flowers'], swayHeight: 24, spare: 96 },
  bucketRoom: 8192, // vertices reserved per chunk and kind before its models are known
  // for map entries that name no height
  defaultHeight: { rock: 60, cliff: 220, building: 70, ruin: 50, wall: 28, fence: 24, tower: 260, tree: 150, wreck: 26, crate: 22,
    container: 26, pylon: 300, rig: 260, conveyor: 70, minemouth: 140, house: 70, car: 16, other: 40 },
  // per-biome default looks when an obstacle has no style
  biomeStyles: {
    frost: { tree: 'snowpine', bush: 'snow', rock: 'ice', house: 'timber' },
    badlands: { tree: 'dead', bush: 'dry', rock: 'red', house: 'prefab' },
    ashplain: { tree: 'dead', bush: 'dry', rock: 'ash' },
    farmland: { tree: 'broad', house: 'farmhouse' },
    township: { tree: 'birch', house: 'cottage' },
    hive: { cliff: 'chitin', rock: 'chitin', boulder: 'chitin', tree: 'dead', bush: 'dry', house: 'prefab' },
  },
};
