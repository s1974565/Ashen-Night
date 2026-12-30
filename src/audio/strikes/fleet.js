// The fleet of the last night (world.fleet), as the ground hears it: the ships that jump in and the horns and drives of them and the ark, the planes that rush over the field, the guns of the two new
// ships, their rail guns across the sky, and the bombardment without end. Near the player each shell is heard by itself (explosions.js), all the others are the fronts of its waves, a few voices each that move over the field with them.
import { arkAt } from '../../core/ark.js';
import { fleetWays, shipOnWay } from '../../core/fleet.js';
import { flightTime, planeAt } from '../../core/fleetplanes.js';
import { clamp, lerp, smoothstep } from '../../core/math.js';
import { ARK } from '../../config/ark.js';
import { FLEET } from '../../config/fleet.js';
import { SHIP } from '../../config/ship.js';
import { between } from '../playback.js';
import { towardShip } from './ship.js';

const { jumps: JUMPS, time: SAIL } = FLEET.way, { flight: FLIGHT } = SHIP.falls.shell;

/**
 * @param {{E: object, S: object, at: Function, ship: object, flyby: object, incoming: Function, agenda: object}} ctx engine, SOUND, the voices of the strikes,
 *   our own ship's sounds, those of planes on their way, the whistle of a shell, what is still to come
 */
export function createFleetSounds({ E, S, at, ship, flyby, incoming, agenda }) {
  const F = S.fleet, B = F.bombard, { later } = agenda;
  let world = null, fleet = null, ways = [];
  const drives = new Map(); // loops: of each ship that comes ('ark' or its number) -> its handle
  let moving = []; // voices that go somewhere: {v, place(v, now (world.time))}
  let gunsAt = []; // of each ship: when its guns were last heard
  let deafened = false; // by the first round of the ark; one gets used to the others
  let wave = null; // the bombardment under way {bed, whistleAt, from, until}
  const point = {};

  const now = () => E.ac.currentTime;

  /** Ship i, 0 our own, or the 'ark', at `t` s after the fleet showed. */
  const placeOf = (i, t) => (i === 'ark' ? arkAt(world.arena, t, point) : i ? shipOnWay(ways[i - 1], i - 1, t, fleet.call?.t ?? 0, point) : ship.place());

  /** A voice in the direction of ship i, `far` away. */
  function fromShip(i, far, prio, len, extra) {
    const { x, y, h } = towardShip({ E, S }, placeOf(i, world.time - fleet.t0), far);
    return at(x, y, 'sky', prio, len, { h, occlusion: false, ...extra });
  }

  // ---------------------------------------------------------------- they come

  /** A horn over the land, and what comes back of it. */
  function horn([i, share, rate, level]) {
    const { gain, far, len, echo } = F.horns, v = fromShip(i, lerp(...far, share), 9, len / rate + 3, { wet: 1.8, er: 0.6 });
    if (!v) return;
    E.sample(v, 'shipHorn', v.t, { gain: gain * level, rate, vary: 0 });
    for (const [after, part, lp] of echo) E.sample(v, 'shipHorn', v.t + after, { gain: gain * level * part, rate, lp, vary: 0 });
    E.duck(F.horns.duck, len / rate * 0.5, 2, 'strikes');
    E.hush(...F.horns.hush, 'strikes');
  }

  /** The ark is there: the deepest horn of all, and everything else falls silent for it. */
  function arkHorn() {
    const { gain, len, layers, hush } = F.ark.horn, v = fromShip('ark', F.ark.near, 9, len * 2 + 1, { wet: 1.8, er: 0.8 });
    if (!v) return;
    for (const [rate, level] of layers) E.sample(v, 'shipHorn', v.t, { gain: gain * level, rate, vary: 0 });
    E.duck(F.horns.duck, len, 2, 'strikes');
    E.hush(...hush, 'strikes');
  }

  /** One of them jumps in: as our own does (ship.js), × `gain` and `rate`: lower the larger it is. */
  function jump(i, { gain, rate, near }) {
    const v = fromShip(i, near, 8, 5, { wet: 1.6 });
    if (v) for (const [id, after, level, pitch, dur] of S.strikes.ship.arrive) E.sample(v, id, v.t + after / rate, { gain: level * gain, rate: pitch * rate, vary: 0, ...(dur && { dur: dur / rate, fadeOut: 0.4 }) });
  }

  /** The drive of ship i at `level` of its loudness; 0 lets it die away. */
  function drive(i, level, { rate }, far) {
    const D = F.drive, h = drives.get(i);
    if (level <= 0.01) {
      if (h) { E.stopLoop(h, D.fade); drives.delete(i); }
      return;
    }
    const { x, y, h: high } = towardShip({ E, S }, placeOf(i, world.time - fleet.t0), far);
    if (E.alive(h)) Object.assign(h.v, { x, y, h: high, level });
    else drives.set(i, E.loop('shipDrive', { x, y, h: high, range: S.ranges.sky, prio: 6, level, bus: 'strikes', occlusion: false, wet: 1.3 }, { rate, fadeIn: D.fade }));
  }

  /** The two ships are heard as they go ahead after the beacon, loudest where they pass; the ark all the while it creeps on. */
  function sail() {
    const D = F.drive, t = world.time - fleet.t0, u = (fleet.call?.t ?? 0) / SAIL, work = D.gain * smoothstep(0, D.peak, u) * (1 - smoothstep(D.peak, 1, u));
    ways.forEach((_, i) => drive(i + 1, work, { rate: D.rate[i] ?? 1 }, lerp(...D.far, clamp(u / D.peak, 0, 1))));
    drive('ark', F.ark.drive.gain * smoothstep(0.5, 3, t) * (1 - smoothstep(F.ark.drive.rest, ARK.way.over, t)), F.ark.drive, F.ark.near);
  }

  // ---------------------------------------------------------------- the planes

  /** Planes come over (wingRun, planeRun): the rush of each that is heard by itself, on its own way, and the whistle of a few bombs. */
  function planes(ev) {
    const R = F.planes, heard = ev.n > 1 ? R.wing.voices.map((u) => Math.round(u * (ev.n - 1))) : [0], plane = ev.n > 1 ? R.wing : R.one;
    const nearest = ev.bombs.toSorted((a, b) => Math.hypot(a.x - E.L.x, a.y - E.L.y) - Math.hypot(b.x - E.L.x, b.y - E.L.y));
    later(now() + Math.max(0, ev.lead - R.before), () => {
      for (const i of heard) flyby.along(plane, (t, _, out) => planeAt(ev, i, t, out), Math.max(0, ev.lead - R.before), Math.min(flightTime(ev), ev.lead + ev.dur + R.after));
      for (const b of nearest.slice(0, R.whistles)) incoming(b.x, b.y, b.at - Math.max(0, ev.lead - R.before), { f0: 1300, f1: 450, bus: 'strikes' });
    });
  }

  // ---------------------------------------------------------------- the guns of the ships

  /** The guns of a ship, rolling: far more shots than anybody could tell apart. */
  function thunder(i, level = 1, prio = 4) {
    const { gain, far, rate } = F.guns, v = fromShip(i, far, prio, 3, { wet: 1.5, yields: prio < 9, bus: 'siege' });
    if (v) E.sample(v, 'shipGuns', v.t, { gain: gain * level, rate: between(rate) });
  }

  /** A shot of a rail gun, heard from the ship to what it hits. */
  function rail({ ship: i, x, y, lift = 0 }) {
    const { gain, far, cross, len, duck } = F.rail, v = fromShip(i, far, 7, len, { wet: 1.5, er: 0.8, track: false });
    if (!v) return;
    E.sample(v, 'skyRent', v.t, { gain });
    const to = E.locate(x, y, S.ranges.sky, false, lift);
    v.pan.pan.setValueAtTime(v.pan.pan.value, v.t);
    v.pan.pan.linearRampToValueAtTime(to.pan, v.t + cross);
    E.duck(duck, 0.15, 0.6, 'strikes');
  }

  // ---------------------------------------------------------------- the ark

  /** A wave of small ships leaves its hangars: the clamps let go, the drives catch. */
  function launch() {
    const { gain, rate, len, clamp: thud, clamps, gap } = F.ark.launch, v = fromShip('ark', F.ark.near * 1.6, 5, len, { wet: 1.4 });
    if (!v) return;
    for (let i = 0; i < clamps; i++) E.sample(v, 'subThump', v.t + i * gap, { gain: thud, rate: 0.7 });
    E.sample(v, 'gunshipDrive', v.t + 0.3, { gain, rate, loop: true, dur: len - 0.4, fadeIn: 0.5, fadeOut: len * 0.6 });
  }

  /** What the ark does to the air, at (x, y): on a bus of its own (`great`), for which everything else has made way. */
  function great(x, y, { gain, prio, len, rate, dur }, lag = 0) {
    const v = E.voice({ bus: 'great', prio, len, at: now() + lag, pan: E.side(x, y) * F.ark.shot.lean });
    if (v) E.sample(v, 'arkBlast', v.t, { gain, rate, vary: 0.02, gainVary: 0, ...(dur && { dur, fadeOut: dur * 0.8 }) });
  }

  /** Its gun fires at (x, y): a blow far above and the whole sky torn open; what it does where it strikes is heard seconds later (arkBlow). */
  function arkShot({ x, y }) {
    const { shot: { rent, rate, len }, gun } = F.ark;
    great(x, y, gun);
    E.part(gun.least, gun.way);
    const v = E.voice({ bus: 'great', prio: 10, len, at: now(), pan: E.side(x, y) * F.ark.shot.lean });
    if (v) E.sample(v, 'skyRent', v.t, { gain: rent, rate });
  }

  /** It has struck: light, and then, as the cloud rises, with the front that runs over the land, the blow; everything falls silent just ahead of that. The first one takes the hearing. */
  function arkBlow({ x, y }) {
    const { blow } = F.ark, lag = clamp(Math.hypot(x - E.L.x, y - E.L.y) / blow.speed, ...blow.lag);
    great(x, y, blow, lag);
    if (!deafened) E.deafen(lag);
    deafened = true;
    later(now() + Math.max(0, lag - blow.quiet), () => {
      E.part(blow.least, blow.way);
      E.duck(blow.least, blow.way.hold, 2.5, 'strikes');
    });
  }

  // ---------------------------------------------------------------- the great bombardment

  /** One wave of it, from now on: its front rolls over the band from end to end, a row of voices that move with it. */
  function rollOver({ x: x0, y: y0, dirX, dirY, length, roll }) {
    const { front: W } = B, t0 = world.time;
    const heavy = (n) => (n % W.heavy === 0 ? W.more : 1);
    for (const side of W.parts) {
      const place = (v) => { // abreast of the player
        const along = clamp((world.time - t0) / roll, 0, 1) * length, dx = E.L.x - x0, dy = E.L.y - y0, across = -dx * dirY + dy * dirX + side * W.apart;
        const off = Math.abs(along - dx * dirX - dy * dirY);
        Object.assign(v, { x: x0 + dirX * along - dirY * across, y: y0 + dirY * along + dirX * across, level: B.level * lerp(1, W.least, smoothstep(W.near, W.far, off)) });
      };
      const spot = {};
      place(spot);
      const v = at(spot.x, spot.y, W.range, 9, roll + 2, { er: 1, wet: 1.3, occlusion: false, track: true, level: spot.level, bus: 'siege' });
      if (!v) continue;
      for (let n = 0, t = Math.random() / W.rate; t < roll; n++, t += between([0.6, 1.4]) / W.rate) {
        const gain = W.gain * heavy(n + side) * between([0.75, 1]), pitch = between(W.pitch) / (heavy(n + side) > 1 ? 1.15 : 1);
        E.sample(v, 'blastSlam', v.t + t, { gain, rate: pitch });
        E.sample(v, 'blastBody', v.t + t, { gain: gain * W.body, rate: pitch, hp: W.floor });
      }
      moving.push({ v, place });
    }
  }

  /** The first shell leaves; it is there in `flight` s. */
  function begin(flight) {
    const start = now(), { peak, freq, sweep, over } = B.rush, v = E.voice({ prio: 7, bus: 'strikes', len: flight + over });
    for (const [i, after, level] of B.salute) later(start + after, () => thunder(i, level * 1.4, 9));
    if (v) E.noise(v, v.t, over, { color: 'pink', type: 'bandpass', q: 0.6, freq, peak, attack: flight, sweep });
    E.hush(...B.hush, 'strikes');
    E.duck(B.duck, flight, 1.5, 'strikes');
    wave = { bed: null, from: world.time + flight - 0.4, until: 0, whistleAt: 0 };
  }

  /** What goes on under its waves. */
  function rumble() {
    const { bed: G } = B, t = world.time, level = G.gain * smoothstep(0, G.rise, t - wave.from) * (1 - smoothstep(0, G.fall, t - wave.until));
    if (t > wave.until + G.fall) { E.stopLoop(wave.bed, 0.5); wave = null; return; }
    if (t < wave.from) return;
    if (!E.alive(wave.bed)) wave.bed = E.loop('groundRoll', { prio: 8, bus: 'siege', level: 0 }, { gain: 1 });
    wave.bed?.v.spat.gain.setTargetAtTime(level, now(), 0.15);
    if (t < wave.whistleAt || t > wave.until - 1) return;
    wave.whistleAt = t + B.whistle * between([0.7, 1.3]);
    const a = Math.random() * Math.PI * 2, d = between([400, 1100]);
    incoming(E.L.x + Math.cos(a) * d, E.L.y + Math.sin(a) * d, 0.9, { ...S.strikes.whistles.barrage, bus: 'strikes' });
  }

  function forget() {
    for (const h of [...drives.values(), wave?.bed]) if (h) E.stopLoop(h, F.drive.fade);
    drives.clear(); moving = []; gunsAt = [];
    wave = fleet = null;
    deafened = false;
  }

  return {
    /** Every frame. */
    follow(w) {
      if (w !== world || w.fleet !== fleet) {
        if (fleet) forget();
        world = w;
        fleet = w.fleet ?? null;
        if (fleet) ways = fleetWays(w.arena);
      }
      if (!fleet || w.time < fleet.t0) return;
      sail();
      moving = moving.filter(({ v, place }) => !v.dead && v.end > now() && (place(v), true));
      if (wave) rumble();
    },
    clear() { forget(); world = null; },
    on: {
      fleetSeen() {
        if (!fleet) return;
        jump('ark', F.jump.ark);
        JUMPS.forEach((after, i) => later(now() + after, () => jump(i + 1, F.jump.ship)));
        later(now() + F.ark.horn.after, arkHorn);
        for (const call of F.horns.calls) later(now() + call[1], () => horn(call));
      },
      wingRun: (ev) => { if (fleet) planes(ev); },
      planeRun: (ev) => { if (fleet) planes(ev); },
      launch() { if (fleet) launch(); },
      arkShot(ev) { if (fleet) arkShot(ev); },
      explosion(ev) { if (ev.source === 'ark') arkBlow(ev); },
      fleetWave(ev) {
        if (!fleet) return;
        if (!wave) begin(FLIGHT);
        wave.until = world.time + FLIGHT + ev.roll;
        later(now() + FLIGHT, () => rollOver(ev));
      },
      fleetSalvo(ev) {
        if (!fleet) return;
        if (ev.kind === 'rail') { rail(ev); return; }
        if (now() - (gunsAt[ev.ship] ?? -9) < F.guns.every) return;
        gunsAt[ev.ship] = now();
        thunder(ev.ship);
      },
    },
  };
}
