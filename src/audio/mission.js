// Mission beats outside the fight: side objectives (a sonar ping toward the objective, a done chime, a fail tone), perk
// picks (an offer shimmer, a pick confirm) and the free-play extraction: the radio call, a dropship heard far off that
// grows louder with doppler as it decelerates in, the landing roar, idle engines and pad pings while boarding, then the
// lift-off with the extracted stinger, or the ship leaving without you.
import { addBurst, addGrains, addThump, addModes, brownGen, Biquad, wander, ad, scatter } from './dsp.js';
import { clamp, lerp, smoothstep, TAU } from '../core/math.js';
import { LOW, mono } from './synth.js';

/** Bell-like note (modal partials) at time t. */
const chime = (d, sr, t, f, g, decay = 0.4) => addModes(d, sr, t, [[f, decay, g], [f * 2.01, decay * 0.5, g * 0.35], [f * 3.02, decay * 0.25, g * 0.12]]);

/** Generated samples for this module. */
export const MISSION_SAMPLES = {
  // sonar-like ping with its own echoes: "something over there needs you"
  sidePing: mono(1.6, 1, (d, sr) => {
    for (const [t, g] of [[0, 1], [0.21, 0.35], [0.42, 0.14]]) addModes(d, sr, t, [[1318, 0.32, 0.5 * g], [2637, 0.1, 0.12 * g], [659, 0.18, 0.15 * g]]);
  }),
  sideDone: mono(1.4, 1, (d, sr, rnd) => {
    [784, 988, 1319].forEach((f, i) => chime(d, sr, i * 0.09, f, 0.45 - i * 0.05, 0.5));
    scatter(rnd, 24, 0.2, 1, 1.4, (t, k, u) => addModes(d, sr, t, [[rnd.range(4000, 8000), 0.02, (1 - u) * 0.05]]));
  }),
  sideFail: mono(1, 1, (d, sr) => {
    const lp = new Biquad(sr).set('lp', 1600, 0.7);
    for (let i = 0; i < d.length; i++) {
      const t = i / sr, f = t < 0.22 ? 466 : 349, ph = (t * f) % 1;
      d[i] = lp.run(Math.abs(ph * 4 - 2) - 1) * (t < 0.22 ? ad(t, 0.006, 0.12) : ad(t - 0.22, 0.006, 0.28)) * 0.7;
    }
  }),
  // perk offer: a rising glassy arpeggio over a soft swell with sparkle
  perkShimmer: mono(1.6, 1, (d, sr, rnd) => {
    [1047, 1319, 1568, 1976, 2349, 2637].forEach((f, i) => chime(d, sr, i * 0.07, f, 0.16 + i * 0.015, 0.45));
    const bp = new Biquad(sr);
    for (let i = 0; i < d.length; i++) {
      const t = i / sr;
      if ((i & 31) === 0) bp.set('bp', 2500 + 3000 * Math.min(1, t / 0.6), 3);
      d[i] += bp.run(rnd()) * Math.sin(Math.PI * Math.min(1, t / 1.2)) * 0.1;
    }
    scatter(rnd, 40, 0.05, 1.3, 1.2, (t, k, u) => addModes(d, sr, t, [[rnd.range(5000, 10000), 0.015, (1 - u) * 0.06]]));
  }),
  // perk taken: a warm full chord struck once, with a low seat of weight under it
  perkPick: mono(1.4, 1, (d, sr, rnd) => {
    [523, 659, 784, 1047].forEach((f, i) => chime(d, sr, i * 0.012, f, 0.28, 0.7));
    addThump(d, sr, 0, { f: 140, f2: 70, glide: 0.02, decay: 0.08, gain: 0.5 });
    addBurst(d, sr, 0, { type: 'hp', f: 5000, attack: 0.0005, decay: 0.006, gain: 0.25, gen: rnd });
  }),
  // dropship engines: two turbine whines beating, broadband jet roar and a slow thrust throb
  dropshipEngine: { seconds: 3, loop: 0.25, peak: 0.8, make([d], sr, rnd) {
    const roar = new Biquad(sr).set('bp', 750, 0.6), low = new Biquad(sr).set('lp', 180, 0.7), hiss = new Biquad(sr).set('hp', 3500, 0.6);
    const brown = brownGen(rnd), gust = wander(rnd, sr, 1.5);
    for (let i = 0; i < d.length; i++) {
      const t = i / sr, throb = 0.8 + 0.2 * Math.sin(TAU * 7.5 * t), w = rnd();
      const whine = Math.sin(TAU * 1870 * t) * 0.12 + Math.sin(TAU * 1912 * t) * 0.1 + Math.sin(TAU * 3790 * t) * 0.05;
      d[i] = whine + roar.run(w) * 0.9 * (0.85 + 0.3 * gust()) + low.run(brown()) * 1.6 * throb + hiss.run(w) * 0.15;
    }
  } },
  // thrusters braking for the landing (or lifting off): a roar swelling and opening up, sub rumble, ground wash
  dropshipRoar: mono(3.4, 2, (d, sr, rnd) => {
    const brown = brownGen(rnd), lp = new Biquad(sr), sub = new Biquad(sr).set('lp', 90, 0.7), flutter = wander(rnd, sr, 12);
    for (let i = 0; i < d.length; i++) {
      const t = i / sr, swell = Math.sin(Math.PI * Math.min(1, t / 3)) ** 0.7;
      if ((i & 31) === 0) lp.set('lp', 400 + 2600 * swell, 0.7);
      d[i] = (lp.run(rnd()) * 0.9 * (0.8 + 0.4 * flutter()) + sub.run(brown()) * 2.2) * swell;
    }
    addGrains(d, sr, rnd, 60, 0.6, 2.8, 1, () => ({ type: 'bp', f: rnd.range(1500, 4000), q: 1, attack: 0.0004, decay: 0.004, gain: 0.15 })); // grit
  }, LOW),
};

/**
 * @param {{E: object, S: object, music: object, radio: Function}} ctx radio: squad's radio(pattern, opts)
 */
export function createMission({ E, S, music, radio }) {
  const X = S.extract, O = S.objectives;
  let ship = null, call = null, lastT = null, up = false, pingAt = 0, arena = null;

  const ui = (name, gain, o = {}, len = 1.6) => {
    const v = E.voice({ bus: 'ui', prio: 5, len, pan: o.pan });
    if (v) E.sample(v, name, v.t + (o.delay || 0), { gain, rate: o.rate, vary: 0 });
  };

  /** Seconds until touchdown from world.extract, whether its t counts down to it or up to total. */
  function remaining(ex) {
    if (lastT === null) up = !!ex.total && ex.t < ex.total * 0.5; // a fresh countdown starts near total
    else if (ex.t !== lastT) up = ex.t > lastT;
    lastT = ex.t;
    return Math.max(0, up && ex.total ? ex.total - ex.t : ex.t);
  }

  /** The ship starts far out beyond the landing zone (away from the arena centre) and high up. */
  function launch(x, y, eta) {
    const cx = arena ? arena.w / 2 : x, cy = arena ? arena.h / 2 : y;
    let dx = x - cx, dy = y - cy, n = Math.hypot(dx, dy);
    if (n < 1) { dx = 1; dy = 0; n = 1; }
    ship = { x, y, sx: x + (dx / n) * X.from, sy: y + (dy / n) * X.from, eta: Math.max(1, eta), left: eta, phase: 'inbound', h: null, d: null, leaveT: 0 };
  }

  function engine() {
    if (E.alive(ship.h)) return ship.h;
    const { sx: x, sy: y } = ship;
    const place = { x, y, h: X.height, range: S.ranges.sky, prio: 5, level: X.engine, occlusion: false, er: 0.3, wet: 1.3 };
    ship.h = E.loop('dropshipEngine', place, { fadeIn: 1 });
    ship.d = null;
    return ship.h;
  }

  /** Move the engine voice to (x, y, h) and pitch it by its closing speed (doppler) times the engine's own rate. */
  function place(x, y, h, rate, level, dt) {
    const hd = engine();
    if (!hd) return;
    hd.v.x = x; hd.v.y = y; hd.v.h = h; hd.v.level = level;
    const d = Math.hypot(x - E.L.x, y - E.L.y, h), c = S.space.speed;
    const vr = ship.d === null || dt <= 0 ? 0 : (d - ship.d) / dt; // + receding
    ship.d = d;
    hd.src.playbackRate.setTargetAtTime(rate * clamp(c / (c + vr), X.doppler[0], X.doppler[1]), E.ac.currentTime, 0.12);
  }

  function fly(world, dt) {
    const ex = world.extract;
    if (ship.phase === 'inbound') {
      ship.left = ex && ex.state === 'inbound' ? remaining(ex) : Math.max(0, ship.left - dt);
      const u = clamp(1 - ship.left / ship.eta, 0, 1), s = 1 - (1 - u) ** X.ease;
      const h = lerp(X.height, X.hover, smoothstep(0, 0.9, u));
      const rate = lerp(1, X.hoverRate, smoothstep(0.7, 1, u)), level = X.engine * lerp(1, X.hoverBoost, smoothstep(0.6, 1, u));
      place(lerp(ship.sx, ship.x, s), lerp(ship.sy, ship.y, s), h, rate, level, dt);
    } else if (ship.phase === 'landed') {
      place(ship.x, ship.y, X.hover * 0.3, X.idleRate, X.engine * X.idle, dt);
      const now = E.ac.currentTime;
      if (ex?.state === 'boarding' && now > pingAt) {
        if (ex.holding) { // on the pad: helmet pings quicken and rise with boarding progress
          const b = clamp(ex.board || 0, 0, 1);
          pingAt = now + lerp(X.boardGap[0], X.boardGap[1], b);
          const u = E.voice({ bus: 'ui', prio: 4, len: 0.3 });
          if (u) E.sample(u, 'beaconBeep', u.t, { gain: X.boardPing, rate: lerp(1, X.boardRise, b), vary: 0 });
        } else { // the pad calls you in
          pingAt = now + X.pingGap;
          const v = E.voice({ x: ship.x, y: ship.y, range: S.ranges.medium, prio: 3, len: 0.4 });
          if (v) E.sample(v, 'beaconBeep', v.t, { gain: X.ping, rate: 0.8 });
        }
      }
    } else { // leaving: up and out, engines spooling up, then gone
      ship.leaveT += dt;
      const u = ship.leaveT / X.leaveTime;
      if (u >= 1) { E.stopLoop(ship.h, 1.5); ship = null; return; }
      const x = ship.x + (ship.sx - ship.x) * u * u, y = ship.y + (ship.sy - ship.y) * u * u;
      place(x, y, X.hover + X.height * u, lerp(X.idleRate, X.leaveRate, Math.min(1, u * 3)), X.engine * X.hoverBoost * (1 - u), dt);
    }
  }

  function roar(gain, rate) {
    const v = E.voice({ x: ship?.x ?? E.L.x, y: ship?.y ?? E.L.y, range: S.ranges.huge, prio: 7, len: 4, er: 1, wet: 1.3, lag: true, occlusion: false });
    if (!v) return null;
    E.sample(v, 'dropshipRoar', v.t, { gain, rate });
    E.sample(v, 'dustHiss', v.t + 0.8, { gain: gain * 0.4, rate: 1.1 });
    return v;
  }

  function land(ev) {
    if (!ship && ev?.x !== undefined) launch(ev.x, ev.y, 1); // the call was missed: it is here now
    if (ship?.phase !== 'inbound') return;
    ship.phase = 'landed';
    pingAt = E.ac.currentTime + 2;
    const v = roar(X.roar, 1);
    if (!v) return;
    E.sample(v, 'subThump', v.t + 2.2, { gain: X.gear, rate: 0.6 }); // skids take the weight
    E.sample(v, 'frameClank', v.t + 2.25, { gain: X.gear * 0.6, rate: 0.6 });
    E.sample(v, 'hydraulic', v.t + 2.9, { gain: X.gear * 0.5, rate: 0.7 }); // ramp coming down
    E.sample(v, 'stepMetal', v.t + 3.5, { gain: X.gear * 0.5, rate: 0.8 });
    if (v.spat.gain.value > X.duckFrom) E.duck(S.duck.big, 1, 1.5);
  }

  function leave(made) {
    if (ship && ship.phase !== 'leaving') { ship.phase = 'leaving'; ship.leaveT = 0; roar(X.roar * (made ? 1 : 0.7), made ? 1.1 : 1.2); }
    lastT = null;
    call = null;
  }

  return {
    update(world, dt) {
      const ex = world.extract;
      arena = world.arena || null;
      if (!ship && (ex?.state === 'inbound' || call)) launch(ex?.x ?? call.x, ex?.y ?? call.y, ex ? remaining(ex) : call.t);
      call = null;
      if (!ship) return;
      if (ex?.state === 'boarding') land(ex); // the state is the truth if an event was missed
      else if (ex?.state === 'done' || ex?.state === 'failed') leave(ex.state === 'done');
      fly(world, dt);
    },
    clear() { if (ship) E.stopLoop(ship.h, 0.5); ship = call = lastT = null; },
    on: {
      sideStart: (ev) => ui('sidePing', O.ping, { pan: E.side(ev.x, ev.y) * O.lean }),
      sideDone: () => ui('sideDone', O.done),
      sideFail: () => ui('sideFail', O.fail),
      picksOffer: () => ui('perkShimmer', O.offer),
      picked: () => ui('perkPick', O.pick),
      extractCall(ev) {
        radio(X.callChirps, { gain: S.squad.radio.gain * X.radio });
        if (!ship) call = { x: ev.x ?? E.L.x, y: ev.y ?? E.L.y, t: ev.t ?? X.eta };
      },
      extractArrive: land,
      extracted() { // missionWon follows with the helmet chimes; the score resolves here (once, if both sting)
        leave(true);
        music.sting('won');
      },
      extractFail() {
        leave(false);
        ui('sideFail', O.fail, { rate: 0.8 });
      },
    },
  };
}
