import * as pigment from '../../theme/effects.ts';
import * as swatch from '../../theme/materials.ts';
import type { Catalog, Tuning } from '../records.ts';
// Effect tuning: particles, explosions, hits, tracers, telegraphs, beacons, strike visuals, decals, ash.
// Distances are sim units (≈10 cm); times are seconds; colours are CSS hex strings. Counts are per explosion of radius 100
// (scaled by radius and the quality's emitScale). Particle velocities are units/s; gravity > 0 falls, < 0 rises.

/** How something that the swarm has grown over goes up (FX.explosion.sources). */
const GROWTH = { scale: 0.55, fire: 1.2, dust: 1.4, ejecta: 2, debris: 2, fireColor: pigment.orange838, sparkColor: pigment.orange729, smokeColor: pigment.stone316 };

const fxData = {
  /**
   * Per-quality pool sizes (GPU ring buffers: billowing fire, lit smoke, splash = short-lived droplets and thrown dirt, spark/ember
   * streaks) and emission scale.
   */
  quality: {
    // detail: a second, domain-warped noise layer in the fire and smoke shaders (one extra texture read per pixel);
    // haze: share of the lingering battlefield haze each blast leaves behind; shieldHits: rings a base's shield shows at once
    low: {
      fire: 1400, smoke: 1100, splash: 700, sparks: 2200, debris: 160, lights: 1, ash: 500, ripples: 300, birds: 40, burners: 8, motes: 40,
      emitScale: 0.35, detail: false, haze: 0.5, shieldHits: 4,
    },
    medium: {
      fire: 2100, smoke: 1750, splash: 1100, sparks: 3600, debris: 300, lights: 2, ash: 800, ripples: 550, birds: 72, burners: 12, motes: 70,
      emitScale: 0.55, detail: false, haze: 0.75, shieldHits: 6,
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
     * envGain scales the look's light levels; flashGain: how much a flash brightens the sky's part; shadow: how much a thick core
     * darkens its unlit side; scatter: backlit rim.
     */
    smoke: {
      // heatLife: share of life it glows
      opacity: 0.92, ambient: pigment.slate490, ground: pigment.stone326, light: pigment.denim770, heat: pigment.flame685, heatGain: 1.6, heatLife: 0.07,
      envGain: 1, flashGain: 3, shadow: 0.6, scatter: 0.9, occlusion: 0.4, fxLight: 3, fxFloor: 0.12, // fxFloor: even black soot scatters some firelight
    },
    sparkCool: pigment.flame687, // sparks and embers cool toward this tint
    fireHeat: [0.25, 1.5], // fire brightness: base + gain × temperature
    fireCover: 0.8, // how much a fire sprite hides what is behind it (0 = purely additive)
    deadMargin: 0.05, // seconds a dead particle is still drawn, against rounding between the CPU's clock and the shader's
  },

  /**
   * The ribbons of smoke behind engines and rockets (effects/trails.ts). max: pieces that hang in the air at once; step: least s between two of them; apart: how far along the noise two
   * trails may lie; waver: [slow, quick turn (rad per unit of way), how far it strays (× its last half width), units/s it rises]; curl: [turns of the noise per unit along it, across it, how much of it].
   */
  trail: { max: 6144, step: 1 / 30, apart: 4000, waver: [0.006, 0.017, 0.35, 4], curl: [0.0016, 0.12, 0.85] },

  /** Randomness and shape of the shared emitters (effects/emitters.ts). Spins in rad/s either way; [a, b] are random ranges. */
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

  /** Short-lived shapes (effects/transients.ts). from: share of the full size at birth; height × radius. */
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
    smoke: { life: [5, 8], size: [0.42, 1.35], rise: 0.4, delay: [0.06, 0.3], color: pigment.stone375, heat: 1, speed: 0.55 }, // soot the fireball turns into
    smokeColumn: { life: [8, 12], size: [0.6, 1.9], rise: 0.95, delay: [0.2, 0.7], color: pigment.clay337, heat: 0.3 },
    dust: { life: [2, 3.6], size: [0.3, 0.95], speed: 3.4, drag: 3.4, color: pigment.stone452 }, // × the ring radius
    // the dirt crown: stretched clumps thrown up in a cone (speed × R per s, cone: horizontal share), falling back to the ground
    // (height: how high they climb × R, so the crown keeps its shape at any size)
    ejecta: { height: [0.5, 1.4], cone: 0.42, gravity: 620, size: [0.05, 0.13], stretch: 1.7, life: [1.1, 1.9], tint: 0.62, mist: 0.5 },
    /**
     * The fountain of a heavy shell in the ground (effects/combat/fountain.ts), for the sources with a `fountain`: { height × R, jets, dust: × the skirt, big: one in so many
     * (share) is so much larger (scale) }. jet: clumps on a string that begins `string` slower than its tip and thins by `thin`; foot: the stout part below; skirt: loose
     * dust, snow or grass blown outward low over the ground; tone: × that earth's colour; vary: how much they differ in size. Counts are per blast, whatever its size.
     * speed: what it takes to climb H units against gravity and drag: the first + the second × H; earth: the brightness that the ground's dust is drawn toward, and how far
     * (0..1), so that dark soil shows against the night and snow does not dazzle.
     */
    fountain: {
      gravity: 420, drag: 2, speed: [195, 2.6], vary: [0.8, 1.2], earth: [0.27, 0.6],
      jet: { clumps: 5, height: [0.45, 1], lean: 0.42, string: 0.55, thin: 0.5, size: [0.09, 0.19], grow: [0.5, 1.4], life: [1.2, 1.8], stretch: 1.8, tone: [0.9, 1.45] },
      foot: { count: 5, height: [0.12, 0.55], size: [0.18, 0.4], life: [1.2, 1.9], opacity: 0.85, stretch: 0.5, tone: [0.9, 1.3] },
      skirt: { count: 7, speed: [1.6, 2.4], drag: 4.5, size: [0.1, 0.3], life: [0.6, 1.1], opacity: 0.4, flat: -0.5 },
    },
    haze: { size: [1.6, 2.6], life: [14, 22], rise: 3, wind: 0.6, delay: [0.8, 2.2], opacity: 0.32 }, // × R; drifts with the wind
    bigRadius: 100, // at or above this radius a blast gets a fire column, a smoke column and a shock dome
    // ground rings: gain for cue rings (FX.bursts, impacts), blast: a big blast's fast ring, which ends at its damage radius;
    // domeGain: the rail's shock shell
    shock: { life: 0.24, gain: 2, blast: 0.45, domeGain: 0.6 },
    // Blasts that overlap in time share the light: each one adds its share of the view to a crowd that settles within `settle` s;
    // a blast's flash and light are divided by 1 + crowd × flash, its counts by 1 + crowd × count, its smoke by 1 + crowd × smoke, its fountain likewise, so
    // that the swarm still shows behind it. near: a flash closer than
    // this × its radius is dimmed in proportion, down to `floor`.
    crowd: { settle: 0.8, flash: 0.45, count: 0.22, smoke: 0.7, fountain: 0.08, reach: 4, near: 3.2, floor: 0.3 },
    fireColor: pigment.white, sparkColor: pigment.amber894, emberColor: pigment.orange752, flashColor: pigment.stone970, ringColor: pigment.sand780,
    // how much of its strike's colour (STRIKES[id].color) a called-in blast takes on: a hint in its flash, light and sparks; fire, embers and
    // smoke stay as they are, whoever called it
    tint: { flash: 0.2, light: 0.1, spark: 0.25, ember: 0 },
    light: { color: pigment.orange780, intensity: 1, distance: 2.8, life: 0.32 }, // level (≈ illuminance/4 at a quarter of distance); distance × radius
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
     * fountain (it throws up a fountain of earth, see above),
     * thin and linger (opacity and life of the smoke ×), crowd (how much it counts toward the crowd below ×) and colours.
     */
    sources: {
      rocket: { smoke: 0.15, column: 0, ejecta: 0.5, haze: 0.2, dust: 0.7, thin: 0.6, linger: 0.4 },
      barrage: {
        scale: 2, smoke: 0.16, column: 0.4, ejecta: 0.45, debris: 1.3, haze: 0.15, thin: 0.6, linger: 0.35,
        fountain: { height: 1.45, jets: 10, dust: 1, big: { share: 0.2, scale: 1.5 } }
      },
      turretRocket: { scale: 1.6, smoke: 0.15, column: 0.3, ejecta: 0.7, haze: 0.2, dust: 0.8, thin: 0.6, linger: 0.4 },
      bomber: { smoke: 0.25, haze: 0.4, thin: 0.7, linger: 0.5 },
      pod: { fire: 0.35, dust: 2.2, debris: 1.6, smoke: 0.7, ejecta: 1.5 },
      railgun: { scale: 2.7, sparks: 2, debris: 2, fountain: { height: 1.7, jets: 10, dust: 1 } },
      // the fleet of the last night: dozens a second, so little smoke; its rail guns; the bombs of its planes
      fleet: { scale: 1.45, smoke: 0.12, column: 0.4, ejecta: 0.9, haze: 0.1, thin: 0.6, linger: 0.35, crowd: 0.7 },
      siege: { scale: 1.15, smoke: 0.2, column: 0.6, haze: 0.2, thin: 0.6, linger: 0.4, crowd: 0.7 },
      fleetRail: { scale: 3, sparks: 2, debris: 2, smoke: 0.4, haze: 0.3 },
      fleetBomb: { scale: 1.35, smoke: 0.3, column: 0.6, ejecta: 1.3, haze: 0.15, dust: 1, thin: 0.6, linger: 0.5, crowd: 0.7 },
      airstrike: { scale: 1.9, column: 2, sparks: 1.6, debris: 1.6, ejecta: 1, smoke: 0.8, fountain: { height: 1.45, jets: 14, dust: 1 } }, // the heaviest there is: a wall of fire and earth
      // every round goes off as `pops.n` bomblets (n, reach: spread as far as this around the spot it is aimed at, gap: s between them, size: × its radius), each a small blast
      // (FX.explosion.pop): a carpet of hundreds in a moment
      cluster: { crowd: 0.06, pops: { n: 11, reach: 118, gap: 0.011, size: 0.4 } },
      // a canister of fuel: hardly a bang, but a ball of fire that rolls out and up, black smoke on top
      napalm: {
        scale: 1.5, glow: 1.2, fire: 2.2, column: 1.5, sparks: 1.3, smoke: 0.4, dust: 0.4, ejecta: 0.3,
        debris: 0.3, haze: 0.1, thin: 0.8, linger: 0.7, fireColor: pigment.umber874, smokeColor: pigment.gray256
      },
      // a heavy shell: a hard flash, a short ball of fire and earth thrown up all around, and gone before the next one
      autocannon: {
        scale: 1.15, glow: 2, fire: 0.7, column: 0, sparks: 4, smoke: 0.3, dust: 1.1, ejecta: 1.6, debris: 1, haze: 0, thin: 0.5, linger: 0.35, fountain: { height: 0.9, jets: 6, dust: 0.5 },
        sparkColor: pigment.lime957, emberColor: pigment.lime840, flashColor: pigment.sage975,
      },
      mine: { glow: 0.8, fire: 0.5, column: 0, sparks: 1.1, smoke: 0.12, dust: 0.4, ejecta: 0.4, debris: 0.3, haze: 0, thin: 0.6, linger: 0.4,
        fireColor: pigment.pink839, sparkColor: pigment.pink780, emberColor: pigment.pink687, flashColor: pigment.rose910 },
      stomp: { glow: 0, fire: 0, sparks: 0, smoke: 0, dust: 2.6, ejecta: 0.6, debris: 0.4, haze: 0 }, // a mech coming down hard: earth and dust, no fire
      rampart: { scale: 1.3, ground: 'concrete', glow: 0, fire: 0, column: 0, sparks: 0, smoke: 0, dust: 1.4, ejecta: 0.45, debris: 3, haze: 0 }, // tons of concrete coming down at once
      strafe: { scale: 0.45, glow: 0.5, fire: 0, column: 0, smoke: 0, haze: 0, sparks: 0.8, debris: 0.4, ejecta: 1.6 }, // rounds, not bombs: earth spurting up, no fire
      kill: { debris: 0.4, ejecta: 0.3, smoke: 0.6, linger: 0.6, smokeColor: pigment.stone348 }, // a big body bursting: greasy yellow-brown smoke
      structure: { scale: 1.2, debris: 2 },
      // a fire let out of its iron
      furnace: {
        fire: 1.5, sparks: 2.2, debris: 1.8, smoke: 0.5, ejecta: 0.6, thin: 0.8, linger: 0.6, fireColor: pigment.umber906, sparkColor: pigment.orange818,
        smokeColor: pigment.clay316,
      },
      chain: { smokeColor: pigment.gray256, smoke: 1.3, ejecta: 0.4 }, // fuel: black oily smoke
      // a carrier of the convoy and a heap on its road going up (CONVOY.burst), and what feeds a nest's shield: the blast reaches far, the fire in its middle does not; the road behind a heap has to be seen soon
      truck: { scale: 0.5, smokeColor: pigment.gray256, smoke: 1.3, debris: 1.6 },
      heap: { ...GROWTH, column: 0.8, smoke: 0.3, thin: 0.45, linger: 0.45 },
      gland: { ...GROWTH, column: 1.4, smoke: 0.5, thin: 0.7, linger: 0.6 },
      spit: { fireColor: pigment.flame782, sparkColor: pigment.flame726, smoke: 0.5, ejecta: 0.2, smokeColor: pigment.khaki403 },
      // the giant's strikes (GIANT.volley)
      spore: {
        fire: 0.3, column: 0, sparks: 0.7, smoke: 0.35, ejecta: 0.4, debris: 0.2, haze: 0.1, thin: 0.6,
        linger: 0.5, fireColor: pigment.flame782, sparkColor: pigment.orange754, smokeColor: pigment.umber410
      },
      trail: { scale: 1.15, sparks: 1.3, smoke: 0.3, column: 0.4, ejecta: 1.6, haze: 0.2, thin: 0.6, linger: 0.4, fireColor: pigment.flame753, sparkColor: pigment.flame691, emberColor: pigment.flame667 },
      resin: {
        fire: 1.3, column: 0, sparks: 1.6, smoke: 0.3, ejecta: 0.2, debris: 0.2, haze: 0.2, thin: 0.7,
        linger: 0.5, fireColor: pigment.orange838, sparkColor: pigment.orange729, smokeColor: pigment.clay281
      },
      husk: { glow: 0.5, fire: 0.25, column: 0, sparks: 0.5, smoke: 0.5, dust: 2, ejecta: 1.4, debris: 1.8, thin: 0.7, linger: 0.5, smokeColor: pigment.umber362 },
      emp: { fire: 0.15, ejecta: 0, haze: 0, fireColor: pigment.sky806, sparkColor: pigment.mist905, flashColor: pigment.steel955 },
    },
    structureRadius: 160,
    chain: { minRadius: 80, count: 4, gap: 0.22, scatter: 0.6, size: 0.55 }, // huge kills set off delayed secondary blasts
  },

  /**
   * Bullet hits ('hit' events). On enemies: a pin-prick flash, a spurt of ichor in the enemy's colour (lit droplets thrown
   * back toward the shooter and falling, a fine mist), less of it where only a part got through ('part'); off the armour ('bounce')
   * a fan of sparks, and the round itself flies off, still glowing (`off`: speed, up: how steeply, astray: rad to either side; both grow by the distance / `far`, up to `most`, so that one sees it from where one shoots at a giant); a crit ('crit': a weak point) adds a
   * sharp white spark star, which grows with the distance like that, and a torn chunk. On the ground the surface decides (FX.groundHit); on cover, sparks and dust.
   */
  hit: {
    // probe: radius to find the enemy struck
    height: 12, flash: 1.6, flashLife: 0.03, flashColor: pigment.sand961, owner: { player: 1, sentry: 1, ally: 0.8 }, probe: 40,
    ichor: {
      drops: 4, speed: 150, size: [1, 2.6], life: [0.45, 0.85], gravity: 560, back: 0.6, mist: 1, mistSize: [3.5, 8], mistLife: [0.45, 0.8],
      splat: 0.08, splatSize: [5, 10],
    },
    sparks: { count: 2, speed: 300, life: 0.16, width: 0.45, color: pigment.sand936, gain: 2.2 }, // chitin pinging
    part: 0.5, // × the fluid
    bounce: {
      sparks: 9, speed: 520, life: 0.26, width: 0.6, flash: 3, far: 260, most: 4,
      off: { speed: [620, 980], up: [0.05, 0.75], astray: 0.45, life: [0.3, 0.55], width: 1, gravity: 520, trail: 0.055, gain: 3.4, color: pigment.amber901 }
    },
    crit: { sparks: 7, speed: 560, life: 0.13, width: 0.5, flash: 5.5, far: 220, most: 6, gain: 3, drops: 2.4, chunk: [1, 2.2], color: pigment.white },
    wall: { sparks: 3, dust: 1, dustColor: pigment.stone498, chips: 1 },
    // full effects per second [rate, burst] for the player's hits, all others and shots into the ground, and how far away; past that a
    // pin-prick or one puff
    rich: { player: [130, 40], others: [110, 40], ground: [70, 25], range: 1100 },
  },
  /** Enemy fluid by type (drops, mist, kill bursts); bugs bleed dark amber, the spitter acid green. */
  ichor: {
    default: pigment.sand458, mite: pigment.sand476, leaper: pigment.umber443, beetle: pigment.sand430, spitter: pigment.yellow551, bomber: pigment.amber534,
    charger: pigment.umber435, flyer: pigment.khaki448, reaver: pigment.umber392, mortar: pigment.sand417, brood: pigment.sand528, nest: pigment.sand474, greatnest: pigment.brick442, mothernest: pigment.brick442, fortnest: pigment.brick442, gland: pigment.flame486, colossus: pigment.sand364,
    massif: pigment.umber411, thorn: pigment.clay429, heap: pigment.clay423, mine: pigment.clay386, furnace: pigment.umber353, greatfurnace: pigment.umber353,
  },
  kill: {
    chunks: 5, chunksPerRadius: 0.22, glowBits: 4, smoke: 2, ichor: 12, mist: 3, flash: 0.55, splat: 1.1,
    body: pigment.gray336, glow: pigment.orange752, bodyGain: 1.3, glowGain: 1.2, crit: 1.6, // crit: ichor × on a weak-point kill
    thrown: { share: 0.55, max: 520 }, // chunks fly on with this share of the knock it died of, which counts up to `max` units/s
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
    allyDown: { color: 'allyGlow', height: 10, sparks: [16, 240, 0.7, 1.2, 600], flash: [24, 1.5, 0.15], smoke: [3, 20, 2, 25] },
    spawn: { color: 'enemyRim', dust: [1.2, 3] },
    leap: { color: 'enemyRim', dust: [18, 4] },
    charge: { color: 'enemyRim', dust: [26, 5] },
    fuse: { color: 'danger', height: 12, sparks: [10, 140, 0.5, 0.9, 300] },
    // an enemy's own version of a burst: '<event>.<enemy>'
    'charge.thorn': { color: pigment.pink687, height: 66, sparks: [6, 90, 0.5, 0.8, 200] }, // the rest is its bulb lighting up, see `charge`
    'fuse.mine': { color: pigment.pink687, height: 8, sparks: [16, 170, 0.7, 1.1, 260], flash: [14, 2, 0.3], smoke: [2, 14, 1, 40] },
    summon: { color: 'danger', shock: [160, 0.8] },
    bossArrive: { color: 'danger', dust: [160, 16] },
    eject: { color: 'playerShot', height: 40, sparks: [24, 320, 0.8, 1.2, 600], smoke: [6, 40, 3, 40] },
    embark: { color: 'allyGlow', shock: [80, 0.6] },
    allySpawn: { color: 'allyGlow', shock: [10, 0.25] }, // a faint touch-down mark, not a ring
    resupplied: { color: 'resupply', height: 10, shock: [90, 0.7], sparks: [20, 120, 0.9, 0.9, -60] },
    cache: { color: 'friendly', height: 8, shock: [50, 0.6], sparks: [16, 110, 0.9, 0.8, -40], flash: [16, 1.4, 0.15] },
  },

  /**
   * Swarm bases (effects/bases.ts; what stands there: VISUALS.bases). At most `max` patches of creep, more than any map has bases: tile: sim
   * units its noise repeats after, reach: × the base's radius, heat: gain of the cracks. haze: gain and sizes × the radius, column: height of
   * the light over it, floor: as in giants.halo; glow by state, ease and (while it is still falling) hold: 1/s toward it.
   * sizes: what sets them apart from afar: × the light, × the height of the column, × the embers; lanterns: a glow at the top of the masts,
   * size × their height. ground: the light on the ground (× the radius). fall: last: s until the pit itself goes, most: the largest blast at a pylon.
   * screen: the dome over a core that furnaces still shut off (× the nest's radius and height), tear: s it takes to go, flare: how it flashes then.
   */
  base: {
    max: 10,
    sizes: {
      small: { light: 0.6, column: 0.5, embers: 0.5, lanterns: false },
      medium: { light: 1, column: 1, embers: 1, lanterns: false },
      large: { light: 1.6, column: 1.8, embers: 2, lanterns: true },
      brood: { light: 0.8, column: 0.9, embers: 0.6, lanterns: false }, plated: { light: 1.2, column: 1.4, embers: 1.2, lanterns: false }, // seen from the convoy's road
    },
    lantern: { size: 0.13, gain: 0.45 }, ground: { size: 0.8, gain: 0.09 },
    screen: { r: 1.60, h: 1.45, color: pigment.orange727, gain: 1.1, floor: 0.35, tear: 1.3, flare: 2.2, sparks: 60, shock: 420, light: 1.4, reach: 700 },
    creep: { rings: 14, spokes: 56, reach: 1.35, lift: 1.2, tile: 420, alpha: 0.93, soil: pigment.gray147, ember: pigment.flame665, heat: 0.85 },
    glow: { active: 1, quiet: 0.35, done: 0, ease: 1.1, hold: 0.25 },
    haze: {
      size: 1.5, up: 95, gain: 0.17, column: 620, width: 0.5, columnGain: 0.05, floor: 0.3, color: pigment.flame697, ember: pigment.orange777,
      soot: pigment.clay315, embers: 7, rise: [30, 90], smoke: 1.3,
    },
    fall: { last: 3.4, blast: 0.55, most: 118, sparks: 22, dust: 12, pit: 0.75, fountain: 150 },
  },

  /**
   * The energy shields over large bases (effects/shields.ts; their size and strength: BASES). max: more than any map has; cells: how fine the
   * hexagons are, under: how far the dome goes on below its foot (share of its radius); floor: as in giants.halo; hits: light rounds shown [a second, at once].
   * look: gain of the inside of the cells, of the outline, of the seams and (within `foot` units of the ground) of the foot, seam: their width (0..1),
   * behind: × what is seen from inside, dead: share of the cells that have gone out at the end, crack: gain of the seams around those. hit: a
   * ring of `reach` units × its force; force: a hit of `at` hp counts 1. falter: below `from` of its strength it flickers. shard: the triangles
   * of a dome that bursts: s from the top to the foot, s they scatter by, s each one flies, s until the last is gone.
   */
  shield: {
    max: 2, cells: 11, under: 0.12, color: pigment.flame704, hot: pigment.amber870, floor: 0.4, hits: [12, 5],
    look: { body: 0.035, rim: 0.7, seam: 0.05, seamGain: 0.42, foot: 34, footGain: 0.22, behind: 0.45, dead: 0.85, crack: 1.1 },
    hit: { life: 0.6, reach: 95, gain: 1.1 }, force: { at: 150, range: [0.45, 3.2] },
    falter: { from: 0.45, rate: 11, depth: 0.7 }, blow: { from: 0.1, flash: 420, wave: 1.7, sparks: 180, speed: 520, light: 2.6 }, // blow: a loss of so large a share of its strength at once shows on all of it
    shard: { spread: 0.45, scatter: 0.3, life: 1.5, last: 2.3, spin: 9, speed: 210, gravity: 260, gain: 0.5 },
    spark: { count: 3, speed: [60, 220], side: 90, life: [0.25, 0.6], width: 1.3, gain: 2, flash: 16 },
    burst: { sparks: 220, speed: [80, 360], life: [0.8, 2.2], width: 2, gravity: 220, flash: 1.1, wave: 2, shell: 1.5, light: 1.8, reach: 3 },
  },

  /**
   * The nests of the canyon (effects/nests.ts), the glands' part of it nearer than `range`. feed: the duct from a gland to the shield (arch: how high it bows; it meets the shield at BASES.shield.fed), beads that run along it, the glow of its sac.
   */
  nests: {
    range: 3000, color: pigment.orange752, hot: pigment.amber883,
    feed: { arch: 70, bends: 8, width: 3.2, gain: 0.4, bead: 15, beadGain: 1.1, beads: 3, pace: 0.45, sac: 95, sacGain: 0.2, spores: 3, floor: 0.25 },
    crack: { sparks: 46, speed: 260, dust: 12, color: pigment.mauve351 }, burst: 120,
    // a nest or the core of a base that is attacked: it lights up while it swells (sizes × its radius, sparks a second), and what pours out of it throws up dust
    stir: { color: pigment.flame691, size: 2.6, gain: 0.55, ground: 3.4, groundGain: 0.75, floor: 0.4, beat: 26, sparks: 70, shock: 3.2 },
    pour: { sparks: 60, speed: 340, dust: 26, spread: [0.8, 2.2], push: [40, 130], size: 34, grow: [90, 170], life: [1.6, 3], color: pigment.clay364, flash: 1.6, shock: 3.6 },
  },

  /**
   * Furnaces (effects/furnaces.ts) nearer than `range`. chimney and belly: size and gain of their glow (floor: as in giants.halo); smoke and
   * embers per second; feed: the line of light from the chimney to the screen it burns for and the sparks of
   * light that run along it, `beads` a second; stream: the broad one from a great furnace into the shield of the last base, its core and its glow, `crown`: where it goes in, tears: s in which it is gone from the furnace on once that is out, with `sparks` along it; asleep: × all of it while its wall is not the player's turn yet. down: what one leaves as it bursts.
   */
  furnace: {
    range: 2600, asleep: 0.5, floor: 0.3, color: pigment.orange728, hot: pigment.amber821,
    chimney: { size: 44, gain: 0.55 }, belly: { at: 0.44, size: 96, gain: 0.13 }, ground: { size: 120, gain: 0.16 },
    smoke: { rate: 1.3, up: [40, 70], size: [15, 62], life: [4, 6.5], rise: 28, color: pigment.clay315, heat: 0.5, opacity: 0.6 },
    embers: { rate: 5, up: [50, 120], life: [1.6, 3], width: 1.5, gain: 2 },
    feed: { width: 2.2, gain: 0.5, bead: 9, beadGain: 1.3, beads: 0.8 },
    stream: {
      floor: 0.5, core: { width: 9, gain: 1.1 }, glow: { width: 34, gain: 0.32 }, run: { beads: 5, bead: 34, beadGain: 1, pace: 0.5 },
      crown: { size: 130, gain: 0.7 }, tears: 0.9, sparks: 90,
    },
    down: { blast: 105, lift: 55, fountain: 70, speed: 460, life: 2.4, flash: 150, shock: 330, light: 1.6, reach: 760, lightLife: 0.9, scorch: 80,
      embers: { count: 34, spread: 50, up: [60, 210], life: [2.5, 5], width: 1.6 } },
  },

  /**
   * The gigantic ones (effects/giants.ts; places on them in VISUALS.giants). Rates per second, sizes and speeds in sim units.
   * halo: the glow of the furnaces in the haze (floor: at least this share of it comes through the fog), states: × while it does something, bared: the maw grows by this share with every slab it has lost,
   * lightFrom: lights the ground only where the quality has more pooled lights than this; omen: the horizon it comes from (from: how far
   * beyond the border it starts, every: s between steps, clouds of lit dust over 2 × bank); fall: until it is down (gap: s between
   * blasts, first and last), then burn s.
   */
  giants: {
    stack: {
      rate: 1.1, up: [50, 90], drift: 10, wind: 1, grow: [5, 8], life: [7, 11], rise: 26, drag: 0.35, color: pigment.clay333, heat: 0.35,
      opacity: 0.8, sparks: 1.6, sparkColor: pigment.orange752,
    },
    slag: { rate: 10, color: pigment.orange727, gain: 2.4, width: [5, 10], gravity: 420, trail: 0.09, splash: 0.35, drops: 5, throw: 110, pool: [10, 24] },
    halo: { size: 760, color: pigment.flame707, gain: 0.12, maw: 220, shut: 0.45, bared: 0.3, mawColor: pigment.orange818, mawGain: 0.16, breath: 0.12, rate: 1.3, floor: 0.16,
      ground: 620, groundGain: 0.16, light: 0.5, lightUp: 340, reach: 1300, lightFrom: 2, states: { beam: 1.65, sweep: 1.65, slam: 1.25, quake: 1.25, summon: 1.6, stagger: 0.5 } },
    step: { ring: 2.4, puffs: 16, shock: 3.2, clods: 6, release: 420 },
    dust: { speed: [0.5, 1.1], up: [0.03, 0.16], size: [0.28, 0.6], life: [5, 9], rise: 9, drag: 0.9, opacity: 0.85 },
    // a round leaves its mortars: at most `most` flashes at once, never smaller than `least` of the way to the camera
    launch: { most: 4, flash: 70, least: 0.035, sparks: 8, smoke: 3 },
    /**
     * A slab of its hull breaks away: blasts all over it (r at random), then `pour` s of rubble (fall.shed). wound: what is laid bare there (VISUALS.giants `wounds`) smokes and smoulders for the rest of the night.
     */
    hurt: {
      blasts: 6, blast: [180, 380], sparks: 120, pour: 3, dust: 900, puffs: 44, smoke: 0.7,
      wound: { size: 120, gain: 0.12, color: pigment.flame533, rate: 2.2, up: [40, 90], size0: 60, size1: [150, 260], life: [5, 8] },
    },
    // what shows how large it is, places in model units: haze about its waist (off: from its middle); ash and snow that slide off its back at every step, nearer than `within`
    // (out: how far from its middle, at the least and the greatest height); the ship's searchlight that wanders up it (pace: rad/s; width: at the lamp and on it)
    mist: { rate: 1.1, off: [1.6, 3.4], up: [2.7, 4.4], size: [300, 520], drift: 14, life: [8, 12], color: pigment.denim580, opacity: 0.2 },
    rise: { shed: 1.6, slides: 5, walls: 2.6, breaks: 0.4, whole: 4, dust: [420, 900], puffs: 14, // while it gets up: × the rubble of its fall, sheets of earth and walls of dust a second, how far those reach; breaks: share of the time in which the ground over one that lay out of sight bursts (`heave`), whole: × the walls of dust around it, for it comes up out of flat ground in plain sight
      heave: {
        dust: 16, clods: 60, wide: 240, size: [180, 280, 400], up: 420
      } }, // before that, over its bed, at the end of it: walls of dust and clods a second, how far from the middle, how large, how fast the clods fly up
    slide: { within: 5200, places: 3, puffs: 7, up: [5.6, 8.4], out: [2.3, 0.9], wide: 0.35, size: [50, 130], speed: 90, fall: 130, life: [2.2, 3.8], color: pigment.slate801, opacity: 0.55 },
    search: { from: 5200, pace: 0.23, up: [1.2, 9.5], parts: 5, width: [10, 80], color: pigment.denim908, gain: 0.05, pool: 190, poolGain: 0.16, light: 1.5, reach: 620 },
    slagWithin: 2600, // from the camera: farther off its slag is too small to be seen
    // On the horizon the sky glows behind it, smoke stands over it and lit dust leaps up at every step. away: camera distances over which
    // all this comes in; behind: how far beyond it the glow stands; show: s until it is all there; jump: s a leap takes to settle
    omen: {
      away: [1700, 4200], behind: 500, show: 7, jump: 2.4, up: 480, size: 1500, color: pigment.flame686, core: pigment.orange788, gain: 0.16, coreGain: 0.22, bank: 1300, clouds: 9, cloud: 470,
      cloudGain: 0.13, wide: 260, smoke: 2.4, soot: pigment.clay324, dust: 420, puffs: 14,
    },
    fall: {
      breach: [1.6, 4.65, 0.6], flash: 760, sparks: 110, gap: [0.75, 0.2], rush: 5, blast: [160, 330], burn: 34, smoke: 2,
      pyres: [[1.2, 0.8, 120], [-0.9, -1.1, 150], [-1.6, 1, 100]],
      wall: 1350, puffs: 100, crash: 6, crashBlast: 380, scorch: 0.9, fountain: 300, debris: 80, rubble: pigment.stone392, light: 1.8,
      // what pours off it on the way down
      shed: { rate: 18, size: [170, 380], drift: 40, drop: 110, life: [3, 5.5], color: pigment.clay428, opacity: 0.75, rubble: 0.5 } },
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
   * A gate giving way (effects/gates.ts): blast radius at each pylon, shreds of light, their flash; blast of a turret given up.
   * hostile: shreds of the swarm's; line: what runs along a wall of theirs as it falls: a flash, a wave over the ground (r) and embers off the
   * whole wall, `speed` units a second out from the gate that opened; touch: sparks where the player leans on one, over his height.
   */
  /**
   * The pit of the breakthrough (render/effects/pit.ts). Where the roof comes down: `pieces` that land under a panel, their size, dust each throws out (ring, puffs) and
   * how it moves, s until the last lies; crack: before that, crumbs from so many places a second, the share of them within r of the player; hit: a strike on the roof; wave: the dust that a cry from below drives over the ground: how fast and far, puffs per s, how wide its front; breath: warm dust out of
   * the open mine, from `after` s after the base on, how wide and high it comes, × more while it cries.
   */
  pit: {
    dust: pigment.umber470, lit: pigment.umber616, ember: pigment.orange753, pieces: 80, size: [110, 330], trail: 9, ring: 9, puffs: 4, crack: { n: [7, 24], near: 0.6, r: 420 }, rise: [16, 46], life: [3, 6], opacity: 0.8, settle: 5,
    land: { speed: 1.1, size: [0.3, 0.8], life: [1.6, 3], drag: 1.4 },
    wave: { speed: 620, reach: 4200, rate: 130, wide: 90, push: 190, up: [30, 90], life: [1.8, 3.4], opacity: 0.6 },
    // a strike that bursts on the roof. top: earth thrown up out of its back: clods, how hard and wide, chunks of crust, fire, dust; under: what it shakes loose from the ceiling below: it falls from up to `wide` × the radius
    // around, crumbs and veils of dust, so many a second at most
    hit: {
      top: { clods: 9, up: [260, 620], out: 150, size: [5, 13], life: [1.4, 2.4], gravity: 620, fire: [2, 0.55], smoke: 3, dark: pigment.clay307 },
      under: { crumbs: 20, veils: 5, wide: 1.3, size: [6, 19], fall: 430, dust: pigment.umber766, life: [2.6, 4.2], opacity: 0.9, most: 34 },
    },
    breath: { after: 6.5, rate: 5, wide: 480, high: 420, push: 70, life: [7, 11], opacity: 0.4, cry: 3 },
  },
  gate: {
    // where a giant has struck a door the steel glows for `life` s, at most `most` places at once, `out` before the line and `high` up the leaf (share); what flies off it
    struck: { life: 6, size: 95, gain: 0.8, color: pigment.flame706, hot: pigment.amber885, flash: 190, sparks: 70, speed: 330, wave: 420, dust: 260, puffs: 14, chunks: 14, out: 18, high: 0.4, most: 6 },
    blast: 95, door: { blast: 210, slam: { out: 120, wave: 620, life: 0.9, dust: 330, ring: 22, puffs: 26 } }, // slam: so far in front of the door the great leaf hits the ground
    shreds: { count: 90, color: pigment.sky823, gain: 1.6, speed: 90, life: [0.7, 1.6], width: 1.6, gravity: 260 },
    light: 1.6, reach: 520, lightLife: 0.5,
    hostile: pigment.orange751,
    dome: {
      color: pigment.flame704, warnColor: pigment.red644, gain: 1.35, locked: 0.7, touch: 150
    }, // the shield over one of the swarm's (its look: energyDome); gain: × its light; locked: the same while its wall's turn has not come; touch: how hard a body that leans on it counts
    line: {
      flash: 420, wave: 760, waveLife: 1.1, sparks: 60, speed: 1900, reach: 680, embers: 90, up: [40, 190], height: [30, 230],
      life: [2.2, 4.6], width: 2, dust: 260, puffs: 14, light: 2, lightReach: 1600, color: pigment.orange728,
    },
    touch: { sparks: 9, back: 16, side: 34, height: [10, 62], speed: 130, life: [0.2, 0.5], width: 0.9, flash: 26, color: pigment.orange777 } },

  /**
   * Guns that people have mounted (render/effects/mounts.ts). end: the blast as one is destroyed, by kind, and of every other turret: {size, lift, chunks}. plate: as one of its plates comes off. smoke: of one without plates, of one with less than half of its own hull (`dying`,
   * which burns too), and of a wreck for `burns` s: puffs a second, size, life (s), rise, colour, opacity, by the scale of the gun; great: how large that is on a great one; range: from how far that is seen, and of a small one.
   * shot: what a great one does to the air about it. breech: the smoke and the case as it opens. struck: a giant that one of its shells has met; weak: × on its weak point.
   */
  mounts: {
    end: { siege: { size: 190, lift: 60, chunks: 26, size2: 9 }, turret: { size: 70, lift: 24, chunks: 9, size2: 4 }, other: { size: 38, lift: 14, chunks: 0, size2: 3 } },
    plate: { sparks: 16, speed: 210, puffs: 4, flash: 26, color: pigment.amber849, dust: pigment.stone557 },
    smoke: {
      hurt: { rate: 3, size: [5, 20], life: [2, 3.4], rise: 42, color: pigment.stone516, opacity: 0.5 }, dying: { rate: 7, size: [7, 32], life: [2.8, 4.8], rise: 58, color: pigment.clay255, opacity: 0.85 },
      wreck: { rate: 3.4, size: [6, 30], life: [3, 5.5], rise: 46, color: pigment.clay276, opacity: 0.7 }, great: 2.3, range: [3200, 1300], burns: 45, sparks: 1.6, fire: {
        rate: 9, size: [5, 13], life: [0.35, 0.7], rise: 60, glow: 46, gain: 0.55, color: pigment.orange750
      },
    },
    shot: { puffs: 12, size: [30, 120], speed: [90, 380], life: [1.6, 3.2], color: pigment.stone620, dust: 230, ring: 14, light: 5, reach: 1300,
      // fire out of the muzzle: a tongue ahead and one out of each side of the brake, count, speed, size from, to, life; flash: size, gain, life
      fire: { color: pigment.amber817, ahead: 9, aside: 3, speed: [260, 900], size: [16, 62], life: [0.16, 0.4], gain: 1.7, drag: 4.5 }, flash: [190, 1.9, 0.13] },
    // the same for a small one on the wall, seen from no farther than `range`
    small: { fire: { color: pigment.amber817, ahead: 4, aside: 1, speed: [120, 420], size: [5, 20], life: [0.08, 0.17], gain: 1.8, drag: 5 }, flash: [46, 1.7, 0.07], range: 1500 },
    breech: { at: [-3.1, 0.2], puffs: 7, size: [8, 34], life: [0.9, 1.9], color: pigment.stone767, opacity: 0.55, case: 9, brass: pigment.amber658, range: 1500 },
    struck: { flash: 150, sparks: 46, speed: 620, chunks: 9, size: [4, 11], shock: 260, color: pigment.amber904, steel: pigment.clay450, weak: 1.6 },
  },
  /** The shells of the great guns on a fortress' walls (effects/siegeshells.ts): colour among those of the player's shells (STRIKE_COLORS), trail: s of its way that glow behind it, shell: look as of the salvos in strike.fromShip, most: its head is never larger than so many radians, for some fly low over the player. */
  siege: { color: pigment.amber780, trail: 0.23, shell: { width: 11, head: 44, gain: 1.8, thread: 0.07, body: 80 }, most: 0.06 },
  /**
   * World muzzle flashes (allies, rocket sentries): brief and different every shot (size, tongue, side prongs), a wisp of smoke
   * after. ally: size × per type; rich: flashes per second [rate, burst] with prongs, sparks and smoke within `range`, the rest
   * are a tongue and a glow.
   */
  muzzleFx: {
    life: [0.025, 0.05], size: [5.5, 9.5], length: [1.2, 2.8], prongs: 0.45, sparks: 1, rocket: 1.8, siege: 9,
    ally: { trooper: 0.9, launcher: 1.7, walker: 1.3, tank: 3.4 }, town: 1, wing: 0.75,
    gain: 2.4, smoke: 0.3, smokeColor: pigment.stone626, smokeSize: [2, 7], smokeLife: [0.6, 1.1], rich: [70, 20], range: 800,
    backblast: { count: 3, speed: 90, size: [4, 16], life: [0.8, 1.5] }, // smoke out of the back of a rocket launcher
  },
  /**
   * The gun turret firing: a flame at the barrels redrawn every frame (length and star arms × size, brightness [lo, hi]), light, thin
   * smoke while hot, which hangs on for `cool` s after it stops, and spent casings.
   */
  gatling: {
    size: 7.5, length: [1.6, 4.4], arm: [0.7, 1.6], arms: 3, width: 0.26, gain: [1.3, 2.6], glow: 1.1, light: 0.5, lightReach: 240,
    heat: 0.7, cool: 2.6, smoke: { hot: 5, after: 16, size: [2.2, 13], life: [1.1, 2.2], rise: 26, opacity: 0.4, color: pigment.stone727 },
  },
  /**
   * The shell of a tank: a thick teal line, no longer than `len` behind it, fading to `tail` at its end, that hangs in the air for `life` s after it (half width, white core × that, at most `max`
   * lines; the player's piercing gun leaves a thin deep blue one), its head × width; flash [size, gain, life] and smoke [count, size, life] at the muzzle; hit: flash and ring [size, life] where it goes into a giant.
   */
  cannon: { color: pigment.mint816, width: 5, core: 0.22, head: 3.4, len: 450, life: 0.4, tail: 0.15, gain: 1.2, max: 10, flash: [58, 1.7, 0.12], smoke: [9, 34, 1.9],
    hit: { flash: [120, 1.8, 0.14], ring: [170, 0.45] } },
  /**
   * The mech's main guns (effects/maingun.ts), by WEAPONS id and in that gun's colour; the gatling's rounds are the plain tracers.
   * round: how one looks in flight (half widths, core sizes, gain; len: s of its flight that glow behind it);
   * muzzle: beyond the view model's own flash, fan [count, speed, spread, life, width] of sparks,
   * flash [size, gain, life], flame [count, speed, size0, size1, life] of fire blown ahead, smoke [count, size, life];
   * vent?: smoke [count, size, life] that rolls out of both barrels as it starts to load; brass: size of the casing ×, 0: none.
   */
  guns: {
    gatling: { brass: 1 },
    scatter: {
      brass: 1.5, round: { width: 1.15, len: 0.028, gain: 2.4, tail: 0.25 },
      muzzle: { fan: [24, [480, 1150], 0.4, [0.06, 0.14], 0.9], flash: [15, 1.6, 0.07], flame: [6, [220, 640], 6, 22, [0.1, 0.2]], smoke: [3, 20, 1.1] },
      vent: [7, 15, 1.2],
    },
    piercing: {
      // a deep blue, for paler ones blow out to white; life: s its line hangs in the air after it, long enough to see the lane it has cut, of at most `max` lines
      brass: 2, round: { color: pigment.blue611, width: 3.4, core: 0.26, gain: 1.5, life: 0.8, tail: 0.3, max: 6 },
      muzzle: { fan: [34, [700, 1900], 0.16, [0.08, 0.2], 1.1], flash: [22, 1.5, 0.09], smoke: [4, 24, 1.4] },
      vent: [8, 13, 1.2],
      puncture: { flash: [9, 1.3, 0.08], sparks: 7, speed: [480, 1100], spread: 0.22, life: [0.12, 0.3], width: 1 }, // sparks out of the far side
    },
    autocannon: {
      // a solid shell: a long hard line with a white core and no smoke, in a green that no rocket, fire or enemy has
      brass: 2.4, round: { width: 3.4, core: 0.45, gain: 3, len: 0.075, tail: 0 },
      burst: { ring: 1.1, life: 0.3, gain: 2.1, rays: 12, ray: [0.5, 1.25] }, // a hard ring and rays of splinters, sizes × the radius it bursts
      // fire that is gone, and smoke that leaves the crosshair free, before the next shell
      muzzle: { fan: [26, [420, 1250], 0.3, [0.07, 0.16], 1.2], flash: [22, 1.6, 0.07], flame: [9, [260, 960], 8, 26, [0.1, 0.2]], smoke: [2, 22, 0.9] },
      vent: [9, 15, 1.4],
    },
  },
  /** What shows on single machines (effects/afflictions.ts) within `range` of the camera; em scales the numbers a second. */
  afflictions: {
    range: 1300,
    // shells that an EMP has softened: flecks of light in its colour that lift off them
    bare: { each: 3, most: 260, speed: [25, 70], life: [0.4, 0.8], width: 0.9, gain: 1.8 },
    // on what listens to a sound (TRANCE): motes of its light that rise off it slowly
    rapt: { each: 0.9, most: 240, rise: [12, 34], drift: 7, life: [1.4, 2.6], width: 1.5, gain: 1.7 },
    // a gun that gathers light before it fires, by enemy: size and gain of the glow [first, last], motes drawn in a second and from how far
    charge: { thorn: { color: pigment.pink687, size: [5, 17], gain: [0.6, 2.6], motes: 46, from: 34, life: 0.24, width: 0.9 } },
  },
  /** Second jump of a mech in the air, and a pilot's leaps: flames and smoke straight down from under the feet, and dust where that is near enough (`reach`) to the ground. power: × how much of it and how large. */
  boost: {
    power: { mech: 1.8, pilot: 0.7 },
    side: 9, flames: 4, size: [3, 12], speed: [170, 300], life: [0.16, 0.3], sparks: 7, sparkLife: [0.2, 0.4], smoke: [3, 18, 0.9],
    color: pigment.mist862, gain: 1.3, light: 0.7, lightReach: 240, dust: [46, 9], reach: 170,
  },
  /** Brass thrown out by guns: units/s [out, up, back], casings per second at most, and how near the camera they are worth it. */
  casing: { color: pigment.amber673, size: 1.7, speed: [70, 95, 25], life: 1.1, bounce: 0.35, rate: [36, 10], range: 380, mech: { at: [15, -11, -17], size: 0.6 } },
  /**
   * Terrain-hugging lines (effects/outline.ts): dash length share, segments [min, max], stride: length of one along a straight edge,
   * brightness of the unlit rest, light posts; a lane ends in a point as deep as this share of its half width and has an arrowhead
   * `every` so many units, `half` wide to either side and `depth` deep (shares of the same).
   */
  outline: {
    segment: 30, min: 24, max: 96, dash: 0.62, stride: 62, lift: 2.4, width: 1.5, rest: 0.18, postEvery: 4, post: 0.7, postGain: 0.5, point: 0.8,
    arrows: { every: 260, half: 0.45, depth: 1.1, gain: 1.4 },
  },
  dust: { color: pigment.clay439, life: [1.2, 2.2], size: [0.3, 0.9], speed: 2.7, drag: 3.2 }, // small dust rings (steps, spawns, pods)

  /**
   * Debris chunks. size × radius; trailSmoke also colours rocket and pod trails. friction: ground contact keeps this share
   * of speed and spin; settle: below this speed a landed chunk lies still; sink: seconds it sinks into the ground at the
   * end; shapes: [x, y, z] scale of the base chunk (order = shape index used by the effect modules).
   */
  debris: {
    gravity: 700, bounce: 0.35, life: 2.6, spin: 9, speed: 200, size: [0.08, 0.2], maxSize: 4.5, rock: pigment.stone390, allyHull: pigment.slate449, allyChunks: 4,
    roughness: 0.88, metalness: 0.06, clod: 0.55, // clod: blast debris colour × the ground's dust colour
    trailEvery: 0.035, trailSmoke: pigment.gray347, friction: 0.55, settle: 40, sink: 1.2, near: 26, // near: a flying chunk closer than this many × its size shrinks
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
    color: { player: pigment.orange790, ally: pigment.blue797, sentry: pigment.mist865 },
    intensity: { player: 2.4, ally: 1.8, sentry: 2.2 },
    overcharge: { color: pigment.mist933, width: 1.7, gain: 1.35, every: 1.3 }, // the player's rounds after a stop at a supply station
    shimmer: { width: 0.42, len: 0.55, color: pigment.sand790, gain: 0.14 },
    rocketSmokeEvery: 13, // sim units between rocket smoke puffs
    rocketColor: pigment.sand902,
  },
  /** Enemy bolts: a white-hot core in a tight coloured glow with a short tail (readable, not a sun); flash: muzzle flare at the shooter. */
  bolt: { size: 3, len: 0.07, minLen: 26, intensity: 2.6, head: 1.7, core: 0.55, coreColor: pigment.stone963, coreGain: 2.2, trailEvery: 0.02, height: 14, flash: 9,
    colors: { thorn: pigment.pink687 } }, // by the enemy that fired it, others: VISUALS.team.enemyShot

  telegraph: {
    lift: 1.2, rimPulse: 7, alpha: 0.9, edge: 4, hatch: 14, stripe: 60, piece: 240, look: 24, cliff: 2, // hatch, stripe: sim units between warning stripes; piece: a long strip follows the ground in pieces of this length; cliff: ground that climbs steeper than this, looked for every `look` units, is a wall: no mark climbs it
    // least: minimum size as a fraction of camera distance. trail: seconds between puffs.
    glob: { size: 7, least: 0, gain: 3, trail: 0.02, color: pigment.flame708 },
    globs: {
      spore: { size: 9, least: 0.0035, trail: 0.06, color: pigment.flame754 },
      trail: { size: 15, least: 0.0045, trail: 0.045, color: pigment.flame667 },
      resin: { size: 24, least: 0.006, trail: 0.03, color: pigment.orange748, gain: 2.2 },
      husk: { size: 20, least: 0.005, trail: 0.035, color: pigment.flame537, gain: 1.8 },
    },
    pool: { alpha: 0.6, fadeOut: 1.2 }, // ground that goes on burning (a circle with `active`): its red ring (as long as it hurts), s the flames take to die
    // beamCore, beamGlow: the white line and the red around it, just bright enough to burn white, since bloom spreads the rest over the picture; beamSpan: a beam wider than this glows less by the same share, or it would hide its source
    beamWidth: 1, beamCore: 1.2, beamGlow: 1, beamSpan: 64, beamColor: pigment.flame673, beamLight: 0.52, burning: 1.05, windup: { width: 1.2, gain: 2.5 },
    maw: { size: 0.34, gain: 1.1, core: 0.3 }, // the light in the mouth of what fires it: size × its radius
    beamHeight: { beam: 115, default: 32 }, // sim units above ground per hazard source
  },

  /**
   * The wave that a giant's stamp sends over the ground (effects/combat/groundwave.ts). profile: what it is like from front to back, [how far behind its foot (× its width), height (× `height`), row]; ragged: from so much of that to so much more, by the
   * column, another after every `boils` units of its way; grows: radius at which it is as high as that; cliff: it ends where the ground breaks off by more than this, or by that share of the way to the next column; columns: round it; tile: units after which its pattern repeats; color, foot, crest: its bright edges; lit: how much of the sky's light the thrown earth takes; wide: × the width in which it strikes; fade: share of
   * its way in which it dies; quick, thick: s in which one that strikes its circle at once is out at the rim, and its width; clods: a second from each column, nearer than `within`; cracks: patches that stay, in rings, [how many, how far out, how large (× the circle's radius)]; dust: radius of its cloud × that, puffs.
   */
  groundWave: {
    most: 3, columns: 192, order: 2, tile: 480, height: 46, ragged: [0.75, 0.5], boils: 34, grows: 200, cliff: [40, 1], lift: 1, wide: 1.9, fade: 0.2, opacity: 0.92, lit: 0.42, color: pigment.flame690, foot: 2.2, crest: 0.5,
    profile: [[-0.1, 0, 0], [0.04, 0.06, 0.12], [0.18, 0.55, 0.3], [0.36, 1, 0.48], [0.62, 0.62, 0.7], [1, 0, 1]],
    quick: 0.5, thick: 90, within: 1500, clods: 3.4, clod: { speed: [110, 240], size: [2.5, 7] },
    cloud: { speed: 60, up: [20, 60], size: [0.35, 0.95], life: [0.9, 1.8], rise: 10, opacity: 0.6 },
    cracks: [[1, 0, 0.34], [7, 0.36, 0.3], [11, 0.68, 0.24]], dust: [0.5, 12],
  },

  /**
   * Strike beacons (effects/beacons.ts), in the colour of the strike. least, most: share of the distance to the camera (≈ radians)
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
    /**
     * The one that sets the whole fleet off (kind 'armada'): over the numbers above, and once its timer has run out it goes on burning until `burns` s after it, the last `fades` of them weaker and
     * weaker. light: over the ground around it, down to `rest` of it as it burns on; blind: a glare where it lies for so many s as it lands, no larger than `most`; land: how much it lights the whole land and the clouds (as a far flash does) from `up` over it, dying away within `life` s.
     */
    great: {
      kind: 'armada', head: { size: 22, least: 0.03, gain: 4.2 }, trail: { width: 8, least: 0.009, gain: 3.6 },
      pillar: { height: 30000, width: 26, least: 0.011, most: 0.05, gain: 2.2, core: 0.4, coreGain: 3, foot: 7, footGain: 4, flare: [3, 0.8] },
      burns: 34, fades: 10, light: { level: 3.4, rest: 0.3, reach: 2600, up: 90 }, blind: { size: 420, least: 0.1, most: 0.5, gain: 4, life: 0.55 }, land: { light: 0.9, sky: 0.5, life: 2.2, up: 1500 },
    },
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
    area: {
      barred: swatch.flame691, bar: 60, // over a roof that stops it: colour, half length of the cross
      ours: {
        color: swatch.sky774, gain: 2.4, pulse: 2.2, room: 9, post: 50, width: 2.4, tall: 40, over: 20, lamp: 7,
        near: 170
      }, // around whoever of the player's side would be hit: brightness, beats a second, how far off them, height of the posts, half width; a light of radius `lamp` so far over their heads (tall: a turret); no posts nearer than `near`
      aim: 0.6, ahead: 0.45, alpha: 1, turn: 0.1, slide: 150, gain: [1.1, 0.35], pulse: 1.6, posts: 34,
    },
    fieldEdge: 1.1, // brightness of the edge of a field that lasts
    shellStreak: { life: 0.25, height: 520, width: 9, intensity: 1.5, sources: ['barrage'] }, // what hangs in the air after an impact
    // What comes down from the ship (effects/fromship.ts). Per kind: half width and head size (units), brightness of the tail and of the thread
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
      guide: { lead: 1.1, width: 1.6, gain: 0.9 }, // the thin beam that finds the spot before the sunlance: s before it, look
    },
    // How high they fly is FLIGHT's (config/fleet/ship.ts). pool: planes in the air at once, on their way in and off too; catchUp: 1/s at which they make up for frames
    // that took too long
    jet: { catchUp: 4, fade: 0.2, engine: pigment.blue806, contrail: pigment.slate842, nav: [pigment.red660, pigment.green881], navBlink: 1.4,
      pool: 24, roughness: 0.55, metalness: 0.35, self: 0.2, glowGain: 3, // self: share of its paint that shows without any light on it
      // the planes (render/models/strikeplanes.ts), 32 and 41 m long: scale: size; light: that of the lights, flames and contrail below; apart: units between two that fly abreast,
      // farther than their rows of bombs, so that there is air between their wings; where on the model the mouths of the engines (`tail` behind, `out` to either side) and the wingtips are
      craft: {
        fighter: { scale: 1, light: 3.8, tail: 128, out: [-34, 34], wing: { back: 82, half: 126, lift: -4 } },
        bomber: { scale: 1, light: 5.6, apart: 540, tail: 134, out: [-98, 98], wing: { back: 82, half: 232, lift: 22 } },
      },
      flame: { len: 30, width: 2, gain: 1.4, glow: 4.5, glowGain: 1.3 },
      navLight: { size: 1.6, least: 0.0022, gain: 2, on: 0.15, dim: 0.15 }, // least: half width in radians; on: lit share of a blink; dim: brightness in between
      smoke: {
        width: [2.6, 15], opacity: 0.95, gain: 2, life: 3.2, before: 0.6, after: 1.8, fade: 0.8
      }, // the contrail (FX.trail), from s before a plane's run until s after it, thinner over `fade` s at both ends
      far: { seconds: 0.45, segments: 6, width: 5, gain: 1.4, least: 0.006, back: 1 } }, // the way behind it away from its lane, in the strike's colour; back: s it takes to glow again
    // glow, core: sizes of its light and the white in it; trail: s of its fall (FLIGHT.bomb) that glow behind it; least: thinnest half width in radians; lights: s after it is let go until all of it shines
    bomb: { lights: 0.35, width: 16, glow: 52, core: 18, gain: 1.6, trail: 0.12, least: 0.004 },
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
    pod: { smokeEvery: 0.015, near: 1600, light: 1.2, landing: { dust: [50, 12], sparks: 24, sparkSpeed: 300 } },
    rail: {
      life: 0.6, width: 88, core: 30, ring: 260, light: 1.8, lightReach: 1300, intensity: 3.4, charge: 0.6, aim: 7, flash: 190, sparks: 90,
      sparkSpeed: 1150, dust: [110, 22],
      slug: { flight: 0.14, length: 0.55, width: 34, head: 60, gain: 3.6, muzzle: 3.2 }, // s from the ship to the ground, share of the way that glows behind it
      wake: 1.5, // s the scorched air behind it glows
      rings: { at: [-170, 200, 460, 820, 1300], size: 210, life: 0.38 }, // pressure rings around its way, so far above where it strikes
      through: 0.45, // it strikes a machine at this share of its height, and goes on through it into the ground
    },
    // through: on a giant it ends in the middle of the body, at this share of its height, from `settles` of its radius away on; skin: how far out its hull is there, share of its radius
    lance: { through: 0.5, skin: 0.7, settles: 0.5, radius: 0.3, sparksPerSec: 70, light: 0.9, intensity: 0.9, core: 1.1, boil: 30 },
    fire: {
      // of the whole sea of fire; flare: how much more a fire burns as it catches, for so many s
      flamesPerSec: 520, flare: { more: 3, time: 0.9 }, color: pigment.flame810, stretch: 1, glowColor: pigment.flame693, glowAlpha: 1.1, light: 0.8, lightReach: 2.4, lightHeight: 60, size: [26, 54],
      rise: [30, 80], life: [0.7, 1.3],
      sparkShare: 0.2, smokePerSec: 0.45, smokeSize: [80, 110], smokeLife: [3.5, 5], smokeRise: 45 },
    emp: { life: 0.7, sparks: 50, flash: 0.3, light: 1.2, alpha: 0.4, rest: 0.45, arcs: 9, arcSegs: 6, arcWidth: 1.4, arcJitter: 0.16 },
    strafe: { life: 0.12, sparks: 10, sparkSpeed: 380, muzzle: 10, dust: 18, fallback: 200, guns: [30, -15, 60] }, // one round of a gun run; guns: where on the fighter they sit: ahead, up, to either side
    fieldFade: 0.4, // seconds to fade a field in and out
    domeMax: 36, streakMax: 3200, markMax: 320, laterMax: 512,
  },

  /**
   * The energy dome of both sides (effects/energydome.ts): from `whole` of its strength down it falls into holes, up to `torn` of it, its light sinks to `weak`, below `warnFrom` it turns to the colour of
   * a warning and below falter.from it flickers; flare: how much each hit adds to its light, fading so fast a second; force: the damage of an ordinary hit; floor: as in giants.halo.
   */
  energyDome: {
    alpha: 0.4, weak: 0.5, whole: 0.85, torn: 0.62, warnFrom: 0.45, falter: { from: 0.5, rate: 11, depth: 0.75 }, flare: { each: 0.05, most: 0.35, fade: 1.2 }, force: 60, sparks: 6, flash: 18, floor: 0.3,
    burst: { wave: 1.6, places: 18, sparks: 9, light: 1.6 },
  },

  /** Supply station: its ring runs down with its life and blinks in the last `warn` s while a second ring closes in; glow and motes rise inside. */
  station: {
    ring: 1.5, posts: 16, turn: 0.05, warn: 4, blink: 2.5, dim: 0.35, height: 53, column: 0.35, ground: 0.5, light: 0.45, reach: 420,
    motes: 16, spark: { up: [26, 60], life: [1, 1.9], width: 0.7, gain: 1.6 },
    // the one over it (its look: energyDome): rise: s it takes to go up and out
    dome: { rise: 0.7, warnColor: pigment.amber830 },
    // whoever it serves: wide: × their radius, turret: how high one is, range: how far off it is still drawn
    charged: { wide: 1.9, ground: 0.3, ring: 0.45, edge: 0.16, body: 0.16, turret: 30, range: 2200 },
  },

  /**
   * The stains that stay on the ground (effects/decals.ts): `alpha` when new, `fade.to` of it after `fade.over` s. bend: one bears ground that bends by base + share × its radius under it; where it bends more it is `shrink` ×
   * as large, down to `least`. cell: units across one of the pieces between cracks.
   */
  decal: {
    max: 320, splats: 420, lift: 0.4, cell: 62, scorch: pigment.gray152, ember: pigment.flame684, oil: pigment.clay190, acid: pigment.flame652, dust: pigment.stone517, dustAlpha: 0.45,
    emberLife: 5, emberGain: 1.9, alpha: 0.55, fade: { over: 45, to: 0.4 }, bend: { base: 3, share: 0.06, shrink: 0.6, least: 6 },
  },

  /** Falling ash around the camera: the share drawn is byWeather[weather] + byBiome[biome] (rain and snow come from render-ground). */
  ash: {
    box: 900, fall: 14, drift: 9, size: 2.4, maxPx: 5, color: pigment.stone762, emberColor: pigment.orange752, emberShare: 0.12,
    byWeather: { ash: 1, clear: 0.15, fog: 0.15, rain: 0, snow: 0, storm: 0 }, byBiome: { ashplain: 0.45, industrial: 0.3, badlands: 0.15, hive: 0.15 }, fallback: 0.5,
    hush: 0.12, // × its pace while the swarm listens (TRANCE): it all but hangs in the air
  },

  /**
   * Destruction looks per material (OBSTACLE_MATERIAL in catalog.ts): dust and chunk colours, which chunk shapes break off (FX.debris.shapes), bounce,
   * and extras (sparks for metal, glints for glass, splinters for wood, leaves for foliage).
   */
  materials: {
    concrete: { dust: pigment.stone623, chunk: pigment.stone519, shapes: ['chunk', 'slab'], bounce: 0.22 },
    brick: { dust: pigment.clay582, chunk: pigment.brick453, shapes: ['chunk', 'chunk', 'slab'], bounce: 0.22 },
    stone: { dust: pigment.stone624, chunk: pigment.stone476, shapes: ['chunk'], bounce: 0.2 },
    wood: { dust: pigment.stone508, chunk: pigment.umber404, shapes: ['plank', 'plank', 'chunk'], bounce: 0.32, splinters: true },
    metal: { dust: pigment.gray474, chunk: pigment.slate435, shapes: ['slab', 'shard', 'plank'], bounce: 0.42, sparks: true, metal: true },
    glass: { dust: pigment.stone608, chunk: pigment.mist836, shapes: ['shard', 'shard', 'slab'], bounce: 0.3, glints: true },
    foliage: { dust: pigment.khaki418, chunk: pigment.sage353, shapes: ['leaf', 'plank'], bounce: 0.25, leaves: true },
    hay: { dust: pigment.sand667, chunk: pigment.gold661, shapes: ['leaf', 'plank'], bounce: 0.2, leaves: true },
    sand: { dust: pigment.sand667, chunk: pigment.gold661, shapes: ['chunk', 'leaf'], bounce: 0.12 }, // clods and torn sacking
    rock: { dust: pigment.stone569, chunk: pigment.stone411, shapes: ['chunk'], bounce: 0.25 },
    ice: { dust: pigment.steel868, chunk: pigment.mist855, shapes: ['shard', 'chunk'], bounce: 0.3, glints: true },
    chitin: { dust: pigment.clay454, chunk: pigment.mauve317, shapes: ['slab', 'shard'], bounce: 0.3 },
    ichor: { dust: pigment.yellow623, chunk: pigment.yellow529, shapes: ['leaf', 'chunk'], bounce: 0.05 },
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
    glints: { per: 9, max: 60, color: pigment.mist942, gain: 1.6, life: [0.6, 1.4], speed: 110, gravity: 800, width: 0.6 },
    sparks: { bursts: 4, count: 10, color: pigment.amber849, speed: 260, life: 0.8, width: 0.9 },
    decal: 1.5, // settled dust decal radius × footprint radius
    dustTone: 1.05, // collapse dust a touch lighter than the material dust
  },
  /** Tall thin things falling along topple.dir: base crack now, the ground impact after fall s (+ per unit of length). */
  topple: {
    fall: [0.7, 0.0035], dust: 1 / 22, max: 26, size: [0.12, 0.26], life: [2.5, 4.5], debris: 1 / 26, debrisMax: 18,
    water: { color: pigment.steel884, spray: 30, speed: 220, size: [9, 24], life: [1.4, 2.4], ripples: 4, rippleSize: 160 }, // a water tower bursting
    arcs: { life: 1.6, count: 3, segs: 6, jitter: 9, reach: 45, color: pigment.mist857, gain: 3, light: 1.4, sparks: 34 }, // a power pylon shorting out
    leaves: { count: 14, color: pigment.sage331 },
  },
  /** Bullets or blasts chipping an obstacle ('obstacleHit'): counts × clamp(amount / per, ...range). */
  obstacleHit: {
    height: 30, per: 25, range: [0.5, 2.2], dust: 2, chips: 2, sparks: 7, glints: 6, splinters: 2, leaves: 3,
    sparkColor: pigment.amber900, sparkSpeed: 320, chipSpeed: 150, back: 0.65, // back: how much the chips fly back toward the shooter
  },
  /** Armour that comes off a wall ('plateFalls'), by part: `at` how high (units over its foot): dust, sparks and pieces along `wide` units of it. */
  plateFalls: { at: [70, 135, 70, 120], wide: 70, dust: 9, size: [10, 46], life: [1.1, 2.2], pieces: 8, speed: 170, sparks: 14, foot: 8 },
  /** An explosive obstacle about to blow ('tankWarn'): a venting jet, hiss, a pulsing light and a red danger disc. */
  tankWarn: {
    max: 16, radius: { tank: 170, car: 95, bus: 110, truck: 120, gasstation: 200, wagon: 140, default: 130 }, ventHeight: 0.45,
    jet: { perSec: 90, speed: [260, 440], size: [6, 17], life: [0.22, 0.42], color: pigment.orange820, core: pigment.sand965, coreWidth: 2.2 },
    hiss: { perSec: 45, color: pigment.slate847, speed: 160, size: [3, 14], life: [0.5, 0.9] },
    pulse: { from: 2, to: 13, light: 1.6, reach: 260, color: pigment.flame668, beacon: 6 }, // pulses per second as t → 0
  },
  /** An explosive obstacle exploding ('chainBlast', on top of its explosion event). Sizes × the blast radius. */
  chainBlast: {
    fireball: { count: 8, size: [0.35, 0.8], rise: 0.9, life: [0.9, 1.6] },
    stem: { count: 7, size: [0.2, 0.45], rise: 2.4, life: [3.5, 5.5], color: pigment.stone394, heat: 0.5 },
    cap: { count: 10, height: 2.4, size: [0.45, 0.9], spread: 0.55, life: [6, 9], delay: [0.5, 1.1], color: pigment.clay348, heat: 0.2 },
    shock: { grow: 3, life: 0.65, gain: 0.55, dust: 14, dustSpeed: 5.5 },
    burning: { count: 6, speed: [380, 560], size: [3, 7] },
    fire: { radius: 0.35, life: [9, 15] }, // the fire left burning at the site
    car: { kinds: ['car', 'bus', 'truck', 'wreck'], speed: [360, 480], size: 0.5, color: pigment.gray272 }, // the hull tossed by a car blast
    light: { color: pigment.orange787, level: 1.4, reach: 6, life: 1.2 },
  },
  /** Lingering fires (chain blasts, burning debris): a small flame field. r: radius by source. */
  burn: {
    flamesPerSec: 110, color: pigment.orange831, stretch: 1.1, glowColor: pigment.flame705, glowAlpha: 1.2, light: 0.5, lightReach: 4, maxLit: 2,
    size: [8, 18], rise: [30, 70], life: [0.6, 1.1], sparkShare: 0.3, smokePerSec: 2.5, smokeSize: [30, 60], smokeLife: [4, 7], smokeRise: 40,
    fadeIn: 0.4, fadeOut: 2.5, refArea: 900, // flames per second scale with area / refArea (≈ r 17), never below 0.4
    debris: { r: [6, 12], life: [3, 6] },
  },

  /**
   * Once a battle is over (effects/aftermath.ts): `most` places are remembered where blasts of this radius (`blast`), machines of this one (`machine`) or buildings went, no
   * nearer to each other than `apart`; the nearest `shown` of them smoke, `flames` of those burn within `near`, with radius r; share: flames against those of a fire just lit;
   * rise: s until they have come up.
   */
  aftermath: {
    most: 70, blast: 90, machine: 22, apart: 170, shown: 14, flames: 7, near: 1500, r: [12, 24], share: 0.55, rise: 3, glow: 16,
    smoke: { color: pigment.gray279, rate: 1.5, rise: [34, 62], size: [16, 120], life: [8, 14], wind: 1.1, alpha: 0.5 },
  },

  /** The largest wrecks fall to ash (ENEMIES[type].lies). lies: how high they still are, × the machine's height; ring, puffs: dust along the ground at first, × its radius; a second: puffs of ash, embers. */
  crumble: {
    lies: 0.7, ring: 1.5, puffs: 26,
    ash: { color: pigment.stone713, rate: 26, size: [90, 210], up: [-26, 14], life: [3.5, 6.5], rise: 6, wind: 1.6, alpha: 0.34 },
    embers: { color: pigment.orange729, rate: 60, up: [30, 130], life: [1.4, 3.4], gain: 1.9 },
  },

  /**
   * Ground surfaces (catalog SURFACE): footstep and blast dust colour, the kind of footstep (dust, splash, snow, mud, spark, none) and of
   * bullet hit (FX.groundHit).
   */
  surfaces: {
    ash: { dust: pigment.stone506, step: 'dust', amount: 1, hit: 'soil' }, grass: { dust: pigment.moss412, step: 'dust', amount: 0.4, hit: 'grass' },
    dirt: { dust: pigment.umber482, step: 'dust', amount: 1, hit: 'soil' }, field: { dust: pigment.sand511, step: 'dust', amount: 0.8, hit: 'soil' },
    asphalt: { dust: pigment.gray443, step: 'dust', amount: 0.35, hit: 'hard' }, concrete: { dust: pigment.stone560, step: 'dust', amount: 0.45, hit: 'hard' },
    sand: { dust: pigment.sand639, step: 'dust', amount: 1.3, hit: 'sand' }, rock: { dust: pigment.stone512, step: 'dust', amount: 0.5, hit: 'hard' },
    snow: { dust: pigment.slate754, step: 'snow', amount: 1.2, hit: 'snow' }, mud: { dust: pigment.stone327, step: 'mud', amount: 1, hit: 'mud' },
    gravel: { dust: pigment.stone525, step: 'dust', amount: 0.8, hit: 'hard' }, shallow: { dust: pigment.steel897, step: 'splash', amount: 0.8, hit: 'water' },
    water: { dust: pigment.steel897, step: 'splash', amount: 1.2, hit: 'water' }, ice: { dust: pigment.steel904, step: 'snow', amount: 0.5, hit: 'hard' },
    bridge: { dust: pigment.gray467, step: 'spark', amount: 1, hit: 'metal' },
  },
  /** Footsteps by surface (mech; the pilot uses pilotScale); a take-off and a hard landing count as `jump` and `land` steps. */
  footstep: {
    pilotScale: 0.35, jump: 1.6, land: 4, dust: [14, 3], snow: [16, 5],
    splash: { drops: 8, speed: 130, size: [3, 7], ripples: 2, rippleSize: [6, 46], life: 1.3, alpha: 0.5 },
    mud: { drops: 7, speed: 90, size: [2.5, 5.5], color: pigment.clay261 }, spark: { count: 5, speed: 180, color: pigment.sand902, clank: 6 },
  },
  /** Wakes of anything wading: rings every `spacing` units walked, a slow ring while idle, foam at speed. */
  wake: {
    range: 1700, spacing: 16, idlePerSec: 0.5, size: [0.6, 3.2], life: 1.6, alpha: 0.42, color: pigment.steel910, foamSpeed: 50, foam: 0.3,
    maxPerFrame: 24, blast: { spray: 30, column: 5.5, size: [0.15, 0.35], life: [1.6, 2.8], near: 0.3, // a blast landing in water, unless it bursts higher up than `near` × its radius
      ripples: {
        n: 3, reach: [1.1, 0.45], life: 1.8, alpha: 0.26, band: 0.05
      } }, // rings, thin and faint: those of a large blast pass right by the cockpit; reach: × its radius, for the first and more for each further one
  },
  /** The building sites of the power complex (effects/works.ts): seen within `range`, an arc that lights up its surroundings within `lit`; sparks and clods a second. siren: turns a second, height over the ground. */
  works: {
    weld: { color: pigment.denim893, sparks: pigment.amber824, size: 2.6, range: 900, lit: 420, light: 1.6, reach: 190, rate: 34 },
    dozer: { range: 900, rate: 16 },
    siren: { color: pigment.red654, turns: 0.7, up: 84, light: 2.2, reach: 620 },
  },
  /**
   * Behind the wheels of the convoy's carriers: puffs a second at full speed, from this speed on, seen within `range`; drag: how much of its speed they keep; dust and spray:
   * size from and to, life, speed up, how fast it goes on rising, what it falls with, opacity.
   */
  convoyWheels: {
    rate: 26, from: 12, range: 1500, drag: 0.35,
    dust: { size: [4, 26], life: [0.9, 1.7], up: [8, 26], rise: 8, fall: null, alpha: 0.5 },
    spray: { size: [2, 13], life: [0.35, 0.7], up: [26, 60], rise: 0, fall: 150, alpha: 0.4 },
  },
  /** The heaps on the convoy's road (effects/roadblocks.ts). size of the glow (× their radius), up (× their height), gain [near, afar], floor: as in giants.halo; embers and smoke a second, within `range`. */
  roadblock: {
    color: pigment.flame687, size: 2, up: 0.55, gain: [0.05, 0.16], afar: [250, 1000], breath: 0.18, rate: 0.8,
    floor: 0.45, ember: pigment.orange777, embers: 5, rise: [24, 70], soot: pigment.clay275, smoke: 0.8, range: 1700
  },
  /** Rain bouncing off units' tops and dimpling water near the camera (× weather intensity). */
  rainSplash: { units: 60, range: 650, drops: 2, speed: 50, color: pigment.steel848, gain: 0.6, water: 50, waterRange: 500, rippleSize: [1, 9] },

  /**
   * Birds roost on trees and roofs (per biome) and burst off when blasts, gunfire or collapses go off nearby,
   * then fly away and vanish. A few circle high over open biomes. species: look; scare: radius per disturbance.
   */
  birds: {
    species: {
      crow: { color: pigment.slate295, size: 8, speed: 170, flap: 9, climb: 80 },
      pigeon: { color: pigment.slate467, size: 6.5, speed: 190, flap: 11, climb: 70 },
      gull: { color: pigment.slate748, size: 8.5, speed: 160, flap: 6, climb: 60 },
      vulture: { color: pigment.stone288, size: 13, speed: 120, flap: 3.5, climb: 40 },
      sparrow: { color: pigment.stone378, size: 5, speed: 210, flap: 14, climb: 90 },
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
    maxRoosts: 400, cooldown: 70, emissive: pigment.slate294, // emissive: a faint moonlit sheen so flocks read against the night sky
    flocksPerEvent: 2, life: 14, despawn: 2600, perch: 0.92, // perch: share of the roost's height
    scare: { shot: 420, shotEvery: 0.4, explosion: 5, min: 260, collapse: 900, chainBlast: 1200 }, // explosion: × radius
    burst: { up: [70, 140], out: [40, 110], turn: 1.6, wander: 0.6 },
    circle: { altitude: [260, 420], radius: [220, 420], speed: 0.18, relocate: 1800 },
  },
  /** Fireflies over fields and grass on calm nights. */
  fireflies: {
    biomes: ['farmland', 'township', 'badlands', 'ashplain'], times: ['night', 'dusk', 'predawn'], weather: ['clear', 'fog', 'ash'],
    surfaces: ['field', 'grass'], share: 0.6, range: [160, 900], tries: 10, height: [5, 34], wander: 22, speed: 0.5,
    blink: [0.6, 1.4], size: 1.3, color: pigment.lime944, gain: 2.2,
  },
  /** Moths circling street lamps at night. lamps: decor kinds and lamp-head heights. */
  moths: {
    lamps: { lamp: 46, neon: 34, trafficlight: 38 }, times: ['night', 'dusk', 'predawn'], weather: ['clear', 'fog', 'ash'],
    perLamp: 5, nearest: 6, range: 900, every: 0.5, orbit: 7, rate: [2.2, 4.4], size: 0.55, color: pigment.sand957, gain: 1.4,
  },
  /** Embers drifting through the air in industrial and burning places (per second near the camera, by biome/weather). */
  embers: {
    byBiome: { industrial: 40, ashplain: 18, badlands: 8 }, byWeather: { ash: 24 }, box: 700, height: [5, 160], rise: 18,
    life: [3, 6], width: 0.7, color: pigment.orange734, gain: 2, wind: 0.8,
  },

  /**
   * Extraction (world.extract): a hand flare and coloured signal smoke mark the landing zone while the ship is inbound;
   * once it arrives its engines hang overhead (lights, heat streaks) and their downwash rolls dust out across the zone.
   */
  extract: {
    flare: { color: pigment.flame669, core: pigment.umber909, light: 1.3, reach: 320, height: 3, size: 2.4, sparksPerSec: 26, flicker: [0.75, 1.15] },
    smoke: { color: pigment.red455, perSec: 7, size: [10, 55], life: [6, 9], rise: 46, wind: 0.8, drift: 14 },
    engines: { hover: 230, spread: [70, 36], color: pigment.amber869, glow: 7, gain: 2.4, plume: 40, light: 0.8, reach: 600, nav: pigment.red660, navBlink: 1.2 },
    downwash: { perSec: 18, radius: 200, size: [0.12, 0.3], life: [1.4, 2.4], speed: 2.4, glow: 0.35 }, // size and speed × radius
  },
  /**
   * Carriers (effects/carriers.ts): plume length, half width and glow of each engine, the light of all four, so far over its load that whoever hangs there is not dazzled; nav: blinking lamps at the ends of its wings;
   * wash: the air under one lower than `from`: puffs and blades of grass a second at the ground, from a ring, driven out; waits: share of that under one that hangs over
   * its place for the player, who has to see something, or that has come to fetch a machine; rests: of that under one that stands with its ramp open; hold: the light in a hold whose ramp is open, at [ahead, up, out] (metres).
   */
  carrier: {
    color: pigment.blue797, core: pigment.steel974, plume: 210, width: 21, glow: 46, gain: 0.9, light: 0.9, lightUp: 260, reach: 1000, nav: pigment.red660, lamp: 11, blink: 0.9,
    hold: { at: [-15, 7.6, 0], color: pigment.sand925, light: 1, reach: 420 },
    wash: { from: 760, rate: 150, blades: 90, waits: 0.34, ring: [90, 250], speed: [260, 680], size: [20, 105], life: [1.4, 3], alpha: 0.36, blade: pigment.khaki415, rests: 0.2 },
  },
  /**
   * The beacon of the way home (effects/lift.ts): column [height, half width, brightness], half width no less than `least` × its distance; near: it comes in between these
   * distances; floor: share of it that the fog always leaves; over: how far over the carrier's load it begins; ring [brightness, height of its posts, turns (rad/s)],
   * inside: × while the player stands in it, width of the line that fills; rise, fall: s until it is there and gone.
   */
  lift: {
    color: pigment.mist887, core: pigment.white, column: [5200, 9, 1.5], least: 0.0042, near: [380, 900], floor: 0.55, over: 190, pulse: 0.35, rise: 2.5, fall: 0.6,
    ring: [0.75, 26, 0.12], inside: 1.5, width: 4, glow: 20, light: 0.9, reach: 420, sparks: { color: pigment.sand902, n: 34, speed: 260 },
  },
  /**
   * What engines drive up off the ground (effects/stir.ts): the looser it is, the thicker (loose: 0..1 per surface, `settled` where ash has settled, × `wet` in full rain). More and larger
   * puffs (more: × at 1), and for an eye within `reach` a veil that dims the view: `veil`: how thick at most, rise, fade: s; from: units over the ground where engines begin to raise it, full: where
   * they raise most; hold: s it stays after a landing; bright: how bright it is against the haze of the night, within: against a haze of ash; even: how little its shreds differ; wall: of the veil: r: how near, scale of its shreds, flat: how much longer than high they are, tone: the darkest and the palest; fog: density it adds near by; others: share of a platform or carrier that does not bring the player.
   */
  stir: {
    loose: { ash: 0.55, dirt: 0.28, field: 0.28, sand: 0.5, snow: 0.6, gravel: 0.16, grass: 0.1, rock: 0.12, mud: 0.04, asphalt: 0.05, concrete: 0.05, ice: 0.1 }, settled: 1, wet: 0.15,
    more: { rate: 2.2, size: 1.8, alpha: 1.5 }, reach: [420, 900], veil: 0.78, rise: 0.35, fade: 1.15, from: 330, full: 90, hold: 0.8, bright: 6.5, within: 1.3, even: 0.55, wall: { r: 130, scale: 95, flat: 1.7, tone: [0.35, 1.7] }, fog: 0.004, others: 0.3,
  },
  /**
   * The engines of a landing platform (effects/platform.ts): flame: length, half width, brightness and glow of each at full thrust; light and its reach; wash: the dust under
   * one lower than `from`, as a carrier's; smoke off the hot bells, puffs a second; landing: ring [radius, s], dust [radius, puffs], sparks [count, speed].
   */
  platform: {
    color: pigment.mist862, core: pigment.white, flame: { long: 190, width: 11, gain: 2.6, glow: 30 }, light: 2.2, reach: 760,
    wash: { from: 620, rate: 150, ring: [60, 150], speed: [260, 620], size: [14, 62], life: [0.9, 2], alpha: 0.42 },
    smoke: { color: pigment.gray645, rate: 26, rise: [14, 40], size: [6, 34], life: [1.6, 3.2], alpha: 0.3 },
    sparks: { color: pigment.orange780 }, landing: { ring: [360, 0.9], dust: [190, 14], sparks: [44, 460] },
  },
  /**
   * Side objectives (world.sides): a ring on the ground, dashed until the player stands in it, and posts of light around it that fill from
   * the ground up with the progress. A small flare or a grey puff at the end.
   */
  sides: {
    color: pigment.lime822, // the HUD's green
    // Power switches stand above the gun masts. Keep the perimeter open enough to see through.
    position: {
      color: pigment.green881, height: 160, width: 7, glow: 24, gain: 1.25,
      close: { width: 1.2, gain: 0.14, fade: 1.5 }, // full beam beyond this many switch radii
      ring: { away: 0.75, inside: 1, width: 4, dashes: 24 },
      posts: { height: 48, width: 2, empty: 0.36, full: 1.5, away: 0.8 },
    },
    ring: { away: 0.45, inside: 0.85, edge: 5, dashes: 14 }, // brightness before and while the player stands in it, width of the line
    // gap: units between two posts, within count; height and half width; brightness of the empty and the filled part, and × while the
    // player is outside; near: drawn within this of the player; fade: s they stay when it is done
    posts: { gap: 26, count: [14, 40], height: 30, width: 1.1, empty: 0.16, full: 1.5, away: 0.6, near: 1500, fade: 0.9 },
    done: { sparks: 18, speed: 160, flash: [16, 1.2, 0.18], color: pigment.lime822 },
    fail: { smoke: 4, size: 30, color: pigment.gray440 },
  },
} satisfies Tuning;

export const FX = fxData as typeof fxData & {
  surfaces: Catalog<typeof fxData.surfaces>;
  explosion: { sources: Catalog<typeof fxData.explosion.sources> };
};
