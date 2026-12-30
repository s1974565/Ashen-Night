// The crowd as one texture: a bed of feet and one of wings that thicken with how many are near, and now and then the call of one of them.
import type { Pair, Loop, Placed, SoundContext } from '../types.ts';
import type { Enemy } from '../../sim/types.ts';
import { clamp } from '../../core/math.ts';
import { between, rightward, nearGround } from '../playback.ts';

/** Ambient call per type: [sample, gain, rate range]. */
const CALLS: Record<string, [string, number, Pair]> = {
  mite: ['miteChitter', 0.5, [0.9, 1.15]], leaper: ['leaperShriek', 0.25, [1.05, 1.3]], beetle: ['beetleClick', 0.6, [0.85, 1.05]],
  spitter: ['broodGurgle', 0.35, [1.6, 2]], bomber: ['miteChitter', 0.5, [0.7, 0.85]], charger: ['chargerBellow', 0.3, [1.1, 1.3]],
  flyer: ['flyerDive', 0.25, [1.2, 1.4]], reaver: ['reaverCharge', 0.2, [0.5, 0.6]], brood: ['broodGurgle', 0.6, [0.9, 1.1]],
  thorn: ['creak', 0.35, [1.3, 1.6]],
};
const WALKERS = new Set(['mite', 'leaper', 'bomber', 'spitter', 'beetle']);

/** The loop `name` for everything add()ed since the last tend(): as loud as they are many, from where most of them are. */
function createBed({ E: engine, S: sound }: SoundContext, name: string, loud: number) {
  const creatures = sound.creatures;
  let handle: Loop | null = null, weight = 0, x = 0, y = 0, far = 0;

  function follow(level: number, dirX: number, dirY: number, dist: number) {
    if (!engine.alive(handle)) handle = null;
    if (!handle && level > 0.002) handle = engine.loop(name, { prio: creatures.bedPrio, level: 0, er: 0.15, wet: 0.6 }, { fadeIn: 0.5 });
    if (!handle) return;
    const time = engine.ac.currentTime;
    handle.v.spat.gain.setTargetAtTime(level, time, 0.25);
    handle.v.pan.pan.setTargetAtTime(clamp(rightward(engine.L.yaw, dirX, dirY), -0.85, 0.85), time, 0.3);
    handle.v.lp.frequency.setTargetAtTime(clamp(16000 * Math.exp(-dist / 700), 1200, 16000), time, 0.3);
    if (level <= 0.002) { engine.stopLoop(handle, 1); handle = null; }
  }

  return {
    /** One of them at (dx, dy) from the listener, `d` away, counting `w`. */
    add(dx: number, dy: number, distance: number, share: number) {
      weight += share; x += dx / distance * share; y += dy / distance * share; far += distance * share;
    },
    tend() {
      const strength = Math.sqrt(weight), per = weight || 1;
      follow(loud * strength / (1 + strength * creatures.skitterSoft) * nearGround(engine, sound), x / per, y / per, far / per);
      weight = x = y = far = 0;
    },
    clear() { engine.stopLoop(handle, creatures.clearFade); handle = null; },
  };
}

export function createSwarm({ E: engine, S: sound, at }: SoundContext & { at: Placed }) {
  const creatures = sound.creatures;
  const feet = createBed({ E: engine, S: sound }, 'skitterBed', creatures.skitter), wings = createBed({ E: engine, S: sound }, 'buzzBed', creatures.buzz);
  let callAt = 0, callers = 0, caller: Enemy | null = null;

  /** The one picked among those near gives a call, the more often the more there are. */
  function call() {
    const now = engine.ac.currentTime;
    if (!caller || now <= callAt) return;
    callAt = now + Math.max(creatures.callGap, creatures.callSpread / Math.sqrt(callers)) * (0.5 + Math.random());
    const [name, gain, rate] = CALLS[caller.type];
    const voice = at(caller.x, caller.y, 'small', 0.5, 1.6);
    if (voice) engine.sample(voice, name, voice.t, { gain: gain * creatures.call, rate: between(rate) });
  }

  return {
    /** Once per frame for every enemy within hearing, at (dx, dy) from the listener, `d` away. */
    hear(enemy: Enemy, dx: number, dy: number, distance: number) {
      const share = 1 - distance / creatures.hearRadius;
      if (enemy.type === 'flyer') wings.add(dx, dy, distance, share);
      else if (WALKERS.has(enemy.type)) feet.add(dx, dy, distance, share);
      if (CALLS[enemy.type] && Math.random() * ++callers < 1) caller = enemy; // reservoir sample one nearby caller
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
