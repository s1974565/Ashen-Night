import { STRIKES } from '../config/index.js';
import { createArrivals } from './strikes/arrivals.js';
import { createBeacons } from './strikes/beacons.js';
import { createFields } from './strikes/fields.js';
import { createFlyby } from './strikes/flyby.js';
import { createShipSounds } from './strikes/ship.js';
import { placedVoices } from './playback.js';

export { STRIKE_SAMPLES } from './strikes/samples.js';

/**
 * @param {{E: object, S: object, blast: Function, incoming: Function}} ctx engine, SOUND and shared helpers
 */
export function createStrikes({ E, S, blast, incoming }) {
  const K = S.strikes;
  let arsenal = STRIKES; // the player's own, upgrades and all, from the first update on
  const defOf = (id) => arsenal[id];
  const at = placedVoices(E, S, { er: 0.4, bus: 'strikes' });
  const ship = createShipSounds({ E, S, at });
  const flyby = createFlyby({ E, S, at, ship, incoming, defOf });
  const arrivals = createArrivals({ E, S, at, ship, flyby, incoming, defOf });
  const beacons = createBeacons({ E, S, at }), fields = createFields({ E, S, at });

  return {
    update(world) {
      ({ arsenal } = world);
      ship.follow(world);
      arrivals.tend();
      beacons.follow(world.beacons);
      fields.follow(world.fields);
    },
    postpone: arrivals.postpone,
    /** Drop every field loop and everything still to come (mission end). */
    clear() {
      fields.clear();
      beacons.clear();
      arrivals.clear();
    },
    on: {
      ...arrivals.on,
      ...fields.on,
      jet: flyby.cross,
      throw() {
        const v = E.voice({ prio: 4, bus: 'strikes', len: 0.4 });
        if (!v) return;
        const { arm, air } = K.throwing;
        E.noise(v, v.t, 0.16, { freq: 700, type: 'bandpass', q: 1.2, peak: arm, attack: 0.05, sweep: 3 }); // the arm swings round
        E.noise(v, v.t + 0.05, 0.22, { freq: 2400, type: 'bandpass', q: 2.5, peak: air, sweep: 0.4 });
        E.sample(v, 'hydraulic', v.t, { gain: arm, rate: 1.3 });
      },
      strafe(ev) {
        const v = at(ev.x, ev.y, 'large', 3, 0.6, { lag: true, er: 0.9 });
        if (!v) return;
        E.sample(v, 'blastCrack', v.t, { gain: K.strafeHit, rate: 1.4 });
        E.sample(v, 'subThump', v.t, { gain: K.strafeHit * 0.8, rate: 1.5 });
        E.sample(v, 'blastBody', v.t, { gain: K.strafeHit * 0.5, rate: 2, dur: 0.4, fadeOut: 0.2 });
      },
      rail(ev) {
        const v = at(ev.x, ev.y, 'sky', 9, 3.2, { lag: true, er: 1.2, wet: 1.4 });
        if (!v) return;
        const { gain, deeper, layers } = K.rail, rate = 1 - (ev.n ?? 0) * deeper; // each shot lands heavier than the one before
        for (const [name, level, pitch] of layers) E.sample(v, name, v.t, { gain: gain * level, rate: pitch * rate });
        E.duck(S.duck.rail, 0.3, 1, 'strikes');
        if (v.dist < K.railMuffle) E.muffle(1 - v.dist / K.railMuffle);
      },
      emp(ev) {
        const v = at(ev.x, ev.y, 'large', 6, 2.6, { lag: true, er: 0.8 });
        if (v) E.sample(v, 'empZap', v.t, { gain: K.emp });
      },
      shieldUp(ev) {
        const v = at(ev.x, ev.y, 'medium', 4, 1.5);
        if (v) E.sample(v, 'shieldUp', v.t, { gain: K.shield });
      },
      shieldHit(ev) {
        const v = at(ev.x, ev.y, 'medium', 2, 0.7);
        if (v) E.sample(v, 'shieldDeflect', v.t, { gain: K.shieldHit });
      },
      pod(ev) {
        const v = blast(ev.x, ev.y, { radius: ev.big ? 140 : 75, big: !!ev.big, noDebris: !ev.big, bus: 'strikes' });
        if (!v) return;
        E.sample(v, 'podClang', v.t + 0.04, { gain: K.podClang });
        E.sample(v, 'hydraulic', v.t + 0.55, { gain: K.podClang * 0.6 });
      },
    },
  };
}
