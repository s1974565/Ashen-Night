import type * as Three from 'three';
import type { World, Resident } from '../../sim/types.ts';
import type { ModelEnv } from './model.ts';
import type { Crowd } from './figure.ts';
// The people on the field (world.residents, sim/residents.ts): instanced figures that walk, wait, run and fall, and the bags they drop as they run. Near ones have limbs and faces, those farther
// off are a few boxes. Nothing of what kills them shows but that they lie there.
import { RESIDENTS as R } from '../../config/index.ts';
import { clamp, dist2 } from '../../core/math.ts';
import { COATS, crowdOf, figure, plainFigure, pram, showCrowd } from './figure.ts';

const NEAR = 420, STARE = 230, PRAMS = 90;

/** Their per-frame update (world, time), or null where a night has none. */
export function buildResidents({ ctx, parent }: ModelEnv, world: World) {
  if (!world.residents) return null;
  const { THREE } = ctx, make = (geometry: Three.BufferGeometry, most: number) => crowdOf(ctx, parent, geometry, most);
  const color = new THREE.Color(), near = make(figure(THREE), 320), far = make(plainFigure(THREE), R.most), bags = make(plainFigure(THREE, true), R.bags), prams = make(pram(THREE), PRAMS);
  const matrix = new THREE.Matrix4(), rotation = new THREE.Quaternion(), tilt = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), side = new THREE.Vector3(0, 0, 1), at = new THREE.Vector3(), size = new THREE.Vector3();
  let reach = NEAR; // how near one has to be to have limbs: less in a crowd, so that they go to the nearest
  const holds = new Set<Resident>(); // who has a child in their arms
  const steps = new Map<number, number>(); // id -> how far it has walked, for its legs
  let before = 0, laid = 0, eye = world.player;

  /** What its arms and legs do besides walking (walkingMaterial). */
  function poseOf(resident: Resident) {
    if (resident.dead) return 0;
    if (resident.kin) return resident.lift || resident.sits ? 9 : resident.v > R.hurry ? 6 : 11;
    if (holds.has(resident) || (resident.pram && !resident.sits)) return 10;
    if (resident.waves) return 2;
    if (resident.v > R.hurry && !resident.after) return resident.id % 3 ? 6 : 5; // in fear: as fast as they can, or arms over the head
    return resident.sits && !resident.v ? 9 : resident.bag ? 1 : 0;
  }

  function wheel(posX: number, posY: number, aim: number, count: number) {
    if (prams.n >= PRAMS) return;
    prams.mesh.setMatrixAt(prams.n, matrix.compose(at.set(posX, ctx.heightAt(posX, posY), posY), rotation.setFromAxisAngle(up, -aim), size.setScalar(1)));
    prams.mesh.setColorAt(prams.n, color.set(COATS[(count * 3) % COATS.length]));
    prams.gait.setXYZ(prams.n++, 0, 0, 0);
  }

  function put(into: Crowd, resident: Resident, progress: number, dt: number) {
    const index = into.n++, heightScale = resident.tall, down = resident.dead ? clamp(resident.down / R.lie, 0, 1) ** 2 : 0, step = (steps.get(resident.id) ?? resident.id * 1.7) + (resident.v * dt) / (2.6 * heightScale);
    steps.set(resident.id, step);
    const sway = resident.v || resident.dead || resident.lift ? 0 : Math.sin(progress * 0.5 + resident.id) * 0.25;
    const sees = !resident.v && !resident.lift && !resident.dead && resident.id % 3 === 0 && dist2(resident.x, resident.y, eye.x, eye.y) < STARE * STARE; // some look round at the machine that comes by
    rotation.setFromAxisAngle(up, -(sees ? Math.atan2(eye.y - resident.y, eye.x - resident.x) : resident.aim + sway));
    if (down) rotation.multiply(tilt.setFromAxisAngle(side, (resident.id % 3 ? -1 : 1) * down * 1.5));
    matrix.compose(at.set(resident.x, ctx.heightAt(resident.x, resident.y) + down * 2.4 + (resident.lift ?? 0), resident.y), rotation, size.setScalar(heightScale));
    into.mesh.setMatrixAt(index, matrix);
    into.mesh.setColorAt(index, color.set(COATS[Math.floor(resident.coat * COATS.length) % COATS.length]));
    into.gait.setXYZ(
      index, resident.dead ? resident.id : resident.waves && !resident.v ? progress * 2 + resident.id : step,
      resident.dead ? 0.5 : clamp(resident.v / 24, 0, 1.7) * 0.62, poseOf(resident)
    );
    if (resident.pram && !resident.dead) wheel(resident.x + Math.cos(resident.aim) * R.kin.pram, resident.y + Math.sin(resident.aim) * R.kin.pram, resident.aim, resident.id);
  }

  return ({ residents, player }: World, time: number) => {
    const dt = clamp(time - before, 0, 0.1);
    before = time;
    eye = player;
    near.n = far.n = prams.n = 0;
    let close = 0;
    holds.clear();
    for (const resident of residents!.list) if (resident.kin && resident.held === 'arms') holds.add(resident.kin);
    residents!.prams.forEach(([posX, posY, aim], index) => wheel(posX, posY, aim, index));
    const { most } = near;
    for (const resident of residents!.list) {
      if (resident.kin?.pram && !resident.dead) continue;
      const by = dist2(resident.x, resident.y, player.x, player.y) < reach * reach;
      if (by) close++;
      put(by && near.n < most ? near : far, resident, time, dt);
    }
    if (close > most) reach *= Math.max(0.6, Math.sqrt(most / close)) * 0.98;
    else if (close < most * 0.85) reach = Math.min(NEAR, reach * 1.02);
    showCrowd(near);
    showCrowd(far);
    showCrowd(prams);
    if (laid === residents!.bags.length) return;
    for (; laid < residents!.bags.length; laid++) {
      const [posX, posY] = residents!.bags[laid];
      bags.mesh.setMatrixAt(laid, matrix.compose(at.set(posX, ctx.heightAt(posX, posY), posY), rotation.setFromAxisAngle(up, laid * 2.4), size.setScalar(1)));
      bags.mesh.setColorAt(laid, color.set(COATS[(laid * 7) % COATS.length]));
      bags.gait.setXYZ(laid, 0, 0, 0);
    }
    bags.n = laid;
    showCrowd(bags);
  };
}
