// What a landed beacon has called, heard before it is there: guns and whistles of a salvo, planes on their way in, the pod's roar,
// the capacitors and the beam charging.
import { PLAYER, SHIP, STRIKE_RULES } from '../../config/index.js';
import { flightTime } from '../../core/ship.js';
import { opensAt, packedWith, passStarts, salvoCount, salvoSpan } from '../../sim/salvo.js';
import { motifOf } from '../motifs.js';
import { playScore } from '../playback.js';

/**
 * @param {{E: object, S: object, at: Function, ship: object, flyby: object, incoming: Function, defOf: Function}} ctx engine, SOUND, the voices of the strikes,
 *   the ship's sounds, those of the planes, the whistle of a shell, a strike's definition by its id
 */
export function createArrivals({ E, S, at, ship, flyby, incoming, defOf }) {
  const K = S.strikes;
  // sounds still to come, {at, play(s too late)}: started one by one, so that a long barrage holds no voices for later
  const due = [];

  const later = (time, play) => due.push({ at: time, play });

  /** Guns and whistles of a salvo, all its passes long, whose first shell lands at time `first`; the guns rest between two passes. */
  function salvo(ev, def, first) {
    const span = salvoSpan(def), starts = passStarts(def), flight = flightTime('shell'), [x, y] = ship.falling(ev.x, ev.y);
    for (let i = 0, n = Math.max(1, Math.round(span / K.whistleEvery)); i < n; i++) {
      const lands = first + (i ? (i - Math.random() * 0.5) / n * span : 0);
      later(lands - flight, (late) => incoming(x, y, Math.max(0.2, flight - late), { ...K.whistles[def.kind], bus: 'strikes' }));
    }
    for (const start of starts) {
      for (let t = 0; t < span - starts.at(-1); t += K.ship.gunEvery) later(first + start + t - flight, () => ship.thump(K.ship.guns, 0.9 + Math.random() * 0.2));
    }
  }

  /** The carriers of a salvo that comes packed, bursting open one by one, and in each pass the air torn by all that races down out of them, and the blow of it all. */
  function packsOpen(ev, def, first) {
    const { peak, freq, sweep, over } = K.packRush, { fall } = def.split;
    for (const start of passStarts(def)) {
      later(first + start - fall, () => {
        const v = at(ev.x, ev.y, 'huge', 4, fall + over, { lag: true, er: 0.6 });
        if (v) E.noise(v, v.t, over, { color: 'pink', type: 'bandpass', q: 0.8, freq, peak, attack: fall, sweep });
      });
      // a voice of its own: single rounds are small, many of them go unheard, and none is louder than the guns
      later(first + start, () => {
        const v = at(ev.x, ev.y, 'huge', 9, 2, { lag: true, er: 1, wet: 1.2 }), { score, dip } = K.packBlow;
        playScore(E, v, score);
        if (v) for (const [bus, level] of Object.entries(dip.levels)) E.dip(bus, level, dip.hold, 'strikes');
      });
    }
    for (let n = 0, carrier = 0; n < salvoCount(def); n++) {
      if (n % def.count === 0) carrier = 0; // the first of a pass
      if (n !== packedWith(def, n) || carrier++ % K.packEvery) continue;
      later(first + opensAt(def, n), () => {
        const v = at(ev.x, ev.y, 'large', 3, 0.5, { lag: true, er: 0.6 });
        if (v) for (const [sample, gain, rate] of K.packOpen) E.sample(v, sample, v.t, { gain, rate });
      });
    }
  }

  /** The thunder of a carpet of bombs rolling off, pass by pass. */
  function carpetRoll(ev, def, first) {
    for (const after of passStarts(def)) {
      later(first + after, () => {
        const v = at(ev.x, ev.y, 'huge', 4, 6, { lag: true, er: 1, wet: 1.4 });
        if (v) E.sample(v, 'blastTail', v.t + 0.2, { gain: K.carpetRoll, rate: 0.8 });
      });
    }
  }

  /** A pod that lands at (x, y) in T s: let go high above, then its roar. */
  function podFall(x, y, T) {
    const len = Math.min(T, 3), now = E.ac.currentTime;
    later(now + T - flightTime('pod', T), () => ship.thump(K.ship.release));
    const v = at(...ship.falling(x, y), 'huge', 4, T + 0.2, { at: now + T - len, occlusion: false });
    if (v) E.sample(v, 'podFall', v.t, { gain: K.podFall, offset: 3 - len });
  }

  /** What strike `def` sounds like in the T s until it is there, by its kind. */
  const approach = {
    barrage: (ev, def, T) => salvo(ev, def, E.ac.currentTime + T),
    fire: (ev, def, T) => salvo(ev, def, E.ac.currentTime + T),
    carpet(ev, def, T) {
      const first = E.ac.currentTime + T;
      salvo(ev, def, first);
      if (def.split) packsOpen(ev, def, first);
      carpetRoll(ev, def, first);
    },
    rail(ev, def, T) {
      const v = at(ev.x, ev.y, 'large', 5, T + 0.2, { at: E.ac.currentTime + 0.2 });
      if (v) E.sample(v, 'railCharge', v.t, { gain: K.railCharge, rate: 1.6 / Math.max(0.4, T - 0.2) });
    },
    emp(ev, def, T) {
      const v = at(ev.x, ev.y, 'medium', 3, T + 0.2);
      if (!v) return;
      E.tone(v, v.t, 0.05, { freq: 40, type: 'sawtooth', peak: K.empHum, attack: T, slide: 10 });
      E.sample(v, 'arcBuzz', v.t + T * 0.4, { gain: K.empHum, dur: T * 0.6, fadeIn: T * 0.5 });
    },
    wing: (ev, def, T) => later(E.ac.currentTime + T, () => ship.takeOff(STRIKE_RULES.wing.arrive * 0.5)),
    lance(ev, def, T) {
      const v = at(ev.x, ev.y, 'huge', 4, T + 0.5);
      if (!v) return;
      E.tone(v, v.t, 0.1, { freq: 55, type: 'sawtooth', peak: K.lanceCharge, attack: T, slide: 2 });
      E.noise(v, v.t, 0.1, { color: 'pink', freq: 300, peak: K.lanceCharge, attack: T, sweep: 8 });
    },
  };
  for (const kind of ['sentry', 'resupply', 'squad', 'mechdrop']) approach[kind] = (ev, def, T) => podFall(ev.x, ev.y, T);

  /** A beacon bites into the ground, says what it is for, and what it summons is heard before it lands. */
  function announce(ev) {
    const def = defOf(ev.id), v = at(ev.x, ev.y, K.beacon.range, 5, 1.3, { occlusion: false });
    if (v) {
      E.sample(v, 'beaconLand', v.t, { gain: K.beacon.land });
      E.sample(v, motifOf(ev.id), v.t + K.beacon.after, { gain: K.beacon.motif, vary: 0 });
    }
    if (!def) return;
    const T = ev.delay, now = E.ac.currentTime;
    if (def.jet) {
      ship.takeOff(T * 0.5);
      passStarts(def).forEach((after) => later(now + after, () => flyby.comeIn(ev, def, T)));
      return;
    }
    if (SHIP.canisters.includes(def.kind)) later(now + T - flightTime('canister', T), () => ship.thump(K.ship.release, 1.5));
    approach[def.kind]?.(ev, def, T);
  }

  return {
    /** Every frame: play what is due. */
    tend() {
      const now = E.ac.currentTime;
      for (let i = due.length - 1; i >= 0; i--) {
        if (due[i].at > now) continue;
        const [{ at: time, play }] = due.splice(i, 1);
        play(now - time);
      }
    },
    /** The mission stood still for `secs`: so did the shells and pods on their way. */
    postpone(secs) { for (const d of due) d.at += secs; },
    clear() { due.length = 0; },
    on: {
      beacon: announce,
      reinforce(ev) { podFall(ev.x, ev.y, PLAYER.reinforce.delay); },
    },
  };
}
