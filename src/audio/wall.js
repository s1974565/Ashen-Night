// The wall of the first night as it gives way (sim/director/rampart.js): from the moment little is left of a piece (RAMPART.wear.groans) its whole mass groans, louder and louder, and its concrete snaps faster and
// faster, so that one hears where the swarm will come through; then it goes. It does so only under a load: a piece that nothing wears on any more stands still and is silent. The first blow of the fall is the explosion 'rampart' (explosions.js), what comes down after it is from here.
// All of it is on the bus of the great bombardments, which the radio pushes aside.
import { addBurst, addGrains, addThump, ad, Biquad, brownGen, press, wander } from './dsp.js';
import { RAMPART } from '../config/index.js';
import { clamp, lerp } from '../core/math.js';
import { LOW, mono } from './synth.js';

/** Generated samples for this module. */
export const WALL_SAMPLES = {
  // thousands of tonnes leaning: friction that sticks and slips, through what is far too large to ring
  wallStrain: { ...LOW, seconds: 7, loop: 0.8, peak: 0.8, make([d], sr, rnd) {
    const voices = [[74, 6], [121, 6], [196, 5], [318, 4]].map(([f, q]) => ({ f: f * rnd.range(0.95, 1.05), q, bq: new Biquad(sr), bend: wander(rnd, sr, 1.3) }));
    const brown = brownGen(rnd), rumble = new Biquad(sr).set('bp', 90, 0.6), slip = wander(rnd, sr, 6), lean = wander(rnd, sr, 0.9);
    let ph = 0;
    for (let i = 0; i < d.length; i++) {
      ph = (ph + (6 + 15 * slip()) / sr) % 1;
      const pull = rnd() * Math.exp(-ph * 7) * (0.35 + lean());
      for (const v of voices) {
        const bend = v.bend();
        if ((i & 63) === 0) v.bq.set('bp', v.f * (0.82 + 0.36 * bend), v.q);
        d[i] += v.bq.run(pull) * 1.6;
      }
      d[i] += rumble.run(brown()) * 0.7;
    }
  } },
  // concrete a metre thick that snaps: a short dull report, and what trickles from the gap
  wallCrack: mono(1.3, 5, (d, sr, rnd) => {
    const k = rnd.range(0.85, 1.15);
    addThump(d, sr, 0, { f: 210 * k, f2: 62, glide: 0.022, attack: 0.001, decay: 0.09, gain: 1.4, drive: 2.4 });
    addBurst(d, sr, 0, { type: 'bp', f: 520 * k, f2: 230, q: 0.6, attack: 0.0008, decay: 0.05, gain: 6, gen: rnd, drive: 2.4 });
    addBurst(d, sr, rnd.range(0.05, 0.11), { type: 'bp', f: 380 * k, f2: 190, q: 0.6, attack: 0.001, decay: 0.07, gain: 3, gen: rnd, drive: 2 });
    addGrains(d, sr, rnd, 34, 0.08, 1.1, 1.7, (u) => ({ type: 'bp', f: rnd.range(280, 1100), q: 1.2, attack: 0.0006, decay: 0.012, gain: 0.9 * (1 - u), gen: rnd }));
    press(d, 1.6);
  }, LOW),
  // a stretch as long as a street that lies down over its own foot: slab after slab, and the earth under them
  wallDown: mono(7.5, 2, (d, sr, rnd) => {
    const brown = brownGen(rnd), lp = new Biquad(sr).set('bp', 210, 0.5), swell = wander(rnd, sr, 5);
    for (let i = 0; i < d.length; i++) d[i] = lp.run(brown()) * ad(i / sr, 0.25, 1.7) * (0.5 + 0.8 * swell()) * 1.6;
    for (let t = 0.1, g = 1; t < 5.2; t += rnd.range(0.12, 0.34) * (1 + t * 0.35), g = Math.exp(-t * 0.62)) {
      const f = rnd.range(130, 210);
      addThump(d, sr, t, { f, f2: f * 0.42, glide: 0.04, attack: 0.002, decay: 0.16, gain: 1.1 * g, drive: 2 });
      addBurst(d, sr, t, { type: 'bp', f: rnd.range(340, 620), f2: 210, q: 0.5, attack: 0.002, decay: 0.13, gain: 9 * g, gen: rnd, drive: 2 });
    }
    addGrains(d, sr, rnd, 260, 0.2, 6.6, 1.5, (u) => ({ type: 'bp', f: rnd.range(220, 900), q: 1, attack: 0.0008, decay: 0.018, gain: 1.1 * (1 - u), gen: rnd }));
    press(d, 1.8);
  }, LOW),
};

/** @param {{E: object, S: object}} ctx engine and SOUND */
export function createWall({ E, S }) {
  const { strain, crack, rest, ram, plate, down } = S.wall, going = new Map(); // piece of which little is left -> {groan (loop), next (s of the world: its next crack), hp (as last seen), worn (s of the world: when it last lost some)}

  function letGo(piece, fade) {
    E.stopLoop(going.get(piece).groan, fade);
    going.delete(piece);
  }

  /** u: how far gone it is, 0..1. */
  function tend(piece, now, u) {
    const { hp } = piece.wall;
    let g = going.get(piece);
    if (!g) going.set(piece, g = { groan: null, next: now, hp, worn: now });
    if (hp < g.hp) g.worn = now;
    g.hp = hp;
    if (now - g.worn > rest) {
      E.stopLoop(g.groan, strain.fade);
      g.groan = null;
      return;
    }
    const level = lerp(...strain.level, u * u), { x, y } = piece;
    if (E.alive(g.groan)) g.groan.v.level = level;
    else g.groan = E.loop('wallStrain', { x, y, range: S.ranges[strain.range], prio: strain.prio, level, bus: 'siege', occlusion: false, er: 0.7, wet: 1.1 }, { rate: strain.rate, fadeIn: strain.fade });
    if (now < g.next) return;
    g.next = now + lerp(...crack.every, u) * (0.6 + 0.8 * Math.random());
    const off = () => (Math.random() - 0.5) * crack.spread, v = E.voice({ x: x + off(), y: y + off(), range: S.ranges[crack.range], prio: crack.prio, len: 1.4, bus: 'siege', lag: true, occlusion: false, er: 0.9, wet: 1.2 });
    if (v) E.sample(v, 'wallCrack', v.t, { gain: lerp(...crack.gain, u) * (0.7 + 0.3 * Math.random()), rate: lerp(...crack.rate, u), vary: 0.1 });
  }

  return {
    update(w) {
      const { groans } = RAMPART.wear, weak = (w.rampart?.pieces ?? []).filter((p) => !p.down && p.wall.hp < p.wall.maxHp * groans);
      for (const p of weak) tend(p, w.time, clamp(1 - p.wall.hp / (p.wall.maxHp * groans), 0, 1));
      for (const p of going.keys()) if (!weak.includes(p)) letGo(p, 0.5);
    },
    clear() { for (const p of [...going.keys()]) letGo(p, 0.3); },
    on: {
      wallRam({ x, y }) {
        const v = E.voice({ x, y, range: S.ranges[ram.range], prio: ram.prio, len: 2.4, bus: 'siege', lag: true, occlusion: false, er: 1, wet: 1.3 });
        if (v) E.sample(v, 'wallCrack', v.t, { gain: ram.gain, rate: ram.rate, vary: 0.12 });
      },
      plateFalls({ x, y }) {
        const v = E.voice({ x, y, range: S.ranges[plate.range], prio: plate.prio, len: 2, bus: 'siege', lag: true, occlusion: false, er: 1, wet: 1.2 });
        if (v) E.sample(v, 'wallCrack', v.t, { gain: plate.gain, rate: plate.rate, vary: 0.15 });
      },
      wallBreaks({ x, y }) {
        const v = E.voice({ x, y, range: S.ranges[down.range], prio: down.prio, len: 7.5, bus: 'siege', lag: true, occlusion: false, er: 1, wet: 1.4 });
        if (v) E.sample(v, 'wallDown', v.t + down.after, { gain: down.gain });
        for (const [bus, least] of Object.entries(down.dip)) E.dip(bus, least, down.hold);
        E.duck(S.duck.huge, down.hold, 1.5);
      },
    },
  };
}
