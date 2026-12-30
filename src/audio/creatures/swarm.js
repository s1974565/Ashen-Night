// The crowd as one texture: a bed of feet and one of wings that thicken with how many are near, and now and then the call of one of them.
import { clamp } from '../../core/math.js';
import { between, rightward, nearGround } from '../playback.js';

/** Ambient call per type: [sample, gain, rate range]. */
const CALLS = {
  mite: ['miteChitter', 0.5, [0.9, 1.15]], leaper: ['leaperShriek', 0.25, [1.05, 1.3]], beetle: ['beetleClick', 0.6, [0.85, 1.05]],
  spitter: ['broodGurgle', 0.35, [1.6, 2]], bomber: ['miteChitter', 0.5, [0.7, 0.85]], charger: ['chargerBellow', 0.3, [1.1, 1.3]],
  flyer: ['flyerDive', 0.25, [1.2, 1.4]], reaver: ['reaverCharge', 0.2, [0.5, 0.6]], brood: ['broodGurgle', 0.6, [0.9, 1.1]],
  thorn: ['creak', 0.35, [1.3, 1.6]],
};
const WALKERS = new Set(['mite', 'leaper', 'bomber', 'spitter', 'beetle']);

/** The loop `name` for everything add()ed since the last tend(): as loud as they are many, from where most of them are. */
function createBed({ E, S }, name, loud) {
  const C = S.creatures;
  let h = null, weight = 0, x = 0, y = 0, far = 0;

  function follow(level, dirX, dirY, dist) {
    if (!E.alive(h)) h = null;
    if (!h && level > 0.002) h = E.loop(name, { prio: C.bedPrio, level: 0, er: 0.15, wet: 0.6 }, { fadeIn: 0.5 });
    if (!h) return;
    const t = E.ac.currentTime;
    h.v.spat.gain.setTargetAtTime(level, t, 0.25);
    h.v.pan.pan.setTargetAtTime(clamp(rightward(E.L.yaw, dirX, dirY), -0.85, 0.85), t, 0.3);
    h.v.lp.frequency.setTargetAtTime(clamp(16000 * Math.exp(-dist / 700), 1200, 16000), t, 0.3);
    if (level <= 0.002) { E.stopLoop(h, 1); h = null; }
  }

  return {
    /** One of them at (dx, dy) from the listener, `d` away, counting `w`. */
    add(dx, dy, d, w) {
      weight += w; x += dx / d * w; y += dy / d * w; far += d * w;
    },
    tend() {
      const n = Math.sqrt(weight), per = weight || 1;
      follow(loud * n / (1 + n * C.skitterSoft) * nearGround(E, S), x / per, y / per, far / per);
      weight = x = y = far = 0;
    },
    clear() { E.stopLoop(h, C.clearFade); h = null; },
  };
}

/**
 * @param {{E: object, S: object, at: Function}} ctx engine, SOUND and the voices of the creatures
 */
export function createSwarm({ E, S, at }) {
  const C = S.creatures;
  const feet = createBed({ E, S }, 'skitterBed', C.skitter), wings = createBed({ E, S }, 'buzzBed', C.buzz);
  let callAt = 0, callers = 0, caller = null;

  /** The one picked among those near gives a call, the more often the more there are. */
  function call() {
    const now = E.ac.currentTime;
    if (!caller || now <= callAt) return;
    callAt = now + Math.max(C.callGap, C.callSpread / Math.sqrt(callers)) * (0.5 + Math.random());
    const [name, gain, rate] = CALLS[caller.type];
    const v = at(caller.x, caller.y, 'small', 0.5, 1.6);
    if (v) E.sample(v, name, v.t, { gain: gain * C.call, rate: between(rate) });
  }

  return {
    /** Once per frame for every enemy within hearing, at (dx, dy) from the listener, `d` away. */
    hear(e, dx, dy, d) {
      const w = 1 - d / C.hearRadius;
      if (e.type === 'flyer') wings.add(dx, dy, d, w);
      else if (WALKERS.has(e.type)) feet.add(dx, dy, d, w);
      if (CALLS[e.type] && Math.random() * ++callers < 1) caller = e; // reservoir sample one nearby caller
    },
    /** After all of them. */
    tend() {
      feet.tend();
      wings.tend();
      call();
      callers = 0;
      caller = null;
    },
    clear() { feet.clear(); wings.clear(); },
  };
}
