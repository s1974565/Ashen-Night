// Walls with gates. The player's three lines (sim/director/defence.js): their energy curtains hum, crackle under blows and die; an alarm where
// a gate is going, the great horn that calls everybody back and the chime of the next line standing. The swarm's walls (sim/director/breach.js):
// darker screens that hum and die alike, push back who leans on them, and the horn that rises when one of its lines is broken.
import { addBurst, addGrains, addModes, addThump, pinkGen, brownGen, Biquad, ad, press, sat, wander } from './dsp.js';
import { PROPS } from '../config/index.js';
import { besideGate } from '../core/gate.js';
import { TAU } from '../core/math.js';
import { playScore } from './playback.js';
import { LOW, mono } from './synth.js';

const saw = (ph) => 2 * (ph % 1) - 1;

/** A ship's brass: calls [[at, Hz, s held], ...], each swelling open and dying away. */
function brassInto(d, sr, rnd, calls) {
  for (const [at, f, dur] of calls) {
    const lp = new Biquad(sr), phases = [1, 1.004, 0.996, 1.5, 2.003].map((k) => [k, rnd.next01()]);
    for (let i = Math.floor(at * sr); i < d.length; i++) {
      const t = i / sr - at, open = Math.min(1, t / 0.35) * (t < dur ? 1 : Math.exp(-(t - dur) / 0.35));
      if ((i & 31) === 0) lp.set('lp', 90 + 1150 * open, 1.1);
      let x = 0;
      for (const p of phases) { p[1] += (f * p[0] * (1 - 0.03 * Math.exp(-t * 6))) / sr; x += saw(p[1]); }
      d[i] += sat(lp.run(x * 0.22) * open * 1.5, 1.6);
    }
  }
}

/** Generated samples for this module. */
export const GATE_SAMPLES = {
  // something hits the curtain: a short arc, the field ringing after it
  gateZap: mono(0.5, 4, (d, sr, rnd) => {
    const bp = new Biquad(sr).set('bp', rnd.range(1100, 1700), 1.4), hum = rnd.range(105, 130), ring = rnd.range(620, 820);
    for (let i = 0; i < d.length; i++) {
      const t = i / sr;
      d[i] = bp.run(Math.sign(Math.sin(TAU * hum * t)) * (0.5 + 0.9 * rnd())) * ad(t, 0.0015, 0.055)
        + Math.sin(TAU * ring * t * (1 - 0.35 * t)) * ad(t, 0.004, 0.09) * 0.4;
    }
    addGrains(d, sr, rnd, 16, 0, 0.22, 1.6, (u) => ({ type: 'hp', f: 3200, attack: 0.0002, decay: 0.002, gain: (1 - u) * 0.5 }));
  }),
  // two falling notes of a hoarse siren, three times
  gateAlarm: mono(1.7, 1, (d, sr) => {
    const lp = new Biquad(sr).set('lp', 2400, 0.8), body = new Biquad(sr).set('peak', 900, 1.2, 5);
    let ph = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / sr, u = t % 0.5, high = u < 0.2;
      ph += (high ? 622 : 466) / sr;
      const gate = t < 1.5 ? Math.min(1, u / 0.008) * Math.min(1, Math.max(0, 0.42 - u) / 0.03) : 0;
      d[i] = body.run(lp.run(saw(ph) + saw(ph * 1.005) * 0.6)) * gate;
    }
  }),
  // the fall-back horn: two long low calls of a ship's brass, the second one lower
  fallHorn: mono(6.5, 1, (d, sr, rnd) => brassInto(d, sr, rnd, [[0, 73.4, 1.7], [2.3, 55, 2.4]]), LOW),
  // its answer when a line of the swarm's is broken: the same brass climbing, a fifth and the octave, which it holds
  riseHorn: mono(4.8, 1, (d, sr, rnd) => brassInto(d, sr, rnd, [[0, 73.4, 0.4], [0.55, 110, 0.4], [1.1, 146.8, 1.9]]), LOW),
  // a screen pushes back who leans on it: a soft swell of its hum under a short prickle
  screenPush: mono(0.42, 4, (d, sr, rnd) => {
    const f = rnd.range(128, 150);
    let ph = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / sr;
      ph += TAU * f * (1 + 0.5 * Math.exp(-t * 18)) / sr;
      d[i] = (Math.sin(ph) + Math.sin(ph * 2) * 0.35 + Math.sin(ph * 3.01) * 0.15) * ad(t, 0.012, 0.07) * 0.8;
    }
    addGrains(d, sr, rnd, 14, 0, 0.16, 1.5, (u) => ({ type: 'bp', f: rnd.range(1300, 3000), q: 1.6, attack: 0.0004, decay: 0.004, gain: (1 - u) * 1.1 }));
  }),
  // the curtain dies: its hum slides away under a storm of arcs
  gateDown: mono(2.6, 2, (d, sr, rnd) => {
    addBurst(d, sr, 0, { type: 'hp', f: 1800, attack: 0.0004, decay: 0.03, gain: 0.8, gen: rnd, drive: 2 });
    addThump(d, sr, 0, { f: 120, f2: 34, glide: 0.09, decay: 0.4, gain: 1, drive: 1.6 });
    let ph = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / sr;
      ph += (40 + 400 * Math.exp(-t * 2.2)) / sr;
      d[i] += (Math.sin(TAU * ph) * 0.45 + Math.sin(TAU * ph * 1.5) * 0.3 + Math.sign(Math.sin(TAU * ph * 0.5)) * 0.12) * ad(t, 0.01, 0.75);
    }
    addGrains(d, sr, rnd, 90, 0, 1.7, 1.7, (u) => ({ type: 'bp', f: rnd.range(1800, 6000), q: 2, attack: 0.0002, decay: 0.003, gain: (1 - u) * 0.6 }));
  }),
  // the steel leaf of a flood door coming loose: a hundred tonnes twisting in their frame, in jerks that come faster, with the pitch of something as large as a house
  leafGroan: mono(2.3, 2, (d, sr, rnd) => {
    const voices = [[92, 9], [147, 8], [233, 7], [391, 6]].map(([f, q]) => ({ f: f * rnd.range(0.95, 1.05), q, bq: new Biquad(sr), bend: wander(rnd, sr, 3) }));
    const pink = pinkGen(rnd), slip = wander(rnd, sr, 24);
    let ph = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / sr, u = t / 2.3;
      ph = (ph + (7 + 16 * u + 6 * slip()) / sr) % 1; // it sticks and slips
      const pull = pink() * (0.25 + 1.6 * Math.exp(-ph * 5));
      for (const v of voices) {
        const bend = v.bend();
        if ((i & 63) === 0) v.bq.set('bp', v.f * (0.86 + 0.4 * bend - 0.12 * u), v.q);
        d[i] += v.bq.run(pull);
      }
      d[i] *= 0.35 + 0.65 * u;
    }
    press(d, 2.2);
  }, LOW),
  // and all of it flat on the rock: one blow, the clatter of what springs off it, and the valley that gives it back three times
  leafSlam: mono(6, 2, (d, sr, rnd) => {
    const pink = pinkGen(rnd), n = Math.floor(0.9 * sr), blow = new Float32Array(n);
    addThump(blow, sr, 0, { f: 230, f2: 48, glide: 0.05, attack: 0.002, decay: 0.24, gain: 2, drive: 3 });
    addBurst(blow, sr, 0, { type: 'bp', f: 330, f2: 150, q: 0.45, attack: 0.002, decay: 0.16, gain: 12, gen: pink, drive: 2.8 });
    addBurst(blow, sr, 0, { type: 'bp', f: 1300, f2: 500, q: 0.5, attack: 0.0008, decay: 0.035, gain: 2.4, gen: rnd, drive: 2 });
    addModes(blow, sr, 0.002, [[71, 0.3, 0.6], [113, 0.24, 0.5], [187, 0.18, 0.4], [269, 0.13, 0.3]]); // its plate, too large and too heavy to ring
    for (const [t, g] of [[0.13, 0.35], [0.24, 0.22], [0.39, 0.14]]) addBurst(blow, sr, t, { type: 'bp', f: rnd.range(400, 700), q: 0.8, attack: 0.001, decay: 0.05, gain: 5 * g, gen: rnd, drive: 2 });
    press(blow, 2.6);
    for (const [after, gain, cut] of [[0, 1, 9000], [0.95, 0.34, 750], [1.75, 0.24, 520], [2.9, 0.15, 380]]) {
      const lp = new Biquad(sr).set('lp', cut, 0.6), i0 = Math.floor(after * sr);
      for (let i = 0; i < sr * 1.6 && i0 + i < d.length; i++) d[i0 + i] += lp.run(blow[i] ?? 0) * gain;
    }
    const brown = brownGen(rnd), roll = new Biquad(sr).set('bp', 150, 0.5), swell = wander(rnd, sr, 4);
    for (let i = 0; i < d.length; i++) d[i] += roll.run(brown()) * 0.8 * ad(i / sr, 0.3, 1.3) * (0.3 + swell());
  }, LOW),
  // the next line stands: a warm rising fourth and octave, struck like a bell
  lineUp: mono(1.8, 1, (d, sr) => {
    for (const [at, f, g] of [[0, 294, 0.45], [0.16, 392, 0.45], [0.32, 587, 0.5]]) {
      addModes(d, sr, at, [[f, 0.42, g], [f * 2.01, 0.2, g * 0.3], [f / 2, 0.3, g * 0.45]]);
    }
  }),
};

/**
 * @param {{E: object, S: object}} ctx engine and SOUND
 */
export function createGates({ E, S }) {
  const G = S.gates;
  const up = new Set(); // gates that stand
  const struck = new Map(); // gate name -> {at: when its next zap may sound, n: blows since the last one}
  const rung = new Map(); // gate name and what strikes it -> when that may make it ring again
  let hum = null, humming = null; // the loop, and the gate it belongs to
  let slamAt = 0; // when the leaf of a lost door hits the ground
  let leanAt = -1, lean = 1; // when a screen last pushed the player back, and its share of the full sound

  const play = (v, score, how) => playScore(E, v, score, { vary: 0.01, ...how });

  const dies = (s) => play(E.voice({ x: s.x, y: s.y, range: S.ranges.large, prio: 6, len: 3, er: 0.8, wet: 1.2 }), G.down, s.hostile && G.theirsDown);

  /** One of our flood doors is lost: its great leaf tears loose and falls out over the swarm. */
  function leafFalls(s) {
    const { groan, slam, ahead } = G.leaf, { leaf, dur } = PROPS.gate.door.fall, lands = leaf + dur, now = E.ac.currentTime;
    const v = E.voice({ x: s.x, y: s.y, range: S.ranges.huge, prio: 7, len: 2.4, er: 0.8, wet: 1.3, occlusion: false });
    if (v) E.sample(v, 'leafGroan', v.t, { gain: groan });
    const [x, y] = besideGate(s, 0, -ahead), w = E.voice({ x, y, range: S.ranges.sky, prio: 9, len: 6, at: now + lands, er: 1, wet: 1.6, occlusion: false });
    if (w) E.sample(w, 'leafSlam', w.t, { gain: slam });
    slamAt = now + lands;
  }

  function nearestUp() {
    let best = null, bd = S.ranges[G.hum.range];
    for (const s of up) {
      if (s.hostile && !s.shield) continue;
      const d = Math.hypot(s.x - E.L.x, s.y - E.L.y);
      if (d < bd) { bd = d; best = s; }
    }
    return best;
  }

  /** Only the nearest gate hums, one of the swarm's darker and only under its shield; a failing one sinks and wavers. */
  function tendHum() {
    const s = nearestUp(), H = G.hum, { level, rate, cut } = s?.hostile ? H.theirs : H.ours;
    if (s !== humming) { E.stopLoop(hum, H.fade); hum = null; humming = s; }
    if (!s) return;
    if (!E.alive(hum)) hum = E.loop('shieldHum', { x: s.x, y: s.y, range: S.ranges[H.range], prio: 1, level, er: 0.2 }, { fadeIn: H.fade, lp: cut });
    const now = E.ac.currentTime, { hp, maxHp } = s.shield ?? s, weak = 1 - hp / maxHp;
    hum?.src.playbackRate.setTargetAtTime(rate - H.sag * weak * (1 + H.waver * Math.sin(now * H.waverRate)), now, 0.1);
  }

  return {
    update(world) {
      const gates = world.defence ? world.structures : world.breach ? world.barriers : null;
      if (!gates) return;
      for (const s of gates) {
        if (!s.half) continue;
        if (s.hp > 0) up.add(s);
        else if (up.delete(s)) { // broken through, or given up with its line
          dies(s);
          if (!s.hostile) leafFalls(s);
        }
      }
      if (slamAt && E.ac.currentTime >= slamAt) { // everybody else makes way for it
        slamAt = 0;
        for (const [bus, least] of Object.entries(G.leaf.dip)) E.dip(bus, least, G.leaf.hold);
        E.duck(S.duck.huge, G.leaf.hold, 1.5);
      }
      tendHum();
    },
    clear() { E.stopLoop(hum, G.hum.fade); hum = humming = null; up.clear(); struck.clear(); rung.clear(); leanAt = -1; slamAt = 0; },
    on: {
      /** The open door of the next line comes down: it groans on its way, hangs half way as long as somebody is on theirs, and slams onto its sill. */
      doorFalls({ x, y }) {
        const { groan } = G.closing, v = E.voice({ x, y, range: S.ranges.huge, prio: 7, len: 2.4, er: 0.8, wet: 1.2, occlusion: false });
        if (v) E.sample(v, 'leafGroan', v.t, { gain: groan[0], rate: groan[1] });
      },
      doorShut({ x, y }) {
        const { slam } = G.closing, v = E.voice({ x, y, range: S.ranges.huge, prio: 8, len: 6, er: 1, wet: 1.4, occlusion: false });
        if (v) E.sample(v, 'leafSlam', v.t, { gain: slam[0], rate: slam[1] });
      },
      /** A giant's blow on a door: the plate rings through the valley. A beam strikes several times a second, and each ring takes seconds to die away. */
      gateStruck({ name, x, y, share, source }) {
        const { gain, rate, gap } = G.struck, now = E.ac.currentTime, key = `${name} ${source}`;
        if (now < (rung.get(key) ?? 0)) return;
        rung.set(key, now + gap);
        const v = E.voice({ x, y, range: S.ranges.huge, prio: 7, len: 6, er: 1, wet: 1.4, occlusion: false });
        if (v) E.sample(v, 'leafSlam', v.t, { gain: gain * Math.min(1, 0.5 + share * 2), rate });
      },
      /** Hundreds may be at a gate at once: one zap every G.zap.gap s, the louder the more blows it stands for. */
      structureHit(ev) {
        if (ev.kind !== 'gate') return;
        const now = E.ac.currentTime, Z = G.zap, h = struck.get(ev.name) ?? { at: 0, n: 0 };
        struck.set(ev.name, h);
        h.n++;
        if (now < h.at) return;
        const v = E.voice({ x: ev.x, y: ev.y, range: S.ranges[Z.range], prio: 2, len: 0.6, er: 0.4, yields: true });
        if (v) E.sample(v, 'gateZap', v.t, { gain: Z.gain * Math.min(1, Z.least + h.n * Z.each) });
        h.at = now + Z.gap[0] + Math.random() * (Z.gap[1] - Z.gap[0]);
        h.n = 0;
      },
      structureDown(ev) {
        if (ev.kind === 'gate') play(E.voice({ x: ev.x, y: ev.y, range: S.ranges.huge, prio: 7, len: 5, er: 1, wet: 1.3 }), G.break);
      },
      gateWarn(ev) {
        const A = G.alarm.find((row) => ev.share <= row.below) ?? G.alarm.at(-1);
        play(E.voice({ x: ev.x, y: ev.y, range: S.ranges.sky, prio: 7, len: 4, er: 0.8, occlusion: false }), A.there);
        play(E.voice({ bus: 'ui', prio: 6, len: 2, pan: E.side(ev.x, ev.y) * G.lean }), A.helmet);
      },
      lineFall() {
        play(E.voice({ prio: 9, len: 7, er: 1, wet: 1.6 }), G.fall);
        E.duck(S.duck.boss, G.fallHold, 1.5);
      },
      /** One of the swarm's walls comes down, there and then the horn; past the last one it calls a second time, higher. */
      lineBreak(ev) {
        const { there, horn, hold } = ev.last ? G.lastBroken : G.broken;
        play(E.voice({ x: ev.x, y: ev.y, range: S.ranges.sky, prio: 8, len: 5, er: 1, wet: 1.4, occlusion: false }), there);
        play(E.voice({ prio: 9, len: 7, er: 1, wet: 1.6 }), horn);
        E.duck(S.duck.big, hold, 1.5);
      },
      /** A further gate of a wall that is broken already: its blast alone. */
      gateOpen(ev) { play(E.voice({ x: ev.x, y: ev.y, range: S.ranges.sky, prio: 7, len: 5, er: 1, wet: 1.4, occlusion: false }), G.broken.there); },
      /** Twice a second for as long as the player leans on a screen: each time softer, until they let go of it for a while. */
      barrierTouch(ev) {
        const now = E.ac.currentTime, P = G.push;
        lean = leanAt >= 0 && now - leanAt < P.forget ? Math.max(P.least, lean * P.ease) : 1;
        leanAt = now;
        const v = E.voice({ x: ev.x, y: ev.y, range: S.ranges.tiny, prio: 2.5, len: 0.45, er: 0.2, yields: true });
        if (v) E.sample(v, 'screenPush', v.t, { gain: P.gain * lean });
      },
      lineReady() { play(E.voice({ bus: 'ui', prio: 6, len: 2.2 }), G.ready); },
    },
  };
}
