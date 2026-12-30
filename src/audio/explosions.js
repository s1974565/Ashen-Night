// Explosions and heavy impacts: crack + body + sub + debris rain + rolling tail, scaled by blast radius. Big ones
// arrive late from far away, duck the music and the gunfire, and very close ones briefly muffle hearing. In a long bombardment the
// blasts lean on one another: each is a little softer and shorter, and one roll of thunder carries on under them all.
import { addBurst, addGrains, addThump, addModes, pinkGen, brownGen, Biquad, wander, ad, press, scatter, sat } from './dsp.js';
import { TAU, clamp, lerp } from '../core/math.js';
import { STRIKES } from '../config/index.js';
import { LOW } from './synth.js';

/** Generated samples for this module. */
export const EXPLOSION_SAMPLES = {
  blastCrack: { seconds: 0.35, variants: 4, make([d], sr, rnd) {
    addBurst(d, sr, 0, { type: 'hp', f: 1200, attack: 0.0003, decay: 0.008, gain: 1, gen: rnd, drive: 4 });
    addBurst(d, sr, 0.001, { type: 'bp', f: rnd.range(2000, 3000), q: 0.9, attack: 0.0005, decay: 0.03, gain: 0.6, gen: rnd, drive: 2 });
    addBurst(d, sr, 0, { type: 'lp', f: 3000, attack: 0.001, decay: 0.05, gain: 0.6, gen: rnd });
  } },
  // high explosive close to the point of impact: a hard double slap and steel tearing, on top of the blast
  blastPunch: { seconds: 0.5, variants: 4, make([d], sr, rnd) {
    for (const [t, g] of [[0, 1], [rnd.range(0.011, 0.017), 0.75]]) {
      addBurst(d, sr, t, { type: 'bp', f: rnd.range(650, 900), q: 0.7, attack: 0.0003, decay: 0.014, gain: g, gen: rnd, drive: 3 });
      addThump(d, sr, t, { f: rnd.range(190, 230), f2: 62, glide: 0.018, attack: 0.0008, decay: 0.06, gain: 1.1 * g, drive: 2.5 });
    }
    const k = rnd.range(0.88, 1.14);
    addModes(d, sr, 0.004, [[287 * k, 0.07, 0.22], [521 * k, 0.05, 0.18], [1130 * k, 0.03, 0.12]]);
    addBurst(d, sr, 0.02, { type: 'lp', f: 1500, f2: 260, attack: 0.004, decay: 0.07, gain: 0.8, gen: rnd, drive: 2 });
  } },
  // the blow of a heavy shell or bomb itself, before anything rolls or rumbles: a deep, dense boom from the chest that opens within a few
  // milliseconds instead of cracking; nothing of a gunshot in it, whose edge lies above 1 kHz
  blastSlam: { seconds: 0.9, variants: 4, make([d], sr, rnd) {
    const low = rnd.range(50, 57), k = rnd.range(0.92, 1.08), brown = brownGen(rnd), pink = pinkGen(rnd), dark = new Biquad(sr).set('lp', 2200, 0.6);
    addThump(d, sr, 0, { f: low * 4, f2: low, glide: 0.035, attack: 0.0025, decay: 0.13, gain: 1.4, drive: 3 });
    addThump(d, sr, 0.001, { f: 330 * k, f2: 128 * k, glide: 0.03, attack: 0.003, decay: 0.075, gain: 1, drive: 2.4 });
    addBurst(d, sr, 0, { type: 'lp', f: 1500, f2: 260, q: 0.7, attack: 0.003, decay: 0.06, gain: 4.2, gen: pink, drive: 2.6 });
    addBurst(d, sr, 0, { type: 'bp', f: 430 * k, f2: 190, q: 0.5, attack: 0.004, decay: 0.088, gain: 8, gen: pink, drive: 2.6 });
    addBurst(d, sr, 0.004, { type: 'lp', f: 240, q: 0.7, attack: 0.008, decay: 0.16, gain: 1.1, gen: brown });
    for (let i = 0; i < d.length; i++) d[i] = dark.run(d[i]);
    press(d, 2.4);
  } },
  // the fireball roar: darkening, rumbling, saturated
  blastBody: { ...LOW, seconds: 2.4, variants: 4, make([d], sr, rnd) {
    const pink = pinkGen(rnd), brown = brownGen(rnd);
    const lp = new Biquad(sr), lo = new Biquad(sr).set('lp', 420, 0.6), rum = wander(rnd, sr, 14);
    const f0 = rnd.range(3500, 4800);
    for (let i = 0; i < d.length; i++) {
      const t = i / sr;
      if ((i & 31) === 0) lp.set('lp', 170 + f0 * Math.exp(-t * 3.2), 0.7);
      const am = 0.55 + 0.9 * rum();
      const x = lp.run(pink()) * 2.2 * ad(t, 0.004, 0.32) * am + lo.run(brown()) * ad(t, 0.02, 0.7) * 0.9;
      d[i] = sat(x, 2.2);
    }
  } },
  blastSub: { ...LOW, seconds: 1.8, variants: 3, make([d], sr, rnd) {
    const brown = brownGen(rnd), lp = new Biquad(sr).set('lp', 90, 0.7);
    addThump(d, sr, 0, { f: rnd.range(58, 66), f2: 26, glide: 0.12, attack: 0.004, decay: 0.34, gain: 1, drive: 1.8 });
    for (let i = 0; i < d.length; i++) d[i] += lp.run(brown()) * ad(i / sr, 0.01, 0.5) * 1.4;
  } },
  // the ground heaving under a heavy hit: a deep blow, then the earth trembling some ten times a second as it settles. Most of it lies between 50 and
  // 300 Hz and what is below 40 is left out: that is hardly heard on any speaker, but takes the room of everything else in the mix
  blastQuake: { ...LOW, seconds: 3, variants: 4, make([d], sr, rnd) {
    const brown = brownGen(rnd), pink = pinkGen(rnd), deep = new Biquad(sr).set('bp', rnd.range(72, 86), 0.8), earth = new Biquad(sr).set('bp', rnd.range(150, 200), 0.8);
    const floor = new Biquad(sr).set('hp', 42, 0.8), shudder = wander(rnd, sr, 7), beat = rnd.range(9, 12);
    addThump(d, sr, 0, { f: rnd.range(125, 140), f2: 52, glide: 0.07, attack: 0.002, decay: 0.34, gain: 1.4, drive: 3 });
    let ph = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / sr;
      ph += (TAU * beat * (1 - 0.12 * t) * (0.85 + 0.3 * shudder())) / sr;
      const am = 0.3 + 1.4 * (0.5 - 0.5 * Math.cos(ph)) ** 1.5;
      d[i] = floor.run(sat(d[i] + deep.run(brown()) * ad(t, 0.02, 0.7) * am * 7 + earth.run(pink()) * ad(t, 0.01, 0.5) * am * 3.4, 2.4));
    }
  } },
  // the long roll after a big blast (also carpet bombing and far artillery)
  blastTail: { ...LOW, seconds: 5, variants: 3, make([d], sr, rnd) {
    const brown = brownGen(rnd), lp = new Biquad(sr).set('lp', 340, 0.6), swell = wander(rnd, sr, 1.1), grit = new Biquad(sr).set('bp', 900, 0.8);
    for (let i = 0; i < d.length; i++) {
      const t = i / sr;
      const e = ad(t, 0.25, 1.5) * (0.35 + 0.9 * swell());
      d[i] = (lp.run(brown()) * 1.6 + grit.run(rnd()) * 0.08) * e;
    }
  } },
  // earth, stone and concrete raining back down: dull and heavy, nothing in it rings (a ringing bit is a cartridge case)
  debrisRain: { seconds: 3.2, variants: 4, make([d], sr, rnd) {
    scatter(rnd, 120, 0.05, 2.9, 1.7, (t, k, u) => {
      const g = (1 - u * 0.85) * rnd.range(0.2, 1), kind = rnd.next01();
      if (kind < 0.58) { // clods
        addBurst(d, sr, t, { type: 'lp', f: rnd.range(320, 850), attack: 0.0015, decay: rnd.range(0.018, 0.035), gain: g * 0.9, gen: rnd });
      } else if (kind < 0.84) { // stones
        const f = rnd.range(150, 300);
        addThump(d, sr, t, { f, f2: f * 0.55, glide: 0.01, decay: 0.022, gain: g * 0.45 });
        addBurst(d, sr, t, { type: 'bp', f: f * 3, q: 0.7, attack: 0.0008, decay: 0.011, gain: g * 0.8, gen: rnd });
      } else if (kind < 0.91) { // a chip of concrete
        addBurst(d, sr, t, { type: 'bp', f: rnd.range(1000, 1700), q: 0.8, attack: 0.0004, decay: 0.005, gain: g * 0.45, gen: rnd });
      } else { // a heavy chunk
        addThump(d, sr, t, { f: rnd.range(95, 150), f2: 52, glide: 0.02, decay: 0.06, gain: g });
        addBurst(d, sr, t, { type: 'lp', f: 700, attack: 0.001, decay: 0.04, gain: g * 0.7, gen: rnd });
      }
    });
  } },
  // splinters that fly past: short breaths of air
  shrapnel: { ...LOW, seconds: 1.3, variants: 3, make([d], sr, rnd) {
    scatter(rnd, 9, 0.01, 1, 1.4, (t) => {
      const bq = new Biquad(sr), n = Math.floor(0.2 * sr), i0 = Math.floor(t * sr), f0 = rnd.range(1100, 2200);
      for (let i = 0; i < n && i0 + i < d.length; i++) {
        if ((i & 31) === 0) bq.set('bp', f0 * (1 - 0.6 * i / n), 1.6);
        d[i0 + i] += bq.run(rnd()) * ad(i / sr, 0.02, 0.05) * 0.5;
      }
    });
  } },
  // fuel fireball: a swelling whoomph with crackle
  fireball: { ...LOW, seconds: 3, variants: 3, make([d], sr, rnd) {
    const bq = new Biquad(sr), lo = new Biquad(sr).set('lp', 250, 0.7), brown = brownGen(rnd), flick = wander(rnd, sr, 9);
    for (let i = 0; i < d.length; i++) {
      const t = i / sr;
      if ((i & 31) === 0) bq.set('bp', 260 + 700 * ad(t, 0.15, 0.6), 0.9);
      const e = ad(t, 0.12, 0.75);
      d[i] = sat((bq.run(rnd()) * 1.5 + lo.run(brown()) * 1.2) * e * (0.6 + 0.8 * flick()), 1.6);
    }
    addGrains(d, sr, rnd, 60, 0.2, 2.8, 1.3, (u) => ({ type: 'hp', f: 2500, attack: 0.0002, decay: 0.003, gain: (1 - u) * rnd.range(0.1, 0.5) }));
  } },
};

/** The bus of a blast: by whose fader it is under, what the mech fires, what is called in (the great bombardment on its own), or the rest (its stomp and the ship that picks it up among them). */
const busOf = ({ owner, source }) => (source === 'fleet' ? 'siege' : owner === 'player' && source !== 'stomp' ? 'weapons' : owner === 'strike' && source !== 'dropship' ? 'strikes' : 'sfx');

/**
 * @param {{E: object, S: object}} ctx engine and SOUND
 */
export function createExplosions({ E, S }) {
  const X = S.explosions;
  let tailAt = -1; // salvos: blasts close together share one debris/tail layer
  let quakeAt = -1; // and one shudder of the ground
  let busy = 0, busyAt = 0; // blasts of the last moments, fading

  /** 0 for a blast on its own .. 1 in the middle of a bombardment. */
  function crowding(now) {
    busy = busy * Math.exp((busyAt - now) / X.crowd.window) + 1;
    busyAt = now;
    return clamp((busy - 1) / X.crowd.full, 0, 1);
  }

  /**
   * One explosion at (x, y). o: {radius, big, gain, fire (fuel fireball), noDebris, kind (row of SOUND.explosions.kinds), bus ('sfx')}. Returns the voice or null.
   */
  function blast(x, y, o) {
    const r = o.radius || 60, k = clamp(r / X.ref, 0.3, 2.4), big = o.big || r > X.bigFrom;
    const own = X.kinds[o.kind] ?? X.kinds.any, range = S.ranges[own.range ?? (k > 1 ? 'huge' : k > 0.55 ? 'large' : 'medium')];
    const crowd = crowding(E.ac.currentTime), level = own.level * lerp(1, own.dense ?? X.crowd.level, crowd), bus = o.bus ?? 'sfx';
    const v = E.voice({ x, y, range, prio: 3 + 2 * k + own.prio, bus, len: 0.5, lag: true, er: 1, wet: 1.2, level: (o.gain ?? 1) * level });
    if (!v) return null;
    const t = v.t, d = v.dist, rate = clamp(X.rateFrom - X.rateK * k, 0.55, 1.3) * own.rate;
    const [alone, dense] = own.length ?? X.crowd.length, len = lerp(alone, dense, crowd);
    const ring = (o2) => ({ ...o2, dur: len, fadeOut: len * 0.6 });
    E.sample(v, 'blastCrack', t, { gain: X.crack * own.crack * Math.min(1, k + 0.3), rate: own.rate });
    if (own.slam) E.sample(v, 'blastSlam', t, { gain: own.slam[0] * lerp(1, X.crowd.slam, crowd), rate: own.slam[1] });
    E.sample(v, 'blastBody', t, ring({ gain: X.body * (own.body ?? 1), rate, hp: own.floor }));
    E.sample(v, 'blastSub', t + (own.after ?? 0), ring({ gain: X.sub * own.sub * Math.min(1.3, k), rate: rate * 1.05 }));
    if (own.punch) E.sample(v, 'blastPunch', t, { gain: own.punch, rate: own.rate });
    if (own.quake && t - quakeAt > X.quakeGap) quake(x, y, own, k, t, bus);
    if (own.layers) for (const [name, gain, r2] of own.layers) E.sample(v, name, t, { gain, rate: r2 });
    const layered = t - tailAt > X.tailGap;
    if (layered) tailAt = t;
    if (layered && !o.noDebris && k > X.debrisFrom) {
      E.sample(v, 'debrisRain', t + 0.1 + Math.random() * 0.1, { gain: X.debris * Math.min(1.2, k) * lerp(1, X.crowd.falls, crowd), rate });
    }
    if (layered && (big || d > X.farFrom)) {
      const gain = X.tail * Math.min(1.3, k) * (d > X.farFrom ? 1.4 : 1);
      E.sample(v, 'blastTail', t + 0.05, { gain, rate: 0.9 + Math.random() * 0.2 });
    }
    if (k > X.shrapnelFrom && !own.layers && Math.random() < 0.6) E.sample(v, 'shrapnel', t + 0.02, { gain: X.shrapnel * lerp(1, X.crowd.falls, crowd) });
    if (o.fire) E.sample(v, 'fireball', t + 0.03, { gain: X.fire, rate: rate * 1.1 });
    impactFeel(v, r, k, big, own);
    return v;
  }

  /** The ground shakes under a heavy blast. In a voice of its own: the blasts of a bombardment make room for one another, the shaking goes on under all of them. */
  function quake(x, y, own, k, t, bus) {
    quakeAt = t;
    const { range, prio, er, wet, vary } = X.quake, v = E.voice({ x, y, range: S.ranges[range], prio, bus, len: 3, lag: true, er, wet, level: own.quake * Math.min(1.2, k) });
    if (v) E.sample(v, 'blastQuake', v.t + (own.after ?? 0), { rate: 1 + (Math.random() - 0.5) * vary });
  }

  /** Loud moments feel loud: duck the score and ambience; at point-blank range, muffle. */
  function impactFeel(v, r, k, big, own) {
    const loud = v.spat.gain.value * k, G = X.guns;
    if (loud > G.from) {
      const k2 = clamp((loud - G.from) / G.full, 0, 1);
      E.dip('guns', lerp(1, G.allies, k2), G.hold, v.bus);
      E.dip('cannon', lerp(1, G.cannon, k2), G.hold, v.bus);
    }
    if (loud > X.duckFrom) E.duck(lerp(S.duck.big, S.duck.huge, clamp((loud - X.duckFrom) / X.duckFull, 0, 1)), undefined, undefined, v.bus);
    if (big && v.dist < r * X.muffleReach) E.muffle((1 - v.dist / (r * X.muffleReach)) * Math.min(1, k) * own.muffle);
  }

  /** Enemy area attacks landing: distinct by what made them. */
  function impact(ev) {
    const r = ev.r || 40, x = ev.x, y = ev.y;
    switch (ev.source) {
      case 'quake':
      case 'slam': {
        const v = blast(x, y, { radius: r * 0.8, big: true, noDebris: false });
        if (v) E.sample(v, 'subThump', v.t, { gain: X.slamSub, rate: 0.45 });
        return;
      }
      case 'leap': case 'charge': {
        const v = E.voice({ x, y, range: S.ranges.medium, prio: 3, len: 1.2, lag: true, er: 0.6 });
        if (!v) return;
        E.sample(v, 'subThump', v.t, { gain: X.thud, rate: ev.source === 'charge' ? 0.75 : 1 });
        E.sample(v, 'blastBody', v.t, { gain: X.thud * 0.35, rate: 1.7, lp: 900 });
        E.sample(v, 'chitinHit', v.t, { gain: X.thud * 0.6, rate: 0.6 });
        return;
      }
      case 'bolt': {
        const v = E.voice({ x, y, range: S.ranges.small, prio: 2, len: 0.6, er: 0.3 });
        if (v) E.sample(v, 'boltSplash', v.t, { gain: X.bolt });
        return;
      }
      case 'spit': {
        const v = E.voice({ x, y, range: S.ranges.medium, prio: 2, len: 1, er: 0.4 });
        if (v) E.sample(v, 'spitSplat', v.t, { gain: X.spit });
        return;
      }
      default:
        blast(x, y, { radius: r * 1.2, big: r > X.bigFrom });
    }
  }

  return {
    blast,
    on: {
      explosion(ev) {
        if (STRIKES[ev.source]?.kind === 'strafe' || X.apart.includes(ev.source)) return; // rounds with an impact of their own (strafe event, strikes/fleet.js, siegeguns.js)
        const kind = ev.roof ? 'roof' : ev.source === 'rocket' && ev.owner !== 'player' ? 'support' : ev.source;
        if (Math.hypot(ev.x - E.L.x, ev.y - E.L.y) > (X.kinds[kind]?.reach ?? Infinity)) return;
        blast(ev.x, ev.y, { radius: ev.radius, big: ev.big, fire: ev.source === 'napalm' && !ev.roof, noDebris: ev.roof, kind, bus: busOf(ev) });
      },
      impact,
    },
  };
}
