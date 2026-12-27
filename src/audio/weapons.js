// Fire that lands, and the small guns: the pilot's sidearm, rocket salvos, hit confirms (with a sharper crit layer on weak points)
// flames taking hold, and impacts on walls and on the ground by surface. The mech's gatling lives in cannon.js, its other main guns in
// mainguns.js, allied guns in guns.js, turrets in turret.js.
import { addBurst, addGrains, addDrop, addThump, addModes, pinkGen, Biquad, onePole, ad, scatter } from './dsp.js';
import { TAU } from '../core/math.js';
import { PLAYER } from '../config/index.js';
import { LOW } from './synth.js';
import { createCannon } from './cannon.js';
import { createMainGuns } from './mainguns.js';

/** Generated samples for this module. */
export const WEAPON_SAMPLES = {
  // a muzzle blast from the chest, under the sidearm
  pistolBlast: { seconds: 0.6, variants: 5, make([d], sr, rnd) {
    const pink = pinkGen(rnd);
    addThump(d, sr, 0, { f: rnd.range(130, 160), f2: 46, glide: 0.03, decay: 0.085, gain: 0.9, drive: 2.5 });
    addBurst(d, sr, 0, { type: 'lp', f: 2600, f2: 280, q: 0.7, attack: 0.001, decay: 0.07, gain: 0.9, gen: pink, drive: 2 });
    addBurst(d, sr, 0.004, { type: 'bp', f: rnd.range(560, 720), f2: 240, q: 1.4, attack: 0.002, decay: 0.11, gain: 0.5, gen: rnd });
  } },
  // a deep body thump reused by heavy things (rate < 1 makes it bigger)
  subThump: { ...LOW, seconds: 0.8, variants: 4, make([d], sr, rnd) {
    addThump(d, sr, 0, { f: rnd.range(84, 96), f2: 34, glide: 0.06, attack: 0.003, decay: 0.16, gain: 1, drive: 1.5 });
  } },
  pistolCrack: { seconds: 0.25, variants: 5, make([d], sr, rnd) {
    addBurst(d, sr, 0, { type: 'hp', f: 2800, attack: 0.0002, decay: 0.004, gain: 1, gen: rnd, drive: 2 });
    addBurst(d, sr, 0, { type: 'bp', f: rnd.range(1600, 2100), q: 1, attack: 0.0005, decay: 0.025, gain: 0.7, gen: rnd });
    addThump(d, sr, 0, { f: 260, f2: 110, glide: 0.01, decay: 0.03, gain: 0.5 });
    addBurst(d, sr, 0.003, { type: 'bp', f: 900, q: 0.7, attack: 0.002, decay: 0.06, gain: 0.25, gen: rnd });
  } },
  rocketIgnite: { seconds: 0.25, variants: 4, make([d], sr, rnd) {
    addThump(d, sr, 0, { f: 320, f2: 80, glide: 0.015, decay: 0.025, gain: 0.8, drive: 2 });
    addBurst(d, sr, 0, { type: 'hp', f: 1800, attack: 0.0005, decay: 0.015, gain: 0.8, gen: rnd, drive: 2 });
    addGrains(d, sr, rnd, 8, 0.01, 0.12, 1.5, () => ({ type: 'hp', f: 4000, attack: 0.0002, decay: 0.002, gain: 0.3 }));
  } },
  // motor roar receding: bandpass sweeping down with a crackling motor flutter
  rocketWhoosh: { seconds: 1.3, variants: 4, make([d], sr, rnd) {
    const bq = new Biquad(sr), roar = new Biquad(sr).set('lp', 320, 0.7), flutter = onePole(sr, 70);
    const f0 = rnd.range(1300, 1700);
    for (let i = 0; i < d.length; i++) {
      const t = i / sr;
      if ((i & 31) === 0) bq.set('bp', f0 * Math.exp(-t * 1.6) + 260, 1.3);
      const am = 0.55 + 0.9 * Math.abs(flutter(rnd()));
      const w = rnd();
      d[i] = (bq.run(w) * 1.4 + roar.run(w) * 0.8) * am * ad(t, 0.02, 0.38);
    }
  } },
  // a burst of flame taking hold: a short whoof of air drawn in, a few crackles
  igniteWhoof: { ...LOW, seconds: 0.55, variants: 4, make([d], sr, rnd) {
    const pink = pinkGen(rnd);
    addBurst(d, sr, 0, { type: 'bp', f: rnd.range(300, 380), f2: 700, q: 0.9, attack: 0.03, decay: 0.05, gain: 2.4, gen: pink });
    addBurst(d, sr, 0, { type: 'lp', f: 220, attack: 0.012, decay: 0.06, gain: 1.6, gen: pink });
    addGrains(d, sr, rnd, 12, 0.03, 0.45, 1.3, (u) => ({ type: 'hp', f: 2600, attack: 0.0002, decay: 0.003, gain: (1 - u) * rnd.range(0.2, 0.6) }));
  } },
  // the hit confirm: a crisp short tick the player learns to love
  hitTick: { seconds: 0.07, variants: 3, make([d], sr, rnd) {
    const f = rnd.range(1850, 2000);
    addModes(d, sr, 0, [[f, 0.012, 0.7], [f * 2.01, 0.008, 0.35]]);
    addBurst(d, sr, 0, { type: 'hp', f: 6000, attack: 0.0002, decay: 0.0015, gain: 0.4, gen: rnd });
  } },
  // round into chitin
  chitinHit: { seconds: 0.2, variants: 5, make([d], sr, rnd) {
    addBurst(d, sr, 0, { type: 'bp', f: rnd.range(1900, 2600), q: 1.5, attack: 0.0004, decay: 0.012, gain: 0.8, gen: rnd, drive: 2 });
    addBurst(d, sr, 0.002, { type: 'bp', f: rnd.range(600, 800), q: 1, attack: 0.001, decay: 0.02, gain: 0.6, gen: rnd });
    addThump(d, sr, 0, { f: 190, f2: 90, glide: 0.01, decay: 0.02, gain: 0.4 });
  } },
  // weak point: the plate gives way: a hard brittle snap, a spray of cracking shell, a dull knock into the body
  critCrack: { seconds: 0.35, variants: 4, make([d], sr, rnd) {
    addBurst(d, sr, 0, { type: 'hp', f: 3000, attack: 0.0002, decay: 0.004, gain: 1, gen: rnd, drive: 3 });
    addBurst(d, sr, 0.0005, { type: 'bp', f: rnd.range(3800, 4800), q: 2, attack: 0.0003, decay: 0.01, gain: 0.7, gen: rnd, drive: 2 });
    addGrains(d, sr, rnd, 22, 0.002, 0.06, 1.6, (u) => ({
      type: 'bp', f: rnd.range(1500, 5500), q: 1.4, attack: 0.0002, decay: rnd.range(0.0015, 0.004), gain: (1 - u) * rnd.range(0.3, 0.8),
    }));
    addThump(d, sr, 0.004, { f: 150, f2: 70, glide: 0.012, decay: 0.035, gain: 0.7, drive: 1.5 });
  } },
  // the crit confirm inside the helmet: a bright double tick a fifth above the hit tick
  critTick: { seconds: 0.12, variants: 2, make([d], sr, rnd) {
    const f = rnd.range(2850, 2950);
    addModes(d, sr, 0, [[f, 0.01, 0.6], [f * 1.5, 0.008, 0.35], [f * 2.02, 0.006, 0.2]]);
    addModes(d, sr, 0.032, [[f * 1.335, 0.016, 0.55], [f * 2.67, 0.009, 0.25]]);
    addBurst(d, sr, 0, { type: 'hp', f: 7000, attack: 0.0002, decay: 0.0012, gain: 0.45, gen: rnd });
  } },
  // a round into soil: thud, clods pattering back down, a puff of dust
  impactDirt: { seconds: 0.7, variants: 5, make([d], sr, rnd) {
    addThump(d, sr, 0, { f: rnd.range(120, 150), f2: 55, glide: 0.015, decay: 0.04, gain: 0.8 });
    addBurst(d, sr, 0, { type: 'lp', f: rnd.range(500, 700), q: 0.7, attack: 0.001, decay: 0.035, gain: 0.9, gen: rnd });
    addBurst(d, sr, 0, { type: 'bp', f: 1800, q: 0.8, attack: 0.0004, decay: 0.006, gain: 0.5, gen: rnd });
    addGrains(d, sr, rnd, 26, 0.06, 0.55, 1.3, (u) => ({
      type: 'bp', f: rnd.range(500, 2400), q: 1.1, attack: 0.0005, decay: rnd.range(0.003, 0.008), gain: (1 - u) * rnd.range(0.08, 0.3),
    }));
    addBurst(d, sr, 0.01, { type: 'hp', f: 2500, attack: 0.02, decay: 0.08, gain: 0.12, gen: rnd });
  } },
  // a round into asphalt or concrete: a hard crack, a chip ring, grit spraying out
  impactHard: { seconds: 0.5, variants: 5, make([d], sr, rnd) {
    addBurst(d, sr, 0, { type: 'hp', f: 2200, attack: 0.0002, decay: 0.004, gain: 1, gen: rnd, drive: 2.5 });
    const k = rnd.range(0.9, 1.12);
    addModes(d, sr, 0.0005, [[880 * k, 0.012, 0.45], [1720 * k, 0.008, 0.3], [3150 * k, 0.005, 0.2]]);
    addThump(d, sr, 0, { f: 220, f2: 110, glide: 0.008, decay: 0.015, gain: 0.4 });
    scatter(rnd, 16, 0.004, 0.3, 1.8, (t, i, u) => addModes(d, sr, t, [[rnd.range(2200, 6500), 0.004, (1 - u) * 0.2]]));
    addBurst(d, sr, 0.003, { type: 'hp', f: 4500, attack: 0.004, decay: 0.03, gain: 0.25, gen: rnd });
  } },
  // a round into water: a plop that rises, the splash, droplets falling back
  impactWater: { seconds: 0.9, variants: 5, make([d], sr, rnd) {
    const n = Math.floor(0.05 * sr), f0 = rnd.range(380, 520);
    let ph = 0;
    for (let i = 0; i < n; i++) { const t = i / sr; ph += TAU * f0 * (1 + 2.2 * t / 0.05) / sr; d[i] += Math.sin(ph) * ad(t, 0.002, 0.014) * 0.7; }
    addBurst(d, sr, 0.002, { type: 'bp', f: rnd.range(1300, 1900), q: 0.7, attack: 0.003, decay: 0.07, gain: 0.8, gen: rnd });
    addBurst(d, sr, 0, { type: 'lp', f: 400, attack: 0.002, decay: 0.03, gain: 0.5, gen: rnd });
    scatter(rnd, 24, 0.08, 0.7, 1.3, (t, k, u) => {
      addDrop(d, sr, t, { f: rnd.range(900, 3000), dur: 0.015, attack: 0.0008, decay: 0.004, gain: (1 - u) * 0.25 });
    });
  } },
  // a round into snow: muffled pff, a soft thump, powder settling
  impactSnow: { seconds: 0.6, variants: 4, make([d], sr, rnd) {
    addBurst(d, sr, 0, { type: 'lp', f: rnd.range(800, 1100), q: 0.6, attack: 0.002, decay: 0.03, gain: 0.8, gen: rnd });
    addThump(d, sr, 0, { f: 95, f2: 50, glide: 0.01, decay: 0.03, gain: 0.5 });
    addBurst(d, sr, 0.01, { type: 'hp', f: 3000, attack: 0.03, decay: 0.12, gain: 0.15, gen: rnd });
    addGrains(d, sr, rnd, 14, 0.01, 0.2, 1, (u) => ({ type: 'bp', f: rnd.range(2000, 3200), q: 4, attack: 0.001, decay: 0.004, gain: (1 - u) * 0.2 }));
  } },
  // round off steel or stone: spark ping and a whizz
  ricochet: { seconds: 0.6, variants: 4, make([d], sr, rnd) {
    addBurst(d, sr, 0, { type: 'hp', f: 2500, attack: 0.0003, decay: 0.004, gain: 0.8, gen: rnd });
    const f = rnd.range(2400, 3800);
    addModes(d, sr, 0.002, [[f, 0.05, 0.3], [f * 1.48, 0.035, 0.2]]);
    const bq = new Biquad(sr);
    const n = Math.floor(0.4 * sr), f0 = rnd.range(4500, 6000);
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      if ((i & 31) === 0) bq.set('bp', f0 * (1 - 0.55 * t / 0.4), 8);
      d[i + Math.floor(0.01 * sr)] += bq.run(rnd()) * ad(t, 0.03, 0.08) * 0.9;
    }
  } },
};

/**
 * @param {{E: object, S: object, space: object}} ctx engine, SOUND and the place
 */
export function createWeapons({ E, S, space }) {
  const W = S.weapons, cannon = createCannon({ E, S }), guns = createMainGuns({ E, S });
  let mode = 'mech', tickAt = -1, critAt = -1, breakAt = -1; // when the last confirm, weak-point hit and weak-point kill were heard

  function pilotShot() {
    const v = E.voice({ prio: W.prio, bus: 'weapons', len: 0.3, er: 0.8, wet: 1 });
    if (!v) return;
    E.sample(v, 'pistolCrack', v.t, { gain: W.pilot.crack });
    E.sample(v, 'pistolBlast', v.t, { gain: W.pilot.body, rate: 1.9 });
    E.sample(v, 'subThump', v.t, { gain: W.pilot.sub, rate: 2.2 });
  }

  function rocketSalvo(count, interval) {
    const v = E.voice({ prio: W.prio, bus: 'weapons', len: count * interval + 1.4, er: 0.8, wet: 1 });
    if (!v) return;
    for (let i = 0; i < count; i++) {
      const at = v.t + i * interval, pan = (i % 2 ? 1 : -1) * W.rocketPan;
      E.sample(v, 'rocketIgnite', at, { gain: W.rocket.ignite, pan });
      const h = E.sample(v, 'rocketWhoosh', at, { gain: W.rocket.whoosh, pan, lp: 7000 });
      h.f.frequency.setValueAtTime(7000, at);
      h.f.frequency.exponentialRampToValueAtTime(900, at + 1.1); // the rocket races away
    }
  }

  /** A round striking the ground where the crosshair pointed: by surface, heavier for the cannon. */
  function groundHit(ev) {
    const G = W.ground, [name, rate] = G.surfaces[space.surfaceAt(ev.x, ev.y)] || G.surfaces.dirt;
    const heavy = mode === 'mech', k = heavy ? 1 : G.pilot;
    const v = E.voice({ x: ev.x, y: ev.y, range: S.ranges.small, prio: 1, len: 0.4, er: 0.3 });
    if (!v) return;
    E.sample(v, name, v.t, { gain: G.gain * k, rate: rate * (heavy ? 1 : G.pilotRate) });
    if (heavy) E.sample(v, 'subThump', v.t, { gain: G.sub, rate: 2.2 });
  }

  /** Weak point: a hard snap on the body and a bright double tick in the helmet, on top of the normal hit. */
  function crit(ev, mine) {
    const C = W.crit, now = E.ac.currentTime;
    if (now - critAt < C.gap) return;
    critAt = now;
    if (mine) {
      const u = E.voice({ bus: 'ui', prio: 5, len: 0.15 });
      if (u) E.sample(u, 'critTick', u.t, { gain: C.tick, vary: 0.01 });
    }
    const v = E.voice({ x: ev.x, y: ev.y, range: S.ranges.small, prio: mine ? 4 : 2, len: 0.4, er: 0.3 });
    if (v) E.sample(v, 'critCrack', v.t, { gain: C.crack });
  }

  return {
    /** Every frame; p: the player. */
    update(p) { mode = p.mode; cannon.update(p); guns.update(p); },
    clear() { cannon.clear(); guns.clear(); },
    on: {
      shot(ev) {
        if (ev.mode !== 'mech') pilotShot();
        else if (W.guns[ev.gun]) guns.shot(ev.gun, ev.side);
        else cannon.shot(ev.side);
      },
      rocketSalvo(ev) {
        const r = PLAYER.mech.rockets;
        rocketSalvo(ev.count ?? r.count, r.interval);
      },
      ignite(ev) {
        const v = E.voice({ x: ev.x, y: ev.y, range: S.ranges.medium, prio: 1.5, bus: 'weapons', len: 0.6, er: 0.3, yields: true });
        if (v) E.sample(v, 'igniteWhoof', v.t, { gain: W.ignite });
      },
      hit(ev) {
        if (ev.ground) return groundHit(ev);
        if (ev.wall) {
          const v = E.voice({ x: ev.x, y: ev.y, range: S.ranges.small, prio: 1, len: 0.6, er: 0.3 });
          if (v) E.sample(v, Math.random() < W.ricochetChance ? 'ricochet' : 'chipStone', v.t, { gain: W.wallHit });
          return;
        }
        const mine = ev.owner === 'player', dull = ev.bounce ? W.bounce : ev.part ? W.part : null;
        if (mine && E.ac.currentTime - tickAt > W.tickGap) { // the confirm tick is duller the less got through: the ear learns shell from flesh from weak point
          tickAt = E.ac.currentTime;
          const u = E.voice({ bus: 'ui', prio: 4, len: 0.1 });
          if (u) E.sample(u, 'hitTick', u.t, dull ? { gain: W.hitTick * dull.tick, rate: dull.tickRate } : { gain: W.hitTick });
        }
        const v = E.voice({ x: ev.x, y: ev.y, range: S.ranges.small, prio: mine ? 3 : 1, len: ev.bounce ? 0.6 : 0.25, er: 0.2 });
        if (v && ev.bounce) E.sample(v, 'ricochet', v.t, { gain: mine ? dull.ring : dull.others, rate: dull.rate });
        else if (v) E.sample(v, 'chitinHit', v.t, { gain: (mine ? W.hit : W.hit * 0.6) * (dull ? dull.body : 1) });
        if (ev.crit) crit(ev, mine);
      },
      kill(ev) { // a weak-point kill breaks the shell open
        if (!ev.crit || E.ac.currentTime - breakAt < W.crit.gap) return;
        breakAt = E.ac.currentTime;
        const v = E.voice({ x: ev.x, y: ev.y, range: S.ranges.small, prio: 3, len: 0.8, er: 0.3 });
        if (!v) return;
        E.sample(v, 'critCrack', v.t, { gain: W.crit.kill, rate: 0.75 });
        E.sample(v, 'crunchBig', v.t + 0.01, { gain: W.crit.kill * 0.8, rate: 1.25 });
      },
    },
  };
}
