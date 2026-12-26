// How a screen of the swarm's (the curtain in one of its gates, props/gates.js, or the dome over a large base's core, effects/bases.js)
// shows how its furnaces are doing: it thins with each one that dies, and falters for a moment as it happens.
import { PROPS, VISUALS } from '../config/index.js';
import { approach, clamp, lerp } from '../core/math.js';
import { valueNoise } from '../core/noise.js';

const S = VISUALS.screens;

/** Follows one screen: (furnaces that burn, of how many, dt, time) => its strength, about 0..1. seed: so that no two falter alike. */
export function createFalter(seed) {
  let lit = -1, left = 1, fit = 0; // left: share of its furnaces, eased; fit: 1 → 0 since the last one died
  return (now, of, dt, time) => {
    const share = of > 0 ? now / of : 1;
    if (lit < 0) left = share;
    else if (now < lit) fit = 1;
    lit = now;
    left += (share - left) * approach(3, dt);
    fit = Math.max(0, fit - dt / S.time);
    const dip = clamp((valueNoise(time * S.rate, seed) - 0.35) / 0.3, 0, 1);
    return lerp(S.weak, 1, left) * (1 - fit * S.depth * dip);
  };
}

/** Seconds a gate that has given way still stands: the others of a wall of the swarm's follow the one that was opened. */
export const lagOf = (gate) => (gate.hostile && gate.lit > 0 ? PROPS.gate.hostile.lag : 0);
