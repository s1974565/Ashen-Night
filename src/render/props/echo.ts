import type { HeightAt } from '../types.ts';
import type { World } from '../../sim/types.ts';
import type { Builder } from './builder.ts';
import type { LightCandidate, FlashPoint } from './lights.ts';
import type { ModelEnv } from './model.ts';
// Echo, who has been calling out of the house in the canyon (props/signalhouse.ts): about as wide as a hand, with a light in it that blinks as it speaks. It sits on the luggage near the open side,
// and once it has had its say it runs to the player; from there on it is part of what they see of their own machine (units/passenger.ts).
import { ECHO } from '../../config/index.ts';
import { runOf } from '../../core/battle/echo.ts';
import { isSearching } from '../../sim/director.ts';
import { TAU, lerp, smoothstep } from '../../core/math.ts';
import { BALLS, LIGHTS, LIMBS } from '../echoshape.ts';
import { HALF_PI } from './parts.ts';
import { buildModel } from './model.ts';

function body(builder: Builder) {
  builder.scaled(ECHO.span / 10, () => {
    for (const [at, size, tint, rx] of BALLS) builder.add('chitin', builder.U.ball, ...at, ...size, { tint, rx, cast: false });
    for (const [from, to, thick, tint] of LIMBS) builder.beam('sinew', ...from, ...to, thick, { tint, cast: false });
  });
}

function light(builder: Builder) {
  builder.scaled(ECHO.span / 10, () => { for (const [at, size] of LIGHTS) builder.add('coolGlow', builder.U.ball6, ...at, ...size, { tint: ECHO.tint, glow: 1.7, cast: false }); });
}

/** Where it is by now, its feet: out {x, y, z}. */
export function echoAt({ signal, player }: World, heightAt: HeightAt, now: number, out: Partial<FlashPoint>) {
  const way = runOf(signal!, now), { echo: at, house } = signal!, progress = smoothstep(0, 1, way), posX = lerp(at.x, player.x, progress), posZ = lerp(at.y, player.y, progress), { hop, rate, leap } = ECHO.gait, running = way > 0 && way < 1;
  const seat = heightAt(house.x, house.y) + at.up, foot = heightAt(posX, posZ);
  return Object.assign(out, { x: posX, y: way < leap ? lerp(seat, foot, (way / leap) ** 2) : foot + (running ? Math.abs(Math.sin(now * rate * Math.PI)) * hop * ECHO.span : 0), z: posZ });
}

/** Its per-frame update (world, time, lights), or null on a map without the house. */
export function* buildEcho(env: ModelEnv, world: World) {
  const at = world.map.signal?.echo;
  if (!at) return null;
  const { ctx, slots, parent } = env, slot = slots.alloc(at.x, ctx.heightAt(at.x, at.y) + at.up, at.y, ECHO.span);
  const shape = yield* buildModel(env, 0, slot, body), glow = yield* buildModel(env, 0, slot, light), root = new ctx.THREE.Group();
  root.add(shape.group, glow.group);
  parent.add(root);
  const lamp = { x: 0, y: 0, z: 0, color: ECHO.tint, intensity: 0, distance: ECHO.lamp.distance };
  return (inputWorld: World, time: number, lights: LightCandidate[]) => {
    const { signal, player } = inputWorld, structure = signal!, way = runOf(structure, inputWorld.time);
    root.visible = isSearching(inputWorld) && way < 1;
    if (!root.visible) return;
    const voice = speech(structure, time, inputWorld.time), { x: posX, y: posY, z: posZ } = echoAt(inputWorld, ctx.heightAt, inputWorld.time, root.position), still = way > 0 ? 0 : 1;
    root.rotation.y = Math.atan2(player.x - at.x, player.y - at.y) - HALF_PI + Math.sin(time * 0.7) * 0.12 * still; // it looks at whoever comes
    root.rotation.x = way > ECHO.gait.leap ? Math.sin(inputWorld.time * ECHO.gait.rate * TAU) * ECHO.gait.roll : 0;
    root.position.y += Math.max(0, Math.sin(time * 1.9)) * ECHO.span * 0.012 * still;
    glow.group.visible = voice > ECHO.lamp.dark;
    Object.assign(lamp, { x: posX, y: posY + ECHO.lamp.up, z: posZ, intensity: ECHO.lamp.gain * voice });
    lights.push(lamp);
  };
}

/** How brightly its light burns, 0..1: with its words, as each call goes out and once it has been found; between them it only glimmers. */
export function speech(signal: NonNullable<World['signal']>, time: number, now: number) {
  const { words, says, rate, rest } = ECHO, since = signal.foundAt !== null ? now - signal.foundAt - says : now - signal.at;
  if (since < 0 || since > words) return rest * (0.8 + 0.2 * Math.sin(time * 1.3));
  return 0.35 + 0.65 * Math.abs(Math.sin(since * rate) * Math.sin(since * rate * 0.37 + 0.6));
}
