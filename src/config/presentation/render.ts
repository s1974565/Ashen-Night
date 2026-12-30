import * as swatch from '../../theme/materials.ts';
import type { Tuning } from '../records.ts';
// 3D scene: camera, lighting, fog, post-processing, ground, roads, water, sky and weather looks.
// Units: sim units (≈ 10 cm). Colours are sRGB hex; intensities are three.js physical units tuned by eye.
// A map's look is resolved from three layers (render/look.ts): RENDER.time[map.time] (sky, key light), RENDER.biomes[map.biome]
// (palette, horizon, haze) and RENDER.weather[map.weather.kind] scaled by map.weather.intensity (fog, clouds, wet, snow, particles).

export const RENDER = {
  // per-quality switches
  quality: {
    // pixelRatio: [min, max] scaled by measured frame time (equal values = fixed). godRays: samples (0 = off).
    // aberration: edge colour fringe in the grade pass. clutter: ground clutter density (0 = none). clouds: sky cloud octaves.
    // terrainCell: ground mesh spacing near the camera; lod: extra coarser chunk levels; splat: splat texels per surface cell.
    // rain/snow/ash: particle counts at weather intensity 1; splashes: rain splash pool; mist: drifting fog banks; waterCell: lake grid.
    // ao: GTAO samples (0 = off); groundTex: terrain texture samples (1 = one scale, 2 = two scales + triplanar rock on slopes).
    low: { pixelRatio: [0.7, 0.7], msaa: 0, shadows: false, shadowSize: 1024, shadowExtent: 900, bloom: false, terrainCell: 56, lod: 0, splat: 1,
      far: 9000, lights: 1, floodShadow: false, godRays: 0, aberration: false, grain: false, clutter: 0, clouds: 2,
      rain: 1400, snow: 900, ash: 500, splashes: 0, mist: 0, waterCell: 48, farRings: 5, skyline: 0.5, ao: 0, groundTex: 1 },
    medium: { pixelRatio: [0.7, 1], msaa: 4, shadows: true, shadowSize: 2048, shadowExtent: 1100, bloom: true, terrainCell: 32, lod: 1, splat: 1.25,
      far: 14000, lights: 4, floodShadow: false, godRays: 24, aberration: true, grain: true, clutter: 0.6, clouds: 4,
      rain: 4000, snow: 2600, ash: 1100, splashes: 160, mist: 18, waterCell: 32, farRings: 8, skyline: 1, ao: 8, groundTex: 2 },
    high: { pixelRatio: [0.85, 1.5], msaa: 4, shadows: true, shadowSize: 4096, shadowExtent: 1400, bloom: true, terrainCell: 22, lod: 2, splat: 1.5,
      far: 16000, lights: 6, floodShadow: false, godRays: 40, aberration: true, grain: true, clutter: 1, clouds: 5,
      rain: 7000, snow: 4200, ash: 1800, splashes: 320, mist: 28, waterCell: 24, farRings: 10, skyline: 1, ao: 12, groundTex: 2 },
  },
  // procedural PBR texture library (render/textures.ts, ctx.textures): resolution and anisotropy per quality. lib: every texture
  // (generators: render/textures/generators.ts) with size (sim units one tile covers), depth (units of relief the height field
  // spans: normal strength) and neutral (near-white albedo meant to be tinted by material.color). ground: terrain layer order.
  // compileAhead: generators whose programs are compiling at once: few where the driver compiles one after another (Firefox),
  // so the screen gets its frames in between; more where it compiles in parallel.
  textures: {
    res: { low: 256, medium: 512, high: 1024 },
    anisotropy: { low: 2, medium: 8, high: 12 },
    propAnisotropy: 8, // at most, for the prop arrays
    compileAhead: { serial: 1, parallel: 4 },
    lib: {
      concrete: { size: 60, depth: 0.6 }, brick: { size: 40, depth: 0.5 }, plaster: { size: 30, depth: 0.35, neutral: true },
      siding: { size: 24, depth: 0.5, neutral: true }, roofTile: { size: 20, depth: 1.2 }, roofMetal: { size: 24, depth: 0.6, neutral: true },
      asphalt: { size: 40, depth: 0.25 }, metal: { size: 16, depth: 0.05, neutral: true }, paintedMetal: { size: 24, depth: 0.12, neutral: true },
      rust: { size: 20, depth: 0.3 }, wood: { size: 24, depth: 0.35 }, bark: { size: 10, depth: 1.4 }, leaves: { size: 6, depth: 0.3 },
      grass: { size: 14, depth: 0.6 }, dirt: { size: 26, depth: 0.8 }, rock: { size: 36, depth: 2.4 }, sand: { size: 22, depth: 0.35 },
      snow: { size: 30, depth: 0.6 }, chitin: { size: 8, depth: 0.5 }, fabric: { size: 3, depth: 0.04, neutral: true },
      concreteFlat: { size: 48, depth: 0.4 }, gravel: { size: 18, depth: 0.9 }, ash: { size: 26, depth: 0.5 },
      mud: { size: 30, depth: 0.5 }, ice: { size: 44, depth: 0.25 },
    },
    ground: ['grass', 'dirt', 'rock', 'sand', 'snow', 'asphalt', 'concreteFlat', 'gravel', 'ash', 'mud', 'ice'],
  },
  // dynamic resolution: the pixel ratio steps between the preset's [min, max] to hold the target frame time
  // a frame longer than hitch × the average only counts from the streak-th in a row on: a lone one is no slow GPU
  // drop: step down above this smoothed frame time; hold: probe a step up after a steady stretch below it
  dynamicRes: { drop: 1 / 54, hold: 1 / 58, step: 0.1, settle: 1.5, probeWait: 4.5, maxProbeWait: 60,
    warmup: 90, smooth: 0.08, hitch: 2.5, streak: 4, pause: 0.25 }, // pause: a frame longer than this (s) is a hidden tab, not a slow one
  defaultQuality: 'medium' as const,
  shaderTimeWrap: 600, // s after which the shared shader clock starts over, so it keeps its precision
  glareCalm: 0.4, // share of the light of a great blast, of the beacon of the fleet or of the ark over the whole land that is left with view.reduceShake

  post: {
    // define of three's OutputShader; filmic: highlights desaturate toward white like film instead of clipping to saturated hues
    toneMapping: 'AGX_TONE_MAPPING',
    exposure: 1.1,
    maxRadiance: 48, // HDR clamp before bloom (also scrubs NaN/Inf pixels)
    bloom: { strength: 0.55, radius: 0.5, threshold: 1.05 },
    // final display-space grade: split tone (cool shadows, warm highlights), S-curve, saturation, vignette, grain, edge fringe
    grade: {
      shadowTint: [0.9, 1.0, 1.14], highlightTint: [1.08, 1.0, 0.9], pivot: 0.42,
      contrast: 0.38, saturation: 0.94, lift: 0.004,
      vignette: 0.3, vignetteStart: 0.2, vignetteEnd: 1.0,
      grain: 0.025, aberration: 0.0012,
    },
    // ground-truth AO (medium/high): radius etc. in sim units; computed at `resolution` of the frame, multiplied into the HDR
    // frame by `strength`; pixels brighter than keepBright [from, to] (luminance) keep their glow (windows, lamps, fire); fades
    // out over view depth `fade` [from, to] units
    ao: { radius: 14, distanceExponent: 1.6, thickness: 6, distanceFallOff: 1, scale: 1.25, strength: 0.85, resolution: 0.5,
      keepBright: [0.9, 3], fade: [500, 1400], denoise: { lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, samples: 8 } },
    // screen-space shafts from the key light (HDR, before bloom); only open sky (alpha 0 in the frame) emits
    godRays: { strength: 0.35, decay: 0.955, density: 0.8, threshold: 0.12, edge: 0.45, facing: 0.25, min: 0.01 }, // edge, facing: fade-out; off below min
  },

  camera: {
    fov: 80, // vertical degrees when view.fov is not given
    near: 2,
    eyeRate: 6, // how fast the eye height follows a mode change (1/s)
    bob: {
      ease: 8, // how fast the bob follows the walking speed (1/s)
      mech: { stride: 120, amp: 2.6, sway: 1.6, roll: 0.006, maxSpeed: 235 },
      pilot: { stride: 46, amp: 0.9, sway: 0.5, roll: 0.004, maxSpeed: 290 },
    },
    dashFov: 9, // degrees added while dashing
    fovRate: 10,
    recoil: {
      shot: { mech: 0.0014, pilot: 0.005 }, // radians of pitch kick per shot
      rocketSalvo: 0.03,
      max: 0.06,
      recover: 14, // 1/s
      push: { shot: 0.28, rocketSalvo: 3 }, // units the eye is pushed back
    },
    shake: {
      decay: 1.6, // trauma lost per second; each new shock adds less the more there is, so a barrage rumbles instead of saturating
      maxOffset: 7, // units at trauma 1
      maxAngle: 0.035, // radians at trauma 1
      freq: 22,
      reduceScale: 0.25, // multiplier when view.reduceShake
      range: 1400, // explosions farther than this do not shake
      events: {
        explosion: { base: 0.18, big: 0.32, perRadius: 0.0012 },
        impact: { base: 0.18, big: 0.4, perRadius: 0.0012 },
        rail: { base: 0.85, perRadius: 0, range: 3600 }, // each shot of the rail gun
        pod: { base: 0.35, big: 0.7, perRadius: 0 },
        chainBlast: { base: 0.3, big: 0.3, perRadius: 0.0018 },
        collapse: { base: 0.16, big: 0.16, perRadius: 0.0008 },
        footfall: { base: 0.34, perRadius: 0, range: 4200, speed: 1500 }, // a giant's foot (render/units/footfalls.ts); range: how far this one carries; speed: units/s at which the tremor comes through the ground: it is seen first and felt later
        giantDown: { base: 1, perRadius: 0, range: 7000 },
        baseDown: { base: 0.5, perRadius: 0, range: 2200 },
        shieldDown: { base: 0.55, perRadius: 0, range: 2200 }, domeDown: { base: 0.4, perRadius: 0 },
        roofCrack: { hum: 0.22, time: 3 }, roofGroan: { hum: 0.18, time: 1.8 }, roofFall: { hum: 0.5, time: 6 }, giantStir: { hum: 0.55, time: 11 }, giantRises: { hum: 0.4, time: 9 }, damBreaks: { hum: 0.8, time: 7 }, scream: { hum: 0.34, time: 9 }, // trembles: how strong at their height, s
        gateStruck: { base: 0.55, perRadius: 0, range: 1500 }, // a giant's blow on a flood door
        wallRam: { base: 0.34, perRadius: 0, range: 1500 }, wallBreaks: { base: 0.95, perRadius: 0, range: 4000 }, // the rampart of the first night
        eject: { base: 0.85, global: true },
        dropRelease: { base: 0.4, global: true }, dropClouds: { base: 0.3, global: true }, dropLand: { base: 0.62, global: true }, dropFree: { base: 0.3, global: true }, // of the opening drop (config/fleet/opening.ts)
        liftLatch: { base: 0.42, global: true }, liftAway: { base: 0.3, global: true }, // the carrier takes hold of the player (config/fleet/carrier.ts)
        bossArrive: { base: 0.8, global: true },
        hurt: { base: 0.0, perFrac: 1.6, global: true },
      },
    },
    // a full jump's landing: units the knees give (1/s to straighten up), shake
    land: { dip: { mech: 7, pilot: 2.5 }, trauma: { mech: 0.3, pilot: 0.1 }, recover: 7 },
    boost: { dip: { mech: 10, pilot: 1.5 }, trauma: { mech: 0.36, pilot: 0.05 } }, // the thrusters under it, as `land`
    eject: { pitchKick: 0.22, dropEye: 22, recover: 2.5, kickRecover: 5 },
    drop: { height: 360, distance: 760, rise: 165, spin: 0.12, blendRate: 3.2 }, // rise: how far above its own height the camera looks, over the spot
    aim: { step: 24, maxDist: 2200, refine: 6 },
  },

  light: {
    moon: { dir: [0.72, 0.58, 0.38] }, // default key direction (night moon); the live one is ctx.env.keyDir
    aloft: [10, 700, 5200, 3.2], // the sky lights the land by × this (the last: snow) for an eye that high over it, or nothing could be made out from up there
    shadowBias: -0.0004,
    shadowNormalBias: 0.6,
    shadowRadius: 2.6, // PCF soft-shadow kernel radius (texels)
    // shadow camera: box centre this share of its extent ahead of the player, distance toward the light, depth range
    shadowBox: { ahead: 0.35, distance: 4000, near: 10, far: 9000 },
    flood: { mech: { intensity: 900, distance: 1500, angle: 0.5, penumbra: 0.7, decay: 1.2, offset: [10, 10, -4] },
      pilot: { intensity: 380, distance: 850, angle: 0.45, penumbra: 0.65, decay: 1.2, offset: [4, -2, -2] },
      color: swatch.slate935, aim: { side: 0.4, drop: 140, ahead: 1000 } }, // aim: target ahead of the camera; side: share of the sideways offset kept
    // flat sky-colour sheen on wet ground and puddles (the environment map carries the real reflection); fogMix: horizon -> fog colour
    sheen: { gain: 0.54, fogMix: 0.4 },
    // image-based light baked from the sky dome per look (sky.buildEnvironment): intensity (time presets may override with
    // envIntensity), dimmed by cloud cover; a ground disc (time env.ground × key intensity × groundGain) fills the lower half
    env: { intensity: 1.4, cloudDim: 0.6, groundGain: 0.05, groundDrop: 200, blur: 0.02, size: 128 },
  },

  // shared materials (render/materials.ts): lit surfaces by name, and the additive floodlight beam
  materials: {
    lit: {
      rock: { color: swatch.slate539, roughness: 0.88, metalness: 0.02 },
      metalLight: { color: swatch.slate659, roughness: 0.5, metalness: 0.3 },
      rust: { color: swatch.umber465, roughness: 0.8, metalness: 0.2 },
      wood: { color: swatch.umber415, roughness: 0.85, metalness: 0 },
      foliage: { color: swatch.pine307, roughness: 0.9, metalness: 0 },
      rubble: { color: swatch.stone450, roughness: 0.95, metalness: 0 },
    },
    beam: { color: swatch.sand957, opacity: 0.12 },
  },

  // ---------- time of day: sky colours, key light (sun or moon), fill light and the environment map ----------
  // envIntensity (optional) overrides light.env.intensity for that time.
  // key.dir points toward the light (three.js X, Y, Z). glow: horizon glow toward glow.dir (sunset, dawn). moon: the visible disc
  // (its own direction; at dusk and predawn it is not the key). stars: 0..1 visibility. aurora: base strength (biome multiplies).
  time: {
    dusk: {
      key: { dir: [-0.86, 0.15, -0.42], color: swatch.orange798, intensity: 2.5 },
      hemi: { sky: swatch.iris554, ground: swatch.clay367, intensity: 1.5 },
      ambient: { color: swatch.smoke332, intensity: 0.4 },
      env: { ground: swatch.clay197 }, // ground half of the sky-baked environment
      sky: { zenith: swatch.denim209, mid: swatch.iris315, horizon: swatch.mauve428 },
      glow: { color: swatch.flame709, dir: [-0.9, 0, -0.44], power: 3, strength: 1.4, height: 5 }, // sunset band low in the west
      sunDisc: { size: 0.05, color: swatch.flame735, intensity: 3.2, below: 0.06 }, // half sunk under the horizon line
      moon: { dir: [0.55, 0.32, 0.77], color: swatch.stone931, intensity: 0.9, halo: swatch.lilac395 },
      scatter: swatch.brick383, scatterPower: 4, // haze lit around the key direction
      fog: swatch.smoke289, stars: 0.25, aurora: 0.2,
      cloudUnder: swatch.mauve307, cloudLit: swatch.flame627,
    },
    night: {
      key: { dir: [0.72, 0.58, 0.38], color: swatch.denim846, intensity: 2.0 },
      hemi: { sky: swatch.denim522, ground: swatch.stone326, intensity: 1.7 },
      ambient: { color: swatch.slate331, intensity: 0.4 },
      env: { ground: swatch.stone188 }, // ground half of the sky-baked environment
      sky: { zenith: swatch.slate115, mid: swatch.denim189, horizon: swatch.denim314 },
      glow: { color: swatch.umber368, dir: [-0.3, 0, -0.95], power: 4, strength: 0.8, height: 7 }, // warm colony glow
      sunDisc: null,
      moon: { dir: [0.72, 0.58, 0.38], color: swatch.slate968, intensity: 1.7, halo: swatch.denim497 },
      scatter: swatch.denim351, scatterPower: 6,
      fog: swatch.slate248, stars: 1, aurora: 0.55,
      cloudUnder: swatch.smoke233, cloudLit: swatch.iris441,
    },
    predawn: {
      key: { dir: [-0.62, 0.34, 0.7], color: swatch.denim810, intensity: 1.7 }, // setting moon in the west
      hemi: { sky: swatch.denim549, ground: swatch.slate315, intensity: 1.6 },
      ambient: { color: swatch.denim347, intensity: 0.45 },
      env: { ground: swatch.slate191 }, // ground half of the sky-baked environment
      sky: { zenith: swatch.denim161, mid: swatch.denim275, horizon: swatch.denim439 },
      glow: { color: swatch.blue565, dir: [0.92, 0, -0.38], power: 2.5, strength: 1.0, height: 4 }, // cold first light in the east
      sunDisc: null,
      moon: { dir: [-0.62, 0.34, 0.7], color: swatch.slate950, intensity: 1.4, halo: swatch.blue521 },
      scatter: swatch.denim369, scatterPower: 5,
      fog: swatch.denim283, stars: 0.55, aurora: 0.25,
      cloudUnder: swatch.slate305, cloudLit: swatch.denim607,
    },
  },

  // The end of a night (render/dawn.ts): in `seconds` the light goes over to `look`, which is shaped like an entry of `time` (but for the
  // moon, which stays where it is at `moon` × its light); weather and biome shade it as they do the night.
  dawn: {
    seconds: 10, moon: 0.3,
    look: {
      key: { dir: [0.9, 0.2, -0.37], color: swatch.orange834, intensity: 2.9 }, // the first sun, low in the east
      hemi: { sky: swatch.iris661, ground: swatch.umber449, intensity: 2.3 },
      ambient: { color: swatch.smoke423, intensity: 0.55 },
      envIntensity: 2.3,
      sky: { zenith: swatch.denim338, mid: swatch.iris548, horizon: swatch.umber684 },
      glow: { color: swatch.orange758, dir: [0.92, 0, -0.38], power: 2.2, strength: 1.35, height: 3.6 },
      sunDisc: { size: 0.045, color: swatch.orange820, intensity: 3.4, below: 0.05 },
      scatter: swatch.umber430, scatterPower: 4,
      fog: swatch.mauve490, stars: 0.05, aurora: 0,
      cloudUnder: swatch.rose473, cloudLit: swatch.orange791,
    },
  },

  // ---------- biomes: ground palette, haze, horizon (fires, skyline, far relief), aurora ----------
  // palette: per-surface overrides of terrain.surfaces ({a, b} sRGB hex). fires: strength of each atmosphere.fires entry.
  // relief: far terrain beyond the height grid (amp = peak height, style 'ridge' | 'mesa' | 'hills' | 'peaks', snowline height).
  // skyline: distant settlement silhouette and lights ('town' | 'metro' | 'industrial' | null). city: warm sodium glow strength.
  // ashfall: ash drifting in any dry weather, at least this × the ash particle count; thicker: the haze is `by` × as thick at y `to` as at `from`. snowCover: snow on the ground in any weather.
  // settled {amount 0..1, color}: ash that has lain down for years on all that faces up, where the snow would (terrain.settled, PROPS.settled): the one switch for a map. Its own
  // numbers where it needs them: grown, in place of terrain.settled.grown, banks, of PROPS.settled.drifts.grown, deeper: `by` × as much of it at y `to` as at `from`
  biomes: {
    ashplain: { fog: swatch.slate248, fogMul: 1, fires: [1, 0.55, 0.75, 0.4], relief: { amp: 1300, style: 'ridge', snowline: 1400 },
      skyline: null, city: 0, scorch: 0.85, aurora: 1, ashfall: 0.35, palette: {} },
    township: { fog: swatch.smoke244, fogMul: 1.1, fires: [0.6, 0, 0.45, 0.25], relief: { amp: 800, style: 'hills', snowline: 2000 },
      skyline: 'town' as const, city: 0.45, scorch: 0.35, aurora: 0.6,
      palette: { grass: { a: swatch.sage359, b: swatch.khaki424 } } },
    badlands: { fog: swatch.mauve258, fogMul: 0.85, fires: [0.5, 0.35, 0, 0.3], relief: { amp: 1100, style: 'mesa', snowline: 9000 },
      skyline: null, city: 0, scorch: 0.3, aurora: 0.4,
      palette: { ash: { a: swatch.umber469, b: swatch.umber528 }, dirt: { a: swatch.umber472, b: swatch.umber532 }, sand: { a: swatch.umber588, b: swatch.umber654 },
        rock: { a: swatch.brick426, b: swatch.umber498 }, gravel: { a: swatch.umber466, b: swatch.umber522 }, grass: { a: swatch.sand438, b: swatch.sand492 } } },
    farmland: { fog: swatch.slate249, fogMul: 1.05, fires: [0.35, 0, 0.3, 0], relief: { amp: 650, style: 'hills', snowline: 9000 },
      skyline: 'town' as const, city: 0.2, scorch: 0.2, aurora: 0.6,
      palette: { grass: { a: swatch.sage392, b: swatch.khaki468 }, dirt: { a: swatch.umber413, b: swatch.umber485 }, field: { a: swatch.umber366, b: swatch.sand467 } } },
    industrial: { fog: swatch.gray245, fogMul: 1.25, fires: [1, 0.8, 0.9, 0.6], relief: { amp: 900, style: 'ridge', snowline: 9000 },
      skyline: 'industrial' as const, city: 0.55, scorch: 0.7, aurora: 0.3, ashfall: 0.25,
      palette: { ash: { a: swatch.gray404, b: swatch.stone470 }, grass: { a: swatch.moss315, b: swatch.moss365 }, dirt: { a: swatch.clay373, b: swatch.clay421 } } },
    metro: { fog: swatch.smoke242, fogMul: 1.15, fires: [0.7, 0.5, 0.6, 0.5], relief: { amp: 500, style: 'hills', snowline: 9000 },
      skyline: 'metro' as const, city: 0.9, scorch: 0.45, aurora: 0.25,
      palette: { grass: { a: swatch.moss332, b: swatch.sage381 } } },
    frost: { fog: swatch.denim267, fogMul: 1, fires: [0.3, 0, 0, 0.2], relief: { amp: 1700, style: 'peaks', snowline: 250 },
      skyline: null, city: 0, scorch: 0.1, aurora: 2.4, snowCover: 0.35,
      palette: { ash: { a: swatch.slate565, b: swatch.slate658 }, grass: { a: swatch.pine436, b: swatch.pine502 }, dirt: { a: swatch.mauve410, b: swatch.mauve474 },
        rock: { a: swatch.slate437, b: swatch.slate535 }, gravel: { a: swatch.slate521, b: swatch.slate590 } } },
    // ground overgrown with dark creep: sand is where it shines with resin
    hive: { fog: swatch.sage307, fogMul: 0.9, fires: [0.25, 0, 0, 0.15], relief: { amp: 1300, style: 'peaks', snowline: 9000 },
      skyline: null, city: 0, scorch: 0, aurora: 1.2,
      palette: { ash: { a: swatch.mauve397, b: swatch.rose464 }, dirt: { a: swatch.rose436, b: swatch.brick502 }, sand: { a: swatch.khaki430, b: swatch.khaki507, rough: 0.5 },
        rock: { a: swatch.mauve358, b: swatch.rose437 }, gravel: { a: swatch.mauve421, b: swatch.clay487 }, grass: { a: swatch.khaki404, b: swatch.khaki481 } } },
  },

  // Places that look unlike the rest of their biome (map.place): what they have instead of its fields. strata: the layers a mine has cut open, from
  // the sides of its faces: each `step` high, their colours in turn, how much of these shows on steep ground and on rock, and the slopes `on` which it begins to.
  // quarry: from high up the land beyond the field is broken rock and terraces instead of woods and farms (sky/capital/material.ts).
  places: {
    // the valley below the dam: dark rock in cold layers wherever it is too steep for the snow
    valley: { relief: { amp: 1700, style: 'peaks', snowline: 1500 },
      strata: { step: 47, colors: [swatch.slate418, swatch.slate491, swatch.slate369, swatch.slate526, swatch.slate443, swatch.slate396, swatch.gray484], soft: 0.2, amount: 0.9, on: [0.62, 0.95] },
      palette: { rock: { a: swatch.slate380, b: swatch.slate476 }, gravel: { a: swatch.slate447, b: swatch.slate525 } } },
    // the canyon of the nests under its lid of ash (config/world/ashpall.ts): a warm gray haze one can see through down there, nobody's lamps or windows (dark), and what the swarm
    // grows over ground and walls: overgrown: its two colours, strands, light in them, how high it climbs a wall [at 0, at 1]
    ashvalley: { fog: swatch.clay441, fogMul: 1.7, fires: [0.15, 0, 0, 0.1], city: 0, dark: true, ashfall: 0.6, settled: { amount: 0.52, color: swatch.stone533 },
      growth: { colors: [swatch.rose358, swatch.brick471], rim: swatch.brick543, vein: swatch.flame475, amount: 0.86, rimAmount: 0.4, veinAmount: 0.8, rough: 0.5, glow: swatch.flame691, gain: 0.24 },
      overgrown: { colors: [swatch.rose338, swatch.rose435], strand: swatch.rose361, glow: swatch.flame691, gain: 0.05, climb: [14, 210] },
      palette: { ash: { a: swatch.clay503, b: swatch.clay567 }, dirt: { a: swatch.umber466, b: swatch.umber529 }, sand: { a: swatch.clay542, b: swatch.umber609 },
        rock: { a: swatch.clay424, b: swatch.clay507 }, gravel: { a: swatch.clay467, b: swatch.stone531 }, grass: { a: swatch.sand438, b: swatch.sand492 } } },
    pit: { quarry: true, fog: swatch.clay363, fogMul: 1.1, thicker: { from: 6200, to: 900, by: 1.6 }, ashfall: 2.6, settled: {
      amount: 0.6, color: swatch.stone590, grown: 0.35, banks: 0.95, deeper: { from: 6200, to: 1200, by: 1.3 }
    }, fires: [0, 0, 0, 0], relief: { amp: 1100, style: 'ridge', snowline: 9000 },
      strata: { step: 41, colors: [swatch.umber621, swatch.umber450, swatch.umber711, swatch.brick373, swatch.umber559, swatch.umber686, swatch.brick407], soft: 0.6, amount: 0.92, on: [0.06, 0.24] },
      // the swarm's growth over it (map.growth): its two colours, its swollen rim, its strands and how they glow
      growth: { colors: [swatch.rose399, swatch.brick529], rim: swatch.brick608, vein: swatch.flame496, amount: 0.93, rimAmount: 0.4, veinAmount: 0.75, rough: 0.46, glow: swatch.flame710, gain: 0.55 },
      palette: { ash: { a: swatch.clay489, b: swatch.umber561 }, dirt: { a: swatch.umber461, b: swatch.umber545 }, sand: { a: swatch.umber538, b: swatch.umber617 },
        rock: { a: swatch.umber501, b: swatch.umber594 }, gravel: { a: swatch.umber483, b: swatch.umber560 }, grass: { a: swatch.khaki404, b: swatch.khaki481 } } },
  },

  /**
   * The swarm's roof over the pit (render/roof.ts and roof/; how high it arches and how thick it is: BREACH.roof). flesh, crust: colours of its underside and its back, raw: where it is broken, bone: roots.
   * quality: cell of its mesh (units), share of what hangs from it. rim: how far `out` to the sides and `north` it goes on until it is in the ground; warp: how far the
   * lines of its mesh stray; fold: folds from rim to rim on the underside, so far `across` and `along` the pit, how deep, and finer ones; crag: knolls of the back; bulge: of a broken face; bump: finer relief of the shader.
   * inside: share of the sun that is left underneath, fill: what light comes up from below and in from the mouth; hanging: how many in a section: stalactites (drips), along the lip, roots, share of these with a sac of light.
   * vein: size and width of the light in it, `spread`: wider per unit of distance, halo: around it, back: its share there; scar: what a strike leaves on the back: how many are kept, × the strike's radius, s until it is cold; gloom: sheets of
   * shade, the first so far behind the lip, `low`: their share at the ground. fall: s after it gives way, s a piece may hold longer, gravity, spin, height at which the middle of a piece comes to rest,
   * s pieces lie and take to sink so `deep`, s until the shade is gone and until all of it is.
   */
  roof: {
    flesh: [swatch.clay339, swatch.brick406, swatch.umber459, swatch.mauve310, swatch.umber508], crust: [swatch.brick397, swatch.umber496, swatch.brick352, swatch.umber545, swatch.brick420], raw: swatch.brick480, bone: swatch.brick558, shine: [0.62, 0.05],
    quality: { low: { cell: 74, share: 0.5 }, medium: { cell: 46, share: 1 }, high: { cell: 38, share: 1.2 } },
    // the pieces it breaks into: radius and share of the roof of each kind, how far their outlines stray; those under `split` break across as well. rubble: lumps of rock among them, a section
    slab: { sizes: [{ r: 170, share: 0.5 }, { r: 95, share: 0.6 }, { r: 48, share: 1.6 }], ragged: 110, split: 90 }, rubble: { n: 260, size: [10, 30], spin: 3 },
    rim: { out: 560, north: 420 }, warp: { wide: 190, by: 80, fine: 70, fineBy: 22 }, fold: { across: 520, along: 170, deep: 125, fine: 120 }, crag: 46, bulge: 60, bump: { gain: 0.9, fade: 900 },
    // seen from high up (heights of the eye) ash and dust lie on its back, so much of it, and all over it within `rim` units of its edges, torn over `size` units; bite, bays: its edges are broken off so far in, its sides in wide bays as well, round: how round its corners are (shares of `rim`)
    dust: { color: swatch.umber580, from: [900, 2600], amount: 0.55, rim: 700, size: 330, bite: 0.5, bays: 2, round: 1.3 },
    inside: 0.16, fill: { color: swatch.orange807, gain: 0.72 },
    hanging: { drips: 190, drip: [60, 260], lip: 80, roots: 90, root: [60, 260], sacs: 0.45, sac: [9, 20] },
    shafts: {
      into: 0.72, wide: 1.12, lean: 90, over: 60, every: [300, 520], root: [16, 34]
    }, // from the share `into` of a stump's height up, a little wider than it; every, root: roots from the walls of the pit up to the ceiling
    vein: { color: swatch.flame709, scale: 260, width: 0.018, spread: 0.0000085, gain: 1.25, halo: 0.12, back: 0.12, sac: 2.6 },
    scar: { most: 14, size: 1.15, apart: 0.7, cool: 4, gain: 1.3, color: swatch.flame685 },
    gloom: { color: swatch.mauve157, alpha: 0.3, sheets: 5, first: 260, low: 0.75, torn: 0.35 },
    fall: { after: 0.9, scatter: 0.9, gravity: 300, spin: 0.4, rest: 5, lie: 1.6, sink: 5, deep: 420, light: 5, over: 18 },
  },

  /** The ground under a panel that is coming down (render/roof/warning.ts): cell of its cloth, how high it lies; stripes across it so far apart and wide a share, the line along its edge, units; how bright each, beats a second. */
  roofWarning: { color: swatch.red645, cell: 36, lift: 5, stripe: { every: 130, wide: 0.3, gain: 0.34 }, edge: { wide: 16, gain: 1.5 }, base: 0.1, pulse: 1.6 },

  // ---------- weather (scaled by map.weather.intensity unless noted) ----------
  // fogMul: fog density multiplier; cloud: extra cloud cover; heaps: share of the sky that heaped clouds take (none under an open sky: map.weather.open); wet: ground wetness; snow: snow cover added to flat ground;
  // dim: key light multiplier; particles: which systems run; wind: wind vector multiplier; stars: visibility multiplier;
  // pale: how much fog.pale the fog takes on.
  weather: {
    kinds: {
      clear: { fogMul: 0.8, cloud: -0.12, heaps: 0.46, wet: 0, snow: 0, dim: 1, stars: 1, wind: 1, particles: [] },
      ash: { fogMul: 1.1, cloud: 0.05, heaps: 0.5, wet: 0, snow: 0, dim: 0.92, stars: 0.8, wind: 1, particles: ['ash'] },
      rain: { fogMul: 1.3, cloud: 0.35, heaps: 0.95, wet: 1, snow: 0, dim: 0.82, stars: 0.15, wind: 1, particles: ['rain', 'splashes', 'mist'] },
      snow: { fogMul: 1.35, cloud: 0.3, heaps: 0.6, wet: 0.1, snow: 0.75, dim: 0.8, stars: 0.3, wind: 0.6, pale: 0.25, particles: ['snow', 'mist'] },
      fog: { fogMul: 2.4, cloud: 0.2, heaps: 0.6, wet: 0.3, snow: 0, dim: 0.75, stars: 0.3, wind: 0.5, pale: 0.25, particles: ['mist'] },
      storm: { fogMul: 1.45, cloud: 0.55, heaps: 1.1, wet: 1, snow: 0, dim: 0.7, stars: 0, wind: 1.6, particles: ['rain', 'splashes', 'mist'] },
    },
    // share of an effect already there at intensity 0 (light: key light and fog)
    floor: { effect: 0.35, light: 0.4, stars: 0.5, particles: 0.3 },
    overcastGain: 1.6, // extra cloud cover -> how overcast the sky counts as
    under: 2600, // nothing falls out of the clouds higher up than this
    maxFogDensity: 0.00072, // cap so a threat 1200 units away still reads (pillar 3)
    defaultWind: [14, 5],
    // falling particles in a box that wraps around the camera (units). fall: speed (units/s); size: [min, max] world units
    // length: seconds of motion blur
    rain: { box: [900, 700], fall: 520, length: 0.022, width: 0.45, minPx: 1.3, near: [24, 90], color: swatch.denim778, alpha: 0.75 },
    snow: { box: 800, fall: 34, sway: 14, size: [1.6, 4.2], color: swatch.slate947, alpha: 0.85 },
    ash: { box: 900, fall: 22, sway: 9, size: [1.2, 3.2], color: swatch.smoke636, alpha: 0.55, ember: 0.06, emberColor: swatch.orange752, emberGain: 4 },
    splash: { radius: 520, life: [0.28, 0.5], size: [1.2, 3.5], color: swatch.denim823, alpha: 0.35 },
    // dust in the haze while a lid comes down: s until it is up, s until it has settled, how much thicker
    stir: { rise: 2.5, fade: 24, by: 0.9 },
    // beside: amount next to rain or snow
    mist: { radius: 1500, height: [6, 40], size: [380, 820], drift: 0.4, alpha: 0.13, color: swatch.slate716, beam: 0.5, beside: 0.6 },
    // the camera floodlight lights precipitation and mist inside its cone: radiance gain per unit of flood intensity
    beam: { gain: 0.0005, range: 0.6, near: [30, 120] }, // near: fade-in distance from the lamp [from, to] // range: fraction of the flood distance
    // a flash that lights the scene and the clouds: one far behind the clouds of a storm (core/world/farflash.ts), or that of a great blast (effects/index.ts, glare)
    flash: {
      color: swatch.denim884, intensity: 9, hemi: 2.4, fogGain: 0.5, // fogGain: brightening of the fog
      far: {
        pulses: [2, 3], apart: [0.12, 0.3], decay: 3.2, over: 3, ground: 0.22
      }, // of a storm: it flickers softly, s between, how fast it fades, s after which it is over; ground: share of its light that reaches the land
      skyGain: 0.9, maxSky: 1.0, // how much a flash lights the clouds
      reflectGain: 5, // brightening of the sky's reflection on wet ground per flash
      // the flash light: how far from the place it is aimed at, how steeply it shines at least, flash it is aimed from on
      source: { distance: 3000, minRise: 0.6, min: 0.002 },
    },
  },

  // timeMix: biome fog colour -> time's; pale: what kinds with `pale` mix in; above: share of it on high ground (map.plateau), over the mist of the plain; aloft: share of it, coming in between these heights of the eye; farther up no denser than the last / the height
  fog: { color: swatch.slate248, density: 0.00030, timeMix: 0.55, pale: swatch.slate494, above: 0.55, aloft: [0.68, 250, 900, 0.36] },
  // haze shared by the fog, sky horizon and mountains: thick near the ground (exponential height fog), horizon glow (sunset,
  // dawn or colony glow), city glow toward the skyline, distant fires on the horizon, scatter around the key light.
  atmosphere: {
    height: { base: -10, falloff: 110, density: 0.00055 },
    horizonGain: 0.9, horizonSharp: 7,
    // toward the capital the land shows farther out: share of the fog left there, from which to which cosine off its direction; none of it in fog as `thick` as that
    far: { share: 0.55, from: 0.45, to: 0.9, thick: [0.00045, 0.0006] },
    fires: [ // azimuth (radians, sim angle), angular width; strength comes from the biome
      { az: -1.25, width: 0.18 }, { az: 0.55, width: 0.1 }, { az: 2.35, width: 0.14 }, { az: 3.7, width: 0.08 },
    ],
    fireColor: swatch.flame552, fireHeight: 14, fireFlicker: 0.35,
    city: { color: swatch.orange511, power: 3, height: 10 }, // sodium glow over the skyline sector
    // A sound that the swarm listens to (TRANCE). On what the sphere of it passes over there is a soft edge of light, `wide` units before it and `tail` behind, × `light`; veil: where it has been, `share` of the
    // colours give way to that `tint` of grey; in: s until all of it is there. shells: the spheres in the air: [s behind the first, share of its light] each; fill: of their light where one looks straight through,
    // rim: how narrow the bright edge is; inside: what is left of it all for an eye inside, `passes` s after it has gone over it; goes: s in which they fade once they are over the whole field; through: how much of them at least comes through the haze. source: the light where it is made: size
    // (share of its distance), gathers: s before, fades: s after it has set out, `stays` of it until the sound is over, breathing (rad/s)
    hush: {
      wide: 160, tail: 900, light: [2.2, 1.3, 4], veil: { share: 0.4, tint: [1.02, 0.84, 1.3], in: 0.4 },
      shells: { color: swatch.violet641, gain: 1.5, behind: [[0, 1], [0.3, 0.4], [0.6, 0.18]], fill: 0.05, rim: 2.6, inside: 0.25, passes: 0.9, goes: 1.8, through: 0.45, parts: 96 },
      source: { size: 0.075, gain: 3, gathers: 1.4, fades: 1.6, stays: 0.3, breath: 1.7 },
    },
  },

  sky: {
    radius: 9000, // scaled to the camera far plane
    stars: { count: 2600, minSize: 1.2, maxSize: 3.4, twinkle: 1.6, color: swatch.iris931 },
    moonSize: 0.016, // angular radius (rad)
    halo: [600, 0.5, 40, 0.07], // moon halo: tight [power, gain] and wide atmospheric [power, gain]
    // camera-following ridge rings behind the far terrain, near ring first (height scaled by the biome relief; haze: mixed into
    // the lower part)
    mountains: [
      { dist: 5600, height: 0.7, color: swatch.slate226, seed: 3, rough: 0.55, haze: 0.55 },
      { dist: 6800, height: 1.05, color: swatch.slate201, seed: 7, rough: 0.5, haze: 0.38 },
      { dist: 7900, height: 1.5, color: swatch.slate178, seed: 11, rough: 0.45, haze: 0.2 },
    ],
    // detail: rock and gully noise frequency around the rings (per radian); base: foot of the rings; mixed in: the biome's fog
    // colour, the key light's colour on the crest (rim) and snow brightness per key intensity
    ridge: { segments: 200, detail: 160, base: -300, sink: [1200, 4500], fogMix: 0.25, rim: 0.14, snow: 0.16 },
    // The clouds the drop goes through (sky/clouddeck.ts). dark, sky, key: how much of the night's haze, sky and key light is in their colours, closed: how much of that is left under a closed sky, flash: what a flash adds; drift: × the wind
    deck: { dark: 0.75, sky: 0.2, key: 0.2, closed: 0.42, flash: 0.5, drift: 6,
      // Where they stand (sky/cloudfield.ts), in units. reach: how far; path: those that stand between the ship and the field [ahead of the drop, beside it, over their height, half as long], through: one more, right in its way, where they are a closed cover;
      // size: half their length, least and most, grow: how much more at the end of reach, closed: × that where they take all of the sky; high: over and under their height; apart: how close two
      // come (share of both sizes); fill: how much of its square one fills; fine: farther off than this they have fewer puffs; wind: the way they lie (radians); dense: how much of the sun one puff takes from the next
      field: {
        reach: 52000, through: [120, 60, -200, 1750], path: [[2300, 1700, -150, 1600], [2100, -1900, 200, 1500], [-1100, -2300, 100, 1300]],
        size: [650, 2900], grow: 1.6, closed: 1.5, high: [-700, 700], apart: 0.62, fill: 0.5, fine: 11000, wind: 0.5, dense: 0.42,
        heap: {
          deep: [0.5, 0.85], tall: [0.35, 0.7], lobes: [3, 6], puffs: [26, 40], radius: [0.42, 0.2]
        }, // of its half length: its depth, height; heads it has; puffs; radius of a puff in the middle low and at the edge or high
      },
      // Beyond their reach a sheet of them out to the horizon (sky/cloudsheet.ts): from, to; size of its clouds; how far it takes to come in; far: distance in which the haze takes it; bank: what it is when seen slantwise. slant: (sine of the angle) all
      // bank, all single clouds; gone: where it ends over the horizon; heads: how many clouds one tells apart in a radian, tall: how much flatter than wide they are; uneven: how much of them shows, soft: how blurred
      sheet: { from: 34000, reach: 420000, size: 15000, soft: 16000, far: 90000, bank: { slant: [0.3, 0.5], gone: [0.004, 0.05], heads: 8, tall: 2, uneven: 0.8, soft: 0.16 } },
      // Their puffs (sky/cloudpuffs.ts). most: of them; near: nearer than these × its radius one fades; fade: so far from the middle of the field a cloud fades and is gone; far: distance in which the haze takes them; fine: shreds finer than the picture: size, how deep
      // they eat, up to which distance; sort: units the eye moves until they are put in order again: at least, and as a share of how far off their height is; inside: how fast it gets gray in one; reach: farther than this from their height one is in none; light: low: of the sky at the foot of a cloud; sky, key: of the sky and the sun;
      // horizon: farther off than `from`, for an eye so far under them, they fade over the horizon within `soft` (sine of the angle);
      // rim: light through their edges toward the sun, round: how narrow; bake: the pictures: size, depth (pixels), heads of a puff, how far out, how large, how much noise eats, how hard its edge, how dense for light and for the eye
      puffs: {
        most: 9000, near: [0.35, 1.5], fade: [40000, 52000], far: 34000, fine: { size: 130, gain: 1.8, from: [2500, 8000] }, sort: [160, 0.08], inside: 1.6, reach: 4500, horizon: { from: [2000, 7000], under: [0, 700], soft: 0.1 },
        light: { low: 0.75, sky: 1.08, key: 1.35, rim: 0.9, round: 5 },
        bake: { size: 96, depth: 64, heads: 26, spread: 0.6, radius: [0.24, 0.5], eaten: 1.25, hard: 1.1, dense: 4.5, solid: 5, seed: 41 },
      },
      // The haze on the low land, for eyes over it (sky/groundmist.ts), the same over the field and all around: distance in which it hides most of the land, how much more in its banks and less between them, their size; pale: how
      // bright, haze: distance in which it takes the haze's colour; from: heights of the eye at which it comes in
      mist: { thick: 40000, uneven: 0.7, size: 9000, pale: 0.2, haze: 45000, from: [900, 5000], city: [0.4, 2500] },
      // shreds of cloud beside the machine: box around the eye [wide, high], none closer than `near`; size [least, most], tall: how much longer than wide; gray: from how
      // thick a cloud on all of them are there and it begins to get gray all round, and where nothing else is seen
      wisps: { count: 46, box: [1500, 1300], near: 130, size: [90, 260], tall: 1.9, gain: 0.85, gray: [0.15, 1] },
    },
    // share of each thing that full cloud cover takes away; thin: of the high thin clouds that the dome itself draws, so much there are under an open sky
    overcast: { thin: 0.5, glow: 0.45, scatter: 0.5, moon: 0.55, halo: 0.6, cloudUnder: 0.5, cloudLit: 0.75, aurora: 0.8, fires: 0.3 },
    clouds: { scale: 0.00028, height: 1800, speed: [6, 2.5], cover: 0.48, soft: 0.28, density: 0.85, glowLift: 0.9, lining: [24, 1.6] },
    plumes: { width: 1.3, spread: 5, lean: 0.3, speed: 0.6, top: [0.2, 0.55], opacity: 0.8, glow: 1.1, glowFall: 9 }, // smoke over the horizon fires
    aurora: { color: swatch.lilac335, color2: swatch.mist383, frost: swatch.mint630, frost2: swatch.violet443, speed: 0.012, band: [0.25, 0.7], max: 1.6 },
    // distant settlement on the far terrain with lit windows: arc (radians of azimuth per sector, around the map centre),
    // rows deep between reach [min, max] units beyond the map's half diagonal; scatter: depth spread within a row; width: of a building
    skyline: {
      reach: [700, 2600], rows: 3, scatter: 300, windowGain: 2.6, blink: swatch.red648, blinkGain: 5, flareGain: 6,
      town: { sectors: 3, arc: 0.55, width: [30, 110], height: [40, 140], density: 0.55, lit: 0.35, color: swatch.slate174, light: swatch.orange818 },
      metro: { sectors: 4, arc: 0.9, width: [30, 140], height: [180, 900], density: 0.85, lit: 0.45, color: swatch.slate160, light: swatch.amber854, light2: swatch.mist857 },
      industrial: { sectors: 3, arc: 0.6, width: [30, 110], height: [80, 420], density: 0.6, lit: 0.25, color: swatch.gray165, light: swatch.orange787,
        stacks: { chance: 0.35, width: 9, height: [120, 380], flare: swatch.flame712 } }, // smokestacks: height above their building,
    },
    // the capital (config/world/capital.ts) on the horizon of the story's nights, in its own metres; there the settlements above are left out
    capital: {
      // Its plan, its light and its haze are measured in units of so many metres, but for `land`: so tuned, the Lantern of 9,400 of them stands 1,100 m high, the great ones 400 to 800 m
      unit: 0.115,
      middle: -29500, spread: [1.75, 1.2], // of the high quarter around the Lantern: how far south of the city's middle, × the places of the great ones
      flame: 5200, // height of the light in the Lantern (before `tall`)
      arms: [2300, 3300], // where the windows of its arms thin out and end; above that they are smooth and dark (m)
      spire: [0.5, 0.66], // the same for every slender tower: shares of its height
      tall: 1.3, // × the heights below and in render/sky/capital/plan.ts
      // the towers between the great ones: how many, how high and wide, how far they stray from the middle of the high quarter (x, z) or, wide, all over the ground; lit: share of lit windows
      crowd: [
        { count: 520, height: [1900, 4500], width: [300, 660], stray: [15000, 6500], lit: [0.2, 0.5] },
        { count: 1500, height: [800, 2700], width: [260, 640], stray: [19000, 9000], lit: [0.2, 0.55] },
        { count: 3000, height: [170, 1000], width: [240, 760], wide: true, lit: [0.15, 0.6] },
      ],
      plain: 900, // a house lower than this is a mere block
      // outside the wall: how many houses, how far they reach out from it, how far around it (rad), how high and wide, share of lit windows
      suburbs: { count: 1500, reach: 4200, turn: 2, height: [55, 260], width: [90, 300], lit: [0.3, 0.8] },
      behind: {
        rows: 4, count: 110, height: [1700, 3900], width: [500, 1300], from: -14000, step: 9000, span: 42000
      }, // the quarters beyond the middle, only shapes in the haze: how far south the first row stands, to the next
      great: [1.3, 5000], // of the great ones beside the Lantern: × their sizes, how high at most (before `tall`)
      lit: { great: 0.4 },
      wall: {
        arc: 1.4, step: 1300, height: 700, tower: 950, gate: 1250, lamps: 420, bend: [0.02, 0.3]
      }, // arc: half of what is seen of it (rad); bend: where it turns away from us it fades (cosines); lamps: from one to the next
      // warnFrom: towers this high carry a red light; guns, emergency, fires: shares of the wall's towers and of the eastern buildings
      lights: { warnFrom: 4300, guns: 0.25, emergency: 0.05, fires: 0.0035, lanes: 26, perLane: 10, flyers: 22, beams: 8, beam: { length: 5200, spread: 0.03, gain: 0.1 },
        // code: how it moves and blinks (render/sky/capital/material.ts); size in pixels, gain: brightness; dark: only where the power is out, keeps: goes on without it
        kinds: {
          wall: { code: 0, size: 1.5, color: swatch.amber863, gain: 0.8 }, warn: { code: 1, size: 1, color: swatch.red653, gain: 1.1 }, lamp: { code: 6, size: 15, color: swatch.amber904, gain: 1.9, keeps: true },
          traffic: { code: 2, size: 1, color: swatch.denim921, gain: 0.35 }, flyer: { code: 3, size: 1.1, color: swatch.white, gain: 1, keeps: true }, gun: { code: 4, size: 9, color: swatch.sand925, gain: 2.5, keeps: true },
          emergency: { code: 1, size: 1.4, color: swatch.flame692, gain: 1, dark: true }, fire: { code: 5, size: 5, color: swatch.flame705, gain: 1.4, dark: true },
        },
      },
      // The land around it, drawn for eyes that are high above it (from the ground little more than its edge is seen, between the last of our land and the wall): rings: of its mesh, from the wall outward (m), around: pieces of each; slope: how far out it has come down to the plain (m); from: heights (m) between which the outer part of our own land gives way to it;
      // dull: how gray the colours of the map's ground are out there, pale: how much darker bright ground is than its colour, light: how well sky and key light it; wood: how dark woods are against it; field: size of a field, crooked: how far apart and how far their rows bend, farms: size of the regions with fields, and from which to which distance beyond the battlefield they begin (m), patch: size of the bare or overgrown spots everywhere, woods: of a wood (m), clear: between which distances beyond the battlefield they begin (m); ranges: mountains that go on beyond a field with mountains around it: how much of them by the style of its relief (all beside a river that runs out of it, none before the capital), size of one (m), how high (what rises, × the noise), `off` the river they begin and stand, between which distances `out` they come down, how level (1: flat) ground is on which the first and all snow or soil holds, and how `dark` the rock is against that; border: how that distance wanders to and fro (size of its bays, how far), over how much of it single trees and rocks thin out, how dark the land is there and over what way it gets lighter; around a mine: from one terrace to the next, and how far they run out (m); layer: height of the mist that lies on it (m), mist: how thick that is (1/m), far: distance in which the air takes all of it (m), least: what the air
      // near the end of the drawn land leaves of it; lamps: how bright the light of lamps lies on roads (terrain/farroads.ts); river: points of its course, and between which distances from the eye it pales (m); farm: from one to the next (m), share with a light, brightness; streets: how far they run out from the wall (m), from one lamp to the next (m), brightness
      land: {
        rings: [0, 80, 200, 350, 550, 800, 1200, 2500, 6000, 16000, 60000], around: 64, slope: 800,
        from: [14, 45], dull: 0.22, pale: 0.12, light: [0.66, 0.8], wood: 0.42, field: [260, 170],
        crooked: [900, 210], farms: [1700, 90, 420], patch: 34, trees: 8.5, woods: 900, clear: [60, 760],
        ranges: { of: { peaks: 1, ridge: 0.6 }, size: 560, high: 900, off: [110, 420], out: [900, 6200], rock: [0.62, 0.86], dark: 0.32 },
        border: { size: 95, torn: 190, trees: 280, tone: 0.58, over: 190, terrace: 58, runs: 520 }, layer: 45,
        mist: 0.0004, far: 9000, lamps: 0.22, river: { points: 40, fades: [500, 3200] }, farm: [330, 0.3, 0.7],
        streets: [420, 46, 1]
      },
      // its half without power: the border runs `from` east of the middle, wanders by `wander` in bays so long, and by up to `ragged` from one block to the next; keep: share of the houses there that have light of their own; left: of the light in the windows of the others, uneven: how much one house differs from the next
      dark: { from: 1300, wander: 1900, bay: 4300, ragged: 2600, block: 1500, keep: 0.05, left: 0.07, uneven: 0.9 },
      pixel: 1 / 643, // rad: what a light is measured in (a pixel of a 1080 lines high picture)
      window: { pitch: [1.9, 1.5], gain: 0.9, storey: 260, deck: 0.2 }, // pitch: from one window to the next, across and up (pixels as seen from where we stand); storey: m between the bright decks of the great ones, deck: how bright those are
      street: { height: 170, gain: 0.55, outside: 0.14 }, // light from between the buildings on their feet, outside: share of it beyond the wall
      // banks of haze between the rows: [share of the radius south of the middle, height, how thick], the last ones across the lower storeys
      veils: [
        [0.7, 3800, 0.5], [0.45, 3400, 0.5], [0.2, 3000, 0.45], [0, 2600, 0.45], [-0.18, 2300, 0.45],
        [-0.34, 1900, 0.4], [-0.5, 1500, 0.4], [-0.64, 1200, 0.4], [-0.78, 900, 0.45], [-0.93, 700, 0.55]
      ],
      // low clouds that hang about the tops: [x, height, z (from the high quarter), width, height of the cloud, how thick]
      clouds: [
        [-9300, 3900, 2600, 9200, 420, 0.7], [12000, 4300, 1900, 9800, 380, 0.65],
        [-2300, 5700, 200, 5400, 300, 0.5], [21000, 2700, 2300, 8600, 330, 0.65],
        [-22000, 3100, 800, 9200, 360, 0.65], [5800, 3300, -3300, 6000, 260, 0.55]
      ],
      haze: 1.8, // thickness of the haze as far as the city's middle, whatever the night
      lift: 0.35, // how much better its lights get through it than its walls
      color: swatch.slate243, keyGain: 0.35, skyGain: 0.4, // its walls, in the light of the key and the sky
      blackout: 0.7, // how fast the lights go out (1/s)
      warm: swatch.orange826, cool: swatch.denim854, neon: swatch.mint831,
      // in the 2D backdrop: share of the lesser towers, height of the lowest drawn and of a row of lights (m), how far back the haze has all of it and from where it is seen (m), what the picture is
      // across (m) and high (× that)
      flat: { density: 0.6, least: 500, row: 130, deep: 34000, from: 46000, across: 42000, aspect: 0.32, wall: swatch.slate187, air: swatch.slate286 },
      glow: { color: swatch.orange688, high: swatch.blue620, gain: 0.26, air: 0.12 }, // under the clouds, warm below and blue above; in the air between the towers
    },
  },

  // ---------- ground ----------
  terrain: {
    chunk: 1200, // ground mesh chunk size (frustum culling, LOD)
    lodDist: [2400, 4600], // switch distance to LOD level 1, 2
    skirt: 26, // depth of the vertical strip that hides cracks between LOD levels
    detailRepeat: 130, // world units per detail texture tile
    detailFade: [500, 2600], // procedural ground patterns fade out over this view distance
    // surface palette (index = catalog SURFACE id): a/b colour pair, roughness, porous (how much rain darkens and pools on it),
    // snow (how readily snow settles), detail (how strongly the generic grit texture shows), rockSlope (blends to rock on slopes)
    surfaces: {
      ash: { a: swatch.gray475, b: swatch.gray570, rough: 0.95, porous: 0.6, snow: 1, detail: 1, rockSlope: 1 },
      grass: { a: swatch.sage373, b: swatch.khaki456, rough: 0.93, porous: 0.35, snow: 1, detail: 0.45, rockSlope: 1 },
      dirt: { a: swatch.stone412, b: swatch.umber481, rough: 0.95, porous: 0.8, snow: 1, detail: 0.8, rockSlope: 1 },
      field: { a: swatch.umber369, b: swatch.sand470, rough: 0.96, porous: 0.85, snow: 1, detail: 0.4, rockSlope: 0.6 },
      asphalt: { a: swatch.gray289, b: swatch.gray350, rough: 0.86, porous: 1, snow: 0.6, detail: 0.5, rockSlope: 0 },
      concrete: { a: swatch.gray476, b: swatch.stone545, rough: 0.9, porous: 0.9, snow: 0.7, detail: 0.35, rockSlope: 0 },
      sand: { a: swatch.sand587, b: swatch.sand647, rough: 0.97, porous: 0.25, snow: 1, detail: 0.5, rockSlope: 1 },
      rock: { a: swatch.slate395, b: swatch.gray477, rough: 0.88, porous: 0.45, snow: 0.6, detail: 0.9, rockSlope: 0 },
      snow: { a: swatch.slate716, b: swatch.slate823, rough: 0.72, porous: 0, snow: 1, detail: 0.15, rockSlope: 0.7 },
      mud: { a: swatch.stone267, b: swatch.stone327, rough: 0.55, porous: 1, snow: 0.8, detail: 0.5, rockSlope: 0.5 },
      gravel: { a: swatch.gray448, b: swatch.gray526, rough: 0.93, porous: 0.5, snow: 0.9, detail: 1, rockSlope: 0.5 },
      shallow: { a: swatch.stone328, b: swatch.stone382, rough: 0.45, porous: 1, snow: 0, detail: 0.5, rockSlope: 0 },
      water: { a: swatch.stone237, b: swatch.stone278, rough: 0.5, porous: 1, snow: 0, detail: 0.3, rockSlope: 0 },
      ice: { a: swatch.denim696, b: swatch.denim819, rough: 0.2, porous: 0, snow: 0.5, detail: 0.1, rockSlope: 0 },
      bridge: { a: swatch.gray397, b: swatch.stone456, rough: 0.9, porous: 0.7, snow: 0.6, detail: 0.6, rockSlope: 0 },
    },
    // library textures on the ground (render/textures.ts ground arrays): layer per surface, albedo contrast, detail normal strength, cavity AO, wet darkening,
    // amount, macro brightness variation (amount, scale), second-scale anti-tiling (blend noise scale, scale ratio, mix) and
    // how strongly puddles prefer the texture's hollows
    texture: {
      layer: { ash: 'ash', grass: 'grass', dirt: 'dirt', field: 'dirt', asphalt: 'asphalt', concrete: 'concreteFlat', sand: 'sand',
        rock: 'rock', snow: 'snow', mud: 'mud', gravel: 'gravel', shallow: 'mud', water: 'mud', ice: 'ice', bridge: 'concreteFlat' },
      albedo: 0.7, normal: 1.3, ao: 0.75, wetDark: 0.5, macro: 0.16, macroScale: 0.0021, blendNoise: 0.0037, second: 0.41, secondMix: 0.55, puddleHeight: 0.5,
    },
    rock: [0.28, 0.6], // slope (1 - normal.y) range blending natural ground to rock
    splatMax: 2048, // texels along the longer side of the baked splat
    jitterNoise: [0.021, 0.047], // boundary wobble frequencies (per unit): wide, fine
    wearNoise: 0.013, // wear mask frequency (per unit)
    jitter: 0.8, // surface boundary wobble (in surface cells) so edges read organic, not pixelated
    variation: { scale: 0.0042, fine: 0.021, amount: 0.65 }, // a/b mix noise (per unit) and strength
    // steep ground from high up (render/terrain/faces.ts): level: ground (its normal's y) between which it begins; ribs: down the faces [how wide, how long, share], bend: how far they wander, over what size [across, up]; deep: units from a gully to a rib; plain: how much of the layers and of the texture's tiles the bare rock's mean colour covers; shade: light in a gully, on a rib;
    // snow: where it lies, by how level the ground is, `holds` more in the gullies; dim: snow on slopes is darker, down to dim[2] where the ground is no more level than dim[0]
    faces: {
      level: [0.94, 0.8], ribs: [[190, 900, 0.5], [74, 330, 0.32], [30, 120, 0.18]],
      bend: { size: [520, 760], by: 340 }, deep: 60, plain: 0.85, shade: [0.55, 1.35], snow: [0.7, 0.86],
      holds: 0.9, dim: [0.5, 1, 0.55]
    },
    crease: { gain: 0.012, max: 0.32 }, // darken valleys and creases by height curvature
    // burnt patches (biome sets the amount), gone over the slope range
    scorch: { scale: 0.0019, from: 0.6, to: 0.7, color: swatch.stone190, rim: swatch.umber381, rimWidth: 0.06, rimAmount: 0.35, slope: [0.1, 0.3] },
    wetBank: { range: 55, amount: 0.28, rough: 0.45 }, // ground darkens toward water
    // puddles collect on flat, low, porous ground: slope limit, base level, curvature gain, extra near water, noise scale
    puddle: { flat: 0.04, level: 0.45, low: 0.6, bank: 0.3, noise: 0.0065 },
    snowline: { rise: 180, wobble: 160, slope: [0.35, 0.7] }, // snow above the biome's snowline: fade height, noise, slopes it leaves bare
    snowSlope: [0.15, 0.45], // slope range over which falling snow no longer settles
    snowColor: swatch.slate843, snowKeyTint: 0.12, // tint: share of the key light's colour in it
    // a layer of ash (`settled` of a place): thick: units the relief at its edges makes it out to be; hold: how much of it stays on open ground and, on top of that, in hollows and at the
    // foot of slopes (from this curvature on); grown: share the swarm has trodden away where its growth is
    settled: { thick: 9, hold: [0.8, 0.35], hollow: [0.05, 0.6], grown: 0.7 },
    fieldRows: { spacing: 22, depth: 0.55 }, // ploughed rows (units between furrows)
    slabs: { size: 64, joint: 0.035 }, // concrete slab joints (units, joint width as a slab fraction)
    far: { // terrain beyond the height grid out to the horizon
      reach: 7600, rings: [0, 60, 120, 200, 320, 460, 620, 800, 1000, 1250, 1550, 1900, 2300, 2900, 3700, 4800, 6200, 7600], segments: 220,
      scale: 0.00065, peak: swatch.slate643, snow: swatch.slate855, edgeBlend: 900, rise: 0.7, // rise: extra relief toward the outer edge
      // seen from high up it gives way to the land the sky draws (RENDER.sky.capital.land): all of the low ground from this distance on, what is higher than that only where the far land ends
      // From still higher (eye: heights between which that comes in) the edge of the map itself does: border: from where to where, units beyond it (less than 0: within), ragged: how far that wanders to and fro
      aloft: { from: 900, high: [90, 380], end: [3800, 7200], eye: [1000, 2600], border: [-560, 60], ragged: 1100 },
      /**
       * The plain around a plateau (map.plateau; render/terrain/plain.ts), by the distance d from the field. relief: share of the far relief it has everywhere; rings: of its mesh, instead of those above; begins: so far out it is painted in its own colours; foot: over its lowest ground the
       * plateau begins between these heights; hills: size of one, height near and far, between which d they grow, shape: of the noise, from no hill to a whole one; woods: size, from: the noise over which there is one, soft: how sharp its edge is, beside: more of them by the field, and as far as
       * where; trees in a clump so wide, of which `firs` are, tall: least and most, sink: so deep they stand, out: how far there are any, lone: of the squares without a wood, so many have a clump too; fields: size, crooked: how far the lines between them bend, farms: size of the country that is tilled; tones: of a field;
       * map: texels a side of the picture of the woods; haze: what it leaves of the land's own colour: on hills (over: heights at which that comes in), in gaps of so a size, from so far out, `last` of that at the horizon (far)
       */
      plain: {
        relief: 0.03, rings: [0, 80, 180, 320, 500, 720, 960, 1220, 1500, 1800, 2120, 2460, 2820, 3200, 3620, 4080, 4600, 5180, 5820, 6500, 7000, 7600], begins: 350, foot: [40, 260],
        hills: { size: 2300, near: 130, far: 420, grow: [500, 6500], shape: [0.4, 0.75] },
        woods: { size: 1900, from: 0.53, soft: 0.16, beside: [0.09, 900], color: swatch.sage267, clump: 230, trees: 13, firs: 0.65, tall: [70, 130], sink: 14, out: 5200, lone: 0.035 },
        fields: { size: [900, 420], crooked: 700, farms: 2600 }, tones: [swatch.sand496, swatch.sage387, swatch.stone274, swatch.khaki468, swatch.sand537], map: 256,
        haze: { hills: 0.3, over: [30, 260], gaps: 0.38, size: 2600, from: 900, last: 0.6, far: [3500, 7600] },
      },
      /**
       * Roads and railways that go on beyond the field (render/terrain/farroads.ts). most: of them on one map; under: units that one begins before its ribbon ends, which fades out over it; toCity: cosine to the capital's gate from which on it leads there; ease: over how far it turns that way; sway: how far it winds [out to the
       * horizon, to the gate], wave: and how slowly, settle: over what way that comes in; faint: how it pales where it is narrower than a pixel (exponent); tone: how light each kind is, × the colour of its ribbon, water: that of a river; lamps: only on roads to the capital: every so many units, from: where their light comes in, reach: how far it
       * lies, × half the road's width, pools: how much brighter it is under each, faint: as above
       */
      roads: {
        most: 8, under: 600, toCity: 0.75, ease: 4200, sway: [700, 1600], wave: 6400, settle: 12000, faint: 0.42,
        tone: { highway: 2.2, street: 2.2, dirt: 1, rail: 0.85, river: 1 }, water: swatch.denim282,
        lamps: { every: 420, from: [0, 9000], reach: 1.25, pools: 0.1, faint: 0.6 }
      },
      tuck: { in: 40, down: 8 }, // the first ring sits this far inside the grid edge and below it
      snowline: { rise: 200, wobble: 300, amount: 0.85 },
      texture: { scale: 6, amount: 0.75 }, // library textures on the far land: tile size × scale, contrast
      /**
       * The land around a valley whose river runs out of the field (map.outflow; render/terrain/downriver.ts), by the distance d from the field. rings: of its mesh, instead of those above, every second one where the quality asks for no more than `few`; fall: it sinks by `slope` × d, after `ease`;
       * blend: so far out the field's border still shows [on the valley's floor, beside it], its heights smoothed over `forget` × d; hills: the mountains go on so high and broad, `base` of it the ground they all stand on, and have come down between out[0] and out[1]; valley: half the width of its floor
       * and to where its sides have risen, from the river's edge, each [at the field, × d]; roll: the ground's own waves, `beside` the river; stream: its bed, where the banks rise beside it, and to where no snow lies on them; gives: seen from above it gives way to the land
       * of the sky between these, but nothing that stands higher than `high` [some of it, all of it]; sight: so does what is this far away, as a share of what the camera sees, or it would be cut off in a line; ridges: share `left` of those on the horizon where the river goes, half: how wide that is (rad); paint (snowland.ts): snow: its colour, that of the field's own; top: how level (1 - flat ground) a face is that takes its rock from the side, level: ground on which snow holds [none, all of it], ragged: how torn that line is, scale: over how many units;
       * thin: seen from high up snow holds only on ground that is so much more level than in the field; worn: patches without snow, by the same noise, so `bare`, and ending between fades[0] and fades[1]
       */
      downriver: {
        few: 5, rings: [0, 50, 110, 180, 260, 350, 450, 570, 710, 880, 1080, 1300, 1540, 1800, 2080, 2380, 2700, 3050, 3430, 3850, 4300, 4800, 5400, 6100, 6800, 7600],
        fall: { slope: 0.055, ease: 300 }, blend: [260, 1000], forget: 1.5,
        hills: { amp: 2600, scale: 2900, base: 0.22, sharp: 1.1, out: [2600, 7400] }, valley: { half: [520, 0.4], side: [1300, 0.8] },
        roll: { amp: 34, scale: 1300, beside: [60, 700] }, stream: { deep: 30, bank: [-20, 110], bare: [-10, 70] }, gives: [2500, 7000], high: [80, 420], sight: [0.82, 0.97], ridges: { left: 0.3, half: 0.35 },
        paint: { snow: swatch.slate804, thin: 0.1, top: [0.72, 0.9], level: [0.66, 0.84], ragged: 0.4, scale: 150, worn: [0.58, 0.76], bare: 0.7, fades: [900, 5000] },
      },
      highland: {
        from: [5200, 7000], blend: 700, shore: 220, deep: 120, bed: [-160, 60], climb: [-160, 500],
        stand: [60, 1500], peaks: 2600, scale: 2100, out: [1900, 6500]
      }, // around a lake behind a dam (map.reservoir): from where to the south, its shore and peaks over the water, how far below that its bed lies, and how far it goes on; by the distance from its edge: where the bed has come up, the shore climbs and the peaks stand
      valley: { half: 420, side: 1300 }, // every mountain pass (map.passes) goes on as a valley to the horizon: half the width of its floor, and to where its sides have risen
    },
    tracks: { count: 7, width: 9, gap: 26, segment: 40, length: [500, 1400], turn: 0.25, opacity: 0.3, lift: 0.6 }, // tread marks
    clutter: { // instanced small things that follow the camera; fade out at the ring edge. Counts per cell at clutter quality 1.
      refill: 8, // cells refilled per frame: a full row of new cells (at the invisible outer edge) is done within three frames
      cell: 110, radius: 1100, fade: 0.7,
      clearance: 4, sink: 0.08, shade: [0.8, 0.35], // room to obstacles; share of its size a piece sits in the ground; brightness [least, spread]
      // look of each kind: palette material, size range, squash (height), depth, tilt, sway in the wind, rows: along the ploughed
      // rows; tints: hex or '<surface>.a' / '.b' of the biome palette, or [colour, factor or [r, g, b] factors]
      kinds: {
        pebble: { mat: 'rock', size: [2, 6], squash: 0.55, tilt: 0.3, tints: ['rock.a', 'rock.b', 'gravel.b', 'ash.a'] },
        shard: { mat: 'rubble', size: [3, 9], squash: 0.45, tilt: 0.6, tints: [swatch.stone473, swatch.stone391, swatch.gray318] },
        scrap: { mat: 'rust', size: [5, 14], squash: 0.12, depth: 0.7, tilt: 0.35, tints: [swatch.umber465, swatch.slate463, swatch.slate362] },
        clod: { mat: 'rubble', size: [2, 5], squash: 0.6, tilt: 0.4, tints: ['dirt.a', 'dirt.b', 'field.a'] },
        tuft: {
          mat: 'foliage', size: [5, 12], squash: 1, tilt: 0.2, sway: true,
          tints: ['grass.a', 'grass.b', ['grass.b', 1.15], ['grass.a', [1.2, 1.1, 0.9]]],
        },
        flower: { mat: 'foliage', size: [3, 6], squash: 1, tilt: 0.2, sway: true, tints: [swatch.khaki665, swatch.sand646, swatch.lilac592] },
        stubble: { mat: 'foliage', size: [6, 9], squash: 0.9, tilt: 0.08, sway: true, rows: true, tints: [['field.b', 1.5], swatch.sand610, swatch.sand524] },
        reed: { mat: 'foliage', size: [12, 22], squash: 1, tilt: 0.15, sway: true, tints: [swatch.khaki398, swatch.sand437, swatch.moss353] },
        snowclump: { mat: 'rubble', size: [3, 8], squash: 0.35, tilt: 0.2, tints: [swatch.slate916, swatch.slate861] },
      },
      surfaces: {
        ash: { pebble: 7, shard: 2.5, scrap: 1.2, tuft: 1.5 },
        grass: { tuft: 26, pebble: 2, flower: 1.2 },
        dirt: { pebble: 7, clod: 5, tuft: 2 },
        field: { stubble: 22, clod: 4 },
        asphalt: { shard: 1.5, scrap: 0.6 },
        concrete: { shard: 2.5, scrap: 0.8 },
        sand: { pebble: 2.5, tuft: 1 },
        rock: { pebble: 10, shard: 3 },
        snow: { pebble: 1.5 },
        mud: { pebble: 2, clod: 3, reed: 1 },
        gravel: { pebble: 16 },
        shallow: { reed: 7 },
        ice: { snowclump: 2 },
      },
      snowWeather: { snowclump: 4 }, // added on natural ground while it snows
      wind: 0.012, // sway per unit of wind speed
      // grass blades: per tuft, half width (tuft units), how far normals lean to up, root darkness (0..1 of tip), tip warmth
      blades: { perTuft: 9, width: 0.045, upNormal: 0.65, root: 0.4, tipWarm: 0.18 },
    },
  },

  // ---------- roads (map.roads ribbons) ----------
  roads: {
    step: 16, lift: 0.7, // resample spacing along the road, height above the ground
    tile: 3000, // ribbons are drawn in square pieces this big (frustum culling)
    junction: 0.35, // markings stop where another road is within its half width × (1 + this)
    // asphalt wear: repair patches (cell [length along, cells across per half width], chance, darkening), polished wheel paths,
    // paint lost on the aggregate's low spots, texture normal strength
    wear: {
      patch: [70, 1.2], patchChance: 0.16, patchDark: 0.22, wheelDark: 0.22, paintFlake: 0.55, normal: 1.1,
      shards: 7
    }, // shards: how large the teeth of an edge where it broke off are
    kinds: {
      highway: { shoulder: 0.22, color: swatch.gray297, edge: swatch.moss831, centre: swatch.amber712, dash: [36, 44], lanes: 2, wear: 0.6, rough: 0.82 },
      // curb.slope: face run (units)
      street: {
        shoulder: 0.42, color: swatch.gray310, centre: swatch.moss780, dash: [18, 26], curb: { height: 1.6, slope: 0.4 }, walk: swatch.stone518, kerb: swatch.stone613,
        rough: 0.84,
      },
      dirt: { shoulder: 0.35, color: swatch.umber420, rut: swatch.stone327, median: swatch.khaki402, rough: 0.95 },
      rail: { shoulder: 0.6, color: swatch.gray469, ballast: 3, sleeper: { every: 11, length: 26, width: 3, height: 1.8 }, gauge: 7.2,
        rail: { width: 1, height: 1.6 } },
    },
  },

  // ---------- water (map.water lakes and rivers) ----------
  water: {
    pad: 70, // water mesh reaches this far past the outline under the banks
    deep: swatch.mist243, shallow: swatch.jade347, murk: swatch.moss319, // colour by depth (deep, shallow) and silt in shallows
    depthFade: [0, 22], // depth range from clear edge to opaque
    foam: {
      shine: 0.2, color: swatch.steel775, width: 4, amount: 0.45, scale: 0.05, speed: 0.6,
      wild: { scale: [0.055, 0.011], speed: 1.9 }, sluice: [230, 0.8], fall: 34
    }, // wild: white water, streaks across and along the flow, how much faster than it
    roughness: 0.07, normalScale: 1.1, tile: 240, // normal map tile in units
    flow: 42, // river surface speed (units/s)
    drift: [5, 2], // lake surface drift (units/s)
    sky: 0.4, // extra fresnel sky sheen on top of the environment reflection
    cool: [0.55, 0.85, 1.25], // and in which tint
    sheen: [0.05, 0.09, 0.16], ripple: 0.16, // what of the open sky is always in it; how rough what it mirrors is
    mirror: 1.1, // share of the haze and the glow on the horizon that stands in it
    lamps: { most: 10, beside: 420, gain: 0.55, sharp: 130, fall: 4e-7 }, // mirrored: so many at once, those so near to its banks; how narrow their streaks are, how they fade with the distance
    // the river beyond the field and the lake behind a dam: size of their cells, how far they lie over the land out there, how white; over which way from the field the river comes to that height, and over which it takes on the light of the open land, that whiteness and its depth [at the field, out there]; the arch that a lake begins at (its radius, how far behind its line it stands); from the ground one sees them so far
    far: { cell: 130, lift: 26, wild: 0.18, ease: [300, 2600], open: [1600, 4400], deep: [20, 40], R: 2900, arch: -90, low: [5200, 7600] },
    // twinkling moon glints: density per 100 units of river length (lake: share of that per 100 × 100 units), size range, twinkle
    // sharpness and speed, lift off the water, share lost under full cloud cover
    glints: { density: 2, lake: 0.4, color: swatch.denim844, size: [5, 13], sharp: 6, speed: 2.4, lift: 0.6, overcast: 0.8 },
    // from: share of the outline on ice that freezes a water body; its frost uses terrain.snowColor
    ice: { from: 0.4, color: swatch.mist757, crack: swatch.denim537, rough: 0.22, sky: 0.35 },
  },
} satisfies Tuning;
