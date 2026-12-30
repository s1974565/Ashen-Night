// How the telegraphed attacks of the swarm (world.hazards) come down once their time is up: a circle with what climbs out of it, what goes on burning and what runs out from it; beams burn as beams.js has it.
import { ENEMY_AI as AI } from '../../config/index.js';
import { topAt } from '../../core/dome.js';
import { TAU, dist2 } from '../../core/math.js';
import { dealtBy, domeAgainst, fromOutside, wearDome, wearNear } from '../domes.js';
import { hullTop } from '../hull.js';
import { heightAt } from '../terrain.js';
import { blast, impactAt, strike } from './attacks.js';
import { batter, fireBeam, lookAlong } from './beams.js';
import { handful, roomLeft, spawnBeside } from './body.js';

/** The ring of a stamp runs outward: whoever of the player's side it reaches on the ground is thrown, each once; a dome it reaches from outside takes the blow for those in it. True while it runs. */
function runRing(world, h, dt) {
  const { speed, width, reach, damage, clear, knock } = h.ring, from = h.r, p = world.player;
  h.r += speed * dt;
  const met = (b) => { const d = Math.sqrt(dist2(b.x, b.y, h.x, h.y)); return d > from && d <= h.r + width / 2; };
  const hit = (b, kind) => {
    if (h.met.includes(b) || !met(b)) return;
    h.met.push(b);
    strike(world, b, kind, damage, h, knock);
  };
  for (const dome of world.domes) {
    if (h.met.includes(dome) || Math.sqrt(dist2(dome.x, dome.y, h.x, h.y)) > h.r + dome.r) continue;
    h.met.push(dome);
    if (fromOutside(dome, h)) wearNear(world, dome, damage, h.x, h.y, dealtBy(h));
  }
  if (p.mode !== 'dropping' && p.z < clear) hit(p, 'player');
  for (const a of world.allies) if (!a.dead) hit(a, 'ally');
  return h.r < reach;
}

/** Its shell held machines: they climb out where it burst. */
function hatch(world, { x, y, r, brood }) {
  for (let i = Math.min(handful(world, brood.count), roomLeft(world)); i > 0; i--) {
    const a = world.rng.next() * TAU, d = world.rng.next() * r;
    spawnBeside(world, brood.type, x + Math.cos(a) * d, y + Math.sin(a) * d, { emerge: AI.hatch });
  }
}

/** What comes down on a dome from outside bursts up there, and nothing of it gets in: no brood, no ring, no fire. False: it is spent. */
function burstOn(world, h, dome) {
  const { x, y, r, damage, source } = h, z = topAt(dome, Math.hypot(x - dome.x, y - dome.y));
  wearDome(world, dome, damage, x, y, z, dealtBy(h));
  world.events.emit('impact', { x, y, r, source, lift: z - heightAt(world.map, x, y) });
  return false;
}

/** A circle comes down; true unless a dome stopped it. batter: hull that a gate in it loses, whatever its guard says; brood: what climbs out; ring: what runs out from there. */
function land(world, h) {
  const dome = domeAgainst(world, h.x, h.y, h);
  if (dome) return burstOn(world, h, dome);
  impactAt(world, h, h.damage, AI.areaKnock, h.source, h.ox === undefined ? 0 : hullTop(world, h.x, h.y));
  if (h.batter) batter(world, h, h.batter);
  if (h.brood && !world.dawn) hatch(world, h);
  return true;
}

/** Ground that burns where something has come down hurts whoever stands in it; true while it does. */
function burnOn(world, h, dt) {
  if (!(h.active > 0)) return false;
  h.firing = true;
  h.active -= dt;
  h.tick -= dt;
  if (h.tick <= 0) {
    h.tick = AI.beamTick;
    blast(world, h, h.dps * AI.beamTick, 0);
  }
  return h.active > 0;
}

/** Telegraphed attacks resolve when their timer runs out; an attacker's own telegraph vanishes if it dies. */
export function updateHazards(world, dt) {
  const list = world.hazards;
  let w = 0;
  for (let i = 0; i < list.length; i++) {
    const h = list[i];
    if (h.owner && h.owner.dead) continue;
    h.t -= dt;
    if (h.t > 0) {
      if (h.owner && h.active && !h.visualOnly) lookAlong(world, h, dt);
      list[w++] = h;
      continue;
    }
    if (h.visualOnly) continue;
    if (h.kind === 'ring') {
      if (runRing(world, h, dt)) list[w++] = h;
      continue;
    }
    if (h.kind === 'circle' && !h.firing && !land(world, h)) continue;
    if (h.ring) {
      Object.assign(h, { kind: 'ring', firing: true, met: [], owner: null });
      list[w++] = h;
      continue;
    }
    if (h.kind === 'circle' ? burnOn(world, h, dt) : fireBeam(world, h, dt)) list[w++] = h;
  }
  list.length = w;
}
