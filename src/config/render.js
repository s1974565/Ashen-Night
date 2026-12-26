// 3D scene: camera, lighting, fog, post-processing, ground, roads, water, sky and weather looks.
// Units: sim units (≈ 10 cm). Colours are sRGB hex; intensities are three.js physical units tuned by eye.
// A map's look is resolved from three layers (render/look.js): RENDER.time[map.time] (sky, key light), RENDER.biomes[map.biome]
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
      far: 9000, lights: 2, floodShadow: false, godRays: 0, aberration: false, grain: false, clutter: 0, clouds: 2,
      rain: 1400, snow: 900, ash: 500, splashes: 0, mist: 0, waterCell: 48, farRings: 5, skyline: 0.5, ao: 0, groundTex: 1 },
    medium: { pixelRatio: [0.7, 1], msaa: 4, shadows: true, shadowSize: 2048, shadowExtent: 1100, bloom: true, terrainCell: 32, lod: 1, splat: 1.25,
      far: 14000, lights: 4, floodShadow: false, godRays: 24, aberration: true, grain: true, clutter: 0.6, clouds: 4,
      rain: 4000, snow: 2600, ash: 1100, splashes: 160, mist: 18, waterCell: 32, farRings: 8, skyline: 1, ao: 8, groundTex: 2 },
    high: { pixelRatio: [0.85, 1.5], msaa: 4, shadows: true, shadowSize: 4096, shadowExtent: 1400, bloom: true, terrainCell: 22, lod: 2, splat: 1.5,
      far: 16000, lights: 6, floodShadow: false, godRays: 40, aberration: true, grain: true, clutter: 1, clouds: 5,
      rain: 7000, snow: 4200, ash: 1800, splashes: 320, mist: 28, waterCell: 24, farRings: 10, skyline: 1, ao: 12, groundTex: 2 },
  },
  // procedural PBR texture library (render/textures.js, ctx.textures): resolution and anisotropy per quality. lib: every texture
  // (generators: render/textures/generators.js) with size (sim units one tile covers), depth (units of relief the height field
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
  defaultQuality: 'medium',
  shaderTimeWrap: 600, // s after which the shared shader clock starts over, so it keeps its precision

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
        lightning: { base: 0.12, big: 0.12, perRadius: 0 },
        footfall: { base: 0.2, perRadius: 0, range: 2200 }, // a giant's foot (render/units/footfalls.js); range: how far this one carries
        giantDown: { base: 0.95, perRadius: 0, range: 4500 },
        baseDown: { base: 0.5, perRadius: 0, range: 2200 },
        shieldDown: { base: 0.55, perRadius: 0, range: 2200 },
        eject: { base: 0.85, global: true },
        dropRelease: { base: 0.4, global: true }, dropLand: { base: 0.7, global: true }, // of the opening drop (config/opening.js)
        bossArrive: { base: 0.8, global: true },
        hurt: { base: 0.0, perFrac: 1.6, global: true },
      },
    },
    // a full jump's landing: units the knees give (1/s to straighten up), shake
    land: { dip: { mech: 7, pilot: 2.5 }, trauma: { mech: 0.3, pilot: 0.1 }, recover: 7 },
    eject: { pitchKick: 0.22, dropEye: 22, recover: 2.5, kickRecover: 5 },
    drop: { height: 360, distance: 760, rise: 165, spin: 0.12, blendRate: 3.2 }, // rise: how far above its own height the camera looks, over the spot
    aim: { step: 24, maxDist: 2200, refine: 6 },
  },

  light: {
    moon: { dir: [0.72, 0.58, 0.38] }, // default key direction (night moon); the live one is ctx.env.keyDir
    shadowBias: -0.0004,
    shadowNormalBias: 0.6,
    shadowRadius: 2.6, // PCF soft-shadow kernel radius (texels)
    // shadow camera: box centre this share of its extent ahead of the player, distance toward the light, depth range
    shadowBox: { ahead: 0.35, distance: 4000, near: 10, far: 9000 },
    flood: { mech: { intensity: 900, distance: 1500, angle: 0.5, penumbra: 0.7, decay: 1.2, offset: [10, 10, -4] },
      pilot: { intensity: 380, distance: 850, angle: 0.45, penumbra: 0.65, decay: 1.2, offset: [4, -2, -2] },
      color: 0xdfeaff, aim: { side: 0.4, drop: 140, ahead: 1000 } }, // aim: target ahead of the camera; side: share of the sideways offset kept
    // flat sky-colour sheen on wet ground and puddles (the environment map carries the real reflection); fogMix: horizon -> fog colour
    sheen: { gain: 0.54, fogMix: 0.4 },
    // image-based light baked from the sky dome per look (sky.buildEnvironment): intensity (time presets may override with
    // envIntensity), dimmed by cloud cover; a ground disc (time env.ground × key intensity × groundGain) fills the lower half
    env: { intensity: 1.4, cloudDim: 0.6, groundGain: 0.05, groundDrop: 200, blur: 0.02, size: 128 },
  },

  // shared materials (render/materials.js): lit surfaces by name, and the additive floodlight beam
  materials: {
    lit: {
      rock: { color: 0x6c6e75, roughness: 0.88, metalness: 0.02 },
      metalLight: { color: 0x8a939c, roughness: 0.5, metalness: 0.3 },
      rust: { color: 0x7e4a2e, roughness: 0.8, metalness: 0.2 },
      wood: { color: 0x5d4632, roughness: 0.85, metalness: 0 },
      foliage: { color: 0x26332c, roughness: 0.9, metalness: 0 },
      rubble: { color: 0x58554f, roughness: 0.95, metalness: 0 },
    },
    beam: { color: 0xfff0c8, opacity: 0.12 },
  },

  // ---------- time of day: sky colours, key light (sun or moon), fill light and the environment map ----------
  // envIntensity (optional) overrides light.env.intensity for that time.
  // key.dir points toward the light (three.js X, Y, Z). glow: horizon glow toward glowDir (sunset, dawn). moon: the visible disc
  // (its own direction; at dusk and predawn it is not the key). stars: 0..1 visibility. aurora: base strength (biome multiplies).
  time: {
    dusk: {
      key: { dir: [-0.86, 0.15, -0.42], color: 0xffa468, intensity: 2.5 },
      hemi: { sky: 0x6c7090, ground: 0x4a3c30, intensity: 1.5 },
      ambient: { color: 0x343444, intensity: 0.4 },
      env: { ground: 0x1a1410 }, // ground half of the sky-baked environment
      sky: { zenith: 0x0a1634, mid: 0x26304e, horizon: 0x5a4a50 },
      glow: { color: 0xff6a2c, dir: [-0.9, 0, -0.44], power: 3, strength: 1.4, height: 5 }, // sunset band low in the west
      sunDisc: { size: 0.05, color: 0xff8040, intensity: 3.2, below: 0.06 }, // half sunk under the horizon line
      moon: { dir: [0.55, 0.32, 0.77], color: 0xf2e6d8, intensity: 0.9, halo: 0x4a4060 },
      scatter: 0x5a3a30, scatterPower: 4, // haze lit around the key direction
      fog: 0x2a2a34, stars: 0.25, aurora: 0.2,
      cloudUnder: 0x3a2a34, cloudLit: 0xc07050,
    },
    night: {
      key: { dir: [0.72, 0.58, 0.38], color: 0xb9cdf2, intensity: 2.0 },
      hemi: { sky: 0x5a6a86, ground: 0x3a332c, intensity: 1.7 },
      ambient: { color: 0x2c3646, intensity: 0.4 },
      env: { ground: 0x15130f }, // ground half of the sky-baked environment
      sky: { zenith: 0x03050b, mid: 0x0b1324, horizon: 0x2a3142 },
      glow: { color: 0x5a3422, dir: [-0.3, 0, -0.95], power: 4, strength: 0.8, height: 7 }, // warm colony glow
      sunDisc: null,
      moon: { dir: [0.72, 0.58, 0.38], color: 0xf1f4ff, intensity: 1.7, halo: 0x4d6190 },
      scatter: 0x2c3a58, scatterPower: 6,
      fog: 0x1a2130, stars: 1, aurora: 0.55,
      cloudUnder: 0x1e1c26, cloudLit: 0x48526c,
    },
    predawn: {
      key: { dir: [-0.62, 0.34, 0.7], color: 0xa8c2ee, intensity: 1.7 }, // setting moon in the west
      hemi: { sky: 0x5c7296, ground: 0x2e3236, intensity: 1.6 },
      ambient: { color: 0x2e3a4e, intensity: 0.45 },
      env: { ground: 0x121418 }, // ground half of the sky-baked environment
      sky: { zenith: 0x060c20, mid: 0x15264a, horizon: 0x3a5474 },
      glow: { color: 0x4a7aa8, dir: [0.92, 0, -0.38], power: 2.5, strength: 1.0, height: 4 }, // cold first light in the east
      sunDisc: null,
      moon: { dir: [-0.62, 0.34, 0.7], color: 0xe8eeff, intensity: 1.4, halo: 0x4a6a9a },
      scatter: 0x2a4060, scatterPower: 5,
      fog: 0x1e2a3c, stars: 0.55, aurora: 0.25,
      cloudUnder: 0x24303e, cloudLit: 0x6a84a8,
    },
  },

  // The end of a night (render/dawn.js): in `seconds` the light goes over to `look`, which is shaped like an entry of `time` (but for the
  // moon, which stays where it is at `moon` × its light); weather and biome shade it as they do the night.
  dawn: {
    seconds: 10, moon: 0.3,
    look: {
      key: { dir: [0.9, 0.2, -0.37], color: 0xffb684, intensity: 2.9 }, // the first sun, low in the east
      hemi: { sky: 0x8e90ac, ground: 0x66503e, intensity: 2.3 },
      ambient: { color: 0x54495a, intensity: 0.55 },
      envIntensity: 2.3,
      sky: { zenith: 0x22365e, mid: 0x66708e, horizon: 0xc48a6c },
      glow: { color: 0xff8e4c, dir: [0.92, 0, -0.38], power: 2.2, strength: 1.35, height: 3.6 },
      sunDisc: { size: 0.045, color: 0xffb070, intensity: 3.4, below: 0.05 },
      scatter: 0x6a4632, scatterPower: 4,
      fog: 0x6a5c60, stars: 0.05, aurora: 0,
      cloudUnder: 0x6c545c, cloudLit: 0xf0a878,
    },
  },

  // ---------- biomes: ground palette, haze, horizon (fires, skyline, far relief), aurora ----------
  // palette: per-surface overrides of terrain.surfaces ({a, b} sRGB hex). fires: strength of each atmosphere.fires entry.
  // relief: far terrain beyond the height grid (amp = peak height, style 'ridge' | 'mesa' | 'hills' | 'peaks', snowline height).
  // skyline: distant settlement silhouette and lights ('town' | 'metro' | 'industrial' | null). city: warm sodium glow strength.
  // ashfall: light ash drifting in any dry weather (0..1 of the ash particle count). snowCover: snow on the ground in any weather.
  biomes: {
    ashplain: { fog: 0x1a2130, fogMul: 1, fires: [1, 0.55, 0.75, 0.4], relief: { amp: 1300, style: 'ridge', snowline: 1400 },
      skyline: null, city: 0, scorch: 0.85, aurora: 1, ashfall: 0.35, palette: {} },
    township: { fog: 0x1f1f2a, fogMul: 1.1, fires: [0.6, 0, 0.45, 0.25], relief: { amp: 800, style: 'hills', snowline: 2000 },
      skyline: 'town', city: 0.45, scorch: 0.35, aurora: 0.6,
      palette: { grass: { a: 0x34422a, b: 0x4c5232 } } },
    badlands: { fog: 0x2a2026, fogMul: 0.85, fires: [0.5, 0.35, 0, 0.3], relief: { amp: 1100, style: 'mesa', snowline: 9000 },
      skyline: null, city: 0, scorch: 0.3, aurora: 0.4,
      palette: { ash: { a: 0x6e5444, b: 0x82644e }, dirt: { a: 0x7a5038, b: 0x8e6044 }, sand: { a: 0x9a7452, b: 0xae8862 },
        rock: { a: 0x6a4434, b: 0x84563e }, gravel: { a: 0x6a5446, b: 0x7c6454 }, grass: { a: 0x5a5234, b: 0x6c6040 } } },
    farmland: { fog: 0x1c2228, fogMul: 1.05, fires: [0.35, 0, 0.3, 0], relief: { amp: 650, style: 'hills', snowline: 9000 },
      skyline: 'town', city: 0.2, scorch: 0.2, aurora: 0.6,
      palette: { grass: { a: 0x3a4c2c, b: 0x56602e }, dirt: { a: 0x5c4632, b: 0x725a40 }, field: { a: 0x4e3a28, b: 0x6c5634 } } },
    industrial: { fog: 0x241f1e, fogMul: 1.25, fires: [1, 0.8, 0.9, 0.6], relief: { amp: 900, style: 'ridge', snowline: 9000 },
      skyline: 'industrial', city: 0.55, scorch: 0.7, aurora: 0.3, ashfall: 0.25,
      palette: { ash: { a: 0x4a4848, b: 0x5e5a56 }, grass: { a: 0x2e3428, b: 0x3e4030 }, dirt: { a: 0x4a3e34, b: 0x5a4a3c } } },
    metro: { fog: 0x1e1e2c, fogMul: 1.15, fires: [0.7, 0.5, 0.6, 0.5], relief: { amp: 500, style: 'hills', snowline: 9000 },
      skyline: 'metro', city: 0.9, scorch: 0.45, aurora: 0.25,
      palette: { grass: { a: 0x2e3a2a, b: 0x3e4632 } } },
    frost: { fog: 0x1c2636, fogMul: 1, fires: [0.3, 0, 0, 0.2], relief: { amp: 1700, style: 'peaks', snowline: 250 },
      skyline: null, city: 0, scorch: 0.1, aurora: 2.4, snowCover: 0.35,
      palette: { ash: { a: 0x6e7684, b: 0x8a92a0 }, grass: { a: 0x4a5450, b: 0x5e6662 }, dirt: { a: 0x50484a, b: 0x605a5c },
        rock: { a: 0x4a5260, b: 0x646e7c }, gravel: { a: 0x626a74, b: 0x767e88 } } },
    // ground overgrown with dark creep: sand is where it shines with resin
    hive: { fog: 0x2c3318, fogMul: 0.9, fires: [0.25, 0, 0, 0.15], relief: { amp: 1300, style: 'peaks', snowline: 9000 },
      skyline: null, city: 0, scorch: 0, aurora: 1.2,
      palette: { ash: { a: 0x54404a, b: 0x6a5254 }, dirt: { a: 0x684650, b: 0x7c5a56 }, sand: { a: 0x55512e, b: 0x6e663a, rough: 0.5 },
        rock: { a: 0x4a363e, b: 0x624a4e }, gravel: { a: 0x5a484a, b: 0x6e5a58 }, grass: { a: 0x4c4a2c, b: 0x626038 } } },
  },

  // ---------- weather (scaled by map.weather.intensity unless noted) ----------
  // fogMul: fog density multiplier; cloud: extra cloud cover; wet: ground wetness; snow: snow cover added to flat ground;
  // dim: key light multiplier; particles: which systems run; wind: wind vector multiplier; stars: visibility multiplier;
  // pale: how much fog.pale the fog takes on.
  weather: {
    kinds: {
      clear: { fogMul: 0.8, cloud: -0.12, wet: 0, snow: 0, dim: 1, stars: 1, wind: 1, particles: [] },
      ash: { fogMul: 1.1, cloud: 0.05, wet: 0, snow: 0, dim: 0.92, stars: 0.8, wind: 1, particles: ['ash'] },
      rain: { fogMul: 1.3, cloud: 0.35, wet: 1, snow: 0, dim: 0.82, stars: 0.15, wind: 1, particles: ['rain', 'splashes', 'mist'] },
      snow: { fogMul: 1.35, cloud: 0.3, wet: 0.1, snow: 0.75, dim: 0.8, stars: 0.3, wind: 0.6, pale: 0.25, particles: ['snow', 'mist'] },
      fog: { fogMul: 2.4, cloud: 0.2, wet: 0.3, snow: 0, dim: 0.75, stars: 0.3, wind: 0.5, pale: 0.25, particles: ['mist'] },
      storm: { fogMul: 1.45, cloud: 0.55, wet: 1, snow: 0, dim: 0.7, stars: 0, wind: 1.6, particles: ['rain', 'splashes', 'mist'], lightning: true },
    },
    // share of an effect already there at intensity 0 (light: key light and fog)
    floor: { effect: 0.35, light: 0.4, stars: 0.5, particles: 0.3 },
    overcastGain: 1.6, // extra cloud cover -> how overcast the sky counts as
    maxFogDensity: 0.00072, // cap so a threat 1200 units away still reads (pillar 3)
    defaultWind: [14, 5],
    // falling particles in a box that wraps around the camera (units). fall: speed (units/s); size: [min, max] world units
    // length: seconds of motion blur
    rain: { box: [900, 700], fall: 520, length: 0.022, width: 0.45, minPx: 1.3, near: [24, 90], color: 0xa8b8d0, alpha: 0.75 },
    snow: { box: 800, fall: 34, sway: 14, size: [1.6, 4.2], color: 0xe8eef8, alpha: 0.85 },
    ash: { box: 900, fall: 22, sway: 9, size: [1.2, 3.2], color: 0x8a8a92, alpha: 0.55, ember: 0.06, emberColor: 0xff8a3a, emberGain: 4 },
    splash: { radius: 520, life: [0.28, 0.5], size: [1.2, 3.5], color: 0xb8c6dc, alpha: 0.35 },
    // beside: amount next to rain or snow
    mist: { radius: 1500, height: [6, 40], size: [380, 820], drift: 0.4, alpha: 0.13, color: 0x9aa4b4, beam: 0.5, beside: 0.6 },
    // the camera floodlight lights precipitation and mist inside its cone: radiance gain per unit of flood intensity
    beam: { gain: 0.0005, range: 0.6, near: [30, 120] }, // near: fade-in distance from the lamp [from, to] // range: fraction of the flood distance
    // lightning: on 'lightning' events the scene flashes and the clouds glow (render/effects draws the strike's bolt and ground
    // flash); storms also throw distant flashes, some with a bolt on the horizon (bolt.chance, bolt.dist [min, max] units away)
    lightning: {
      color: 0xc8d8ff, intensity: 9, hemi: 2.4, decay: 7, flicker: [0.07, 0.16], // flicker: [min, max] seconds between re-flashes
      local: 0.4, fogGain: 0.5, // scale of a strike event's flash (the strike effect adds its own ground flash), fog brightening per flash
      warn: 0.18, // faint cloud glow while a strike is telegraphed
      ambient: { every: [5, 14], strength: [0.25, 0.6] }, // distant flashes (s between, strength)
      bolt: { chance: 0.55, dist: [2600, 5200], height: 1800, segments: 22, jag: 34, branches: 3, width: 10, life: 0.35, color: 0xdfe8ff, gain: 9 },
      skyGain: 0.9, maxSky: 1.0, // how much a flash lights the clouds
      reflectGain: 5, // brightening of the sky's reflection on wet ground per flash
      // the flash light: how far from the strike point, how steeply it shines at least, flash it is aimed from on
      source: { distance: 3000, minRise: 0.6, min: 0.002 },
    },
  },

  fog: { color: 0x1a2130, density: 0.00030, timeMix: 0.55, pale: 0x5a6270 }, // timeMix: biome fog colour -> time's; pale: what kinds with `pale` mix in
  // haze shared by the fog, sky horizon and mountains: thick near the ground (exponential height fog), horizon glow (sunset,
  // dawn or colony glow), city glow toward the skyline, distant fires on the horizon, scatter around the key light.
  atmosphere: {
    height: { base: -10, falloff: 110, density: 0.00055 },
    horizonGain: 0.9, horizonSharp: 7,
    fires: [ // azimuth (radians, sim angle), angular width; strength comes from the biome
      { az: -1.25, width: 0.18 }, { az: 0.55, width: 0.1 }, { az: 2.35, width: 0.14 }, { az: 3.7, width: 0.08 },
    ],
    fireColor: 0xb4501c, fireHeight: 14, fireFlicker: 0.35,
    city: { color: 0x8a5a2a, power: 3, height: 10 }, // sodium glow over the skyline sector
  },

  sky: {
    radius: 9000, // scaled to the camera far plane
    stars: { count: 2600, minSize: 1.2, maxSize: 3.4, twinkle: 1.6, color: 0xdfe8ff },
    moonSize: 0.016, // angular radius (rad)
    halo: [600, 0.5, 40, 0.07], // moon halo: tight [power, gain] and wide atmospheric [power, gain]
    // camera-following ridge rings behind the far terrain, near ring first (height scaled by the biome relief; haze: mixed into
    // the lower part)
    mountains: [
      { dist: 5600, height: 0.7, color: 0x161c28, seed: 3, rough: 0.55, haze: 0.55 },
      { dist: 6800, height: 1.05, color: 0x111622, seed: 7, rough: 0.5, haze: 0.38 },
      { dist: 7900, height: 1.5, color: 0x0c111b, seed: 11, rough: 0.45, haze: 0.2 },
    ],
    // detail: rock and gully noise frequency around the rings (per radian); base: foot of the rings; mixed in: the biome's fog
    // colour, the key light's colour on the crest (rim) and snow brightness per key intensity
    ridge: { segments: 200, detail: 160, base: -300, fogMix: 0.25, rim: 0.14, snow: 0.16 },
    // share of each thing that full cloud cover takes away
    overcast: { glow: 0.45, scatter: 0.5, moon: 0.55, halo: 0.6, cloudUnder: 0.5, cloudLit: 0.75, aurora: 0.8, fires: 0.3 },
    clouds: { scale: 0.00028, height: 1800, speed: [6, 2.5], cover: 0.48, soft: 0.28, density: 0.85, glowLift: 0.9, lining: [24, 1.6] },
    plumes: { width: 1.3, spread: 5, lean: 0.3, speed: 0.6, top: [0.2, 0.55], opacity: 0.8, glow: 1.1, glowFall: 9 }, // smoke over the horizon fires
    aurora: { color: 0x3b2f52, color2: 0x1d4a56, frost: 0x2aa070, frost2: 0x5a3aa0, speed: 0.012, band: [0.25, 0.7], max: 1.6 },
    // distant settlement on the far terrain with lit windows: arc (radians of azimuth per sector, around the map centre),
    // rows deep between reach [min, max] units beyond the map's half diagonal; scatter: depth spread within a row; width: of a building
    skyline: {
      reach: [700, 2600], rows: 3, scatter: 300, windowGain: 2.6, blink: 0xff3424, blinkGain: 5, flareGain: 6,
      town: { sectors: 3, arc: 0.55, width: [30, 110], height: [40, 140], density: 0.55, lit: 0.35, color: 0x0e1016, light: 0xffb060 },
      metro: { sectors: 4, arc: 0.9, width: [30, 140], height: [180, 900], density: 0.85, lit: 0.45, color: 0x0b0d14, light: 0xffc27a, light2: 0x9fd8ff },
      industrial: { sectors: 3, arc: 0.6, width: [30, 110], height: [80, 420], density: 0.6, lit: 0.25, color: 0x0e0e10, light: 0xffa040,
        stacks: { chance: 0.35, width: 9, height: [120, 380], flare: 0xff7020 } }, // smokestacks: height above their building,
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
      ash: { a: 0x5b5c5f, b: 0x77777a, rough: 0.95, porous: 0.6, snow: 1, detail: 1, rockSlope: 1 },
      grass: { a: 0x37462b, b: 0x585a34, rough: 0.93, porous: 0.35, snow: 1, detail: 0.45, rockSlope: 1 },
      dirt: { a: 0x564838, b: 0x6c5a44, rough: 0.95, porous: 0.8, snow: 1, detail: 0.8, rockSlope: 1 },
      field: { a: 0x4c3c2c, b: 0x6a5838, rough: 0.96, porous: 0.85, snow: 1, detail: 0.4, rockSlope: 0.6 },
      asphalt: { a: 0x2a2b2e, b: 0x3a3a3d, rough: 0.86, porous: 1, snow: 0.6, detail: 0.5, rockSlope: 0 },
      concrete: { a: 0x5e5c58, b: 0x72706b, rough: 0.9, porous: 0.9, snow: 0.7, detail: 0.35, rockSlope: 0 },
      sand: { a: 0x8a7a5e, b: 0x9c8c6e, rough: 0.97, porous: 0.25, snow: 1, detail: 0.5, rockSlope: 1 },
      rock: { a: 0x45464c, b: 0x5e5c5a, rough: 0.88, porous: 0.45, snow: 0.6, detail: 0.9, rockSlope: 0 },
      snow: { a: 0x9aa4b4, b: 0xbcc6d4, rough: 0.72, porous: 0, snow: 1, detail: 0.15, rockSlope: 0.7 },
      mud: { a: 0x2c241c, b: 0x3e3226, rough: 0.55, porous: 1, snow: 0.8, detail: 0.5, rockSlope: 0.5 },
      gravel: { a: 0x555458, b: 0x6c6a68, rough: 0.93, porous: 0.5, snow: 0.9, detail: 1, rockSlope: 0.5 },
      shallow: { a: 0x3a3428, b: 0x4a4232, rough: 0.45, porous: 1, snow: 0, detail: 0.5, rockSlope: 0 },
      water: { a: 0x221e18, b: 0x2c2820, rough: 0.5, porous: 1, snow: 0, detail: 0.3, rockSlope: 0 },
      ice: { a: 0x8aa0b6, b: 0xb4c6d8, rough: 0.2, porous: 0, snow: 0.5, detail: 0.1, rockSlope: 0 },
      bridge: { a: 0x4a4644, b: 0x5a5652, rough: 0.9, porous: 0.7, snow: 0.6, detail: 0.6, rockSlope: 0 },
    },
    // library textures on the ground (render/textures.js ground arrays): layer per surface, albedo contrast, detail normal strength, cavity AO, wet darkening,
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
    crease: { gain: 0.012, max: 0.32 }, // darken valleys and creases by height curvature
    // burnt patches (biome sets the amount), gone over the slope range
    scorch: { scale: 0.0019, from: 0.6, to: 0.7, color: 0x17130f, rim: 0x5a3a26, rimWidth: 0.06, rimAmount: 0.35, slope: [0.1, 0.3] },
    wetBank: { range: 55, amount: 0.28, rough: 0.45 }, // ground darkens toward water
    // puddles collect on flat, low, porous ground: slope limit, base level, curvature gain, extra near water, noise scale
    puddle: { flat: 0.04, level: 0.45, low: 0.6, bank: 0.3, noise: 0.0065 },
    snowline: { rise: 180, wobble: 160, slope: [0.35, 0.7] }, // snow above the biome's snowline: fade height, noise, slopes it leaves bare
    snowSlope: [0.15, 0.45], // slope range over which falling snow no longer settles
    snowColor: 0xc4ccd8, snowKeyTint: 0.12, // tint: share of the key light's colour in it
    fieldRows: { spacing: 22, depth: 0.55 }, // ploughed rows (units between furrows)
    slabs: { size: 64, joint: 0.035 }, // concrete slab joints (units, joint width as a slab fraction)
    far: { // terrain beyond the height grid out to the horizon
      reach: 7600, rings: [0, 120, 320, 650, 1100, 1700, 2500, 3500, 4800, 6200, 7600], segments: 220,
      scale: 0.00065, peak: 0x8a8d94, snow: 0xc8d0dc, edgeBlend: 900, rise: 0.7, // rise: extra relief toward the outer edge
      tuck: { in: 40, down: 8 }, // the first ring sits this far inside the grid edge and below it
      snowline: { rise: 200, wobble: 300, amount: 0.85 },
      texture: { scale: 6, amount: 0.75 }, // library textures on the far land: tile size × scale, contrast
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
        shard: { mat: 'rubble', size: [3, 9], squash: 0.45, tilt: 0.6, tints: [0x5f5b54, 0x48453f, 0x34322f] },
        scrap: { mat: 'rust', size: [5, 14], squash: 0.12, depth: 0.7, tilt: 0.35, tints: [0x7e4a2e, 0x55595f, 0x3a3e44] },
        clod: { mat: 'rubble', size: [2, 5], squash: 0.6, tilt: 0.4, tints: ['dirt.a', 'dirt.b', 'field.a'] },
        tuft: {
          mat: 'foliage', size: [5, 12], squash: 1, tilt: 0.2, sway: true,
          tints: ['grass.a', 'grass.b', ['grass.b', 1.15], ['grass.a', [1.2, 1.1, 0.9]]],
        },
        flower: { mat: 'foliage', size: [3, 6], squash: 1, tilt: 0.2, sway: true, tints: [0x969678, 0xa08c5a, 0x827896] },
        stubble: { mat: 'foliage', size: [6, 9], squash: 0.9, tilt: 0.08, sway: true, rows: true, tints: [['field.b', 1.5], 0x968056, 0x786846] },
        reed: { mat: 'foliage', size: [12, 22], squash: 1, tilt: 0.15, sway: true, tints: [0x464a30, 0x585236, 0x383e2c] },
        snowclump: { mat: 'rubble', size: [3, 8], squash: 0.35, tilt: 0.2, tints: [0xdce4ee, 0xc8d2e0] },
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
    wear: { patch: [70, 1.2], patchChance: 0.16, patchDark: 0.22, wheelDark: 0.22, paintFlake: 0.55, normal: 1.1 },
    kinds: {
      highway: { shoulder: 0.22, color: 0x2c2d30, edge: 0xc8c8c0, centre: 0xc89a2a, dash: [36, 44], lanes: 2, wear: 0.6, rough: 0.82 },
      // curb.slope: face run (units)
      street: {
        shoulder: 0.42, color: 0x303033, centre: 0xb8b8b0, dash: [18, 26], curb: { height: 1.6, slope: 0.4 }, walk: 0x6a6862, kerb: 0x86847e,
        rough: 0.84,
      },
      dirt: { shoulder: 0.35, color: 0x5a4a38, rut: 0x3e3226, median: 0x4a4a30, rough: 0.95 },
      rail: { shoulder: 0.6, color: 0x5c5a58, ballast: 3, sleeper: { every: 11, length: 26, width: 3, height: 1.8 }, gauge: 7.2,
        rail: { width: 1, height: 1.6 } },
    },
  },

  // ---------- water (map.water lakes and rivers) ----------
  water: {
    pad: 70, // water mesh reaches this far past the outline under the banks
    deep: 0x0e2230, shallow: 0x22403e, murk: 0x2c3628, // colour by depth (deep, shallow) and silt in shallows
    depthFade: [0, 22], // depth range from clear edge to opaque
    foam: { color: 0x8c9aa6, width: 4, amount: 0.45, scale: 0.05, speed: 0.6 },
    roughness: 0.07, normalScale: 1.1, tile: 240, // normal map tile in units
    flow: 42, // river surface speed (units/s)
    drift: [5, 2], // lake surface drift (units/s)
    sky: 0.4, // extra fresnel sky sheen on top of the environment reflection
    // twinkling moon glints: density per 100 units of river length (lake: share of that per 100 × 100 units), size range, twinkle
    // sharpness and speed, lift off the water, share lost under full cloud cover
    glints: { density: 2, lake: 0.4, color: 0xb8cdf0, size: [5, 13], sharp: 6, speed: 2.4, lift: 0.6, overcast: 0.8 },
    // from: share of the outline on ice that freezes a water body; its frost uses terrain.snowColor
    ice: { from: 0.4, color: 0x9ab4c8, crack: 0x5a7088, rough: 0.22, sky: 0.35 },
  },
};
