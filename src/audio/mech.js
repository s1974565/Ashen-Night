// The player's body: mech footfalls by surface (sub weight + material + frame clank + hydraulics), servo whine when
// turning, reactor hum with speed, cockpit alarms on low armour, dash thrusters and what they ram, eject and embark sequences, hull hits
// from a direction. On foot the pilot is small and exposed: light steps, a heartbeat when hurt, no cockpit shell.
import { PLAYER, SURFACE } from '../config/index.js';
import { addBurst, addGrains, addDrop, addThump, addModes, brownGen, Biquad, wander, ad, scatter } from './dsp.js';
import { clamp, angleDiff, lerp, TAU } from '../core/math.js';
import { healthStage } from '../core/health.js';
import { LOW, mono } from './synth.js';

/** Generated samples for this module. */
export const MECH_SAMPLES = {
  mechStep: mono(1, 4, (d, sr, rnd) => {
    addThump(d, sr, 0, { f: rnd.range(58, 66), f2: 30, glide: 0.05, attack: 0.004, decay: 0.2, gain: 1, drive: 2 });
    addBurst(d, sr, 0, { type: 'bp', f: rnd.range(220, 280), q: 1.2, attack: 0.002, decay: 0.05, gain: 0.6, gen: rnd, drive: 1.5 });
  }, LOW),
  stepAsh: mono(0.5, 4, (d, sr, rnd) => {
    addBurst(d, sr, 0, { type: 'lp', f: 1500, attack: 0.003, decay: 0.05, gain: 0.7, gen: rnd });
    addGrains(d, sr, rnd, 30, 0.005, 0.15, 1.3, (u) => ({ type: 'bp', f: rnd.range(1500, 4000), q: 1, attack: 0.0004, decay: 0.003, gain: (1 - u) * 0.3 }));
    addBurst(d, sr, 0.02, { type: 'hp', f: 3500, attack: 0.03, decay: 0.1, gain: 0.15, gen: rnd }); // ash puff
  }),
  stepEarth: mono(0.5, 4, (d, sr, rnd) => {
    addBurst(d, sr, 0, { type: 'lp', f: 650, attack: 0.002, decay: 0.04, gain: 0.9, gen: rnd });
    addGrains(d, sr, rnd, 25, 0.01, 0.18, 1.2, (u) => ({ type: 'hp', f: rnd.range(3000, 6000), attack: 0.001, decay: 0.006, gain: (1 - u) * 0.25 })); // grass
  }),
  stepHard: mono(0.5, 4, (d, sr, rnd) => {
    addBurst(d, sr, 0, { type: 'hp', f: 1800, attack: 0.0003, decay: 0.006, gain: 0.7, gen: rnd, drive: 2 });
    addModes(d, sr, 0, [[rnd.range(280, 340), 0.03, 0.5], [rnd.range(680, 760), 0.02, 0.3], [1500, 0.01, 0.15]]);
    scatter(rnd, 10, 0.01, 0.25, 1.5, (t, k, u) => addModes(d, sr, t, [[rnd.range(1800, 4500), 0.006, (1 - u) * 0.15]])); // grit
  }),
  stepCrunch: mono(0.5, 4, (d, sr, rnd) => {
    addGrains(d, sr, rnd, 70, 0, 0.16, 1.2, (u) => ({
      type: 'bp', f: rnd.range(900, 4000), q: 1.2, attack: 0.0004, decay: 0.004, gain: (1 - u * 0.7) * rnd.range(0.2, 0.7),
    }));
    addBurst(d, sr, 0, { type: 'lp', f: 800, attack: 0.002, decay: 0.03, gain: 0.5, gen: rnd });
  }),
  stepSnow: mono(0.5, 4, (d, sr, rnd) => {
    addBurst(d, sr, 0, { type: 'lp', f: 1200, attack: 0.01, decay: 0.05, gain: 0.6, gen: rnd });
    // squeak
    addGrains(d, sr, rnd, 40, 0.01, 0.2, 1, (u) => ({
      type: 'bp', f: rnd.range(2200, 3200), q: 4, attack: 0.001, decay: 0.005, gain: (1 - u) * 0.4,
    }));
  }),
  stepWet: mono(0.6, 4, (d, sr, rnd) => {
    const lp = new Biquad(sr).set('lp', 700, 1.5), wob = wander(rnd, sr, 30);
    for (let i = 0; i < Math.floor(0.25 * sr); i++) d[i] += lp.run(rnd()) * ad(i / sr, 0.01, 0.06) * (0.5 + wob());
    scatter(rnd, 8, 0.02, 0.25, 1, (t) => addModes(d, sr, t, [[rnd.range(250, 700), 0.012, 0.3]]));
    addThump(d, sr, 0.16, { f: 420, f2: 180, glide: 0.01, decay: 0.015, gain: 0.3 }); // suction pop
  }),
  stepSplash: mono(0.8, 4, (d, sr, rnd) => {
    addBurst(d, sr, 0, { type: 'bp', f: rnd.range(1200, 1800), q: 0.7, attack: 0.002, decay: 0.08, gain: 0.9, gen: rnd });
    addThump(d, sr, 0, { f: 150, f2: 70, glide: 0.02, decay: 0.05, gain: 0.4 });
    scatter(rnd, 30, 0.03, 0.6, 1.4, (t, k, u) => addDrop(d, sr, t, { f: rnd.range(700, 2400), rise: 0.8, dur: 0.02, decay: 0.005, gain: (1 - u) * 0.3 }));
  }),
  stepIce: mono(0.5, 4, (d, sr, rnd) => {
    addBurst(d, sr, 0, { type: 'hp', f: 3000, attack: 0.0002, decay: 0.005, gain: 0.8, gen: rnd });
    addModes(d, sr, 0, [[rnd.range(1800, 2400), 0.06, 0.3], [rnd.range(3500, 4200), 0.04, 0.2]]);
    addBurst(d, sr, 0.02, { type: 'hp', f: 5000, attack: 0.02, decay: 0.08, gain: 0.15, gen: rnd }); // slide
  }),
  stepMetal: mono(1, 4, (d, sr, rnd) => {
    const k = rnd.range(0.9, 1.1);
    addModes(d, sr, 0, [[86 * k, 0.5, 0.5], [141 * k, 0.4, 0.35], [233 * k, 0.3, 0.25], [372 * k, 0.2, 0.2], [940 * k, 0.06, 0.15]]);
    addBurst(d, sr, 0, { type: 'bp', f: 1100, q: 1, attack: 0.0005, decay: 0.01, gain: 0.5, gen: rnd });
  }),
  frameClank: mono(0.45, 4, (d, sr, rnd) => {
    const k = rnd.range(0.92, 1.08);
    addModes(d, sr, 0, [[182 * k, 0.08, 0.3], [413 * k, 0.06, 0.25], [961 * k, 0.04, 0.2], [1704 * k, 0.03, 0.15]]);
  }),
  hydraulic: mono(0.9, 4, (d, sr, rnd) => {
    addModes(d, sr, 0, [[rnd.range(2800, 3400), 0.008, 0.4]]); // valve
    addBurst(d, sr, 0.01, { type: 'hp', f: rnd.range(2600, 3400), attack: 0.03, decay: 0.12, gain: 0.7, gen: rnd });
    addBurst(d, sr, 0.01, { type: 'bp', f: 6000, q: 2, attack: 0.03, decay: 0.08, gain: 0.3, gen: rnd });
  }),
  // electric drive whine of the torso servos
  servoLoop: { seconds: 2, loop: 0.1, peak: 0.8, make([d], sr, rnd) {
    const gear = new Biquad(sr).set('bp', 1900, 3), wob = wander(rnd, sr, 5);
    for (let i = 0; i < d.length; i++) {
      const t = i / sr, f = 340 * (1 + 0.01 * (wob() - 0.5));
      d[i] = Math.sin(TAU * f * t) * 0.4 + Math.sin(TAU * f * 2 * t) * 0.25 + Math.sin(TAU * f * 3.02 * t) * 0.12 + gear.run(rnd()) * 0.35;
    }
  } },
  reactorHum: { ...LOW, seconds: 3, loop: 0.3, peak: 0.8, make([d], sr, rnd) {
    const fan = new Biquad(sr).set('bp', 620, 1.5), brown = brownGen(rnd), lo = new Biquad(sr).set('lp', 120, 0.7);
    for (let i = 0; i < d.length; i++) {
      const t = i / sr;
      d[i] = Math.sin(TAU * 46 * t) * 0.5 + Math.sin(TAU * 92.3 * t) * 0.3 + Math.sin(TAU * 138 * t) * 0.12 * (0.7 + 0.3 * Math.sin(TAU * 0.4 * t))
        + fan.run(rnd()) * 0.25 + lo.run(brown()) * 0.4;
    }
  } },
  alarmBeep: mono(0.5, 1, (d, sr) => {
    const bp = new Biquad(sr).set('bp', 1400, 0.8);
    for (let i = 0; i < d.length; i++) {
      const t = i / sr, f = t < 0.14 ? 880 : t < 0.28 ? 660 : 0;
      d[i] = f ? bp.run(Math.sign(Math.sin(TAU * f * t))) * (t % 0.14 < 0.12 ? 1 : 0) : 0;
    }
  }),
  dashBurst: mono(1, 3, (d, sr, rnd) => {
    const bp = new Biquad(sr), lo = new Biquad(sr).set('lp', 220, 0.7), brown = brownGen(rnd);
    for (let i = 0; i < d.length; i++) {
      const t = i / sr;
      if ((i & 31) === 0) bp.set('bp', 600 + 1400 * Math.min(1, t / 0.12) * Math.exp(-t * 2), 0.9);
      d[i] = (bp.run(rnd()) * 1.2 + lo.run(brown()) * 1.4) * ad(t, 0.015, 0.22);
    }
    addThump(d, sr, 0, { f: 140, f2: 55, glide: 0.02, decay: 0.08, gain: 0.7, drive: 2 });
  }),
  ejectBang: mono(0.8, 1, (d, sr, rnd) => {
    for (const t of [0, 0.045, 0.09]) addBurst(d, sr, t, { type: 'hp', f: 1500, attack: 0.0002, decay: 0.01, gain: 1, gen: rnd, drive: 3 });
    addThump(d, sr, 0, { f: 120, f2: 50, glide: 0.03, decay: 0.12, gain: 0.8 });
    addModes(d, sr, 0.12, [[310, 0.15, 0.3], [740, 0.1, 0.2]]); // canopy away
  }),
  seatRocket: mono(2, 1, (d, sr, rnd) => {
    const bp = new Biquad(sr);
    for (let i = 0; i < d.length; i++) {
      const t = i / sr;
      if ((i & 31) === 0) bp.set('bp', 400 + 1500 * Math.min(1, t / 0.6), 0.8);
      d[i] = bp.run(rnd()) * ad(t, 0.03, 0.6) * 1.3;
    }
  }),
  embarkSeq: mono(2.3, 1, (d, sr, rnd) => {
    addModes(d, sr, 0, [[96, 0.25, 0.5], [210, 0.18, 0.35], [520, 0.1, 0.2]]); // hatch
    addBurst(d, sr, 0, { type: 'lp', f: 900, attack: 0.001, decay: 0.03, gain: 0.6, gen: rnd });
    addBurst(d, sr, 0.3, { type: 'hp', f: 5000, attack: 0.05, decay: 0.15, gain: 0.35, gen: rnd }); // seals
    const lp = new Biquad(sr);
    let ph = 0;
    for (let i = Math.floor(0.5 * sr); i < Math.floor(2 * sr); i++) { // reactor spooling up
      const t = i / sr - 0.5, u = t / 1.5;
      if ((i & 63) === 0) lp.set('lp', 300 + 2500 * u, 1.5);
      ph = (ph + (70 + 830 * u * u) / sr) % 1;
      d[i] += lp.run(2 * ph - 1) * 0.35 * Math.sin(Math.PI * Math.min(1, u * 1.2)) ** 0.5;
    }
    for (const [t, f] of [[1.95, 1760], [2.05, 2349]]) addModes(d, sr, t, [[f, 0.05, 0.2]]); // HUD online
  }),
  hullHit: mono(1, 5, (d, sr, rnd) => {
    const k = rnd.range(0.85, 1.15);
    addBurst(d, sr, 0, { type: 'bp', f: 1200, q: 0.7, attack: 0.0003, decay: 0.015, gain: 1, gen: rnd, drive: 3 });
    addModes(d, sr, 0, [[312 * k, 0.25, 0.35], [497 * k, 0.18, 0.3], [781 * k, 0.12, 0.25], [1243 * k, 0.08, 0.2], [1987 * k, 0.05, 0.12]]);
    addThump(d, sr, 0, { f: 120, f2: 50, glide: 0.02, decay: 0.08, gain: 0.8, drive: 1.5 });
  }),
  fleshHit: mono(0.4, 4, (d, sr, rnd) => {
    addThump(d, sr, 0, { f: 110, f2: 60, glide: 0.02, decay: 0.05, gain: 0.9 });
    addBurst(d, sr, 0, { type: 'lp', f: 900, attack: 0.001, decay: 0.03, gain: 0.6, gen: rnd });
    addBurst(d, sr, 0.005, { type: 'hp', f: 2500, attack: 0.002, decay: 0.02, gain: 0.2, gen: rnd }); // cloth
  }),
  heartbeat: mono(0.8, 1, (d, sr) => {
    addThump(d, sr, 0, { f: 62, f2: 40, glide: 0.03, attack: 0.008, decay: 0.06, gain: 1 });
    addThump(d, sr, 0.24, { f: 58, f2: 38, glide: 0.03, attack: 0.008, decay: 0.05, gain: 0.7 });
  }),
};

/**
 * @param {{E: object, S: object, space: object}} ctx
 */
export function createMech({ E, S, space }) {
  const P = S.mech;
  let foot = 1, servo = null, hum = null, lastYaw = null, mode = null;
  let stage = 0, stageAt = 0, warnAt = 0; // how hurt the player is, since when, and when that sounds next

  const stepSample = (ev) => {
    let s = ev.surface;
    if (typeof s === 'number') s = SURFACE[s];
    if (!s) s = space.surfaceAt(ev.x, ev.y) || 'ash';
    return P.surfaces[s] || 'stepEarth';
  };

  function footstep(ev) {
    const mat = stepSample(ev);
    foot = -foot;
    if (ev.mode !== 'mech') {
      const v = E.voice({ prio: 3, len: 0.5, pan: foot * 0.12, er: 0.3 });
      if (v) E.sample(v, mat, v.t, { gain: P.pilotStep, rate: P.pilotRate });
      return;
    }
    const v = E.voice({ prio: 5, len: 1.1, pan: foot * P.stepPan, er: 0.9, wet: 0.8 });
    if (!v) return;
    E.sample(v, 'mechStep', v.t, { gain: P.step });
    E.sample(v, mat, v.t + 0.005, { gain: P.material });
    E.sample(v, 'frameClank', v.t + 0.02, { gain: P.clank });
    if (Math.random() < P.hydraulicChance) E.sample(v, 'hydraulic', v.t + 0.09, { gain: P.hydraulic });
  }

  function hurt(ev) {
    const pan = E.side(ev.fromX, ev.fromY) * P.hitPan, f = ev.frac || 0.05;
    const v = E.voice({ prio: 7, len: 1.1, pan, er: 0.3 });
    if (!v) return;
    const g = clamp(Math.sqrt(f / P.hurtRef), 0.35, 1.3);
    if (mode === 'mech') {
      E.sample(v, 'hullHit', v.t, { gain: P.hull * g });
      E.sample(v, 'subThump', v.t, { gain: P.hull * g * 0.3, rate: 1.1 });
      if (f > P.alarmHit) E.sample(v, 'alarmBeep', v.t + 0.12, { gain: P.alarm * 0.8, dur: 0.15 });
    } else {
      E.sample(v, 'fleshHit', v.t, { gain: P.flesh * g });
      E.sample(v, 'subThump', v.t, { gain: P.flesh * g * 0.5, rate: 1.6 });
    }
    if (f > P.muffleHit) E.muffle(clamp(f * 1.6, 0, 0.6), 0.8);
  }

  /** A take-off or landing: [sample, gain, rate] layers, and what the feet push off or meet, `force` as hard as a full jump. */
  function leap(ev, layers, force) {
    const v = E.voice({ prio: 6, len: 1.1, er: 0.9, wet: 0.5 }), k = Math.sqrt(force);
    if (!v) return;
    for (const [name, gain, rate] of layers[ev.mode] ?? []) E.sample(v, name, v.t, { gain: gain * k, rate });
    const pilot = ev.mode === 'pilot';
    E.sample(v, ev.height > 0 ? P.perch : stepSample(ev), v.t, { gain: (pilot ? P.pilotStep : P.material) * k, rate: pilot ? P.pilotRate : 1 });
  }

  /** Thrusters lift the mech once more in mid-air, or the pilot. */
  function thrust({ mode }) {
    const v = E.voice({ prio: 6, len: 1.4, er: 0.8 });
    if (v) for (const [name, gain, rate] of P.boost[mode]) E.sample(v, name, v.t, { gain, rate });
  }

  /** The dashing mech rams a machine. */
  function shove(ev) {
    const v = E.voice({ x: ev.x, y: ev.y, range: S.ranges.medium, prio: ev.blocked ? 6 : 4, len: 1.2, er: 0.5 });
    if (v) for (const [name, gain, rate] of P.shove[ev.blocked ? 'blocked' : 'light']) E.sample(v, name, v.t, { gain, rate });
  }

  /** The cockpit's alarm or the pilot's heart: at once when it gets worse, quicker by stage, and quieter once a stage has lasted. */
  function warn(world, now) {
    const was = stage, W = P.warning;
    stage = healthStage(world, was);
    if (stage !== was) stageAt = now;
    if (stage > was) warnAt = now;
    const { sample, stages } = W[mode] ?? {}, sound = stages?.[stage - 1];
    if (!sound || now < warnAt) return;
    warnAt = now + sound.every;
    const v = E.voice({ bus: 'ui', prio: 6, len: 0.8 });
    if (v) E.sample(v, sample, v.t, { gain: sound.gain * lerp(1, W.settle.to, clamp((now - stageAt - W.settle.after) / W.settle.over, 0, 1)), vary: 0 });
  }

  /** Loops and warnings that follow the player's state every frame. */
  function update(world, dt) {
    const p = world.player, now = E.ac.currentTime, seat = world.opening ? 'mech' : p.mode; // it falls with the player inside
    if (seat !== mode) {
      mode = seat;
      E.setCockpit(mode === 'mech');
    }
    const inMech = mode === 'mech';
    const yaw = E.L.yaw;
    const turn = lastYaw === null || dt <= 0 ? 0 : Math.abs(angleDiff(yaw, lastYaw)) / dt;
    lastYaw = yaw;
    const speed = Math.hypot(p.vx || 0, p.vy || 0) / PLAYER.mech.speed;
    if (!E.alive(servo)) servo = null;
    if (!E.alive(hum)) hum = null;
    if (inMech && !servo) servo = E.loop('servoLoop', { prio: 4, level: 0 });
    if (inMech && !hum) hum = E.loop('reactorHum', { prio: 4, level: P.hum });
    if (!inMech) { E.stopLoop(servo, 0.2); E.stopLoop(hum, 0.6); servo = hum = null; }
    if (servo) {
      const k = clamp(turn / P.servoFull, 0, 1);
      servo.v.spat.gain.setTargetAtTime(P.servo * (k * k + speed * 0.12), now, 0.05);
      servo.src.playbackRate.setTargetAtTime(0.8 + 0.45 * k, now, 0.08);
    }
    if (hum) {
      hum.v.spat.gain.setTargetAtTime(P.hum * (1 + speed * 0.5), now, 0.3);
      hum.src.playbackRate.setTargetAtTime(1 + speed * 0.06, now, 0.3);
    }
    warn(world, now);
  }

  return {
    update,
    get mode() { return mode; },
    clear() { E.stopLoop(servo, 0.2); E.stopLoop(hum, 0.4); servo = hum = null; mode = null; lastYaw = null; stage = 0; E.setCockpit(false); },
    on: {
      footstep, hurt, shove,
      jump: (ev) => (ev.boost ? thrust(ev) : leap(ev, P.jump, 1)),
      land: (ev) => leap(ev, P.land, ev.impact),
      dash(ev) {
        const v = E.voice({ prio: 6, len: 1, er: 0.8 });
        if (!v) return;
        if (ev.mode === 'mech') {
          E.sample(v, 'dashBurst', v.t, { gain: P.dash });
          E.sample(v, 'hydraulic', v.t + 0.25, { gain: P.hydraulic });
          E.sample(v, 'frameClank', v.t + 0.22, { gain: P.clank });
        } else E.noise(v, v.t, 0.2, { freq: 1500, type: 'bandpass', q: 2, peak: P.pilotDash, sweep: 0.4 });
      },
      eject() {
        const v = E.voice({ prio: 8, len: 2.2, er: 0.8 });
        if (!v) return;
        E.sample(v, 'ejectBang', v.t, { gain: P.eject });
        E.sample(v, 'seatRocket', v.t + 0.06, { gain: P.eject * 0.8 });
        E.sample(v, 'alarmBeep', v.t, { gain: P.alarm, dur: 0.3 });
        E.muffle(0.5, 1);
      },
      embark() {
        const v = E.voice({ prio: 7, len: 2.4 });
        if (v) E.sample(v, 'embarkSeq', v.t, { gain: P.embark, vary: 0 });
      },
    },
  };
}

