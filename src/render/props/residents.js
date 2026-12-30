// The people on the field (world.residents, sim/residents.js): instanced figures that walk, wait, run and fall, and the bags they drop as they run. Near ones have limbs and faces, those farther
// off are a few boxes. Nothing of what kills them shows but that they lie there.
import { RESIDENTS as R } from '../../config/index.js';
import { clamp, dist2 } from '../../core/math.js';
import { COATS, crowdOf, figure, plainFigure, pram, showCrowd } from './figure.js';

const NEAR = 420, STARE = 230, PRAMS = 90;

/** Their per-frame update (world, time), or null where a night has none. */
export function buildResidents({ ctx, parent }, world) {
  if (!world.residents) return null;
  const { THREE } = ctx, make = (geometry, most) => crowdOf(ctx, parent, geometry, most);
  const color = new THREE.Color(), near = make(figure(THREE), 320), far = make(plainFigure(THREE), R.most), bags = make(plainFigure(THREE, true), R.bags), prams = make(pram(THREE), PRAMS);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), tilt = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), side = new THREE.Vector3(0, 0, 1), at = new THREE.Vector3(), size = new THREE.Vector3();
  let reach = NEAR; // how near one has to be to have limbs: less in a crowd, so that they go to the nearest
  const holds = new Set(); // who has a child in their arms
  const steps = new Map(); // id -> how far it has walked, for its legs
  let before = 0, laid = 0, eye = world.player;

  /** What its arms and legs do besides walking (walkingMaterial). */
  function poseOf(p) {
    if (p.dead) return 0;
    if (p.kin) return p.lift || p.sits ? 9 : p.v > R.hurry ? 6 : 11;
    if (holds.has(p) || (p.pram && !p.sits)) return 10;
    if (p.waves) return 2;
    if (p.v > R.hurry && !p.after) return p.id % 3 ? 6 : 5; // in fear: as fast as they can, or arms over the head
    return p.sits && !p.v ? 9 : p.bag ? 1 : 0;
  }

  function wheel(x, y, aim, n) {
    if (prams.n >= PRAMS) return;
    prams.mesh.setMatrixAt(prams.n, m.compose(at.set(x, ctx.heightAt(x, y), y), q.setFromAxisAngle(up, -aim), size.setScalar(1)));
    prams.mesh.setColorAt(prams.n, color.set(COATS[(n * 3) % COATS.length]));
    prams.gait.setXYZ(prams.n++, 0, 0, 0);
  }

  function put(into, p, t, dt) {
    const i = into.n++, k = p.tall, down = p.dead ? clamp(p.down / R.lie, 0, 1) ** 2 : 0, step = (steps.get(p.id) ?? p.id * 1.7) + (p.v * dt) / (2.6 * k);
    steps.set(p.id, step);
    const sway = p.v || p.dead || p.lift ? 0 : Math.sin(t * 0.5 + p.id) * 0.25;
    const sees = !p.v && !p.lift && !p.dead && p.id % 3 === 0 && dist2(p.x, p.y, eye.x, eye.y) < STARE * STARE; // some look round at the machine that comes by
    q.setFromAxisAngle(up, -(sees ? Math.atan2(eye.y - p.y, eye.x - p.x) : p.aim + sway));
    if (down) q.multiply(tilt.setFromAxisAngle(side, (p.id % 3 ? -1 : 1) * down * 1.5));
    m.compose(at.set(p.x, ctx.heightAt(p.x, p.y) + down * 2.4 + (p.lift ?? 0), p.y), q, size.setScalar(k));
    into.mesh.setMatrixAt(i, m);
    into.mesh.setColorAt(i, color.set(COATS[Math.floor(p.coat * COATS.length) % COATS.length]));
    into.gait.setXYZ(i, p.dead ? p.id : p.waves && !p.v ? t * 2 + p.id : step, p.dead ? 0.5 : clamp(p.v / 24, 0, 1.7) * 0.62, poseOf(p));
    if (p.pram && !p.dead) wheel(p.x + Math.cos(p.aim) * R.kin.pram, p.y + Math.sin(p.aim) * R.kin.pram, p.aim, p.id);
  }

  return ({ residents, player }, time) => {
    const dt = clamp(time - before, 0, 0.1);
    before = time;
    eye = player;
    near.n = far.n = prams.n = 0;
    let close = 0;
    holds.clear();
    for (const p of residents.list) if (p.kin && p.held === 'arms') holds.add(p.kin);
    residents.prams.forEach(([x, y, aim], i) => wheel(x, y, aim, i));
    const { most } = near;
    for (const p of residents.list) {
      const by = dist2(p.x, p.y, player.x, player.y) < reach * reach;
      if (by) close++;
      put(by && near.n < most ? near : far, p, time, dt);
    }
    if (close > most) reach *= Math.max(0.6, Math.sqrt(most / close)) * 0.98;
    else if (close < most * 0.85) reach = Math.min(NEAR, reach * 1.02);
    showCrowd(near);
    showCrowd(far);
    showCrowd(prams);
    if (laid === residents.bags.length) return;
    for (; laid < residents.bags.length; laid++) {
      const [x, y] = residents.bags[laid];
      bags.mesh.setMatrixAt(laid, m.compose(at.set(x, ctx.heightAt(x, y), y), q.setFromAxisAngle(up, laid * 2.4), size.setScalar(1)));
      bags.mesh.setColorAt(laid, color.set(COATS[(laid * 7) % COATS.length]));
      bags.gait.setXYZ(laid, 0, 0, 0);
    }
    bags.n = laid;
    showCrowd(bags);
  };
}
