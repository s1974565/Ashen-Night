// What moves at the building sites of the power complex (world.works): bulldozers that push earth up to a bank, cranes that hold a turret over its bed and let it down as the work goes on, and
// what lies about at every site: plate, gas bottles, a welding set, timber. The turret itself is one of units/support.js, hung where `loadOf` says.
import { WORKS as W } from '../../config/index.js';
import { smoothstep } from '../../core/math.js';
import { HALF_PI, chance, pick, range, truss } from './parts.js';
import { buildModel } from './model.js';

const SIDES = [-1, 1], TIP = 118, FOOT = 26, ROPE = 20; // heights of the boom's head and foot, of the sling over a load

/** Every turret that is being set up: {job, done (0..1)}; its bed is ready at `bed`, and from `drop` on the crane lets it down. */
export const STAGE = { bed: 0.25, drop: [0.3, 0.92] };
export function* turretsToCome({ crews }) {
  for (const c of crews) for (let k = c.at; k < c.jobs.length; k++) if (c.jobs[k].kind === 'pit') { const done = k === c.at ? c.done : c.jobs[k].done; if (done < 1) yield { job: c.jobs[k], done }; }
}

/** How high over the ground a turret of so much work hangs, and how it turns in the wind. */
export function loadOf(done, time, seed) {
  const up = 1 - smoothstep(...STAGE.drop, done);
  return { up: up * 44, turn: Math.sin(time * 0.4 + seed) * 0.5 * up, sway: Math.sin(time * 0.9 + seed * 2) * 2.4 * up };
}

/** A bulldozer toward +X, 60 long. */
function dozer(b) {
  const yellow = 0xe0a828;
  for (const s of SIDES) {
    b.box('rubber', -3, 1, s * 12.5, 42, 10, 8);
    for (const x of [-24, 18]) b.add('rubber', b.U.cyl, x, 6, s * 12.5, 10, 8, 10, { rx: HALF_PI });
    for (let x = -24; x < 20; x += 5) b.box('metalDark', x, 11, s * 12.5, 2, 1, 8.6, { cast: false });
    b.box('metalDark', -3, 5, s * 16.6, 30, 3, 0.8, { cast: false });
    b.beam('paint', 4, 7, s * 18, 29, 5, s * 18, 3.4, { tint: yellow });
    b.beam('metalLight', 14, 18, s * 7, 28, 11, s * 9, 1.8);
  }
  b.box('paint', 8, 8, 0, 26, 13, 15, { tint: yellow });
  b.box('metalDark', 21.4, 9, 0, 1, 10, 12, { cast: false });
  b.box('paint', -14, 8, 0, 18, 9, 19, { tint: yellow });
  b.box('glass', -12, 17, 0, 15, 11, 15);
  b.box('paint', -12, 28, 0, 19, 2.4, 19, { tint: yellow });
  for (const x of [-19.4, -4.6]) for (const s of SIDES) b.beam('paint', x, 17, s * 7.6, x, 28, s * 7.6, 1.6, { tint: yellow });
  b.cyl('metalDark', 12, 21, 4, 1.3, 11);
  for (const [y, x] of [[1, 31.4], [6, 30], [11, 30.4]]) b.box('metal', x, y, 0, 2, 6, 44, { rz: (y - 6) * -0.05, tint: 0xc8a050 });
  b.add('soil', b.rocks[1], 38, 3, 0, 16, 12, 40, { tint: 0xb8a48c });
  b.add('soil', b.rocks[2], 41, 1.5, 9, 14, 7, 24, { tint: 0xa08c76 });
  for (const s of SIDES) {
    b.halo(-3, 29, s * 7, 20, 0xfff1c8, 0.9);
    b.halo(-22, 27, s * 7, 9, 0xff3020, 0.7);
    b.box('headlight', -3, 28, s * 7, 1.4, 3, 4, { cast: false });
    b.coneTo(-3, 29, s * 7, 170, 0, s * 26, 44);
  }
  b.halo(-12, 34, 0, 18, 0xffa030, 0.9);
}

/** What a crew has around it at its site, in the frame of the job (+X outward). */
function litter(b, { kind }) {
  if (kind === 'pit') {
    b.cyl('concrete', 0, -6, 0, W.pit.r, W.pit.up + 5, { tint: 0xc4c0b6 });
    b.cyl('hazard', 0, W.pit.up - 5, 0, W.pit.r + 0.4, 2.6, { cast: false });
    b.cyl('metalDark', 0, W.pit.up - 1, 0, W.pit.r * 0.62, 1);
    for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283; b.cyl('metalLight', Math.cos(a) * 17, W.pit.up - 1, Math.sin(a) * 17, 0.8, 3, { cast: false }); }
    for (let i = -3; i <= 3; i++) b.box('sandbag', W.pit.r + 6, 0, i * 12, 11, 7, 12.6, { ry: range(b, -0.1, 0.1) });
    for (let i = -2; i <= 2; i++) b.box('sandbag', W.pit.r + 7, 7, i * 12 + 4, 10, 6.6, 12.6, { ry: range(b, -0.1, 0.1) });
  }
  if (kind === 'bank') return;
  const back = kind === 'wall' ? -50 : -72;
  for (const z of [-30, 34]) for (let i = 0; i < 5; i++) b.box(i % 2 && kind === 'wall' ? 'corrugated' : 'metal', back, i * 2.2, z, 24, 2, 40, { ry: range(b, -0.14, 0.14), tint: pick(b, [0xa56a54, 0x9a604c, 0x8f979c]) });
  for (const z of [-2, 4]) b.cyl(z < 0 ? 'paint' : 'metal', back + 22, 0, z, 2.4, 17, { tint: z < 0 ? 0xb8402c : 0x4a7a9a }); // gas for the torches
  b.box('paint', back + 8, 0, 0, 12, 13, 9, { tint: 0xd8a62c });
  b.beam('rubber', back + 14, 9, 0, -22, 1, range(b, -16, 16), 1, { cast: false });
  if (kind === 'wall') for (const z of [-46, 0, 46]) { // a scaffold on this side of it
    for (const s of SIDES) b.beam('metalLight', -17, 0, z + s * 14, -17, 40, z + s * 14, 1.4);
    b.box('plank', -19, 18, z, 9, 1.4, 34);
    b.beam('metalLight', -17, 2, z - 14, -17, 34, z + 14, 1, { cast: false });
  }
  for (const z of [-62, 66]) if (chance(b, 0.8)) {
    b.beam('metalDark', back, 0, z, back, 40, z, 2);
    b.box('metalDark', back + 1, 39, z, 3, 6, 10);
    b.lamp(back + 4, 42, z, 4, { color: 0xfff0cc, intensity: 1.5, distance: 1.3 });
    b.coneTo(back + 4, 42, z, 0, 0, z * 0.3, 46);
  }
}

const styleAt = (map, style, { x, y }) => map.obstacles.filter((o) => o.style === style).reduce((a, o) => (!a || Math.hypot(o.x - x, o.y - y) < Math.hypot(a.x - x, a.y - y) ? o : a), null);

/** Per-frame update (world, time, emitters, lights) of everything at the sites, or null on nights without. */
export function* buildWorksite(env, haloed, world) {
  const { ctx, parent, map } = env, { works } = world, { THREE } = ctx;
  if (!works) return null;
  const jobs = works.crews.flatMap((c) => c.jobs);
  parent.add(haloed(yield* buildModel(env, 0, 0, (b) => { for (const j of jobs) b.sub(j.x, ctx.heightAt(j.x, j.y), j.y, -j.aim, () => litter(b, j)); })));
  const booms = [];
  for (const job of jobs.filter((j) => j.kind === 'pit')) {
    const crane = styleAt(map, 'rigcrane', job), ground = ctx.heightAt(crane.x, crane.y), dx = job.x - crane.x, dz = job.y - crane.y, bed = ctx.heightAt(job.x, job.y) + W.pit.up;
    const tip = TIP + bed - W.pit.up - ground, boom = haloed(yield* buildModel(env, 0, 0, (b) => {
      const { beam } = b;
      b.beam = (name, ...a) => beam.call(b, name, ...a.slice(0, 7), { ...a[7], tint: 0xe0a828 });
      truss(b, 'paint', -dx * 0.06, FOOT, -dz * 0.06, dx, tip, dz, 8, 12, 1.7);
      b.beam = beam;
      b.beam('metalLight', dx * 0.1, FOOT - 4, dz * 0.1, dx * 0.4, FOOT + (TIP - FOOT) * 0.36, dz * 0.4, 5);
      b.box('metalDark', dx, tip - 5, dz, 7, 8, 7);
      b.blink(dx, tip + 6, dz, 3);
    }));
    boom.position.set(crane.x, ground, crane.y);
    const rope = haloed(yield* buildModel(env, 0, 0, (b) => {
      b.beam('metalDark', 0, 0, 0, 0, 1, 0, 0.9, { cast: false });
    }));
    const hook = haloed(yield* buildModel(env, 0, 0, (b) => {
      b.box('hazard', 0, 0, 0, 4, 7, 4);
      for (const [x, z] of [[9, 0], [-9, 0], [0, 9], [0, -9]]) b.beam('metalDark', 0, 0, 0, x, -ROPE, z, 0.7, { cast: false });
    }));
    parent.add(boom, rope, hook);
    booms.push({ job, crane, boom, rope, hook, bed });
  }
  const slot = env.slots.alloc(0, 0, 0, 30), model = haloed(yield* buildModel(env, 0, slot, dozer));
  const roots = works.dozers.map((_, i) => {
    const root = new THREE.Group();
    root.rotation.order = 'YXZ';
    root.add(i ? model.clone() : model);
    parent.add(root);
    return { root, smoke: { x: 0, y: 0, z: 0, h: 2, spread: 3, smoke: 0.5, fire: 0 }, light: { x: 0, y: 0, z: 0, color: 0xfff1c8, intensity: 1.5, distance: 1.3 } };
  });
  return (w, time, emitters, lights) => {
    const left = new Map([...turretsToCome(w.works)].map(({ job, done }) => [job, done]));
    booms.forEach(({ job, crane, boom, rope, hook, bed }, i) => {
      const done = left.get(job), up = done === undefined ? 40 : loadOf(done, time, i).up + ROPE + 26, sway = done === undefined ? 0 : loadOf(done, time, i).sway;
      boom.visible = rope.visible = hook.visible = !crane.dead;
      hook.position.set(job.x + sway, bed + up, job.y);
      rope.position.set(job.x + sway * 0.5, bed + up, job.y);
      rope.scale.set(1, Math.max(1, TIP - W.pit.up - up - 4), 1);
    });
    w.works.dozers.forEach((d, i) => {
      const { root, smoke, light } = roots[i], c = Math.cos(d.aim), s = Math.sin(d.aim), front = ctx.heightAt(d.x + c * 22, d.y + s * 22), back = ctx.heightAt(d.x - c * 22, d.y - s * 22), y = (front + back) / 2, running = d.v > 1;
      root.position.set(d.x, y + (running ? Math.sin(time * 31 + i) * 0.25 : 0), d.y);
      root.rotation.set(0, -d.aim, Math.atan2(front - back, 44));
      Object.assign(smoke, { x: d.x + c * 12, y: y + 30, z: d.y + s * 12, smoke: w.works.stopped ? 0 : running ? 0.5 : 0.25 });
      if (smoke.smoke) emitters.push(smoke);
      lights.push(Object.assign(light, { x: d.x + c * 60, y: y + 24, z: d.y + s * 60 }));
    });
  };
}
