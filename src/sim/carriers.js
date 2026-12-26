// Carriers (config/carrier.js) that bring a heavy machine: world.carriers [{type (ALLIES), x, y, z (ground), face, mode, t, down}]. Nothing harms one.
// Events: carrierDown {x, y} as it sets its load down.
import { ALLIES, CARRIER } from '../config/index.js';
import { carrierGone, loaded } from '../core/carrier.js';
import { spawnAlly } from './allies.js';
import { heightAt, openGround } from './terrain.js';

/** One with an allied machine sets off for (x, y), `ahead`: the sim angle the fight lies in. */
export function sendCarrier(world, type, x, y, ahead, mode) {
  const [px, py] = openGround(world.map, x, y, ALLIES[type].radius, CARRIER.search);
  const side = px < world.arena.w / 2 ? 1 : -1; // from the nearer edge, so it crosses the least of the field
  world.carriers.push({ type, x: px, y: py, z: heightAt(world.map, px, py), face: ahead + side * CARRIER.slant, mode, t: 0, down: false });
}

export function updateCarriers(world, dt) {
  for (const c of world.carriers) {
    c.t += dt;
    if (c.down || loaded(c)) continue;
    c.down = true;
    spawnAlly(world, c.type, c.x, c.y, { mode: c.mode, face: c.face });
    world.events.emit('carrierDown', { x: c.x, y: c.y });
  }
  if (world.carriers.some(carrierGone)) world.carriers = world.carriers.filter((c) => !carrierGone(c));
}
