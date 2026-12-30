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
  steam: { max: 150, rate: 4.5, life: 9, rise: 58, size: [150, 420], color: 0x5c6674, alpha: 0.3, scatter: 22 }, // of the cooling towers, while the power station runs
  wind: [16, 0, 7], // drift of smoke and fire (units/s, three.js X Y Z) when the map has no weather.wind
  fire: { max: 280, rate: 30, life: 0.8, rise: 60, size: [30, 8], color: 0xff7a2a, alpha: 0.9, glow: 1.6 },
  // standing: how much of the damage something begins the night with shows; damaged obstacles: smoke above `smokeAbove` damage, fire above `fireAbove`; `range`: only plumes near the camera are fed
  // (structures and trucks: below these shares of their hp); plume and light: place and size by the object's height and radius
  damage: { standing: 0.5, smokeBelow: 0.6, fireBelow: 0.3, smokeAbove: 0.45, fireAbove: 0.75, range: 2600,
    plume: { height: 0.9, spread: 0.7, maxSpread: 90, base: 0.3 }, light: { height: 0.6, intensity: 1.2, distance: 1.1 } },
  // A hit lights the whole object up for a moment (fade: per second): fully when it takes `full` of the object's hp at once, so a burst
  // on a tall building hardly shows and a car jumps; `structure`: what is defended or attacked answers this much to every hit, and everything that goes down
  flash: { color: 0xff6a4a, intensity: 1, fade: 14, full: 0.4, structure: 0.7 },
  turbine: { speed: 2.4 },
  // The gates of the defence and of the swarm's walls (render/props/gates.js, gategauge.js). Units; gains are brightness of the additive light.
  gate: {
    pylon: { outside: 12, height: 156, foot: 40, spread: 26, rubble: { hw: 46, hh: 42, height: 26 } }, // outside: past the end of the opening
    // of its gauge and its light, by what it can still take: ours blue, amber, red, the swarm's orange to red. turns: red up to [0], amber from [1]; amber up to the second, then `blend` more to blue
    colors: { ours: { full: 0x2f9dff, mid: 0xffa80a, low: 0xff2a14 }, theirs: { full: 0xff7a1c, mid: 0xff5212, low: 0xff2c10 }, turns: [[0.2, 0.34], 0.5], blend: 0.12 },
    standby: 0.35, ease: 2.5, // strength of a gate's light while its line waits; how fast it follows
    /**
     * A flood door (doors.js), heights over the ground behind it. bed: of the river before it; leaf: how thick it is, how far before the line, its top when it is down and how far it is drawn up; sluice: how
     * high the river may run through under it; tower: of one leg how wide and deep, their height, from the front to the back one; truss: what the leaf hangs from; number: height of its numeral; clock: the
     * board with the seconds that are left (doorclock.js), the same on the `leaf` itself while everybody runs, `at` so high on it, `out` from its middle [toward the enemy, behind], and to both sides of that warning lights (`beacons`, one flash every `beat` s); ramp: the way up the hill (ramps.js): length of a slab, the joint between two, how far it lies over the ground, thickness of what it rests on, ribs across a
     * slab [wide, how far they stand out], height of its kerbs; the stair beside it: flights, steps of one, how long that is, height of the handrail, landings with a lamp on it; gauge: the bars of light on the inside of the parapet and across the leaf, share of the opening they take, heights over the bridge. fall: s until each goes.
     */
    door: {
      bed: -82, leaf: { thick: 14, x: 10, top: 98, lift: 190 }, sluice: 17, tower: { wide: 44, deep: 34, high: 356, back: 152 }, truss: { from: 300, high: 34, deep: 36 }, number: 112, paint: 0xe9e4d4, stripe: 0xd8912e,
      ramp: { slab: 39, joint: 0.7, over: 1.2, base: 46, ribs: 1, rib: [2.6, 0.7], kerb: 6, flights: 6, steps: 5, run: 17, rail: 10, lamps: [1, 3, 5] },
      clock: { at: 370, wide: 150, tall: 54, out: 6.4, bar: 7, leaf: { at: -36, wide: 210, tall: 75.6, out: [24, 12] }, beacons: { beside: 26, at: -66, size: 64, beat: 1.1 }, color: 0xffb03a, late: 0xff3a22, lateFrom: 6, shut: 0x46b4ff, gain: 2.6 },
      struck: { from: 0.04, bent: 9, swing: 13, beats: 5, time: 1.4 }, // a blow that takes more than `from` of its hull: it swings back by `swing` units, `beats` times in `time` s; bent: how far it is driven in by the time it gives way
      gauge: { share: 0.94, rail: { behind: 4.9, over: [5.5, 8.5], lean: 0.8 }, leaf: { before: 21, over: [-17, -13], lean: 0 } }, fall: { leaves: [0.15, 0.7], leaf: 0.3, dur: 1.7, truss: 0.2, bridge: 0.45, linger: 5 }, spread: 40,
    },
    gauge: { width: 9, from: 46, to: 136, out: 18.6, steps: 10, dim: 0.05, gain: 0.55 },
    fall: { masts: [0, 0.3], dur: 1.5, gauge: 0.9 }, // s until each mast goes, how long it takes, and until the gauges are gone
    smoke: { worn: 0.5, wornFire: 0.5, settle: 30, last: 0.25, fire: 0.8 },
    light: { height: 70, intensity: 0.55, distance: 1.1 },
    /**
     * The swarm's own (world.barriers). lag: s the other gates of a line hold on after the one that opened. lamps: iron spikes with an ember on every `every`-th cliff of the wall (off:
     * how far from its line a cliff may stand; foot × its height, over: units above it), which go down one after another, `speed` units a second.
     */
    hostile: {
      lag: 0.35,
      lamps: { every: 2, off: 45, foot: 0.7, over: 64, size: 13, halo: 150, color: 0xff6a24, speed: 1900, dur: 0.9, tilt: 0.7 } },
  },
  /**
   * The open-pit mine (render/props/mine.js). mouth: its opening (half its width, height), how far the tunnel goes on behind its block, units between
   * two steel sets, light of the glow at its end; seal: what grew across it, falls `after` s after the large base has (dur, tilt: how); wheel: of the excavator.
   */
  mine: {
    mouth: { block: 320, half: 200, height: 210, deep: 70, sets: 46, glow: 0.35, shade: { lights: [[0.97, 0.9], [0.8, 0.22], [0.6, 0.1], [0.4, 0.05], [0.2, 0.02]], alpha: 0.38, color: 0x060304, light: 0xff5a24 } },
    seal: { after: 3.6, dur: 3.4, tilt: 0.12, glow: [0.5, 1.1], skins: [0xff6a2c, 0xff5a22, 0xe8743a], flesh: 0xa8705c },
    wheel: { r: 88, buckets: 14 }, digger: { W: 340 }, // the size the excavator is modelled at
    mast: { height: 210, burning: 0.55, color: 0xffd9a0 }, // of floodlights; burning: share that still has light
    shroud: { flesh: [0x9a6458, 0x86564e, 0xa8745e], plates: [0xb48a80, 0x9a7068, 0xc89c88], glow: 0.6, sac: 0xffb27a },
  },
  /**
   * The great dam (render/props/dam.js). R: radius of the arch, height, foot and lean: how far the face stands out below and at the top; crown: thickness of the road; lengths: pieces
   * of it, `spill` those from / to so far from the middle that have a mouth (shut: which let nothing through); haze: spray in the light [z, y, size, alpha];
   * hall: the turbine hall. light (damlight.js): lamps along the foot and the crown, `every` so far, their strength, how fast it fades up the face, least light, lift:
   * height of a pour of concrete, haze: share of the fog that takes its light; shafts of light over the crown [z]. fall: the water, how far out it lands, its width there × a bay's, its pool, its spray.
   * burst: how it ends (event damBreaks): cracks run out from `at` [z, y], after `delay` s the hole there grows to `hole` within `open` s, what comes out lands `out` before it within `fill` s,
   * `width` [at the hole, where it lands], and floods the valley; dark: s until its lights are out; look: where one sees that from [beside, up, before it] and what one looks at.
   * clouds: they hang before its upper half [z, y, half as wide, high]. decks: walks with small lamps across the face, one every so far, their lamps `lamp` apart; marks: the metres painted on it, `at` z, numerals so high.
   */
  dam: {
    light: { off: 34, color: 0xdbe8f6, every: 226, foot: 0.4, crown: 0.17, fade: 1.9, least: 0.03, lift: 150, haze: 0.55,
      shafts: { at: [-960, -420, 420, 960], width: [22, 190], high: 7000, gain: 0.24 } },
    fall: { out: 300, width: [0.6, 1.3], speed: 3.2, color: 0xbcdcff, pool: 300, lift: 7,
      spray: { count: 90, near: 0.6, half: 1150, reach: 420, out: [40, 260, 120], size: [140, 420], life: 9, rise: 1, gain: 0.17 } }, // over the basin: `near`: share of it right where the water comes down, from out[0] over out[1] before the foot; the others from out[2] over `reach`
    clouds: { at: [[-1150, 2250, 1000, 520], [250, 2560, 1350, 520], [1200, 2000, 900, 460]], before: 260, gain: 0.3 },
    burst: { at: [0, 1350], hole: 520, open: 1.1, delay: 0.7, out: 1500, width: [420, 1500], sheets: 3, fill: 2.6, flood: { half: 900, from: 500, reach: 3400, speed: 900, lift: 34 }, spray: { half: 1500, high: 2300 },
      dark: 1.6, look: { from: [-620, 760, 3300], at: [0, 1500, 0] } },
    decks: { every: 400, lamp: 58 }, marks: { at: -330, high: 150 },
    R: 2900, height: 3400, foot: 330, lean: 80, crown: 60, lengths: 31, glow: 1.3, spill: { from: 4, to: 9, height: 150, shut: [8] }, haze: [[0, 420, 2300, 0.2], [-800, 620, 1900, 0.16], [800, 620, 1900, 0.16], [0, 1700, 3000, 0.1]], hall: { length: 940, deep: 170, high: 150, x: 390 },
  },
  clinicSign: 0x5ff0dc,
  homing: { color: 0x46d8ff, light: 0.5, ring: 1.2 }, // the big relay at the end of the defence
  // sparks: bursts from pylon insulators and damaged structures (every: mean seconds between bursts, range: only near the camera)
  spark: { max: 220, every: 2.6, count: 9, life: 0.7, rise: 70, scatter: 120, gravity: 260, size: [5, 1.5], color: 0xbfe4ff, alpha: 1, glow: 3, range: 2200 },
  // neon boards and wall signs: glyph-like strokes on a dark board
  neon: { chance: 0.45, colors: [0xff4fa8, 0x45e6ff, 0xffa63a, 0x9dff5c],
    styles: { pink: 0xff4fa8, cyan: 0x45e6ff, amber: 0xffa63a, green: 0x9dff5c } },
  roofBeaconAbove: 240, // buildings at least this tall get a blinking roof light
  /**
   * The convoy's carriers (render/props/convoy.js). L, W, H: length, half width and height of the roof; floor: of the body's underside; beam: length and width of a headlight's;
   * sheets [surface, tint]: what was welded on, in `along` places a side and `lots` lots, which come off one after another; shed: how one goes; exhaust: smoke of the
   * pipes at speed; shudder: units the engine shakes it; sag: how far a lost one leans (radians); driveOut: how far one drives on past the border, into the hall behind the gate (ARRIVAL).
   */
  carrier: {
    L: 98, W: 14, H: 35, floor: 6, headlight: 0xfff1c8, beam: [260, 17],
    paints: [0x8a7440, 0x4a5a48, 0x3d5468, 0x70443a, 0x8c8a80, 0x54604a],
    sheets: [['rust', 0xffffff], ['rust', 0xb8a088], ['metal', 0xa8a49a], ['metalDark', 0xc8c0b4], ['corrugated', 0xb09c84], ['steel', 0x8a8c88], ['paint', 0x55684e], ['paint', 0x8a6a34], ['roofMetal', 0xa88870]],
    bundles: [0xffffff, 0xc0a890, 0x9ab0c8], number: 0xe6dfc8, lots: 3, along: 6, shed: { dur: 0.8, tilt: 0.9 },
    exhaust: 0.32, shudder: 1.1, sag: 0.13, driveOut: 1400,
  },
  wreck: { fireLight: 0xff7a30, flicker: 9 },
  // What holds fuel (render/props/fuel.js): the worn red of its body and of its roof, its one white band, and the plate and flame of the sign for fire on it. Nothing else that size is red.
  fuel: { red: 0xd2301c, lid: 0xa82818, band: 0xe8e4da, plate: 0xf0b820, flame: 0x16130f },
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
    metal: [0x5a626b, 0.55, 0.55, 'metal'], metalDark: [0x2f3339, 0.6, 0.5, 'metal'], grate: [0x3a4149, 0.6, 0.5, 'grate'], metalLight: [0x9aa3ac, 0.45, 0.55, 'metal'],
    steel: [0xc4c9cd, 0.4, 0.55, 'metal'], rust: [0x7a4529, 0.85, 0.25, 'rust'], paint: [0xffffff, 0.5, 0.15, 'plain'], armour: [0xffffff, 0.55, 0.2, 'plain'], // of a new wall: smooth, no texture
    glass: [0x0c131c, 0.08, 0.85, 'plain'], window: [0x0c131c, 0.12, 0.75, 'litwin'], shopfront: [0x0c131c, 0.1, 0.75, 'shopfront'],
    wood: [0x6b5038, 0.85, 0, 'plank'], bark: [0x3a2e24, 0.95, 0, 'bark'], birch: [0xcfcabd, 0.8, 0, 'birch'],
    foliage: [0x3e5634, 0.85, 0, 'foliage'], needles: [0x2c4630, 0.88, 0, 'foliage'], dry: [0x6e6238, 0.9, 0, 'foliage'],
    leaf: [0x46603a, 0.75, 0, 'leaf'], needle: [0x34482f, 0.8, 0, 'needle'], twig: [0x4a3e32, 0.95, 0, 'bark'],
    crop: [0x7d8a3e, 0.85, 0, 'crop'], hay: [0xb59a55, 0.95, 0, 'hay'], canvas: [0x4c5a40, 0.9, 0, 'canvas'],
    sandbag: [0x8a7b5a, 0.95, 0, 'sandbag'], rock: [0x6e6d6a, 0.88, 0.02, 'rock'], asphalt: [0x2b2a2b, 0.85, 0, 'plain'],
    rubber: [0x161617, 0.8, 0, 'plain'], hazard: [0xd8ae2e, 0.6, 0.1, 'stripes'], snow: [0xdfe6ee, 0.8, 0, 'plain'], drift: [0xffffff, 0.95, 0, 'drift'],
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
  pattern: { grate: [5, 5], grateCover: 0.22, brick: [5, 2], siding: 2.6, rib: 2.2, panel: [36, 28], shingle: [4, 2.8], tile: [3.6, 3.2], plank: 3.4, stone: [9, 5],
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
      metal: 'metal', metalDark: 'metal', grate: 'metal', metalLight: 'metal', steel: 'metal', rust: 'rust', paint: 'paintedMetal', bark: 'bark',
      twig: 'bark', rock: 'rock', rubble: 'rock', charred: 'rock', canvas: 'fabric', sandbag: 'fabric', asphalt: 'asphalt', leaf: 'leaves', needle: 'leaves' },
    replace: ['plain', 'brick', 'siding', 'corrugated', 'tile', 'plank', 'metal', 'rust', 'canvas', 'rock', 'bark', 'winPlaster', 'winBrick'],
  },
  // biome cover on up-facing surfaces (snow, dust, ash) and grime: [colour, amount]
  cover: { frost: [0xe3eaf2, 0.9], badlands: [0xa6825a, 0.5], ashplain: [0x8b8b8d, 0.42], township: [0x77736c, 0.18],
    farmland: [0x7b7056, 0.15], industrial: [0x5d5a55, 0.3], metro: [0x6a6a6c, 0.15], hive: [0x5c5a34, 0.3],
    legacy: [0x7d7c7c, 0.28] },
  coverSnowWeather: 0.6, snowCover: [0.78, 0.8, 0.84], // extra cover when it is snowing, and its colour (linear)
  /**
   * Ash that has settled (`settled` of a place, config/render.js) on what stands there. foot: units it reaches up a wall; lip: how far it hangs over the edges of what is at most `below` high;
   * relief: how deep its torn edges look; slope: up to where it holds (the upward part of a face's normal: none, all of it). layer (props/drifts.js): units thick on pitched and on flat roofs, and
   * how far it hangs over the eaves. drifts: banks of it against what stands (props/drifts.js): no smaller and no larger things than these radii, not at these kinds; high, wide: units; along: length
   * of one, as a share of the side; level: units the ground may rise within 16 of one; grown: where the swarm's growth is thicker than this it keeps none; lee, luff: chance of one per piece of a side that lies in the lee, and in the wind.
   */
  settled: {
    slope: [0.55, 0.8], foot: 26, lip: 5, below: 64, relief: 1.4,
    layer: { roof: 4.5, flat: 3.5, over: 1.5 },
    drifts: { r: [12, 170], not: ['crag', 'tree', 'bush', 'eggs', 'cliff', 'dam', 'floodgate', 'fence', 'rib', 'heap'], high: [12, 28], wide: [60, 120], along: [0.7, 1.25], piece: 90, level: 6, grown: 0.35, lee: 1, luff: 0.6 },
  },
  wetWeather: { rain: 1, storm: 1.2 }, // wetness (darker, glossier) per weather kind x intensity
  traffic: { period: 9, amber: 0.12 }, // traffic lights cycle green -> amber -> red; amber share of the cycle
  swayScale: 0.012, // wind sway: map wind speed (units/s) -> sway strength
  swayDefault: 0.25,

  // ---------- destruction (render/props/destruction.js) ----------
  // crumble: buildings sink and break apart (dur × √(height / refHeight), clamped to durScale); topple: tall thin things fall along
  // topple.dir; burst: vehicles hop, roll and burn
  collapse: {
    // cook: what `stands` until it goes off (config/maps.js) heats meanwhile: its paint burns off (scorch: share of its colour) and its steel glows from
    // `dull` to `hot` (light it gives off, linear rgb), slowly at first (progress ** ease), most on the side it vents to and at `at` of its height;
    // far: share of that on the far side; fall: how fast it thins out up and down (per height); blotch: how uneven it all is; dur: s it then takes to go down
    cook: { dull: [0.22, 0.01, 0.002], hot: [1.9, 0.2, 0.012], ease: 1.4, scorch: 0.9, at: 0.5, far: 0.12, fall: 2.2, blotch: 0.55, dur: 0.5 },
    crumble: { dur: 1.6, refHeight: 150, durScale: [0.7, 2.2], tilt: 0.22, spread: 0.32, shake: 1.8, smallDur: 0.6, smallBelow: 40 },
    topple: { dur: 1.35, refHeight: 200, durScale: [0.7, 1.6], linger: 6, sink: 2.5,
      kinds: ['tree', 'watertower', 'pylon', 'turbine', 'chimney', 'crane', 'silo', 'pillar', 'spire', 'rib'], lying: ['tree'] }, // lying: stay where they land
    burst: { dur: 0.9, hop: 16, roll: 0.42, kinds: ['car', 'bus', 'truck', 'wreck'] },
    appear: { dur: 0.9, crumbleDelay: 0.55, toppleDelay: 1.1, burstDelay: 0.5 }, // rubble rises while the object goes down (delays × its duration)
    raise: { dur: 0.7, apart: 0.08 }, // what a camp is given comes up out of the ground, one piece after another
    // seconds a fresh rubble pile smokes / burns (plainFire: share of it for kinds that are not explosive); rate: smoke at the
    // start and the end; never: kinds that leave no smoke; height, spread × the pile's
    smolder: { smoke: 25, fire: 9, plainFire: 0.4, rate: [1, 0.3], fireRate: 0.8, height: 0.8, spread: 0.8, maxSpread: 120,
      light: { height: 20, intensity: 1.3, distance: 1.2 }, never: ['tree', 'bush', 'fence', 'pylon', 'sandbag', 'crate', 'kiosk', 'wall', 'pillar', 'spire', 'eggs', 'rib', 'scutes'] },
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
    pillar: { W: 50, D: 50, H: 240, rock: [0xe09878, 0xc08064, 0xf0ac88] }, // rock: tints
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
