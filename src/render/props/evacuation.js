// The people who leave Reedwater on the first night, and their buses (world.evacuation, sim/director/evacuation.js). The people are scenery and no more: they come out of the doors with what
// they can carry, families together, queue beside a bus and are in it before it leaves. One mesh holds them all; where each of them is follows from the time alone.
import { EVACUATION as E } from '../../config/index.js';
import { clamp, dist, dist2 } from '../../core/math.js';
import { objDist } from '../../core/geom.js';
import { createRng } from '../../core/rng.js';
import { buildModel } from './model.js';
import { bus as townBus } from './vehicles.js';
import { COATS, crowdOf, figure, showCrowd } from './figure.js';

const P = E.people, BODY = [0xb8862c, 0x4d6f86, 0xc9c6b8, 0x8a4434];
/** Whether one can walk straight from a to b. */
function clear(map, [ax, ay], [bx, by]) {
  const long = Math.hypot(bx - ax, by - ay), mx = (ax + bx) / 2, my = (ay + by) / 2;
  const near = map.obstacles.filter((o) => !o.dead && dist(o.x, o.y, mx, my) < long / 2 + 160);
  for (let s = 12; s < long; s += 14) for (const o of near) if (objDist(o, ax + ((bx - ax) * s) / long, ay + ((by - ay) * s) / long) < 6) return false;
  return true;
}

/** From a door to the queue at `corner`: straight, or over the pavement of the main street; null if something is in the way. */
function wayFrom(map, d, corner, street) {
  if (clear(map, d, corner)) return [corner, d];
  for (const y of [d[1], d[1] + 90, d[1] - 90, d[1] + 200]) {
    const at = [street, y];
    if (clear(map, d, at) && clear(map, at, corner)) return [corner, at, d];
  }
  return null;
}

/** Everybody who leaves: {bus, path [[x, y], ...] from the door of the bus back to where they come from, long (all of it), queue (its first stretch), k (place in the queue), boards (at which time), start, v, beside, tall, coat, bag (0 | 1), waves}. */
function everybody(map, { buses, doors }) {
  const rng = createRng(77), all = [];
  for (const bus of buses) {
    const c = Math.cos(bus.aim), s = Math.sin(bus.aim), side = Math.sign(E.curb), at = (u, v) => [bus.x + c * u - s * v * side, bus.y + s * u + c * v * side]; // u ahead, v away from the road
    const enter = at(E.long * 0.33, E.half + 2), corner = at(-E.long * 0.2, E.half + 9);
    const homes = doors.filter((d) => dist(...d, ...corner) < P.reach).map((d) => wayFrom(map, d, corner, corner[0] - side * 22)).filter(Boolean);
    const kerb = [300, 420, 540, -230, -330].map((u) => wayFrom(map, at(-u, 34 - 16 * rng.next()), corner, corner[0] - side * 22)).filter(Boolean);
    const from = [...homes, ...homes, ...kerb];
    all.push({ bus, path: [at(E.long * 0.33 - 24, E.half + 10), at(E.long * 0.33 - 40, E.half + 14)], long: 0, queue: 0, k: 0, boards: bus.leaves - P.shut + 0.6, start: -100, v: 0, beside: 0, tall: 1.06, coat: P.vest, bag: 0, waves: true, step: rng.next() * 6 });
    for (let k = 0; k < P.each;) {
      const family = rng.chance(0.45), many = Math.min(P.each - k, family ? rng.int(2, 4) : 1), home = from.length ? rng.pick(from) : [corner, at(-240, 30)], walk = rng.range(...P.walk) * (family ? 0.9 : 1), late = rng.chance(0.55) ? rng.range(...P.early) : rng.range(2, 16);
      for (let i = 0; i < many; i++, k++) {
        const child = family && i > 0 && rng.chance(P.child * 2.2), door = home.at(-1), path = [enter, ...home.slice(0, -1), [door[0] + rng.range(-9, 9), door[1] + rng.range(-9, 9)]], long = path.reduce((sum, q, n) => sum + (n ? dist(...q, ...path[n - 1]) : 0), 0);
        const boards = bus.leaves - P.shut - (P.each - 1 - k) * P.board;
        all.push({ bus, path, long, queue: dist(...enter, ...corner), k, boards, start: boards - long / walk - late, v: walk, beside: i * 6 - (many - 1) * 3, tall: rng.range(...P.height) * (child ? 0.62 : 1) / 17, coat: rng.pick(COATS), bag: !child && rng.chance(P.bag) ? 1 : 0, step: rng.next() * 6 });
      }
    }
  }
  return all;
}

/** Their per-frame update (evacuation, player, time, dt, lights); `haloed` adds the halos of a model to it. */
export function* buildEvacuation(env, haloed, world) {
  const { ctx, parent, map, slots } = env, { THREE } = ctx, { buses } = world.evacuation, slot = slots.alloc(0, 0, 0, 30), models = [];
  for (const tint of BODY.slice(0, Math.min(BODY.length, buses.length))) {
    models.push(haloed(yield* buildModel(env, 0, slot, (b) => {
      const add = b.add; // the bus of the towns, in this one's colour, and lit inside
      b.add = (name, T, x, y, z, sx, sy, sz, o = {}) => add(name === 'glass' && sx > 40 ? 'warmGlow' : name === 'paint' ? 'armour' : name, T, x, y, z, sx, sy, sz, { ...o, ...(o.paint && { paint: false, tint }), ...(name === 'glass' && sx > 40 && { glow: 0.55 }) });
      try { townBus.model(b); } finally { b.add = add; }
      for (const s of [-1, 1]) {
        b.halo(57, 9, s * 9, 30, 0xfff1c8, 0.6);
        b.coneTo(55, 9, s * 9, 250, 0, s * 22, 34);
        b.halo(-56, 10, s * 10, 14, 0xff3020, 0.5);
      }
      b.box('armour', 0, 4.4, 13.9 * Math.sign(E.curb), 100, 4, 0.6, { tint: 0xf0ece0, cast: false });
      b.box('warmGlow', 38, 5, 14.6 * Math.sign(E.curb), 11, 23, 0.6, { glow: 0.9, cast: false }); // the open door
    })));
    yield;
  }
  const roots = buses.map((_bus, i) => {
    const root = new THREE.Group();
    root.rotation.order = 'YXZ';
    root.add(models[i % models.length].clone());
    parent.add(root);
    return root;
  });
  const people = everybody(map, world.evacuation), crowd = crowdOf(ctx, parent, figure(THREE), people.length), { mesh, gait } = crowd, color = new THREE.Color();
  people.forEach((p, i) => { mesh.setColorAt(i, color.set(p.coat)); gait.array[i * 3 + 2] = p.waves ? 2 : p.bag; });
  crowd.n = people.length;
  showCrowd(crowd);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), at = new THREE.Vector3(), size = new THREE.Vector3();
  const lamps = buses.map(() => ({ x: 0, y: 0, z: 0, color: 0xfff1c8, intensity: 1, distance: 1.1 })); // before each bus

  /** How far each of them still has to go at t: along its way, then up the queue as those before it get in. */
  const left = (p, t) => Math.max(clamp(p.long - p.v * (t - p.start), 0, p.long), Math.min(p.k, Math.max(0, (p.boards - t) / P.board)) * P.step);

  function person(p, i, t, player) {
    const togo = left(p, t);
    if (t >= p.boards || t < p.start - 7) return false;
    const fast = clamp((left(p, t - 0.25) - togo) * 4, 0, 40);
    let n = 1, rest = togo, stretch = dist(...p.path[0], ...p.path[1]);
    while (n < p.path.length - 1 && rest > stretch) { rest -= stretch; n++; stretch = dist(...p.path[n - 1], ...p.path[n]); }
    const a = p.path[n - 1], b = p.path[n], s = rest / Math.max(1, stretch), dx = a[0] - b[0], dy = a[1] - b[1], long = Math.hypot(dx, dy) || 1, off = p.beside * clamp((togo - p.queue) / 60, 0, 1);
    let x = a[0] - dx * s - (dy / long) * off, y = a[1] - dy * s + (dx / long) * off;
    const near = Math.sqrt(dist2(x, y, player.x, player.y));
    if (near < E.shy) { x += ((x - player.x) / (near || 1)) * (E.shy - near); y += ((y - player.y) / (near || 1)) * (E.shy - near); }

    gait.array[i * 3] = p.waves ? p.step + t * 1.6 : p.step + (p.long - togo) / (2.6 * p.tall);
    gait.array[i * 3 + 1] = clamp(fast / 24, 0, 1) * 0.62;
    const face = fast > 1 || p.waves || togo < p.queue ? Math.atan2(dy, dx) : Math.atan2(dy, dx) + Math.sin(p.boards * 7) * 1.2;
    mesh.setMatrixAt(i, m.compose(at.set(x, ctx.heightAt(x, y), y), q.setFromAxisAngle(up, -face), size.setScalar(p.tall)));
    return true;
  }

  return (e, player, t, lights) => {
    e.buses.forEach((bus, i) => {
      const root = roots[i];
      root.visible = bus.state !== 'gone';
      if (!root.visible) return;
      const c = Math.cos(bus.aim) * 34, s = Math.sin(bus.aim) * 34, front = ctx.heightAt(bus.x + c, bus.y + s), back = ctx.heightAt(bus.x - c, bus.y - s);
      root.position.set(bus.x, (front + back) / 2, bus.y);
      root.rotation.set(0, -bus.aim, Math.atan2(front - back, 68));
      if (bus.state === 'drive') lights.push(Object.assign(lamps[i], { x: bus.x + c * 4, y: front + 16, z: bus.y + s * 4 }));
    });
    mesh.visible = t < e.buses.reduce((last, bus) => Math.max(last, bus.leaves), 0);
    if (!mesh.visible) return;
    people.forEach((p, i) => { if (!person(p, i, t, player)) mesh.setMatrixAt(i, m.makeScale(0, 0, 0)); });
    mesh.instanceMatrix.needsUpdate = gait.needsUpdate = true;
  };
}
