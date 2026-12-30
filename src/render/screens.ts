// How a screen of the swarm's (the dome over a large base's core, effects/bases.ts, and the light of its gates, props/gates.ts)
// shows how its furnaces are doing: it thins with each one that dies, and falters for a moment as it happens.
import type { Gate } from './types.ts';
import { PROPS, VISUALS } from '../config/index.ts';
import { approach, clamp, lerp } from '../core/math.ts';
import { valueNoise } from '../core/noise.ts';

const screensLook = VISUALS.screens;

/** Follows one screen: (furnaces that burn, of how many, dt, time) => its strength, about 0..1. seed: so that no two falter alike. */
export function createFalter(seed: number) {
  let lit = -1, left = 1, fit = 0; // left: share of its furnaces, eased; fit: 1 → 0 since the last one died
  return (now: number, of: number, dt: number, time: number) => {
    const share = of > 0 ? now / of : 1;
    if (lit < 0) left = share;
    else if (now < lit) fit = 1;
    lit = now;
    left += (share - left) * approach(3, dt);
    fit = Math.max(0, fit - dt / screensLook.time);
    const dip = clamp((valueNoise(time * screensLook.rate, seed) - 0.35) / 0.3, 0, 1);
    return lerp(screensLook.weak, 1, left) * (1 - fit * screensLook.depth * dip);
  };
}

/** Seconds a gate that has given way still stands: the others of a wall of the swarm's follow the one that was opened. */
export const lagOf = (gate: Partial<Pick<Gate, 'hostile' | 'lit'>>) => (gate.hostile && gate.lit! > 0 ? PROPS.gate.hostile.lag : 0);
