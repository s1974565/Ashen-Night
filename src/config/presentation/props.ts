import * as swatch from '../../theme/materials.ts';
import type { Tuning } from '../records.ts';
import { CACHE_CRATE } from '../economy.ts';
import { DEFENCE } from '../missions/defence.ts';

const LEAF_AXIS = DEFENCE.gate.thick / 2;

// Static and dynamic prop looks: buildings, nature, street furniture, vehicles, structures, bridges, destruction,
// smoke and fire. Colours are sRGB hex; heights and sizes in sim units (~10 cm).
export const PROPS = {
  tile: 1200, // static props are merged per material in square chunks this big (frustum culling per chunk)
  wideTiles: 2, // pieces without a shadow (flat paint, light cones) go to chunks this many tiles a side
  blink: { period: 1.6, on: 0.18, color: swatch.red648 },
  windowLit: 0.2, // share of windows that are lit when map.time is unknown
  window: { color: swatch.amber823, intensity: 1.35 },
  lamp: { color: swatch.amber854, height: 70, coneSpread: 0.42, coneGain: 0.14, // light cone radius / pole height, cone brightness
    // street lamp types picked per pole: sodium, warm LED, cool LED, old mercury; weights; share of dead lamps
    kinds: [swatch.orange799, swatch.umber891, swatch.slate943, swatch.jade933], weights: [0.45, 0.25, 0.2, 0.1], dead: 0.12 },
  halo: { size: 0.7, alpha: 0.65 }, // every glow halo is scaled by these (restrained bloom)
  smoke: { max: 420, rate: 14, life: 5, rise: 46, size: [18, 110], color: swatch.gray477, alpha: 0.45 },
  steam: { max: 150, rate: 4.5, life: 9, rise: 58, size: [150, 420], color: swatch.slate507, alpha: 0.3, scatter: 22 }, // of the cooling towers, while the power station runs
  wind: [16, 0, 7], // drift of smoke and fire (units/s, three.js X Y Z) when the map has no weather.wind
  fire: { max: 280, rate: 30, life: 0.8, rise: 60, size: [30, 8], color: swatch.orange729, alpha: 0.9, glow: 1.6 },
  // standing: how much of the damage something begins the night with shows; damaged obstacles: smoke above `smokeAbove` damage, fire above `fireAbove`; `range`: only plumes near the camera are fed
  // (structures and trucks: below these shares of their hp); plume and light: place and size by the object's height and radius
  damage: { standing: 0.5, smokeBelow: 0.6, fireBelow: 0.3, smokeAbove: 0.45, fireAbove: 0.75, range: 2600,
    plume: { height: 0.9, spread: 0.7, maxSpread: 90, base: 0.3 }, light: { height: 0.6, intensity: 1.2, distance: 1.1 } },
  // A hit lights the whole object up for a moment (fade: per second): fully when it takes `full` of the object's hp at once, so a burst
  // on a tall building hardly shows and a car jumps; `structure`: what is defended or attacked answers this much to every hit, and everything that goes down
  flash: { color: swatch.flame711, intensity: 1, fade: 14, full: 0.4, structure: 0.7 },
  turbine: { speed: 2.4 },
  // The gates of the defence and of the swarm's walls (render/props/gates.ts, gategauge.ts). Units; gains are brightness of the additive light.
  gate: {
    pylon: { outside: 12, height: 156, foot: 40, spread: 26, rubble: { hw: 46, hh: 42, height: 26 } }, // outside: past the end of the opening
    // of its gauge and its light, by what it can still take: ours blue, amber, red, the swarm's orange to red. turns: red up to [0], amber from [1]; amber up to the second, then `blend` more to blue
    colors: { ours: { full: swatch.blue683, mid: swatch.amber798, low: swatch.red641 }, theirs: { full: swatch.orange724, mid: swatch.flame674, low: swatch.red644 }, turns: [[0.2, 0.34], 0.5], blend: 0.12 },
    standby: 0.35, ease: 2.5, // strength of a gate's light while its line waits; how fast it follows
    /**
     * A flood door (doors.ts), heights over the ground behind it. bed: of the river before it; leaf: hoist axis, bottom and top of the upper panel and how far it is drawn up; sluice: how
     * high the river may run through under it; tower: of one leg how wide and deep, their height, from the front to the back one; truss: what the leaf hangs from; number: height of its numeral; clock: the
     * board with the seconds that are left (doorclock.ts), the same on the `leaf` itself while everybody runs, `at` so high on it, `out` from its middle [toward the enemy, behind], and to both sides of that warning lights (`beacons`, one flash every `beat` s); ramp: the way up the hill (ramps.ts): length of a slab, the joint between two, how far it lies over the ground, thickness of what it rests on, ribs across a
     * slab [wide, how far they stand out], height of its kerbs; the stair beside it: flights, steps of one, how long that is, height of the handrail, landings with a lamp on it; gauge: the bars of light on the inside of the parapet and across the leaf, share of the opening they take, heights over the bridge. fall: s until each goes.
     */
    door: {
      bed: -82, leaf: { x: LEAF_AXIS, split: -4, top: DEFENCE.barrage.over - DEFENCE.barrage.leafDrop, lift: 190 }, sluice: 17,
      tower: { wide: 44, deep: 34, high: 356, back: 152 }, truss: { from: 300, high: 34, deep: 36 }, number: 56, paint: swatch.stone920, stripe: swatch.amber714,
      ramp: { slab: 39, joint: 0.7, over: 1.2, base: 46, ribs: 1, rib: [2.6, 0.7], kerb: 6, flights: 6, steps: 5, run: 17, rail: 10, lamps: [1, 3, 5] },
      clock: {
        at: 370, wide: 150, tall: 54, out: 6.4, bar: 7, leaf: { at: 40, wide: 210, tall: 75.6, out: [LEAF_AXIS + 2, LEAF_AXIS - 2] },
        beacons: { beside: 26, at: 22, size: 64, beat: 1.1 }, color: swatch.amber814, late: swatch.red652, lateFrom: 6,
        shut: swatch.sky740, gain: 2.6
      },
      struck: { from: 0.04, bent: 1, swing: 2.5, beats: 5, time: 1.4 }, // bent + swing stays inside the sliding foot's four units of clearance from the bridge
      gauge: {
        share: 0.94, rail: { behind: 4.9, over: [5.5, 8.5], lean: 0.8 },
        leaf: { before: LEAF_AXIS + 0.5, over: [-23, -19], lean: 0 }
      }, fall: { leaves: [0.15, 0.7], leaf: 0.3, dur: 1.7, truss: 0.2, bridge: 0.45, linger: 5 }, spread: 40,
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
      lamps: { every: 2, off: 45, foot: 0.7, over: 64, size: 13, halo: 150, color: swatch.flame707, speed: 1900, dur: 0.9, tilt: 0.7 } },
  },
  /**
   * The open-pit mine (render/props/mine.ts). mouth: its opening (half its width, height), how far the tunnel goes on behind its block, units between
   * two steel sets, light of the glow at its end; seal: what grew across it, falls `after` s after the large base has (dur, tilt: how); wheel: of the excavator.
   */
  mine: {
    mouth: {
      block: 320, half: 200, height: 210, deep: 70, sets: 46, glow: 0.35,
      shade: { lights: [[0.97, 0.9], [0.8, 0.22], [0.6, 0.1], [0.4, 0.05], [0.2, 0.02]], alpha: 0.38, color: swatch.mauve105, light: swatch.flame689 }
    },
    seal: { after: 3.6, dur: 3.4, tilt: 0.12, glow: [0.5, 1.1], skins: [swatch.flame709, swatch.flame688, swatch.flame694], flesh: swatch.brick599 },
    wheel: { r: 88, buckets: 14 }, digger: { W: 340 }, // the size the excavator is modelled at
    mast: { height: 210, burning: 0.55, color: swatch.amber904 }, // of floodlights; burning: share that still has light
    shroud: { flesh: [swatch.brick559, swatch.brick504, swatch.brick607], plates: [swatch.brick671, swatch.brick585, swatch.umber728], glow: 0.6, sac: swatch.orange825 },
  },
  /**
   * The great dam (render/props/dam.ts). DAM_ARCH sets the curve and span. The foot and lean set how far the face stands out below and at the top.
   * The crown carries the road across all lengths. Closed spillways lie between the two gatehouses on each side. Outlet offsets count lengths from the middle.
   * Only the inner pair runs. Its width is a share of one length. Haze is spray in the light [z, y, size, alpha].
   * hall: the turbine hall. light (damlight.ts): lamps along the foot and the crown, `every` so far, their strength, how fast it fades up the face, least light, lift:
   * height of a pour of concrete, haze: share of the fog that takes its light; shafts of light over the crown [z]. The jet widens by the fall.width factors on its way to the pool.
   * burst: how it ends (event damBreaks): cracks run out from `at` [z, y], after `delay` s the hole there grows to `hole` within `open` s, what comes out lands `out` before it within `fill` s,
   * `width` [at the hole, where it lands], and floods the valley; dark: s until its lights are out; look: where one sees that from [beside, up, before it] and what one looks at.
   * clouds: they hang before its upper half [z, y, half as wide, high]. decks: walks with small lamps across the face, one every so far, their lamps `lamp` apart; marks: the metres painted on it, `at` z, numerals so high.
   */
  dam: {
    light: { off: 34, color: swatch.slate925, every: 226, foot: 0.4, crown: 0.17, fade: 1.9, least: 0.03, lift: 150, haze: 0.55,
      shafts: { at: [-960, -420, 420, 960], width: [22, 190], high: 7000, gain: 0.24 } },
    outlets: { inner: 6, outer: 8, height: 940, width: 0.66 },
    fall: { out: 470, width: [0.6, 1.3], speed: 3.2, color: swatch.denim883, pool: 300, lift: 7,
      spray: {
        count: 90, near: 0.6, half: 1150, reach: 420, out: [40, 260, 120], size: [140, 420], life: 9, rise: 1,
        gain: 0.17
      } }, // over the basin: `near`: share of it right where the water comes down, from out[0] over out[1] before the foot; the others from out[2] over `reach`
    clouds: { at: [[-1150, 2250, 1000, 520], [250, 2560, 1350, 520], [1200, 2000, 900, 460]], before: 260, gain: 0.3 },
    burst: { at: [0, 1350], hole: 520, open: 1.1, delay: 0.7, out: 1500, width: [420, 1500], sheets: 3, fill: 2.6, flood: { half: 900, from: 500, reach: 3400, speed: 900, lift: 34 }, spray: { half: 1500, high: 2300 },
      dark: 1.6, look: { from: [-620, 760, 3300], at: [0, 1500, 0] } },
    decks: { every: 400, lamp: 58 }, marks: { at: -330, high: 150 },
    foot: 330, lean: 80, crown: 60, lengths: 51, glow: 1.3, spill: { from: 4, to: 9, height: 150 }, haze: [
      [0, 420, 2300, 0.2], [-800, 620, 1900, 0.16], [800, 620, 1900, 0.16], [0, 1700, 3000, 0.1]
    ], hall: { length: 940, deep: 170, high: 150, x: 390 },
  },
  clinicSign: swatch.mint872,
  homing: { color: swatch.sky822, light: 0.5, ring: 1.2 }, // the big relay at the end of the defence
  // sparks: bursts from pylon insulators and damaged structures (every: mean seconds between bursts, range: only near the camera)
  spark: { max: 220, every: 2.6, count: 9, life: 0.7, rise: 70, scatter: 120, gravity: 260, size: [5, 1.5], color: swatch.mist901, alpha: 1, glow: 3, range: 2200 },
  // neon boards and wall signs: glyph-like strokes on a dark board
  neon: { chance: 0.45, colors: [swatch.pink697, swatch.cyan854, swatch.amber797, swatch.lime908],
    styles: { pink: swatch.pink697, cyan: swatch.cyan854, amber: swatch.amber797, green: swatch.lime908 } },
  roofBeaconAbove: 240, // buildings at least this tall get a blinking roof light
  /**
   * The convoy's carriers (render/props/convoy.ts). L, W, H: length, half width and height of the roof; floor: of the body's underside; beam: length and width of a headlight's;
   * sheets [surface, tint]: what was welded on, in `along` places a side and `lots` lots, which come off one after another; shed: how one goes; exhaust: smoke of the
   * pipes at speed; shudder: units the engine shakes it; sag: how far a lost one leans (radians).
   */
  carrier: {
    L: 98, W: 14, H: 35, floor: 6, headlight: swatch.sand960, beam: [260, 17],
    paints: [swatch.sand568, swatch.sage449, swatch.denim435, swatch.brick436, swatch.stone632, swatch.sage472],
    sheets: [
      ['rust', swatch.white], ['rust', swatch.umber721], ['metal', swatch.stone719], ['metalDark', swatch.stone811],
      ['corrugated', swatch.umber704], ['steel', swatch.gray637], ['paint', swatch.sage494], ['paint', swatch.sand545],
      ['roofMetal', swatch.umber650]
    ],
    bundles: [swatch.white, swatch.umber746, swatch.denim748], number: swatch.stone903, lots: 3, along: 6, shed: { dur: 0.8, tilt: 0.9 },
    exhaust: 0.32, shudder: 1.1, sag: 0.13,
  },
  wreck: { fireLight: swatch.flame725, flicker: 9 },
  // What holds fuel (render/props/fuel.ts): the worn red of its body and of its roof, its one white band, and the plate and flame of the sign for fire on it. Nothing else that size is red.
  fuel: { red: swatch.red566, lid: swatch.red482, band: swatch.stone922, plate: swatch.amber812, flame: swatch.stone189 },
  bridge: { extra: 70, side: 22, deck: 7, pillarEvery: 140, lampEvery: 160, railHeight: 11, girder: 16 },

  // ---------- shading (render/props/shader.ts) ----------
  // surfaces: [colour, roughness, metalness, pattern]; pieces tint the colour. Patterns are drawn in the fragment shader.
  surfaces: {
    plaster: [swatch.stone745, 0.92, 0, 'plain'], plasterWin: [swatch.stone745, 0.92, 0, 'winPlaster'],
    brick: [swatch.flame484, 0.9, 0, 'brick'], brickWin: [swatch.flame484, 0.9, 0, 'winBrick'],
    siding: [swatch.steel682, 0.85, 0, 'siding'], plank: [swatch.umber454, 0.86, 0, 'plank'], timber: [swatch.umber351, 0.88, 0, 'plank'],
    shingle: [swatch.mauve336, 0.9, 0, 'shingle'], tile: [swatch.flame476, 0.8, 0, 'tile'], roofMetal: [swatch.slate508, 0.5, 0.5, 'corrugated'],
    corrugated: [swatch.steel606, 0.55, 0.45, 'corrugated'], concrete: [swatch.stone607, 0.92, 0, 'plain'], concreteDark: [swatch.gray436, 0.93, 0, 'plain'],
    panel: [swatch.stone674, 0.9, 0, 'panel'], panelWin: [swatch.stone674, 0.9, 0, 'winPanel'], officeWin: [swatch.gray595, 0.8, 0.05, 'winOffice'],
    curtain: [swatch.slate304, 0.12, 0.75, 'curtain'], stone: [swatch.stone567, 0.9, 0, 'stone'], stoneWin: [swatch.stone567, 0.9, 0, 'winStone'],
    metal: [swatch.slate492, 0.55, 0.55, 'metal'], metalDark: [swatch.slate320, 0.6, 0.5, 'metal'], grate: [swatch.slate372, 0.6, 0.5, 'grate'], metalLight: [swatch.slate711, 0.45, 0.55, 'metal'],
    steel: [swatch.gray833, 0.4, 0.55, 'metal'], rust: [swatch.umber448, 0.85, 0.25, 'rust'], paint: [swatch.white, 0.5, 0.15, 'plain'], armour: [swatch.white, 0.55, 0.2, 'plain'], // of a new wall: smooth, no texture
    glass: [swatch.slate184, 0.08, 0.85, 'plain'], window: [swatch.slate184, 0.12, 0.75, 'litwin'], shopfront: [swatch.slate184, 0.1, 0.75, 'shopfront'],
    wood: [swatch.umber454, 0.85, 0, 'plank'], bark: [swatch.clay311, 0.95, 0, 'bark'], birch: [swatch.stone839, 0.8, 0, 'birch'],
    foliage: [swatch.sage424, 0.85, 0, 'foliage'], needles: [swatch.sage366, 0.88, 0, 'foliage'], dry: [swatch.sand497, 0.9, 0, 'foliage'],
    leaf: [swatch.sage458, 0.75, 0, 'leaf'], needle: [swatch.sage377, 0.8, 0, 'needle'], twig: [swatch.stone373, 0.95, 0, 'bark'],
    crop: [swatch.yellow606, 0.85, 0, 'crop'], hay: [swatch.gold696, 0.95, 0, 'hay'], canvas: [swatch.sage448, 0.9, 0, 'canvas'],
    sandbag: [swatch.sand589, 0.95, 0, 'sandbag'], rock: [swatch.gray535, 0.88, 0.02, 'rock'], asphalt: [swatch.gray287, 0.85, 0, 'plain'],
    rubber: [swatch.gray201, 0.8, 0, 'plain'], hazard: [swatch.gold768, 0.6, 0.1, 'stripes'], snow: [swatch.slate922, 0.8, 0, 'plain'], drift: [swatch.white, 0.95, 0, 'drift'],
    soil: [swatch.clay367, 0.97, 0, 'plain'], rubble: [swatch.stone466, 0.95, 0, 'rock'], charred: [swatch.gray202, 0.95, 0.1, 'plain'],
    bone: [swatch.stone824, 0.7, 0, 'plain'], ice: [swatch.steel787, 0.18, 0.05, 'rock'], chain: [swatch.steel711, 0.5, 0.6, 'chainlink'],
    // grown by the swarm
    chitin: [swatch.brick439, 0.42, 0.1, 'plain'], sinew: [swatch.brick552, 0.6, 0, 'bark'], eggshell: [swatch.khaki679, 0.38, 0, 'plain'], resin: [swatch.sand471, 0.14, 0.1, 'plain'],
    billboard: [swatch.white, 0.6, 0, 'billboard'], ceramic: [swatch.stone925, 0.25, 0, 'plain'],
    // glows: emissive (colour x intensity), drawn in the same material so they cost no extra draw calls
    lamp: [swatch.amber854, 0, 0, 'glow', 5], warmGlow: [swatch.amber823, 0, 0, 'glow', 2.4], coolGlow: [swatch.denim912, 0, 0, 'glow', 2.6],
    neon: [swatch.white, 0, 0, 'neon', 3.2], beacon: [swatch.red648, 0, 0, 'blink', 6], headlight: [swatch.sand960, 0, 0, 'glow', 3],
    tail: [swatch.red646, 0, 0, 'glow', 2.6], medical: [swatch.mint872, 0, 0, 'glow', 2.2], allyGlow: [swatch.sky822, 0, 0, 'glow', 3.2],
    enemyGlow: [swatch.orange725, 0, 0, 'glow', 3.4], traffic: [swatch.white, 0, 0, 'traffic', 4], screen: [swatch.white, 0.3, 0, 'billboard', 1.4],
    fireGlow: [swatch.orange729, 0, 0, 'glow', 3], cacheGlow: [swatch.white, 0, 0, 'pulse', 2.4],
    hiveGlow: [swatch.lime682, 0, 0, 'glow', 0.32], broodGlow: [swatch.yellow793, 0, 0, 'pulse', 1.1],
  },
  // procedural pattern scales (units): brick course, siding board, rib pitch, panel grid, roof rows, plank width
  pattern: { grate: [5, 5], grateCover: 0.22, brick: [5, 2], siding: 2.6, rib: 2.2, panel: [36, 28], shingle: [4, 2.8], tile: [3.6, 3.2], plank: 3.4, stone: [9, 5],
    bump: 0.55, // bump strength of the patterns
    // facade windows: [spacing, floor height, window width, window height, sill height] per facade pattern
    windows: { winPlaster: [26, 30, 12, 15, 9], winBrick: [24, 30, 10, 16, 9], winStone: [28, 34, 9, 18, 11],
      winPanel: [22, 28, 12, 13, 9], winOffice: [14, 32, 12, 17, 8], curtain: [9, 32, 8, 26, 3] },
    winAA: [0.25, 0.7], // window grid fades to its average colour when one cell covers fewer pixels than this
    tvShare: 0.12, // share of lit windows with a flickering bluish screen
    winColors: [swatch.orange796, swatch.amber858, swatch.umber914, swatch.slate943], // lit window tints: 2700 K, 3000 K, 3800 K, cool fluorescent
    // interior mapping behind lit glass: room depth, curtain share, blind share (offices), brightness spread [min, max]
    room: { depth: 26, curtains: 0.45, blinds: 0.5, spread: [0.3, 1.25], flicker: 0.02, recess: 2.2 },
    officeFloors: 1.4, // offices light whole floors: share of floors lit = lit share x this
    bevel: 0.7, // width (units) of the fake rounded vertical edges on box faces
  },
  // windows lit by time of day (map.time); a map without a time uses windowLit
  litByTime: { dusk: 0.24, night: 0.16, predawn: 0.08 },
  // weathering on walls: dirt rising from the ground (height), streak strength, height AO (height, darkest), eave shadow
  weather: {
    dirt: [26, 0.62], dirtColor: swatch.stone376, streaks: 0.22, ao: [70, 0.8], eave: [9, 0.72], edgeWear: 0.18,
    moss: { township: 0.35, farmland: 0.45, frost: 0.1, metro: 0.12, industrial: 0.05 },
  },
  // texture library layers (render/textures.ts) packed into two texture arrays for the prop shader; size: layers in use by quality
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
  cover: { frost: [swatch.slate934, 0.9], badlands: [swatch.umber632, 0.5], ashplain: [swatch.gray638, 0.42], township: [swatch.stone560, 0.18],
    farmland: [swatch.sand548, 0.15], industrial: [swatch.stone469, 0.3], metro: [swatch.gray525, 0.15], hive: [swatch.khaki460, 0.3],
    legacy: [swatch.gray587, 0.28] },
  coverSnowWeather: 0.6, snowCover: [0.78, 0.8, 0.84], // extra cover when it is snowing, and its colour (linear)
  /**
   * Ash that has settled (`settled` of a place, config/presentation/render.ts) on what stands there. foot: units it reaches up a wall; lip: how far it hangs over the edges of what is at most `below` high;
   * relief: how deep its torn edges look; slope: up to where it holds (the upward part of a face's normal: none, all of it). layer (props/drifts.ts): units thick on pitched and on flat roofs, and
   * how far it hangs over the eaves. drifts: banks of it against what stands (props/drifts.ts): no smaller and no larger things than these radii, not at these kinds; high, wide: units; along: length
   * of one, as a share of the side; level: units the ground may rise within 16 of one; grown: where the swarm's growth is thicker than this it keeps none; lee, luff: chance of one per piece of a side that lies in the lee, and in the wind.
   */
  settled: {
    slope: [0.55, 0.8], foot: 26, lip: 5, below: 64, relief: 1.4,
    layer: { roof: 4.5, flat: 3.5, over: 1.5 },
    drifts: {
      r: [12, 170], not: ['crag', 'tree', 'bush', 'eggs', 'cliff', 'dam', 'floodgate', 'fence', 'rib', 'heap'],
      high: [12, 28], wide: [60, 120], along: [0.7, 1.25], piece: 90, level: 6, grown: 0.35, lee: 1, luff: 0.6
    },
  },
  wetWeather: { rain: 1, storm: 1.2 }, // wetness (darker, glossier) per weather kind x intensity
  traffic: { period: 9, amber: 0.12 }, // traffic lights cycle green -> amber -> red; amber share of the cycle
  swayScale: 0.012, // wind sway: map wind speed (units/s) -> sway strength
  swayDefault: 0.25,

  // ---------- destruction (render/props/destruction.ts) ----------
  // crumble: buildings sink and break apart (dur × √(height / refHeight), clamped to durScale); topple: tall thin things fall along
  // topple.dir; burst: vehicles hop, roll and burn
  collapse: {
    // cook: what `stands` until it goes off (config/world/maps.ts) heats meanwhile: its paint burns off (scorch: share of its colour) and its steel glows from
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

  // ---------- instancing (render/props/instances.ts) ----------
  // repeated small things are InstancedMesh templates; cull + LOD at most every `every` s, once the camera moved by `moved` or
  // turned past the cosine `turned`, and at least `stale` s after that is due; margin: added to each bounding radius. dist: [full detail, low detail / hide]
  instances: { every: 0.18, moved: 30, turned: 0.985, stale: 1, margin: 60, decorRadius: 20,
    lod: { tree: [1700, 7000], bush: [1400, 3600], crop: [1300, 3000], vehicle: [1500, 5200], small: [700, 1900], lamp: [1600, 5200] } },

  // per renderer quality: lod scales the instance LOD ranges, bump turns on pattern relief, cones the additive lamp cones
  // cards: leaf-card trees and bushes (else the cheaper blob canopies); interior: window interior mapping and recesses
  quality: { low: { lod: 0.6, bump: false, cones: false, cards: false, interior: false },
    medium: { lod: 0.75, bump: false, cones: true, cards: true, interior: false }, high: { lod: 1, bump: true, cones: true, cards: true, interior: true } },

  // ---------- light pool (render/props/lights.ts) ----------
  lightPool: { color: swatch.orange827, intensity: 650, distance: 520, decay: 1.5, retarget: 0.25, range: 1800 },
  // sink: seconds a taken cache takes to go under
  cache: { colors: { salvage: swatch.flame705, ammo: swatch.gold910, medkit: swatch.mint872 }, pulse: 2.2, beam: 70, height: 30 * CACHE_CRATE.scale, sink: 0.35 },
  // foliage: per-instance canopy tints (multiplied over each cluster's own colour) and cluster colours per tree / bush style
  foliage: {
    tints: { broad: [swatch.white, swatch.khaki951, swatch.khaki911, swatch.sand926], birch: [swatch.white, swatch.khaki947, swatch.khaki927, swatch.sand952],
      pine: [swatch.white, swatch.moss934, swatch.moss882], snowpine: [swatch.white, swatch.moss911], green: [swatch.white, swatch.khaki931, swatch.khaki892], dry: [swatch.white, swatch.sand897],
      snow: [swatch.white] },
    leaves: { broad: [swatch.lime486, swatch.lime523, swatch.lime542, swatch.sage456], birch: [swatch.lime633, swatch.lime674, swatch.yellow698, swatch.lime594],
      pine: [swatch.sage379, swatch.sage400, swatch.sage352], green: [swatch.sage441, swatch.sage475, swatch.sage409], dry: [swatch.sand534, swatch.sand570, swatch.sand503], snow: [swatch.sage380, swatch.sage402] },
  },
  // what the swarm grows (render/props/hive.ts). tones: of the shells, bone: of the ribs; half sizes and height the instanced models are made at;
  // the rib: how far it reaches over the way, how far it swings out first
  hive: {
    tones: [swatch.white, swatch.mauve790, swatch.stone888, swatch.mauve737], shells: [swatch.white, swatch.sand897, swatch.khaki880], bone: swatch.umber905, husk: swatch.umber744,
    pillar: { W: 50, D: 50, H: 240, rock: [swatch.flame743, swatch.flame659, swatch.orange800] }, // rock: tints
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
} satisfies Tuning;
