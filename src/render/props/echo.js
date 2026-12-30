// Echo, who has been calling out of the house in the canyon (props/signalhouse.js): about as wide as a hand, with a light in it that blinks as it speaks. It sits on the luggage near the open side,
// and once it has had its say it runs to the player; from there on it is part of what they see of their own machine (units/passenger.js).
import { ECHO } from '../../config/index.js';
import { runOf } from '../../core/echo.js';
import { TAU, lerp, smoothstep } from '../../core/math.js';
import { BALLS, LIGHTS, LIMBS } from '../echoshape.js';
import { HALF_PI } from './parts.js';
import { buildModel } from './model.js';

function body(b) {
  b.scaled(ECHO.span / 10, () => {
    for (const [at, size, tint, rx] of BALLS) b.add('chitin', b.U.ball, ...at, ...size, { tint, rx, cast: false });
    for (const [from, to, thick, tint] of LIMBS) b.beam('sinew', ...from, ...to, thick, { tint, cast: false });
  });
}

function light(b) {
  b.scaled(ECHO.span / 10, () => { for (const [at, size] of LIGHTS) b.add('coolGlow', b.U.ball6, ...at, ...size, { tint: ECHO.tint, glow: 1.7, cast: false }); });
}

/** Where it is by now, its feet: out {x, y, z}. */
export function echoAt({ signal: s, player: p }, heightAt, now, out) {
  const way = runOf(s, now), { echo: at, house } = s, k = smoothstep(0, 1, way), x = lerp(at.x, p.x, k), z = lerp(at.y, p.y, k), { hop, rate, leap } = ECHO.gait, running = way > 0 && way < 1;
  const seat = heightAt(house.x, house.y) + at.up, foot = heightAt(x, z);
  return Object.assign(out, { x, y: way < leap ? lerp(seat, foot, (way / leap) ** 2) : foot + (running ? Math.abs(Math.sin(now * rate * Math.PI)) * hop * ECHO.span : 0), z });
}

/** Its per-frame update (world, time, lights), or null on a map without the house. */
export function* buildEcho(env, world) {
  const at = world.map.signal?.echo;
  if (!at) return null;
  const { ctx, slots, parent } = env, slot = slots.alloc(at.x, ctx.heightAt(at.x, at.y) + at.up, at.y, ECHO.span);
  const shape = yield* buildModel(env, 0, slot, body), glow = yield* buildModel(env, 0, slot, light), root = new ctx.THREE.Group();
  root.add(shape.group, glow.group);
  parent.add(root);
  const lamp = { x: 0, y: 0, z: 0, color: ECHO.tint, intensity: 0, distance: ECHO.lamp.distance };
  return (w, time, lights) => {
    const { signal: s, player: p } = w, way = runOf(s, w.time);
    root.visible = s.state !== 'calls' && way < 1;
    if (!root.visible) return;
    const k = speech(s, time, w.time), { x, y, z } = echoAt(w, ctx.heightAt, w.time, root.position), still = way > 0 ? 0 : 1;
    root.rotation.y = Math.atan2(p.x - at.x, p.y - at.y) - HALF_PI + Math.sin(time * 0.7) * 0.12 * still; // it looks at whoever comes
    root.rotation.x = way > ECHO.gait.leap ? Math.sin(w.time * ECHO.gait.rate * TAU) * ECHO.gait.roll : 0;
    root.position.y += Math.max(0, Math.sin(time * 1.9)) * ECHO.span * 0.012 * still;
    glow.group.visible = k > ECHO.lamp.dark;
    Object.assign(lamp, { x, y: y + ECHO.lamp.up, z, intensity: ECHO.lamp.gain * k });
    lights.push(lamp);
  };
}

/** How brightly its light burns, 0..1: with its words, as each call goes out and once it has been found; between them it only glimmers. */
export function speech(s, time, now) {
  const { words, says, rate, rest } = ECHO, since = s.foundAt !== null ? now - s.foundAt - says : now - s.at;
  if (since < 0 || since > words) return rest * (0.8 + 0.2 * Math.sin(time * 1.3));
  return 0.35 + 0.65 * Math.abs(Math.sin(since * rate) * Math.sin(since * rate * 0.37 + 0.6));
}
