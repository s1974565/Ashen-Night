// The guns of the allied machines, and the rocket turret's launcher. Each shot is one sample with everything baked in (crack, chest
// body, mechanism, first slap off the ground). Guns of a kind that stand near each other share one lasting voice and one stream of
// shots, so forty machines cost a handful of voices: a crowd sounds denser and wider, not louder and louder. With distance the
// shots give way to dull thuds of body and echo, and one rolling tail per burst fills the air between them.
import { addBurst, addGrains, addThump, addModes, brownGen, pinkGen, Biquad, onePole, wander, ad, press } from './dsp.js';
import { smoothstep, TAU } from '../core/math.js';
import { LOW, mono } from './synth.js';

/** A bolt, breech or feed knocking at time `at`: metal modes [[Hz, decay s, gain]...] with a dry contact click. */
function knock(d, sr, rnd, at, modes, gain) {
  const k = rnd.range(0.94, 1.06);
  addModes(d, sr, at, modes.map(([f, tau, g]) => [f * k, tau, g]), gain);
  addBurst(d, sr, at, { type: 'hp', f: 3000, attack: 0.0002, decay: 0.0025, gain: gain * 0.4, gen: rnd });
}

/** The first echo off the ground and the nearest wall, right behind a shot. */
function slap(d, sr, rnd, at, f, decay, gain) {
  addBurst(d, sr, at * rnd.range(0.88, 1.14), { type: 'bp', f: f * rnd.range(0.88, 1.14), q: 0.6, attack: 0.004, decay, gain, gen: rnd });
}

/** Generated samples for this module. */
export const GUN_SAMPLES = {
  // trooper: a light, quick machine gun, a snap and a short knock from the chest
  trooperShot: mono(0.2, 6, (d, sr, rnd) => {
    addBurst(d, sr, 0, { type: 'hp', f: rnd.range(2700, 3500), attack: 0.0001, decay: 0.0032, gain: 0.8, gen: rnd, drive: 2.5 });
    addBurst(d, sr, 0.0003, { type: 'bp', f: rnd.range(1100, 1500), q: 0.9, attack: 0.0003, decay: 0.011, gain: 0.7, gen: rnd, drive: 2 });
    addBurst(d, sr, 0, { type: 'lp', f: 950, f2: 260, q: 0.8, attack: 0.001, decay: 0.028, gain: 1.4, gen: rnd, drive: 2.5 });
    addThump(d, sr, 0, { f: rnd.range(280, 340), f2: rnd.range(140, 190), glide: 0.012, decay: rnd.range(0.02, 0.028), gain: 0.7, drive: 1.6 });
    knock(d, sr, rnd, 0.026, [[1450, 0.008, 0.5], [2600, 0.006, 0.3]], 0.22);
    slap(d, sr, rnd, 0.07, 620, 0.026, 0.22);
    press(d, 2.2);
  }),
  // proxy: a precise, faster gun, a hard dry edge on every round and a clean ring of the action
  proxyShot: mono(0.22, 5, (d, sr, rnd) => {
    for (const [t, g] of [[0, 0.9], [0.0012, 0.6]]) {
      addBurst(d, sr, t, {
        type: 'hp', f: rnd.range(3300, 4100), attack: 0.0001, decay: 0.0024, gain: g, gen: rnd, drive: 3,
      });
    }
    addBurst(d, sr, 0.0004, { type: 'bp', f: rnd.range(1700, 2200), q: 1.1, attack: 0.0003, decay: 0.009, gain: 0.7, gen: rnd, drive: 2 });
    addBurst(d, sr, 0, { type: 'lp', f: 1300, f2: 240, q: 0.8, attack: 0.001, decay: 0.032, gain: 1.4, gen: rnd, drive: 2.5 });
    addThump(d, sr, 0, { f: rnd.range(250, 290), f2: rnd.range(112, 140), glide: 0.013, decay: rnd.range(0.026, 0.034), gain: 0.8, drive: 1.8 });
    knock(d, sr, rnd, 0.03, [[2350, 0.013, 0.4], [3900, 0.008, 0.25]], 0.18);
    slap(d, sr, rnd, 0.08, 520, 0.03, 0.22);
    press(d, 2.4);
  }),
  // walker: a heavy gun, a deep slug with the breech and the feed chain behind it
  walkerShot: mono(0.32, 6, (d, sr, rnd) => {
    addBurst(d, sr, 0, { type: 'hp', f: 2100, attack: 0.0003, decay: 0.0048, gain: 0.85, gen: rnd, drive: 2.5 });
    addBurst(d, sr, 0.0005, { type: 'bp', f: rnd.range(750, 1000), q: 0.9, attack: 0.0006, decay: 0.018, gain: 0.8, gen: rnd, drive: 2.5 });
    addBurst(d, sr, 0, { type: 'lp', f: 1300, f2: 260, q: 0.8, attack: 0.001, decay: 0.045, gain: 5, gen: rnd, drive: 2.5 });
    addThump(d, sr, 0, { f: rnd.range(185, 225), f2: rnd.range(74, 98), glide: 0.018, decay: rnd.range(0.038, 0.05), gain: 0.95, drive: 2 });
    knock(d, sr, rnd, 0.034, [[430, 0.02, 0.5], [980, 0.014, 0.4], [1620, 0.009, 0.3]], 0.3);
    slap(d, sr, rnd, 0.1, 380, 0.045, 0.28);
    press(d, 2.8);
  }, LOW),
  // a rocket leaving its tube: the hollow thump of the charge, back-blast, then the motor catching with a crackle
  launcherShot: mono(0.95, 3, (d, sr, rnd) => {
    addThump(d, sr, 0, { f: rnd.range(190, 220), f2: rnd.range(88, 100), glide: 0.028, decay: 0.075, gain: 0.9, drive: 2.2 });
    addBurst(d, sr, 0, { type: 'bp', f: rnd.range(1100, 1500), q: 0.7, attack: 0.0004, decay: 0.014, gain: 0.8, gen: rnd, drive: 3 });
    addModes(d, sr, 0.002, [[136, 0.08, 0.25], [262, 0.08, 0.36], [401, 0.06, 0.3], [775, 0.03, 0.14]]); // tube
    addBurst(d, sr, 0.004, { type: 'lp', f: 1700, f2: 300, q: 0.7, attack: 0.006, decay: 0.12, gain: 1.1, gen: rnd, drive: 2 });
    addBurst(d, sr, 0.05, { type: 'bp', f: 2600, f2: 1100, q: 0.8, attack: 0.02, decay: 0.12, gain: 0.55, gen: rnd, drive: 1.5 });
    addGrains(d, sr, rnd, 16, 0.05, 0.32, 1.4, (u) => ({ type: 'hp', f: 3200, attack: 0.0002, decay: 0.003, gain: (1 - u) * 0.35 }));
    slap(d, sr, rnd, 0.17, 420, 0.1, 0.3);
  }, LOW),
  // a tank's cannon: a hard muzzle blast that falls from bright to dark, a full, pressed body of noise over a thump that drops too fast to have a pitch,
  // then the echo of open air. All noise: anything that rings turns it into a bell. A shell that lands is deeper, longer, and shakes the ground
  tankShot: mono(1.3, 3, (d, sr, rnd) => {
    const pink = pinkGen(rnd), brown = brownGen(rnd), k = rnd.range(0.93, 1.07);
    addBurst(d, sr, 0, { type: 'lp', f: 9000 * k, f2: 420, q: 0.6, attack: 0.0002, decay: 0.026, gain: 1.6, gen: rnd, drive: 3 });
    addBurst(d, sr, 0, { type: 'bp', f: 900 * k, f2: 260, q: 0.4, attack: 0.0006, decay: 0.05, gain: 3.5, gen: pink, drive: 2.5 });
    addBurst(d, sr, 0, { type: 'bp', f: 210 * k, f2: 95, q: 0.4, attack: 0.0015, decay: 0.13, gain: 20, gen: pink, drive: 3 });
    addThump(d, sr, 0, { f: 210 * k, f2: 42, glide: 0.03, attack: 0.001, decay: 0.13, gain: 2.2, drive: 2.5 });
    press(d, 3.2);
    const air = onePole(sr, 1500), soft = onePole(sr, 1500), swell = wander(rnd, sr, 9), echoes = [[0, 0.03, 0.19, 1], [rnd.range(0.17, 0.2), 0.02, 0.16, 0.8], [rnd.range(0.36, 0.44), 0.02, 0.16, 0.45]];
    for (let i = 0; i < d.length; i++) {
      const t = i / sr;
      if ((i & 255) === 0) for (const lp of [air, soft]) lp.setF(1500 * Math.exp(-t * 1.6) + 160);
      let level = 0;
      for (const [at, attack, decay, gain] of echoes) level += gain * ad(t - at, attack, decay);
      d[i] += soft(air(pink() * 2.2 + brown() * 0.25)) * level * (0.6 + 0.8 * swell()) * 0.41;
    }
  }),
  // any of them far off: no snap left, a dull knock and its first echoes
  gunFar: mono(0.5, 4, (d, sr, rnd) => {
    addThump(d, sr, 0, { f: rnd.range(200, 250), f2: rnd.range(125, 160), glide: 0.02, attack: 0.003, decay: 0.045, gain: 0.55, drive: 1.4 });
    addBurst(d, sr, 0, { type: 'lp', f: 900, f2: 240, q: 0.7, attack: 0.003, decay: 0.055, gain: 1.4, gen: rnd, drive: 2 });
    slap(d, sr, rnd, 0.1, 460, 0.06, 0.6);
    slap(d, sr, rnd, 0.21, 380, 0.08, 0.4);
  }, LOW),
  // the air after a burst: overlapping echoes off ground and walls sinking into a soft roll
  gunTail: mono(1.5, 4, (d, sr, rnd) => {
    const pink = pinkGen(rnd), body = new Biquad(sr).set('bp', 330, 0.5), dark = onePole(sr, 1500);
    for (let i = 0; i < d.length; i++) {
      const t = i / sr;
      if ((i & 255) === 0) dark.setF(1700 * Math.exp(-t * 2.2) + 220);
      d[i] = dark(body.run(pink())) * ad(t, 0.05, 0.3) * 2.4;
    }
    addGrains(d, sr, rnd, 9, 0.06, 0.62, 1.2, (u) => ({
      type: 'bp', f: rnd.range(260, 780) * (1 - 0.4 * u), q: 0.7, attack: 0.008, decay: rnd.range(0.04, 0.08), gain: 0.55 * (1 - 0.7 * u),
    }));
  }, { ...LOW, fadeOut: 0.2 }),
  // a machine rearming itself: the drum unlocks, a servo turns it on, the feed seats and the bolt cycles
  drumSwap: mono(1.1, 3, (d, sr, rnd) => {
    knock(d, sr, rnd, 0.01, [[980, 0.014, 0.5], [2300, 0.009, 0.4]], 0.6);
    const motor = new Biquad(sr).set('bp', 1500, 1.5), f0 = rnd.range(230, 290), len = rnd.range(0.42, 0.52);
    let ph = 0;
    for (let i = Math.floor(0.07 * sr), j = 0; j < len * sr; i++, j++) {
      const u = j / (len * sr);
      ph += TAU * f0 * (1 + 1.4 * Math.sin(Math.PI * u)) / sr;
      d[i] += (Math.sin(ph) * 0.3 + Math.sin(ph * 3) * 0.12 + motor.run(rnd()) * 0.35) * Math.sin(Math.PI * u) ** 0.5 * 0.6;
    }
    for (let k = 0; k < 5; k++) knock(d, sr, rnd, 0.12 + k * len / 5.5, [[1750, 0.006, 0.5], [3100, 0.004, 0.3]], 0.22); // chambers passing
    knock(d, sr, rnd, len + 0.14, [[520, 0.022, 0.6], [1250, 0.014, 0.45], [2700, 0.008, 0.3]], 1);
    addThump(d, sr, len + 0.14, { f: 210, f2: 120, glide: 0.01, decay: 0.03, gain: 0.7 });
    knock(d, sr, rnd, len + 0.24, [[880, 0.014, 0.5], [2050, 0.01, 0.4]], 0.7);
  }),
  // the launcher: a rocket scraping down the tube, seating with a hollow clunk, the latch
  tubeLoad: mono(1.5, 2, (d, sr, rnd) => {
    const grit = new Biquad(sr).set('bp', 950, 1.1), tube = new Biquad(sr).set('bp', 270, 3), stutter = onePole(sr, 24);
    for (let i = Math.floor(0.12 * sr); i < 0.75 * sr; i++) {
      const u = (i / sr - 0.12) / 0.63, w = rnd();
      d[i] += (grit.run(w) * 0.5 + tube.run(w)) * Math.sin(Math.PI * u) * Math.min(1, Math.abs(stutter(rnd())) * 14);
    }
    addThump(d, sr, 0.78, { f: 190, f2: 105, glide: 0.015, decay: 0.05, gain: 0.8 });
    knock(d, sr, rnd, 0.78, [[262, 0.06, 0.6], [401, 0.045, 0.5], [1150, 0.018, 0.35]], 0.8);
    knock(d, sr, rnd, 1.06, [[1350, 0.016, 0.5], [2650, 0.011, 0.4], [4400, 0.007, 0.25]], 0.8);
  }, LOW),
};

/**
 * @param {{E: object, S: object}} ctx engine and SOUND
 */
export function createGuns({ E, S }) {
  const G = S.squad.fire;
  const groups = []; // guns of a kind firing side by side: {kind, x, y, h: their voice, shotAt, next, tailAt, flyAt}
  let crowd = 0, crowdAt = 0;

  /** How far one more shot is turned down: by the loudness of the last moments, so eight guns sound like more than one but not like eight. */
  function ease(now, loudness) {
    crowd = crowd * Math.exp((crowdAt - now) / G.crowd.window) + loudness;
    crowdAt = now;
    return Math.max(1, crowd / G.crowd.free) ** -G.crowd.ease;
  }

  /** The group a gun of `kind` at (x, y) belongs to, opened if there is room for one more; otherwise the nearest of its kind, or null. */
  function groupAt(kind, x, y) {
    let best = null, reach = Infinity, same = 0;
    for (const g of groups) {
      if (g.kind !== kind) continue;
      same++;
      const d = Math.hypot(g.x - x, g.y - y);
      if (d < reach) { reach = d; best = g; }
    }
    if (reach < G.groups.join || same >= G.groups.perKind || groups.length >= G.groups.max) return best;
    const row = S.squad.guns[kind];
    const h = E.stream({ x, y, range: S.ranges[row.range], prio: G.prio, yields: true, bus: 'guns', er: G.er });
    if (!h) return best;
    best = { kind, x, y, h, shotAt: 0, next: 0, tailAt: -1, flyAt: -1 };
    groups.push(best);
    return best;
  }

  /**
   * A cannon: every shot in a voice of its own, which no crowd of small arms turns down or keeps out, while those step back.
   * From afar it is the same sound, only quieter.
   */
  function cannon(row, x, y, d) {
    const v = E.voice({ x, y, range: S.ranges[row.range], prio: row.prio, len: 1.4, lag: true, er: G.er, wet: row.wet, occlusion: false });
    if (!v) return;
    v.lp.frequency.value = 20000;
    if (d < row.dip) E.dip('guns', G.dip.level, G.dip.hold);
    E.sample(v, row.shot, v.t, { gain: row.level, rate: row.rate, vary: G.vary / 2 });
  }

  /** One shot of gun `kind` (a row of SOUND.squad.guns) from (x, y). */
  function fire(kind, x, y) {
    const row = S.squad.guns[kind], now = E.ac.currentTime, d = Math.hypot(x - E.L.x, y - E.L.y);
    if (d > S.ranges[row.range] * G.earshot) return;
    if (row.prio) { cannon(row, x, y, d); return; }
    const g = groupAt(kind, x, y);
    if (!g || !E.alive(g.h)) return;
    const { v } = g.h;
    g.shotAt = now;
    v.x = g.x += (x - g.x) * G.groups.drift;
    v.y = g.y += (y - g.y) * G.groups.drift;
    if (now < g.next) return;
    const gap = row.gap ?? G.gap;
    g.next = now + gap * (0.7 + 0.6 * Math.random());
    const at = now + S.voices.leadIn + Math.random() * gap * G.jitter, far = smoothstep(G.far.from, G.far.full, d);
    const level = row.level * ease(now, v.spat.gain.value * row.level);
    if (Math.random() < far) E.sample(v, 'gunFar', at, { gain: level * G.far.gain, rate: row.farRate });
    else E.sample(v, row.shot, at, { gain: level, rate: row.rate, vary: G.vary });
    if (row.whoosh && now - g.flyAt > G.whoosh.gap) {
      g.flyAt = now;
      const { f } = E.sample(v, 'rocketWhoosh', at + G.whoosh.delay, { gain: level * row.whoosh, lp: G.whoosh.cut[0] });
      f.frequency.setValueAtTime(G.whoosh.cut[0], at);
      f.frequency.exponentialRampToValueAtTime(G.whoosh.cut[1], at + G.whoosh.away); // the rocket races away
    }
    if (now - g.tailAt < G.tail.gap) return;
    g.tailAt = now;
    E.sample(v, 'gunTail', at, { gain: level * row.tail * (1 + far * G.tail.far), rate: row.farRate });
  }

  /** Every frame: groups that fell silent give their voice back once the echo is gone. */
  function update() {
    for (let i = groups.length - 1; i >= 0; i--) {
      const g = groups[i];
      if (E.alive(g.h) && E.ac.currentTime - g.shotAt < G.groups.rest) continue;
      E.stopLoop(g.h, G.groups.fade);
      groups.splice(i, 1);
    }
  }

  return { fire, update, clear() { for (const g of groups) E.stopLoop(g.h, G.groups.fade); groups.length = 0; } };
}
