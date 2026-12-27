// Effect tuning: particles, explosions, hits, tracers, telegraphs, beacons, strike visuals, decals, ash.
// Distances are sim units (≈10 cm); times are seconds; colours are CSS hex strings. Counts are per explosion of radius 100
// (scaled by radius and the quality's emitScale). Particle velocities are units/s; gravity > 0 falls, < 0 rises.

export const FX = {
  /**
   * Per-quality pool sizes (GPU ring buffers: billowing fire, lit smoke, splash = short-lived droplets and thrown dirt, spark/ember
   * streaks) and emission scale.
   */
  quality: {
    // detail: a second, domain-warped noise layer in the fire and smoke shaders (one extra texture read per pixel);
    // haze: share of the lingering battlefield haze each blast leaves behind; shieldHits: rings a base's shield shows at once
    low: {
      fire: 1400, smoke: 1100, splash: 700, sparks: 2200, debris: 160, lights: 2, ash: 500, ripples: 300, birds: 40, burners: 8, motes: 40,
      emitScale: 0.5, detail: false, haze: 0.5, shieldHits: 4,
    },
    medium: {
      fire: 2600, smoke: 2400, splash: 1500, sparks: 5400, debris: 420, lights: 4, ash: 1100, ripples: 700, birds: 96, burners: 16, motes: 90,
      emitScale: 0.8, detail: true, haze: 1, shieldHits: 6,
    },
    high: {
      fire: 4000, smoke: 3800, splash: 2400, sparks: 8400, debris: 640, lights: 5, ash: 1800, ripples: 1200, birds: 160, burners: 24,
      motes: 140, emitScale: 1, detail: true, haze: 1, shieldHits: 8,
    },
  },

  /** Procedural tileable noise (R density, G/B its slope for smoke lighting, A second octave set). */
  noise: { size: 128, cells: 4, octaves: 4, slope: 16 },

  /** Shared sprite look. nearFade: sprites fade when the camera is within [a, b] × their size (keeps the view readable). */
  sprite: {
    nearFade: [0.35, 1.3], groundSoft: 0.3, minPx: 1, // streaks never thinner than this many device pixels
    /**
     * Smoke is lit like a volume: the map's key light (wrapped diffuse, self-shadowed by its own density, a silver rim when
     * backlit), the sky/ground hemisphere and ambient (from the live look; the colours here are the fallback without one),
     * the pooled effect lights (blasts and fires light nearby smoke) and its own heat from below while young.
     * envGain scales the look's light levels; flashGain: how much lightning brightens the sky's part; shadow: how much a thick core
     * darkens its unlit side; scatter: backlit rim.
     */
    smoke: {
      // heatLife: share of life it glows
      opacity: 0.92, ambient: '#5a6070', ground: '#3a332c', light: '#a8b4d0', heat: '#ff5a1c', heatGain: 1.6, heatLife: 0.07,
      envGain: 1, flashGain: 3, shadow: 0.6, scatter: 0.9, occlusion: 0.4, fxLight: 3, fxFloor: 0.12, // fxFloor: even black soot scatters some firelight
    },
    sparkCool: '#ff5a20', // sparks and embers cool toward this tint
    fireHeat: [0.25, 1.5], // fire brightness: base + gain × temperature
    fireCover: 0.8, // how much a fire sprite hides what is behind it (0 = purely additive)
    deadMargin: 0.05, // seconds a dead particle is still drawn, against rounding between the CPU's clock and the shader's
  },

  /** Randomness and shape of the shared emitters (effects/emitters.js). Spins in rad/s either way; [a, b] are random ranges. */
  emit: {
    fireSpin: 1.2, smokeSpin: 0.4,
    burst: { lift: [-0.25, 1], speed: [0.35, 1.15], gain: [0.7, 1.3], life: [0.6, 1.2], thin: 0.3, drag: 1.2 }, // thin: width at death × width at birth
    // scatter, height, size × radius
    puff: { scatter: 0.4, height: 0.3, size: [0.5, 1.4], speed: [5, 25], rise: [0.5, 1.4], life: [0.7, 1.3], drag: 1.2, delay: [0, 0.12] },
    dustRing: { jitter: 0.8, from: 0.25, height: 0.2, speed: [0.75, 1.25], up: [4, 14], rise: 6 }, // from, height × radius
    // what every flame field shares; the look of each is FX.strike.fire / FX.burn. glow: ground glow × radius
    flame: { glow: 1.15, glowPulse: 11, jitter: 8, gain: [0.7, 1.1], drag: 1.5, lightHeight: 30, lightLife: 0.2, flicker: [0.8, 1.2],
      spark: { side: 20, up: [60, 140], gain: 1.2, life: [0.8, 1.6], width: [0.8, 0.4], gravity: -30, trail: 0.04 },
      smoke: { scatter: 0.8, jitter: 10, from: 0.35 } },
  },

  /** Short-lived shapes (effects/transients.js). from: share of the full size at birth; height × radius. */
  transient: {
    max: 256,
    shock: { from: 0.2, edge: 0.14 },
    shockDome: { from: 0.3, height: 0.8 },
    rail: { widen: 0.55, tail: 0.7, coreGain: 1.6, coreTail: 0.9 },
    railWake: { from: 0.5, to: 1.5, gain: 0.5, tail: 0.15 }, // half width × the beam's, over its life
    railRing: { from: 0.25, segments: 18, width: 11, gain: 2.4 },
    line: { width: 2, gain: 1.7, tail: 0.2 },
    dome: { from: 0.4, height: 0.6, gain: 1.2 },
  },

  /**
   * A blast reads real when the fire is brief and the smoke and dirt are not: a short white-hot flash, a fireball that burns
   * out into soot within half a second, a dirt crown thrown up in stretched jets that fall back (coloured by the ground),
   * a ground-hugging dust skirt, fast thin fragments, billowing sooty smoke lit by the scene, and a faint haze that lingers.
   */
  explosion: {
    counts: { fireballs: 9, column: 5, sparks: 22, embers: 9, smoke: 9, smokeColumn: 5, dust: 14, ejecta: 16, debris: 6, haze: 1 },
    trailShare: 0.3, // share of debris chunks that smoke and shed embers in flight
    flash: { life: 0.055, size: 0.5, gain: 3.4, halo: 1.2, haloLife: 0.11, haloGain: 0.2 },
    fire: { gain: 1, life: [0.26, 0.58], size: [0.26, 0.72], speed: [0.9, 2.4], drag: 5, rise: 0.55, spread: 0.25 },
    columnFire: { life: [0.45, 0.85], size: [0.32, 0.75], rise: 1.3, delay: 0.05 }, // big blasts: a short rising stem of fire
    spark: { speed: [2.6, 6.2], gravity: 900, drag: 0.9, life: [0.3, 0.85], width: 0.7, trail: 0.045, gain: 3.2 },
    ember: { speed: [0.6, 1.8], gravity: 140, drag: 1.4, life: [1.2, 2.8], width: 0.8, trail: 0.03, gain: 2 },
    smoke: { life: [5, 8], size: [0.42, 1.35], rise: 0.4, delay: [0.06, 0.3], color: '#45403a', heat: 1, speed: 0.55 }, // soot the fireball turns into
    smokeColumn: { life: [8, 12], size: [0.6, 1.9], rise: 0.95, delay: [0.2, 0.7], color: '#3b3632', heat: 0.3 },
    dust: { life: [2, 3.6], size: [0.3, 0.95], speed: 3.4, drag: 3.4, color: '#5d544a' }, // × the ring radius
    // the dirt crown: stretched clumps thrown up in a cone (speed × R per s, cone: horizontal share), falling back to the ground
    // (height: how high they climb × R, so the crown keeps its shape at any size)
    ejecta: { height: [0.5, 1.4], cone: 0.42, gravity: 620, size: [0.05, 0.13], stretch: 1.7, life: [1.1, 1.9], tint: 0.62, mist: 0.5 },
    haze: { size: [1.6, 2.6], life: [14, 22], rise: 3, wind: 0.6, delay: [0.8, 2.2], opacity: 0.32 }, // × R; drifts with the wind
    bigRadius: 100, // at or above this radius a blast gets a fire column, a smoke column and a shock dome
    // ground rings: gain for cue rings (FX.bursts, impacts), blast: a big blast's fast ring, which ends at its damage radius;
    // domeGain: the rail's shock shell
    shock: { life: 0.24, gain: 2, blast: 0.45, domeGain: 0.6 },
    // Blasts that overlap in time share the light: each one adds its share of the view to a crowd that settles within `settle` s;
    // a blast's flash and light are divided by 1 + crowd × flash, its counts by 1 + crowd × count, its smoke by 1 + crowd × smoke, so
    // that the swarm still shows behind it. near: a flash closer than
    // this × its radius is dimmed in proportion, down to `floor`.
    crowd: { settle: 0.8, flash: 0.45, count: 0.22, smoke: 0.7, reach: 4, near: 3.2, floor: 0.3 },
    fireColor: '#ffffff', sparkColor: '#ffd49a', emberColor: '#ff8a3a', flashColor: '#fff4e0', ringColor: '#c8b49a',
    // how much of its strike's colour (STRIKES[id].color) a called-in blast takes on: a hint in its flash, light and sparks; fire, embers and
    // smoke stay as they are, whoever called it
    tint: { flash: 0.2, light: 0.1, spark: 0.25, ember: 0 },
    light: { color: '#ff9a50', intensity: 1, distance: 2.8, life: 0.32 }, // level (≈ illuminance/4 at a quarter of distance); distance × radius
    /**
     * One of hundreds of small blasts at once: hardly any fire, but earth thrown up by every one. Per blast: flash [size × R, gain, life], fire [count, size × R from and to,
     * speed × R, life], sparks, dirt [jets, height × R, clod size × R], dust [count, size × R from and to, life, opacity]; vary: how much they differ in size; lit: one in so
     * many lights its surroundings (level). Past `far` units from the camera only every other one is drawn, `more` × as large.
     */
    pop: {
      flash: [0.75, 1.5, 0.06], fire: { count: 2.6, size: [0.4, 1.15], speed: [0.5, 1.6], life: [0.22, 0.5] }, sparks: 2,
      dirt: { count: 3.2, height: [1, 2.9], size: [0.07, 0.17], life: [0.8, 1.5] }, dust: { count: 1, size: [0.5, 1.7], life: [1.3, 2.4], opacity: 0.5 },
      vary: [0.75, 1.35], lit: 9, light: 0.5, far: 950, more: 1.35,
    },
    /**
     * Per-source overrides: scale (visual radius ×), fire/column/smoke/dust/sparks/debris (count ×, 0: none), glow (flash and light ×), pops (it goes off as several small ones),
     * thin and linger (opacity and life of the smoke ×), crowd (how much it counts toward the crowd below ×) and colours.
     */
    sources: {
      rocket: { smoke: 0.15, column: 0, ejecta: 0.5, haze: 0.2, dust: 0.7, thin: 0.6, linger: 0.4 },
      barrage: { scale: 2, smoke: 0.16, column: 0.4, ejecta: 0.9, haze: 0.15, thin: 0.6, linger: 0.35 },
      rocketSentry: { scale: 1.6, smoke: 0.15, column: 0.3, ejecta: 0.7, haze: 0.2, dust: 0.8, thin: 0.6, linger: 0.4 },
      bomber: { smoke: 0.25, haze: 0.4, thin: 0.7, linger: 0.5 },
      pod: { fire: 0.35, dust: 2.2, debris: 1.6, smoke: 0.7, ejecta: 1.5 },
      railgun: { scale: 2.7, sparks: 2, debris: 2 },
      airstrike: { scale: 1.9, column: 2, sparks: 1.6, debris: 1.6, ejecta: 1.6, smoke: 0.8 }, // the heaviest there is: a wall of fire and earth
      // every round goes off as `pops.n` bomblets (n, reach: spread as far as this around the spot it is aimed at, gap: s between them, size: × its radius), each a small blast
      // (FX.explosion.pop): a carpet of hundreds in a moment
      cluster: { crowd: 0.06, pops: { n: 11, reach: 118, gap: 0.011, size: 0.4 } },
      // a canister of fuel: hardly a bang, but a ball of fire that rolls out and up, black smoke on top
      napalm: { scale: 1.5, glow: 1.2, fire: 2.2, column: 1.5, sparks: 1.3, smoke: 0.4, dust: 0.4, ejecta: 0.3, debris: 0.3, haze: 0.1, thin: 0.8, linger: 0.7, fireColor: '#ffc9a0', smokeColor: '#262220' },
      // several a second, or a dozen at once: a shell that cracks into splinters, not a bomb: no ball of fire as the rockets have, gone in a moment
      autocannon: {
        glow: 1.5, fire: 0, column: 0, sparks: 3.4, smoke: 0.14, dust: 0.35, ejecta: 0.7, debris: 0.4, haze: 0, thin: 0.5, linger: 0.25,
        sparkColor: '#e2ff9a', emberColor: '#a8e04a', flashColor: '#efffc8',
      },
      mine: { glow: 0.8, fire: 0.5, column: 0, sparks: 1.1, smoke: 0.12, dust: 0.4, ejecta: 0.4, debris: 0.3, haze: 0, thin: 0.6, linger: 0.4,
        fireColor: '#ffb0c8', sparkColor: '#ff8fb4', emberColor: '#ff4f8a', flashColor: '#ffd4e2' },
      stomp: { glow: 0, fire: 0, sparks: 0, smoke: 0, dust: 2.6, ejecta: 0.6, debris: 0.4, haze: 0 }, // a mech coming down hard: earth and dust, no fire
      strafe: { scale: 0.45, glow: 0.5, fire: 0, column: 0, smoke: 0, haze: 0, sparks: 0.8, debris: 0.4, ejecta: 1.6 }, // rounds, not bombs: earth spurting up, no fire
      kill: { debris: 0.4, ejecta: 0.3, smoke: 0.6, linger: 0.6, smokeColor: '#3e3a2a' }, // a big body bursting: greasy yellow-brown smoke
      structure: { scale: 1.2, debris: 2 },
      // a fire let out of its iron
      furnace: {
        fire: 1.5, sparks: 2.2, debris: 1.8, smoke: 0.5, ejecta: 0.6, thin: 0.8, linger: 0.6, fireColor: '#ffd9a8', sparkColor: '#ffb060',
        smokeColor: '#38302a',
      },
      chain: { smokeColor: '#262220', smoke: 1.3, ejecta: 0.4 }, // fuel: black oily smoke
      truck: { smokeColor: '#262220', smoke: 1.3 },
      spit: { fireColor: '#ff9a70', sparkColor: '#ff7a3a', smoke: 0.5, ejecta: 0.2, smokeColor: '#4a4a32' },
      // the giant's strikes (GIANT.volley)
      spore: { fire: 0.3, column: 0, sparks: 0.7, smoke: 0.35, ejecta: 0.4, debris: 0.2, haze: 0.1, thin: 0.6, linger: 0.5, fireColor: '#ff9a70', sparkColor: '#ff8a4a', smokeColor: '#5a4632' },
      trail: { scale: 1.15, sparks: 1.3, smoke: 0.3, column: 0.4, ejecta: 1.6, haze: 0.2, thin: 0.6, linger: 0.4, fireColor: '#ff8a58', sparkColor: '#ff5a2a', emberColor: '#ff4a1a' },
      resin: { fire: 1.3, column: 0, sparks: 1.6, smoke: 0.3, ejecta: 0.2, debris: 0.2, haze: 0.2, thin: 0.7, linger: 0.5, fireColor: '#ffb888', sparkColor: '#ff7a2a', smokeColor: '#33261c' },
      husk: { glow: 0.5, fire: 0.25, column: 0, sparks: 0.5, smoke: 0.5, dust: 2, ejecta: 1.4, debris: 1.8, thin: 0.7, linger: 0.5, smokeColor: '#4a3a2c' },
      emp: { fire: 0.15, ejecta: 0, haze: 0, fireColor: '#7fc8ff', sparkColor: '#b8e8ff', flashColor: '#dff4ff' },
    },
    structureRadius: 160, truckRadius: 110,
    chain: { minRadius: 80, count: 4, gap: 0.22, scatter: 0.6, size: 0.55 }, // huge kills set off delayed secondary blasts
  },

  /**
   * Bullet hits ('hit' events). On enemies: a pin-prick flash, a spurt of ichor in the enemy's colour (lit droplets thrown
   * back toward the shooter and falling, a fine mist), less of it where only a part got through ('part'); off the armour ('bounce')
   * nothing but a fan of sparks; a crit ('crit': a weak point) adds a
   * sharp white spark star and a torn chunk. On the ground the surface decides (FX.groundHit); on cover, sparks and dust.
   */
  hit: {
    // probe: radius to find the enemy struck
    height: 12, flash: 1.6, flashLife: 0.03, flashColor: '#fff0d8', owner: { player: 1, sentry: 1, ally: 0.8 }, probe: 40,
    ichor: {
      drops: 4, speed: 150, size: [1, 2.6], life: [0.45, 0.85], gravity: 560, back: 0.6, mist: 1, mistSize: [3.5, 8], mistLife: [0.45, 0.8],
      splat: 0.08, splatSize: [5, 10],
    },
    sparks: { count: 2, speed: 300, life: 0.16, width: 0.45, color: '#ffe6c0', gain: 2.2 }, // chitin pinging
    part: 0.5, // × the fluid
    bounce: { sparks: 6, speed: 460, life: 0.2, width: 0.5, flash: 2.4 },
    crit: { sparks: 7, speed: 560, life: 0.13, width: 0.5, flash: 5.5, gain: 3, drops: 2.4, chunk: [1, 2.2], color: '#ffffff' },
    wall: { sparks: 3, dust: 1, dustColor: '#6a6158', chips: 1 },
    // full effects per second [rate, burst] for the player's hits, all others and shots into the ground, and how far away; past that a
    // pin-prick or one puff
    rich: { player: [130, 40], others: [110, 40], ground: [70, 25], range: 1100 },
  },
  /** Enemy fluid by type (drops, mist, kill bursts); bugs bleed dark amber, the spitter acid green. */
  ichor: {
    default: '#6a5420', mite: '#6e5a22', leaper: '#704a20', beetle: '#5e4e24', spitter: '#6c7a26', bomber: '#946016',
    charger: '#6a4a1e', flyer: '#5a5636', reaver: '#5c3e22', mortar: '#5a4a28', brood: '#7a6a36', nest: '#6a5a34', colossus: '#4e3a1e',
    massif: '#5a4634', thorn: '#5e4a44', mine: '#4a423e', furnace: '#4e3524',
  },
  kill: {
    chunks: 5, chunksPerRadius: 0.22, glowBits: 4, smoke: 2, ichor: 12, mist: 3, flash: 0.55, splat: 1.1,
    body: '#3a3633', glow: '#ff8a3a', bodyGain: 1.3, glowGain: 1.2, crit: 1.6, // crit: ichor × on a weak-point kill
    thrown: { share: 0.55, max: 520 }, // chunks fly on with this share of the knock it died of, which counts up to `max` units/s
    // one that dies burning bursts in flame (sizes × its radius)
    burning: { flames: 3, size: [0.5, 1.5], speed: 40, rise: 50, life: [0.25, 0.5], sparks: 4, sparkSpeed: 210 },
    bigRadius: 40, blast: 1.5, // bodies at least this big burst into a real explosion this many × their radius
  },
  /**
   * Shots into the ground by surface style (FX.surfaces[name].hit). dust [count, size0, size1, life]: a puff rising from
   * the point; jets [count, speed, size]: stretched clumps flung up and falling back; clods [count, speed, size]: debris
   * chunks; sparks [count, speed]; drops [count, speed]: water thrown up, with ripples; tint: jet and clod colour × the
   * surface's dust colour; up: how steep the spray leaves the ground (1 straight up). dustAlpha / jetStretch: shared look.
   */
  groundHitLook: { dustAlpha: 0.55, jetStretch: 2.2 },
  groundHit: {
    soil: { dust: [1, 2, 8, 1.6], jets: [3, 170, 1.15], clods: [1, 130, 1.1], tint: 0.6, up: 0.78 },
    grass: { dust: [1, 2, 6, 1.3], jets: [3, 150, 1.05], clods: [1, 110, 1], tint: 0.55, up: 0.82 },
    sand: { dust: [2, 3, 9, 2], jets: [3, 160, 1.3], tint: 0.85, up: 0.72 },
    snow: { dust: [2, 3, 9, 2.2], jets: [3, 140, 1.4], tint: 1, up: 0.78 },
    mud: { dust: [1, 2, 4, 0.9], jets: [3, 120, 1.2], clods: [1, 90, 1.1], tint: 0.7, up: 0.65, drops: [2, 90] },
    water: { drops: [5, 170], jets: [3, 220, 1.25], tint: 1, up: 0.94 },
    hard: { dust: [1, 2, 7, 1.2], clods: [1, 160, 0.8], sparks: [2, 300], tint: 0.9, up: 0.5 },
    metal: { dust: [1, 1.5, 4, 0.8], sparks: [4, 360], tint: 1, up: 0.4 },
  },
  /** Enemy globs and charges landing ('impact'): counts, spark speed and flash/ring size × the impact radius. */
  impact: { radius: 60, sparks: 18, sparkSpeed: 4, sparkLife: 0.7, flash: 0.9, fire: 5, smoke: 4, ring: 1.2, ringGain: 0.7 },

  /**
   * Small data-driven bursts per event, each part optional. color: a VISUALS.team key or a strike id. height: above ground.
   * dust [radius, count] and shock [radius, life] (radius × the call's scale), sparks [count, speed, life, width, gravity],
   * flash [size, gain, life], smoke [count, size, life, rise].
   */
  bursts: {
    allyHit: { color: 'allyGlow', height: 12, sparks: [4, 300, 0.3, 0.8, 500] },
    shieldHit: { color: 'stunTint', height: 20, sparks: [8, 220, 0.4, 1, 300], flash: [18, 1.5, 0.12] },
    allyDown: { color: 'allyGlow', height: 10, sparks: [16, 240, 0.7, 1.2, 600], flash: [24, 1.5, 0.15], smoke: [3, 20, 2, 25] },
    spawn: { color: 'enemyRim', dust: [1.2, 3] },
    leap: { color: 'enemyRim', dust: [18, 4] },
    charge: { color: 'enemyRim', dust: [26, 5] },
    fuse: { color: 'danger', height: 12, sparks: [10, 140, 0.5, 0.9, 300] },
    // an enemy's own version of a burst: '<event>.<enemy>'
    'charge.thorn': { color: '#ff4f8a', height: 66, sparks: [6, 90, 0.5, 0.8, 200] }, // the rest is its bulb lighting up, see `charge`
    'fuse.mine': { color: '#ff4f8a', height: 8, sparks: [16, 170, 0.7, 1.1, 260], flash: [14, 2, 0.3], smoke: [2, 14, 1, 40] },
    summon: { color: 'danger', shock: [160, 0.8] },
    bossArrive: { color: 'danger', dust: [160, 16] },
    eject: { color: 'playerShot', height: 40, sparks: [24, 320, 0.8, 1.2, 600], smoke: [6, 40, 3, 40] },
    embark: { color: 'allyGlow', shock: [80, 0.6] },
    allySpawn: { color: 'allyGlow', shock: [10, 0.25] }, // a faint touch-down mark, not a ring
    resupplied: { color: 'resupply', height: 10, shock: [90, 0.7], sparks: [20, 120, 0.9, 0.9, -60] },
    cache: { color: 'friendly', height: 8, shock: [50, 0.6], sparks: [16, 110, 0.9, 0.8, -40], flash: [16, 1.4, 0.15] },
  },

  /**
   * Swarm bases (effects/bases.js; what stands there: VISUALS.bases). At most `max` patches of creep, more than any map has bases: tile: sim
   * units its noise repeats after, reach: × the base's radius, heat: gain of the cracks. haze: gain and sizes × the radius, column: height of
   * the light over it, floor: as in giants.halo; glow by state, ease and (while it is still falling) hold: 1/s toward it.
   * sizes: what sets them apart from afar: × the light, × the height of the column, × the embers; lanterns: a glow at the top of the masts,
   * size × their height. ground: the light on the ground (× the radius). fall: last: s until the pit itself goes, most: the largest blast at a pylon.
   * screen: the dome over a core that furnaces still shut off (× the nest's radius and height), tear: s it takes to go, flare: how it flashes then.
   */
  base: {
    max: 4,
    sizes: {
      small: { light: 0.6, column: 0.5, embers: 0.5, lanterns: false },
      medium: { light: 1, column: 1, embers: 1, lanterns: false },
      large: { light: 1.6, column: 1.8, embers: 2, lanterns: true },
    },
    lantern: { size: 0.13, gain: 0.45 }, ground: { size: 0.8, gain: 0.09 },
    screen: { r: 1.28, h: 1.45, color: '#ff7a24', gain: 1.1, floor: 0.35, tear: 1.3, flare: 2.2, sparks: 60, shock: 420, light: 1.4, reach: 700 },
    creep: { rings: 14, spokes: 56, reach: 1.35, lift: 1.2, tile: 420, alpha: 0.93, soil: '#0c0a09', ember: '#ff4a14', heat: 0.85 },
    glow: { active: 1, quiet: 0.35, done: 0, ease: 1.1, hold: 0.25 },
    haze: {
      size: 1.5, up: 95, gain: 0.17, column: 620, width: 0.5, columnGain: 0.05, floor: 0.3, color: '#ff6426', ember: '#ff9a4a',
      soot: '#37302b', embers: 7, rise: [30, 90], smoke: 1.3,
    },
    fall: { last: 3.4, blast: 0.55, most: 118, sparks: 22, dust: 12, pit: 0.75, fountain: 150 },
  },

  /**
   * The energy shields over large bases (effects/shields.js; their size and strength: BASES). max: more than any map has; cells: how fine the
   * hexagons are, under: how far the dome goes on below its foot (share of its radius); floor: as in giants.halo; hits: light rounds shown [a second, at once].
   * look: gain of the inside of the cells, of the outline, of the seams and (within `foot` units of the ground) of the foot, seam: their width (0..1),
   * behind: × what is seen from inside, dead: share of the cells that have gone out at the end, crack: gain of the seams around those. hit: a
   * ring of `reach` units × its force; force: a hit of `at` hp counts 1. falter: below `from` of its strength it flickers. shard: the triangles
   * of a dome that bursts: s from the top to the foot, s they scatter by, s each one flies, s until the last is gone.
   */
  shield: {
    max: 2, cells: 11, under: 0.12, color: '#ff6a1f', hot: '#ffc98a', floor: 0.4, hits: [12, 5],
    look: { body: 0.035, rim: 0.7, seam: 0.05, seamGain: 0.42, foot: 34, footGain: 0.22, behind: 0.45, dead: 0.85, crack: 1.1 },
    hit: { life: 0.6, reach: 95, gain: 1.1 }, force: { at: 150, range: [0.45, 3.2] },
    falter: { from: 0.45, rate: 11, depth: 0.7 },
    shard: { spread: 0.45, scatter: 0.3, life: 1.5, last: 2.3, spin: 9, speed: 210, gravity: 260, gain: 0.5 },
    spark: { count: 3, speed: [60, 220], side: 90, life: [0.25, 0.6], width: 1.3, gain: 2, flash: 16 },
    burst: { sparks: 220, speed: [80, 360], life: [0.8, 2.2], width: 2, gravity: 220, flash: 1.1, wave: 2, shell: 1.5, light: 1.8, reach: 3 },
  },

  /**
   * Furnaces (effects/furnaces.js) nearer than `range`. chimney and belly: size and gain of their glow (floor: as in giants.halo); smoke and
   * embers per second; feed: the line of light from the chimney to the screen it burns for and the sparks of
   * light that run along it, `beads` a second; asleep: × all of it while its wall is not the player's turn yet. down: what one leaves as it bursts.
   */
  furnace: {
    range: 2600, asleep: 0.5, floor: 0.3, color: '#ff7a28', hot: '#ffb25a',
    chimney: { size: 44, gain: 0.55 }, belly: { at: 0.44, size: 96, gain: 0.13 }, ground: { size: 120, gain: 0.16 },
    smoke: { rate: 1.3, up: [40, 70], size: [15, 62], life: [4, 6.5], rise: 28, color: '#37302b', heat: 0.5, opacity: 0.6 },
    embers: { rate: 5, up: [50, 120], life: [1.6, 3], width: 1.5, gain: 2 },
    feed: { width: 2.2, gain: 0.5, bead: 9, beadGain: 1.3, beads: 0.8 },
    down: { blast: 105, lift: 55, fountain: 70, speed: 460, life: 2.4, flash: 150, shock: 330, light: 1.6, reach: 760, lightLife: 0.9, scorch: 80,
      embers: { count: 34, spread: 50, up: [60, 210], life: [2.5, 5], width: 1.6 } },
  },

  /**
   * The gigantic ones (effects/giants.js; places on them in VISUALS.giants). Rates per second, sizes and speeds in sim units.
   * halo: the glow of the furnaces in the haze (floor: at least this share of it comes through the fog), states: × while it does something,
   * lightFrom: lights the ground only where the quality has more pooled lights than this; omen: the horizon it comes from (from: how far
   * beyond the border it starts, every: s between steps, clouds of lit dust over 2 × bank); fall: until it is down (gap: s between
   * blasts, first and last), then burn s.
   */
  giants: {
    stack: {
      rate: 1.1, up: [50, 90], drift: 10, wind: 1, grow: [5, 8], life: [7, 11], rise: 26, drag: 0.35, color: '#3a3531', heat: 0.35,
      opacity: 0.8, sparks: 1.6, sparkColor: '#ff8a3a',
    },
    slag: { rate: 8, color: '#ff7a24', gain: 2.4, width: [5, 10], gravity: 420, trail: 0.09, splash: 0.35, drops: 5, throw: 110, pool: [10, 24] },
    halo: { size: 520, color: '#ff6a24', gain: 0.12, maw: 150, mawColor: '#ffb060', mawGain: 0.16, breath: 0.12, rate: 1.3, floor: 0.16,
      ground: 420, groundGain: 0.16, light: 0.5, lightUp: 230, reach: 900, lightFrom: 2, states: { beam: 1.9, slam: 1.25, summon: 1.6, stagger: 0.5 } },
    step: { ring: 2.4, puffs: 16, shock: 3.2, clods: 6, release: 420 },
    dust: { speed: [0.5, 1.1], up: [0.03, 0.16], size: [0.28, 0.6], life: [5, 9], rise: 9, drag: 0.9, opacity: 0.85 },
    // a round leaves its mortars: at most `most` flashes at once, never smaller than `least` of the way to the camera
    launch: { most: 4, flash: 70, least: 0.035, sparks: 8, smoke: 3 },
    /**
     * A slab of its hull breaks away: blasts all over it (r at random), then `pour` s of rubble (fall.shed). wounds: where each slab was,
     * [ahead, up, right] in model units; what is laid bare there glows and smokes for the rest of the night.
     */
    hurt: {
      blasts: 6, blast: [130, 260], sparks: 120, pour: 3, dust: 620, puffs: 40, smoke: 0.7,
      wounds: [[1.1, 6.1, 1.5], [-1.2, 5.4, -1.6], [0.4, 7, -0.9]], wound: { size: 150, gain: 0.3, color: '#ff7a2a', rate: 2.2, up: [40, 90], size0: 60, size1: [150, 260], life: [5, 8] },
    },
    slagWithin: 2600, // from the camera: farther off its slag is too small to be seen
    // On the horizon the sky glows behind it, smoke stands over it and lit dust leaps up at every step. away: camera distances over which
    // all this comes in; behind: how far beyond it the glow stands; show: s until it is all there; jump: s a leap takes to settle
    omen: {
      away: [1700, 4200], behind: 500, show: 7, jump: 2.4, up: 330, size: 1000, color: '#ff5a1e', core: '#ffa050', gain: 0.16, coreGain: 0.22, bank: 900, clouds: 9, cloud: 330,
      cloudGain: 0.13, wide: 260, smoke: 2.4, soot: '#3a322c', dust: 420, puffs: 14,
    },
    fall: {
      breach: [1.6, 4.65, 0.6], flash: 520, sparks: 90, gap: [0.75, 0.22], rush: 5, blast: [110, 220], burn: 34, smoke: 2,
      pyres: [[1.2, 0.8, 120], [-0.9, -1.1, 150], [-1.6, 1, 100]],
      wall: 900, puffs: 90, crash: 5, crashBlast: 260, fountain: 260, debris: 70, rubble: '#4b443d', light: 1.8,
      // what pours off it on the way down
      shed: { rate: 16, size: [120, 260], drift: 40, drop: 110, life: [3, 5.5], color: '#5a4c42', opacity: 0.75, rubble: 0.5 } },
  },

  /**
   * Dust along the line of a one-sided assault: puffs/s from its announcement to its outbreak, per-puff look; atHeads, horde: rate and
   * size × over fixed places far off, for a whole side.
   */
  assault: {
    rate: [14, 60], atHeads: { rate: 1.6, size: 2 }, horde: { rate: 3, size: 1.9 }, size: [34, 70], grow: [0.5, 1.7], up: [40, 110],
    drift: 22, rise: 16, drag: 1.4, life: [1.6, 3], opacity: 0.7, stretch: 0.7,
  },
  /**
   * A gate giving way (effects/gates.js): blast radius at each pylon, shreds of its curtain, their flash; blast of a turret given up.
   * hostile: shreds of the swarm's; line: what runs along a wall of theirs as it falls: a flash, a wave over the ground (r) and embers off the
   * whole wall, `speed` units a second out from the gate that opened; touch: sparks where the player leans on one, over his height.
   */
  gate: {
    blast: 95,
    shreds: { count: 90, color: '#7fd0ff', gain: 1.6, speed: 90, life: [0.7, 1.6], width: 1.6, gravity: 260 },
    light: 1.6, reach: 520, lightLife: 0.5,
    turret: 38, turretLift: 14, hostile: '#ff8a34',
    line: {
      flash: 420, wave: 760, waveLife: 1.1, sparks: 60, speed: 1900, reach: 680, embers: 90, up: [40, 190], height: [30, 230],
      life: [2.2, 4.6], width: 2, dust: 260, puffs: 14, light: 2, lightReach: 1600, color: '#ff7a28',
    },
    touch: { sparks: 9, back: 16, side: 34, height: [10, 62], speed: 130, life: [0.2, 0.5], width: 0.9, flash: 26, color: '#ff9a4a' } },

  /**
   * World muzzle flashes (allies, rocket sentries): brief and different every shot (size, tongue, side prongs), a wisp of smoke
   * after. ally: size × per type; rich: flashes per second [rate, burst] with prongs, sparks and smoke within `range`, the rest
   * are a tongue and a glow.
   */
  muzzleFx: {
    life: [0.025, 0.05], size: [5.5, 9.5], length: [1.2, 2.8], prongs: 0.45, sparks: 1, rocket: 1.8,
    ally: { trooper: 0.9, launcher: 1.7, proxy: 1.2, walker: 1.3, tank: 3.4 }, town: 1, wing: 0.75,
    gain: 2.4, smoke: 0.3, smokeColor: '#8c8780', smokeSize: [2, 7], smokeLife: [0.6, 1.1], rich: [70, 20], range: 800,
    backblast: { count: 3, speed: 90, size: [4, 16], life: [0.8, 1.5] }, // smoke out of the back of a rocket launcher
  },
  /**
   * The gun turret firing: a flame at the barrels redrawn every frame (length and star arms × size, brightness [lo, hi]), light, thin
   * smoke while hot, which hangs on for `cool` s after it stops, and spent casings.
   */
  gatling: {
    size: 7.5, length: [1.6, 4.4], arm: [0.7, 1.6], arms: 3, width: 0.26, gain: [1.3, 2.6], glow: 1.1, light: 0.5, lightReach: 240,
    heat: 0.7, cool: 2.6, smoke: { hot: 5, after: 16, size: [2.2, 13], life: [1.1, 2.2], rise: 26, opacity: 0.4, color: '#a9a6a0' },
  },
  /**
   * The shell of a tank: a thick line from its muzzle that hangs in the air for `life` s after it (half width, white core × that, at most `max`
   * lines), its head × width; flash [size, gain, life] and smoke [count, size, life] at the muzzle; hit: flash and ring [size, life] where it goes into a giant.
   */
  cannon: { color: '#8fd8ff', width: 7, core: 0.4, head: 3.4, life: 0.75, tail: 0.35, gain: 2.4, max: 8, flash: [58, 1.7, 0.12], smoke: [9, 34, 1.9],
    hit: { flash: [120, 1.8, 0.14], ring: [170, 0.45] } },
  /**
   * The mech's main guns (effects/maingun.js), by WEAPONS id and in that gun's colour; the gatling's rounds are the plain tracers.
   * round: how one looks in flight (half widths, head and core sizes, gain; len: s of its flight that glow behind it; wisps of flame or smoke
   * every so many units of the way); muzzle: beyond the view model's own flash, fan [count, speed, spread, life, width] of sparks,
   * flash [size, gain, life], flame [count, speed, size0, size1, life] of fire blown ahead, smoke [count, size, life];
   * vent: smoke [count, size, life] that rolls out of both barrels as it starts to load; brass: size of the casing ×, 0: none.
   */
  guns: {
    gatling: { brass: 1 },
    incendiary: {
      brass: 0, round: { size: 7.5, core: 0.42, gain: 2.2, len: 0.034, width: 3.6, tail: 0.1, coreColor: '#ffe2a8',
        flame: { every: 20, size: [3.4, 10], life: [0.18, 0.34], rise: 14 },
        smoke: { every: 70, size: [2, 9], life: [0.5, 0.9], color: '#4a4440', opacity: 0.45 } },
      muzzle: { flash: [8, 1.3, 0.06], flame: [3, [170, 420], 4, 15, [0.12, 0.24]], smoke: [1, 11, 0.7] },
      // where one bursts (sizes × the radius it sets alight)
      burst: {
        flames: 9, size: [0.28, 0.72], rise: 46, life: [0.35, 0.75], spread: 0.8, out: 1.7, sparks: 10, sparkSpeed: 240, flash: 0.6, glow: 1.5,
        glowGain: 1.3, glowLife: 0.6, light: 0.8, reach: 5,
      },
    },
    scatter: {
      brass: 1.5, round: { width: 1.15, len: 0.028, gain: 2.4, tail: 0.25 },
      muzzle: { fan: [24, [480, 1150], 0.4, [0.06, 0.14], 0.9], flash: [15, 1.6, 0.07], flame: [6, [220, 640], 6, 22, [0.1, 0.2]], smoke: [3, 20, 1.1] },
      vent: [7, 15, 1.2],
    },
    piercing: {
      // a deep blue, for paler ones blow out to white; life: s its line hangs in the air after it, of at most `max` lines
      brass: 1.4, round: { color: '#2f86dc', width: 1, core: 0.2, gain: 0.8, life: 0.26, tail: 0.3, max: 16 },
      muzzle: { fan: [10, [700, 1400], 0.1, [0.06, 0.12], 0.6], flash: [9, 0.8, 0.05] },
      vent: [4, 9, 0.8],
      puncture: { flash: [6, 1.1, 0.07], sparks: 9, speed: [480, 1000], spread: 0.2, life: [0.12, 0.26], width: 0.8 }, // sparks out of the far side
    },
    autocannon: {
      // a solid shell: a long hard line with a white core and no smoke, in a green that no rocket, fire or enemy has
      brass: 1.9, round: { width: 2.1, core: 0.45, gain: 3, len: 0.075, tail: 0 },
      burst: { ring: 0.95, life: 0.16, gain: 1.5, rays: 7, ray: [0.5, 1.15] }, // a hard ring and rays of splinters, sizes × the radius it bursts
      muzzle: { fan: [10, [320, 700], 0.24, [0.07, 0.14], 0.8], flash: [14, 1.6, 0.07], flame: [4, [180, 460], 6, 20, [0.12, 0.24]], smoke: [2, 19, 1.1] },
      vent: [8, 16, 1.4],
    },
  },
  /** What shows on single machines (effects/afflictions.js) within `range` of the camera; em scales the numbers a second. */
  afflictions: {
    range: 1300,
    // machines on fire: flames a second for each and for all together at `most`, and a glow on the first `glows` of them; sizes × their radius
    burning: {
      each: 9, most: 620, size: [0.4, 1.25], least: 5, life: [0.3, 0.55], rise: 34, up: [0.35, 1], carry: 0.7, color: '#ffb488', gain: 1.1,
      sparks: 0.2,
      glows: 130, glow: 1.25, glowGain: 0.55, glowColor: '#ff7a30' },
    // shells opened by the lullaby: flecks of light in its colour that lift off them
    bare: { each: 3, most: 260, speed: [25, 70], life: [0.4, 0.8], width: 0.9, gain: 1.8 },
    // a gun that gathers light before it fires, by enemy: size and gain of the glow [first, last], motes drawn in a second and from how far
    charge: { thorn: { color: '#ff4f8a', size: [5, 17], gain: [0.6, 2.6], motes: 46, from: 34, life: 0.24, width: 0.9 } },
  },
  /** Second jump of a mech in the air: flames and smoke straight down from under its feet, and dust where that is near enough (`reach`) to the ground. */
  boost: {
    side: 9, flames: 4, size: [3, 12], speed: [170, 300], life: [0.16, 0.3], sparks: 7, sparkLife: [0.2, 0.4], smoke: [3, 18, 0.9],
    color: '#a8d8ff', gain: 1.3, light: 0.7, lightReach: 240, dust: [46, 9], reach: 170,
  },
  /** Brass thrown out by guns: units/s [out, up, back], casings per second at most, and how near the camera they are worth it. */
  casing: { color: '#c08a3a', size: 1.7, speed: [70, 95, 25], life: 1.1, bounce: 0.35, rate: [36, 10], range: 380, mech: { at: [15, -11, -17], size: 0.6 } },
  /**
   * Terrain-hugging lines (effects/outline.js): dash length share, segments [min, max], stride: length of one along a straight edge,
   * brightness of the unlit rest, light posts; a lane ends in a point as deep as this share of its half width and has an arrowhead
   * `every` so many units, `half` wide to either side and `depth` deep (shares of the same).
   */
  outline: {
    segment: 30, min: 24, max: 96, dash: 0.62, stride: 62, lift: 2.4, width: 1.5, rest: 0.18, postEvery: 4, post: 0.7, postGain: 0.5, point: 0.8,
    arrows: { every: 260, half: 0.45, depth: 1.1, gain: 1.4 },
  },
  dust: { color: '#5a5048', life: [1.2, 2.2], size: [0.3, 0.9], speed: 2.7, drag: 3.2 }, // small dust rings (steps, spawns, pods)

  /**
   * Debris chunks. size × radius; trailSmoke also colours rocket and pod trails. friction: ground contact keeps this share
   * of speed and spin; settle: below this speed a landed chunk lies still; sink: seconds it sinks into the ground at the
   * end; shapes: [x, y, z] scale of the base chunk (order = shape index used by the effect modules).
   */
  debris: {
    gravity: 700, bounce: 0.35, life: 2.6, spin: 9, speed: 200, size: [0.08, 0.2], maxSize: 4.5, rock: '#4a443c', allyHull: '#4a5666', allyChunks: 4,
    roughness: 0.88, metalness: 0.06, clod: 0.55, // clod: blast debris colour × the ground's dust colour
    trailEvery: 0.035, trailSmoke: '#3c3936', friction: 0.55, settle: 40, sink: 1.2, near: 26, // near: a flying chunk closer than this many × its size shrinks
    shapes: { chunk: [1, 1, 1], plank: [3.2, 0.32, 0.5], slab: [1.7, 0.35, 1.3], shard: [1.1, 0.12, 0.8], leaf: [1, 0.2, 1], casing: [1, 0.3, 0.3] },
  },

  /**
   * Bullets in flight. Only one round in `every` burns as a tracer (thin, warm, not neon); the rest leave a faint heat
   * streak. Rounds with a z of their own fly their true 3D path.
   */
  tracer: {
    speedLen: 0.045, minLen: 18, maxLen: 66, width: { player: 0.32, ally: 0.24, sentry: 0.34 }, rocketWidth: 1.3, tail: 0.02,
    height: { player: 44, pilot: 13, ally: 18, sentry: 25 }, // of rounds without a z of their own
    clip: 40, // the tails of the player's rockets start this far out
    straighten: 500, // the player's rounds leave the drawn barrel and are on their true path after at most this far
    every: { player: 1.6, ally: 3, sentry: 2.4 }, // may be a fraction: about 19, 4 and 19 tracers a second per gun
    color: { player: '#ffa060', ally: '#7fc4ff', sentry: '#9fdcff' },
    intensity: { player: 2.4, ally: 1.8, sentry: 2.2 },
    overcharge: { color: '#c4f2ff', width: 1.7, gain: 1.35, every: 1.3 }, // the player's rounds after a stop at a supply station
    shimmer: { width: 0.42, len: 0.55, color: '#c8b8a2', gain: 0.14 },
    rocketSmokeEvery: 13, // sim units between rocket smoke puffs
    rocketColor: '#ffd8a0',
  },
  /** Enemy bolts: a white-hot core in a tight coloured glow with a short tail (readable, not a sun); flash: muzzle flare at the shooter. */
  bolt: { size: 3, len: 0.07, minLen: 26, intensity: 2.6, head: 1.7, core: 0.55, coreColor: '#fff0e0', coreGain: 2.2, trailEvery: 0.02, height: 14, flash: 9,
    colors: { thorn: '#ff4f8a' } }, // by the enemy that fired it, others: VISUALS.team.enemyShot

  telegraph: {
    lift: 1.2, rimPulse: 7, alpha: 0.9, edge: 4, hatch: 14, // hatch: sim units between warning stripes
    // what flies to its circle: size (at least `least` of the way to the camera, so that it shows from afar), its glow, arc (height ×
    // the distance flown, within minArc and maxArc), trail: s between two puffs of it; sources: other than these, by hazard source
    glob: { size: 7, least: 0, gain: 3, arc: 0.35, minArc: 80, maxArc: 1500, trail: 0.02, color: '#ff6a2a' },
    globs: {
      spore: { size: 9, least: 0.0035, trail: 0.06, color: '#ff8a5a' },
      trail: { size: 15, least: 0.0045, trail: 0.045, color: '#ff4a1a' },
      resin: { size: 24, least: 0.006, trail: 0.03, color: '#ff8a1e', gain: 2.2 },
      husk: { size: 20, least: 0.005, trail: 0.035, color: '#b8401c', gain: 1.8 },
    },
    pool: { alpha: 0.6, fadeOut: 1.2 }, // ground that goes on burning (a circle with `active`): its red ring (as long as it hurts), s the flames take to die
    // beamSpan: a beam wider than this glows less by the same share, or it would hide its source
    beamWidth: 1, beamIntensity: 3, beamSpan: 64, beamColor: '#ff5030', beamLight: 0.6, windup: { width: 1.2, gain: 2.5 },
    beamHeight: { beam: 115, default: 32 }, // sim units above ground per hazard source
  },

  /**
   * Strike beacons (effects/beacons.js), in the colour of the strike. least, most: share of the distance to the camera (≈ radians)
   * below and above which a size never goes, so that a throw shows at 900 units as well as at the thrower's feet.
   */
  beacon: {
    // arm: × the size
    head: {
      size: 13, least: 0.017, most: 0.07, gain: 2.6, core: 0.42, spin: 15, arm: 1.9, armWidth: 0.13, beat: [0.18, 40],
      light: { level: 0.5, reach: 340 },
    },
    trail: { segments: 26, linger: 1.3, width: 3.6, least: 0.0042, most: 0.02, core: 0.35, gain: 2.1 },
    sparks: { rate: 95, side: 26, up: [-30, 40], gravity: 300, life: [0.5, 1], width: 1.1, gain: 2.4 }, // dropping off it
    // where it will land: ring, posts (× its radius), light glow and column, and the circle that closes from `from` × the ring
    marker: {
      radius: 26, least: 0.036, from: 3.4, gain: [1.5, 0.6], pulse: 3, turn: 1.2, posts: 0.5, glow: 0.5, width: 1.6, line: { least: 0.0024 },
      column: 420, columnGain: 0.4,
    },
    landing: {
      flash: 46, least: 0.05, gain: 2.2, flashLife: 0.16, lift: 14, ring: 110, ringGain: 1.4, life: 0.5, sparks: 24, speed: 320, light: 1,
      reach: 460,
    },
    // flare: this much wider as it lands, over so many s
    pillar: { height: 1500, width: 4.4, least: 0.0036, gain: 1, core: 0.32, coreGain: 1.2, foot: 3.2, footGain: 2.4, flare: [3, 0.35] },
    // around the machine a railgun has picked: size × half of the machine, open: how much wider it starts; ticks from `tick` × the
    // radius, brackets of ± bracket radians
    reticle: { size: 1.3, least: 0.03, open: 0.9, turn: 0.9, tick: 1.35, bracket: 0.42, segments: 2, width: 1.4, line: { least: 0.0018 }, gain: 2, feet: 1.6 },
  },

  /**
   * Strike looks. All take the colour of their strike (STRIKES[id].color). Coloured light keeps its hue up to a brightness of about 1.5; past that the
   * tone mapping turns it white, so what has to tell strikes apart is wide rather than bright.
   */
  strike: {
    // the edge of what a strike covers: brightness before the throw, while its beacon flies and once it is down, rad/s of a circle, units/s along a lane; a scattered
    // salvo's beats (gain [mean, swing], pulses/s) and stands on posts
    area: { aim: 0.6, ahead: 0.45, alpha: 1, turn: 0.1, slide: 150, gain: [1.1, 0.35], pulse: 1.6, posts: 34 },
    fieldEdge: 1.1, // brightness of the edge of a field that lasts
    shellStreak: { life: 0.25, height: 520, width: 9, intensity: 1.5, sources: ['barrage'] }, // what hangs in the air after an impact
    // What comes down from the ship (effects/fromship.js). Per kind: half width and head size (units), brightness of the tail and of the thread
    // back to the port, flash as it leaves × the muzzle's. least: thinnest half width in radians seen from the camera; segments per way
    fromShip: {
      max: 1200, least: 0.0017, leastHead: 0.005, // seen from the camera (radians): half width of a trail and size of a head never fall below
      segments: 5, beamGlow: 150, lampFade: 0.8,
      muzzle: { life: 0.14, size: 120, tongue: 520, gain: 3 },
      // the shells of each salvo, as heavy as what they do; body: length of the white-hot hull of a heavy one
      salvo: {
        barrage: { width: 13, head: 52, gain: 1.7, thread: 0.1, flash: 1.3, body: 70 },
        napalm: { width: 11, head: 46, gain: 1.8, thread: 0.16, flash: 1, body: 46 }, // canisters that burn already
        cluster: { width: 15, head: 58, gain: 1.7, thread: 0.1, flash: 1.2, body: 60 }, // a carrier full of bomblets
      },
      pod: { width: 8, head: 26, gain: 1.7, thread: 0.3, flash: 0.7 },
      canister: { width: 6, head: 22, gain: 1.7, thread: 0.3, flash: 0.6 },
      guide: { lead: 1.1, width: 1.6, gain: 0.9 }, // the thin beam that finds the spot before the sunlance or the lullaby: s before it, look
    },
    // altitude: over the highest ground under their lane, and `over` whatever machine of at least `tall` is on the field; looks: points at which they feel for it, and for mountains as far as they fly in
    // `beyond` s past its ends; pool: planes in the air at once, on their way in and off too; catchUp: 1/s at which they make up for frames
    // that took too long
    jet: { altitude: 420, over: 150, tall: 250, looks: 20, beyond: 1, clear: 100, catchUp: 4, fade: 0.2, scale: 2.4, color: '#9ad8ff', engine: '#ffc070', contrail: '#9aa0a8', nav: ['#ff4040', '#40ff80'], navBlink: 1.4,
      pool: 24, roughness: 0.5, metalness: 0.6, glowGain: 3,
      // every: s between two puffs of a plane's contrail (bombers come in numbers); where the engines (`out` to either side) and the wingtips sit on each model; these and the sizes below × scale
      craft: { fighter: { every: 0.006, tail: 16, out: [0], wing: { back: 6, half: 19.5 } }, bomber: { every: 0.014, tail: 22, out: [-13, 13], wing: { back: 10, half: 29 } } },
      flame: { len: 30, width: 2.2, gain: 2, glow: 5, glowGain: 2.5 },
      navLight: { lift: 0.5, size: 1.6, gain: 2, on: 0.15, dim: 0.15 }, // on: lit share of a blink; dim: brightness in between
      puff: { size: [4, 14], life: 2.5, drag: 0.5, drift: 5, before: 0.6, after: 1.8, fade: 0.8 }, // from s before a plane's run until s after it, thinner over `fade` s at both ends
      far: { seconds: 0.45, segments: 6, width: 5, gain: 1.4, least: 0.006, back: 1 } }, // the way behind it away from its lane, in the strike's colour; back: s it takes to glow again
    // glow, core: sizes of its light and the white in it; trail: s of its fall that glow behind it
    bomb: { fall: 0.9, width: 16, glow: 46, core: 16, gain: 1.6, trail: 0.12 },
    // A carrier that opens in the air: open: flash [size, gain, life], ring of pressure [size, life], sparks [count, speed, life, width], smoke [puffs, spread, life],
    // light [level, reach, life]; bomblet: its streak (trail: s of its way that glow behind it, least: thinnest half width in radians), throw: how hard it is flung
    // outward at first, drop: how late it falls (1 evenly); wave: what a whole pass strikes with: the ring over its area (life, gain), light [level, height, reach, life]
    split: {
      open: { flash: [135, 2, 0.13], ring: [135, 0.3], sparks: [22, 900, 0.4, 2], smoke: [2, 45, 1.4], light: [0.3, 800, 0.16] },
      bomblet: { width: 1.1, head: 3.5, gain: 0.9, trail: 0.08, throw: 1.7, drop: 1.35, least: 0.001 },
      wave: { life: 0.45, gain: 0.4, light: [0.35, 160, 1.6, 0.25] },
    },
    // Flying escorts between the ship and the player: the light under them and the way of `seconds` behind it, dark within `fade` s of
    // their slot
    escort: { glow: 9, width: 3.2, seconds: 0.4, segments: 5, gain: 1.5, least: 0.0045, fade: 0.7 },
    pod: { smokeEvery: 0.015, near: 1600, light: 1.2, landing: { dust: [50, 12], sparks: 24, sparkSpeed: 300, big: 1.6 } },
    rail: {
      life: 0.6, width: 88, core: 30, ring: 260, light: 1.8, lightReach: 1300, intensity: 3.4, charge: 0.6, aim: 7, flash: 190, sparks: 90,
      sparkSpeed: 1150, dust: [110, 22],
      slug: { flight: 0.14, length: 0.55, width: 34, head: 60, gain: 3.6, muzzle: 3.2 }, // s from the ship to the ground, share of the way that glows behind it
      wake: 1.5, // s the scorched air behind it glows
      rings: { at: [-170, 200, 460, 820, 1300], size: 210, life: 0.38 }, // pressure rings around its way, so far above where it strikes
      through: 0.45, // it strikes a machine at this share of its height, and goes on through it into the ground
    },
    lance: { radius: 0.3, sparksPerSec: 70, light: 0.9, intensity: 0.9, core: 1.1, boil: 30 },
    fire: {
      // of the whole sea of fire; flare: how much more a fire burns as it catches, for so many s
      flamesPerSec: 520, flare: { more: 3, time: 0.9 }, color: '#ffa88a', stretch: 1, glowColor: '#ff5a34', glowAlpha: 1.1, light: 0.8, lightReach: 2.4, lightHeight: 60, size: [26, 54],
      rise: [30, 80], life: [0.7, 1.3],
      sparkShare: 0.2, smokePerSec: 0.45, smokeSize: [80, 110], smokeLife: [3.5, 5], smokeRise: 45 },
    stasis: { alpha: 0.22 },
    resonance: { period: 1.5, rings: 3, width: 3.4, gain: 1.7 },
    shield: { alpha: 0.25, hitFlash: 0.35 },
    emp: { life: 0.7, sparks: 50, flash: 0.3, light: 1.2, alpha: 0.4, rest: 0.45, arcs: 9, arcSegs: 6, arcWidth: 1.4, arcJitter: 0.16 },
    strafe: { life: 0.12, sparks: 10, sparkSpeed: 380, muzzle: 10, dust: 18, fallback: 200, guns: 9 }, // one round of a gun run; guns: how far out to either side of the plane they sit
    fieldFade: 0.4, // seconds to fade a field in and out
    domeMax: 28, streakMax: 3200, markMax: 320, laterMax: 512,
  },

  /** Supply station: its ring runs down with its life and blinks in the last `warn` s while a second ring closes in; glow and motes rise inside. */
  station: {
    ring: 1.5, posts: 16, turn: 0.05, warn: 4, blink: 2.5, dim: 0.35, height: 53, column: 0.35, ground: 0.5, light: 0.45, reach: 420,
    motes: 16, spark: { up: [26, 60], life: [1, 1.9], width: 0.7, gain: 1.6 },
  },

  decal: {
    max: 320, splats: 420, lift: 0.4, scorch: '#0d0b0a', ember: '#ff5a1a', oil: '#1e1008', acid: '#ff3a10', dust: '#6d675e', dustAlpha: 0.45,
    emberLife: 5, emberGain: 1.3, alpha: 0.85,
  },

  /** Falling ash around the camera: the share drawn is byWeather[weather] + byBiome[biome] (rain and snow come from render-ground). */
  ash: {
    box: 900, fall: 14, drift: 9, size: 2.4, maxPx: 5, color: '#b9b0a6', emberColor: '#ff8a3a', emberShare: 0.12,
    byWeather: { ash: 1, clear: 0.15, fog: 0.15, rain: 0, snow: 0, storm: 0 }, byBiome: { ashplain: 0.45, industrial: 0.3, badlands: 0.15, hive: 0.15 }, fallback: 0.5,
  },

  /**
   * Destruction looks per material (OBSTACLE_MATERIAL in catalog.js): dust and chunk colours, which chunk shapes break off (FX.debris.shapes), bounce,
   * and extras (sparks for metal, glints for glass, splinters for wood, leaves for foliage).
   */
  materials: {
    concrete: { dust: '#8c867c', chunk: '#6c6862', shapes: ['chunk', 'slab'], bounce: 0.22 },
    brick: { dust: '#86786c', chunk: '#7a4636', shapes: ['chunk', 'chunk', 'slab'], bounce: 0.22 },
    stone: { dust: '#8a877f', chunk: '#5f5c56', shapes: ['chunk'], bounce: 0.2 },
    wood: { dust: '#6e6456', chunk: '#5c432c', shapes: ['plank', 'plank', 'chunk'], bounce: 0.32, splinters: true },
    metal: { dust: '#5c5c5a', chunk: '#4c5258', shapes: ['slab', 'shard', 'plank'], bounce: 0.42, sparks: true, metal: true },
    glass: { dust: '#85827c', chunk: '#a8d0e6', shapes: ['shard', 'shard', 'slab'], bounce: 0.3, glints: true },
    foliage: { dust: '#4a5034', chunk: '#33402a', shapes: ['leaf', 'plank'], bounce: 0.25, leaves: true },
    hay: { dust: '#a8925c', chunk: '#a8904e', shapes: ['leaf', 'plank'], bounce: 0.2, leaves: true },
    sand: { dust: '#a8925c', chunk: '#a8904e', shapes: ['chunk', 'leaf'], bounce: 0.12 }, // clods and torn sacking
    rock: { dust: '#7c766e', chunk: '#4e4a44', shapes: ['chunk'], bounce: 0.25 },
    ice: { dust: '#c8d6e0', chunk: '#b8d4e6', shapes: ['shard', 'chunk'], bounce: 0.3, glints: true },
    chitin: { dust: '#5e5450', chunk: '#3a2e34', shapes: ['slab', 'shard'], bounce: 0.3 },
    ichor: { dust: '#8a8c4a', chunk: '#6e7030', shapes: ['leaf', 'chunk'], bounce: 0.05 },
  },
  /** Kinds that shed glass glints whatever they are made of. */
  windowed: ['house', 'shop', 'apartment', 'highrise', 'building', 'church', 'greenhouse', 'kiosk', 'gasstation', 'car', 'bus', 'truck', 'watchtower'],

  /**
   * A destroyed building ('collapse'): counts scale with the footprint (per 100 units of perimeter) and √(height / 100),
   * capped by max; fall: seconds for the structure to come down (+ per unit of height); billow: ground dust speed × √height;
   * haze: lingering dust that drifts with the wind.
   */
  collapse: {
    fall: [0.45, 0.0022], // seconds: base + per unit of height
    crack: { dust: 6, size: [0.22, 0.5], speed: 5, life: [1.2, 2.2] }, // dust jets at the base the moment it gives way
    fallDust: { perEdge: 5, max: 30, size: [0.35, 0.7], life: [3, 5], gravity: 30, speed: 40 }, // dust shed by the sinking walls
    billow: { per: 8, max: 48, size: [0.7, 1.45], life: [6, 10], speed: 12, drag: 1.3, rise: 5, delay: 0.55 }, // the cloud rolling out
    haze: { count: 6, max: 10, size: [1.4, 2.4], life: [14, 22], rise: 2.5, wind: 0.6, delay: [0.8, 2.4], opacity: 0.55 },
    debris: { per: 5, max: 34, size: [3, 10], life: [7, 11], speed: 120, up: [0.1, 0.6] },
    glints: { per: 9, max: 60, color: '#d8f0ff', gain: 1.6, life: [0.6, 1.4], speed: 110, gravity: 800, width: 0.6 },
    sparks: { bursts: 4, count: 10, color: '#ffc070', speed: 260, life: 0.8, width: 0.9 },
    decal: 1.5, // settled dust decal radius × footprint radius
    dustTone: 1.05, // collapse dust a touch lighter than the material dust
  },
  /** Tall thin things falling along topple.dir: base crack now, the ground impact after fall s (+ per unit of length). */
  topple: {
    fall: [0.7, 0.0035], dust: 1 / 22, max: 26, size: [0.12, 0.26], life: [2.5, 4.5], debris: 1 / 26, debrisMax: 18,
    water: { color: '#c8dcea', spray: 30, speed: 220, size: [9, 24], life: [1.4, 2.4], ripples: 4, rippleSize: 160 }, // a water tower bursting
    arcs: { life: 1.6, count: 3, segs: 6, jitter: 9, reach: 45, color: '#9fd8ff', gain: 3, light: 1.4, sparks: 34 }, // a power pylon shorting out
    leaves: { count: 14, color: '#2e3a24' },
  },
  /** Bullets or blasts chipping an obstacle ('obstacleHit'): counts × clamp(amount / per, ...range). */
  obstacleHit: {
    height: 30, per: 25, range: [0.5, 2.2], dust: 2, chips: 2, sparks: 7, glints: 6, splinters: 2, leaves: 3,
    sparkColor: '#ffd890', sparkSpeed: 320, chipSpeed: 150, back: 0.65, // back: how much the chips fly back toward the shooter
  },
  /** An explosive obstacle about to blow ('tankWarn'): a venting jet, hiss, a pulsing light and a red danger disc. */
  tankWarn: {
    max: 16, radius: { tank: 170, car: 95, bus: 110, truck: 120, gasstation: 200, wagon: 140, default: 130 }, ventHeight: 0.45,
    jet: { perSec: 90, speed: [260, 440], size: [6, 17], life: [0.22, 0.42], color: '#ffb070', core: '#fff2d8', coreWidth: 2.2 },
    hiss: { perSec: 45, color: '#c9cdd2', speed: 160, size: [3, 14], life: [0.5, 0.9] },
    pulse: { from: 2, to: 13, light: 1.6, reach: 260, color: '#ff4a20', beacon: 6 }, // pulses per second as t → 0
  },
  /** An explosive obstacle exploding ('chainBlast', on top of its explosion event). Sizes × the blast radius. */
  chainBlast: {
    fireball: { count: 8, size: [0.35, 0.8], rise: 0.9, life: [0.9, 1.6] },
    stem: { count: 7, size: [0.2, 0.45], rise: 2.4, life: [3.5, 5.5], color: '#4a4540', heat: 0.5 },
    cap: { count: 10, height: 2.4, size: [0.45, 0.9], spread: 0.55, life: [6, 9], delay: [0.5, 1.1], color: '#3e3935', heat: 0.2 },
    shock: { grow: 3, life: 0.65, gain: 0.55, dust: 14, dustSpeed: 5.5 },
    burning: { count: 6, speed: [380, 560], size: [3, 7] },
    fire: { radius: 0.35, life: [9, 15] }, // the fire left burning at the site
    car: { kinds: ['car', 'bus', 'truck', 'wreck'], speed: [360, 480], size: 0.5, color: '#2a2624' }, // the hull tossed by a car blast
    light: { color: '#ffa040', level: 1.4, reach: 6, life: 1.2 },
  },
  /** Lingering fires (chain blasts, burning debris, lightning): a small flame field. r: radius by source. */
  burn: {
    flamesPerSec: 110, color: '#ffb488', stretch: 1.1, glowColor: '#ff6a20', glowAlpha: 1.2, light: 0.5, lightReach: 4, maxLit: 2,
    size: [8, 18], rise: [30, 70], life: [0.6, 1.1], sparkShare: 0.3, smokePerSec: 2.5, smokeSize: [30, 60], smokeLife: [4, 7], smokeRise: 40,
    fadeIn: 0.4, fadeOut: 2.5, refArea: 900, // flames per second scale with area / refArea (≈ r 17), never below 0.4
    debris: { r: [6, 12], life: [3, 6] }, lightning: { r: 22, life: [4, 7], surfaces: ['grass', 'field', 'ash', 'dirt'] },
  },

  /** Storm lightning: a red telegraph ring on 'warn', then a branching bolt from the sky with a ground flash on 'strike'. */
  lightning: {
    radius: 90, height: 2600, lean: 0.25, segs: 16, jitter: 0.11, branches: [3, 6], branchSegs: [3, 6], branchLen: 0.22,
    life: 0.42, width: 5, core: 1.6, color: '#bcd8ff', gain: 5, // flicker: re-strokes inside life
    flash: { size: 150, gain: 1.8, light: 3, reach: 2400, sky: 2.2, skyReach: 6000, glow: 240, glowAlpha: 1.6 },
    scorch: 46, sparks: 40, sparkSpeed: 420, dust: [60, 10], warnSparks: 14, maxBolts: 4, maxSegs: 96,
  },
  /**
   * Ground surfaces (catalog SURFACE): footstep and blast dust colour, the kind of footstep (dust, splash, snow, mud, spark, none) and of
   * bullet hit (FX.groundHit).
   */
  surfaces: {
    ash: { dust: '#6a645c', step: 'dust', amount: 1, hit: 'soil' }, grass: { dust: '#4c4c3c', step: 'dust', amount: 0.4, hit: 'grass' },
    dirt: { dust: '#6c5a46', step: 'dust', amount: 1, hit: 'soil' }, field: { dust: '#73644a', step: 'dust', amount: 0.8, hit: 'soil' },
    asphalt: { dust: '#55534f', step: 'dust', amount: 0.35, hit: 'hard' }, concrete: { dust: '#77736c', step: 'dust', amount: 0.45, hit: 'hard' },
    sand: { dust: '#9a8a68', step: 'dust', amount: 1.3, hit: 'sand' }, rock: { dust: '#6a665f', step: 'dust', amount: 0.5, hit: 'hard' },
    snow: { dust: '#a8b0ba', step: 'snow', amount: 1.2, hit: 'snow' }, mud: { dust: '#3e3226', step: 'mud', amount: 1, hit: 'mud' },
    gravel: { dust: '#6e6a62', step: 'dust', amount: 0.8, hit: 'hard' }, shallow: { dust: '#cfe0ea', step: 'splash', amount: 0.8, hit: 'water' },
    water: { dust: '#cfe0ea', step: 'splash', amount: 1.2, hit: 'water' }, ice: { dust: '#d2e2ee', step: 'snow', amount: 0.5, hit: 'hard' },
    bridge: { dust: '#5a5a58', step: 'spark', amount: 1, hit: 'metal' },
  },
  /** Footsteps by surface (mech; the pilot uses pilotScale); a take-off and a hard landing count as `jump` and `land` steps. */
  footstep: {
    pilotScale: 0.35, jump: 1.6, land: 4, dust: [14, 3], snow: [16, 5],
    splash: { drops: 8, speed: 130, size: [3, 7], ripples: 2, rippleSize: [6, 46], life: 1.3, alpha: 0.5 },
    mud: { drops: 7, speed: 90, size: [2.5, 5.5], color: '#2c2219' }, spark: { count: 5, speed: 180, color: '#ffd8a0', clank: 6 },
  },
  /** Wakes of anything wading: rings every `spacing` units walked, a slow ring while idle, foam at speed. */
  wake: {
    range: 1700, spacing: 16, idlePerSec: 0.5, size: [0.6, 3.2], life: 1.6, alpha: 0.42, color: '#d4e4ee', foamSpeed: 50, foam: 0.3,
    maxPerFrame: 24, blast: { spray: 30, column: 5.5, size: [0.15, 0.35], life: [1.6, 2.8], ripples: 3, near: 0.3 }, // a blast landing in water, unless it bursts higher up than `near` × its radius
  },
  /** Rain bouncing off units' tops and dimpling water near the camera (× weather intensity). */
  rainSplash: { units: 60, range: 650, drops: 2, speed: 50, color: '#bcd0e0', gain: 0.6, water: 50, waterRange: 500, rippleSize: [1, 9] },

  /**
   * Birds roost on trees and roofs (per biome) and burst off when blasts, gunfire, collapses or lightning go off nearby,
   * then fly away and vanish. A few circle high over open biomes. species: look; scare: radius per disturbance.
   */
  birds: {
    species: {
      crow: { color: '#2a2c33', size: 8, speed: 170, flap: 9, climb: 80 },
      pigeon: { color: '#555a64', size: 6.5, speed: 190, flap: 11, climb: 70 },
      gull: { color: '#a8aeb4', size: 8.5, speed: 160, flap: 6, climb: 60 },
      vulture: { color: '#2e2a26', size: 13, speed: 120, flap: 3.5, climb: 40 },
      sparrow: { color: '#4a4034', size: 5, speed: 210, flap: 14, climb: 90 },
    },
    biomes: {
      ashplain: { species: 'crow', roosts: ['tree', 'ruin', 'house', 'pylon'], share: 0.5, flock: [5, 10], circling: ['vulture', 3] },
      township: { species: 'crow', roosts: ['tree', 'house', 'church', 'barn', 'shop', 'watertower'], share: 0.55, flock: [8, 16] },
      badlands: { species: 'vulture', roosts: ['tree', 'rock', 'mesa', 'ruin', 'pylon'], share: 0.4, flock: [2, 5], circling: ['vulture', 4] },
      farmland: { species: 'sparrow', roosts: ['tree', 'barn', 'house', 'silo', 'haystack', 'bush'], share: 0.6, flock: [8, 16] },
      industrial: { species: 'gull', roosts: ['warehouse', 'factory', 'tank', 'crane', 'chimney', 'silo'], share: 0.45, flock: [4, 9], circling: ['gull', 3] },
      metro: { species: 'pigeon', roosts: ['apartment', 'highrise', 'building', 'shop', 'church'], share: 0.6, flock: [8, 16] },
      frost: { species: 'crow', roosts: ['tree'], share: 0.3, flock: [3, 7] },
    },
    maxRoosts: 400, cooldown: 70, emissive: '#262c3a', // emissive: a faint moonlit sheen so flocks read against the night sky
    flocksPerEvent: 2, life: 14, despawn: 2600, perch: 0.92, // perch: share of the roost's height
    scare: { shot: 420, shotEvery: 0.4, explosion: 5, min: 260, collapse: 900, lightning: 1100, chainBlast: 1200 }, // explosion: × radius
    burst: { up: [70, 140], out: [40, 110], turn: 1.6, wander: 0.6 },
    circle: { altitude: [260, 420], radius: [220, 420], speed: 0.18, relocate: 1800 },
  },
  /** Fireflies over fields and grass on calm nights. */
  fireflies: {
    biomes: ['farmland', 'township', 'badlands', 'ashplain'], times: ['night', 'dusk', 'predawn'], weather: ['clear', 'fog', 'ash'],
    surfaces: ['field', 'grass'], share: 0.6, range: [160, 900], tries: 10, height: [5, 34], wander: 22, speed: 0.5,
    blink: [0.6, 1.4], size: 1.3, color: '#d8ff6a', gain: 2.2,
  },
  /** Moths circling street lamps at night. lamps: decor kinds and lamp-head heights. */
  moths: {
    lamps: { lamp: 46, neon: 34, trafficlight: 38 }, times: ['night', 'dusk', 'predawn'], weather: ['clear', 'fog', 'ash'],
    perLamp: 5, nearest: 6, range: 900, every: 0.5, orbit: 7, rate: [2.2, 4.4], size: 0.55, color: '#fff0c8', gain: 1.4,
  },
  /** Embers drifting through the air in industrial and burning places (per second near the camera, by biome/weather). */
  embers: {
    byBiome: { industrial: 40, ashplain: 18, badlands: 8 }, byWeather: { ash: 24 }, box: 700, height: [5, 160], rise: 18,
    life: [3, 6], width: 0.7, color: '#ff8030', gain: 2, wind: 0.8,
  },

  /**
   * Extraction (world.extract): a hand flare and coloured signal smoke mark the landing zone while the ship is inbound;
   * once it arrives its engines hang overhead (lights, heat streaks) and their downwash rolls dust out across the zone.
   */
  extract: {
    flare: { color: '#ff4a2a', core: '#ffd8c0', light: 1.3, reach: 320, height: 3, size: 2.4, sparksPerSec: 26, flicker: [0.75, 1.15] },
    smoke: { color: '#8a3a30', perSec: 7, size: [10, 55], life: [6, 9], rise: 46, wind: 0.8, drift: 14 },
    engines: { hover: 230, spread: [70, 36], color: '#ffc890', glow: 7, gain: 2.4, plume: 40, light: 0.8, reach: 600, nav: '#ff4040', navBlink: 1.2 },
    downwash: { perSec: 18, radius: 200, size: [0.12, 0.3], life: [1.4, 2.4], speed: 2.4, glow: 0.35 }, // size and speed × radius
  },
  /**
   * Carriers (effects/carriers.js): plume length, half width and glow of each engine, nav: blinking lamps at the wing tips;
   * wash: the dust under one lower than `from`: puffs a second at the ground, from a ring, driven out.
   */
  carrier: {
    color: '#7fc4ff', core: '#eef8ff', plume: 95, width: 11, glow: 24, gain: 1.7, light: 1.4, reach: 700, nav: '#ff4040', lamp: 7, blink: 1.2,
    wash: { from: 420, rate: 90, ring: [20, 90], speed: [160, 420], size: [12, 62], life: [1.2, 2.4] },
  },
  /**
   * Side objectives (world.sides): a ring on the ground, dashed until the player stands in it, and posts of light around it that fill from
   * the ground up with the progress; both turn amber while the swarm crowds the place. A small flare or a grey puff at the end.
   */
  sides: {
    color: '#a9d39a', paused: '#e2b05c', ease: 7, // the HUD's green and amber; how fast one turns into the other (1/s)
    ring: { away: 0.45, inside: 0.85, edge: 5, dashes: 14 }, // brightness before and while the player stands in it, width of the line
    // gap: units between two posts, within count; height and half width; brightness of the empty and the filled part, and × while the
    // player is outside; near: drawn within this of the player; fade: s they stay when it is done
    posts: { gap: 26, count: [14, 40], height: 30, width: 1.1, empty: 0.16, full: 1.5, away: 0.6, near: 1500, fade: 0.9 },
    done: { sparks: 18, speed: 160, flash: [16, 1.2, 0.18], color: '#a9d39a' },
    fail: { smoke: 4, size: 30, color: '#55524e' },
  },
};
