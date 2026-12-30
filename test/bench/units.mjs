// Keeping the picture of units and effects up to date: a full field of machines, a full squad and two gun turrets, two kills in every other frame.
import { shipLeaves } from '../../src/core/flight/opening.ts';
import { restingGuns } from '../../src/render/effects/gundeck.ts';
import * as THREE from 'three';
import { ALLY_AI, ENEMY_AI, TURRETS } from '../../src/config/index.ts';
import { buildUnits } from '../../src/render/units.ts';
import { buildEffects } from '../../src/render/effects/index.ts';
import { createWorld } from '../../src/sim/world.ts';
import { heightAt } from '../../src/sim/terrain.ts';
import { spawnEnemy } from '../../src/sim/enemies.ts';
import { spawnAlly } from '../../src/sim/allies.ts';
import { killEnemy } from '../../src/sim/combat.ts';
import { bestBuild, buildReport } from '../lib/timing.mjs';

const TYPES = ['mite', 'mite', 'mite', 'mite', 'leaper', 'beetle', 'spitter', 'bomber', 'charger', 'flyer', 'reaver', 'brood'];
const ALLIES = ['trooper', 'trooper', 'launcher', 'walker'];
const MACHINES = +(process.env.CROWD ?? ENEMY_AI.maxAlive), SQUAD = ALLY_AI.maxAlive - 5, // a night starts with a few
  FRAMES = 600, WARM = 120, DT = 1 / 60;

function crowdedWorld() {
  const world = createWorld(1, { seed: 2 });
  for (let i = 0; i < MACHINES; i++) Object.assign(spawnEnemy(world, TYPES[i % TYPES.length], 500 + (i % 30) * 40, 500 + Math.floor(i / 30) * 40), { vx: 60, vy: 20 });
  world.allies = [];
  for (let i = 0; i < SQUAD; i++) Object.assign(spawnAlly(world, ALLIES[i % 5], 400 + i * 30, 300, { mode: 'hold' }), { vx: 40 + i, vy: 10 });
  for (const side of [-60, 60]) world.sentries.push({ id: side, x: world.player.x + side, y: world.player.y - 60, kind: 'gun', def: TURRETS.gun, ammo: 900, maxAmmo: 1800, spin: 1, firing: true });
  return world;
}

function move(world, frame) {
  for (const e of world.enemies) { e.x += e.vx * DT; e.y += e.vy * DT; e.facing += 0.01; }
  for (const a of world.allies) { a.x += a.vx * DT; a.y += a.vy * DT; a.aim = frame * 0.02; a.fireT = (frame % 20) / 60; }
  for (const s of world.sentries) { s.aim = frame * 0.02; world.events.emit('sentryShot', { id: s.id, x: s.x, y: s.y, aim: s.aim, kind: 'gun', spin: 1 }); }
  if (frame % 2) return;
  for (let i = 0; i < 2; i++) { // replaced by fresh ones
    const e = world.enemies[(frame * 7 + i * 13) % world.enemies.length];
    killEnemy(world, e, 'player');
    spawnEnemy(world, e.type, e.x + 300, e.y).vx = 60;
  }
  world.enemies = world.enemies.filter((e) => !e.dead);
}

export default function run() {
  const world = crowdedWorld(), scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera();
  const ctx = { THREE, scene, camera, renderer: { getDrawingBufferSize: (v) => v.set(1280, 720) }, env: { seat: { falling: false }, ship: { guns: restingGuns(), fire: 0, charge: 0, drawn: { value: { x: 1, y: 1 } }, berth: shipLeaves(0, Infinity, {}) } }, heightAt: (x, y) => heightAt(world.map, x, y), quality: { name: 'high', shadows: true } };
  const units = bestBuild(() => buildUnits(ctx), 1), effects = bestBuild(() => buildEffects({ ...ctx, muzzleAt: units.muzzleAt }, world), 1);
  const parts = { units, effects }, ms = { units: 0, effects: 0 };
  camera.position.set(world.player.x, 40, world.player.y);
  for (let frame = 1; frame <= FRAMES; frame++) {
    move(world, frame);
    const events = world.events.drain();
    for (const [name, { result }] of Object.entries(parts)) {
      const t = performance.now();
      for (const ev of events) result.handleEvent(ev);
      result.sync(world, DT, frame * DT, { yaw: 0 });
      if (frame > WARM) ms[name] += performance.now() - t;
    }
  }
  for (const [name, built] of Object.entries(parts)) console.log(`${name}: built in ${buildReport(built)}; ${(ms[name] / (FRAMES - WARM)).toFixed(3)} ms per frame`);
}
