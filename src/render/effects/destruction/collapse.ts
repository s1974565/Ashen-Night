// A building coming down: dust cracking out of the walls, falling with them and rolling away, debris, glints of glass, sparks of metal.
import type { Toolkit } from '../toolkit.ts';
import type { Ev } from '../../types.ts';
import { FX } from '../../../config/index.ts';
import { clamp, TAU } from '../../../core/math.ts';
import { rand, pick, count } from '../util.ts';
import { DECAL } from '../decals.ts';
import { SHAPE, WINDOWED, GLINT, METAL_SPARK, materialByName, materialOf } from './materials.ts';
import { inside, outline } from './footprint.ts';

interface Collapse { m: ReturnType<typeof materialOf>; ext: number; perim: number; H: number; hk: number; S: number; g: number; fall: number }

const CO = FX.collapse;

/** Returns collapse(ev) for what does not topple. */
export function createCollapse(fx: Toolkit) {
  const { em, ground, smokePuff, spark, flash, decals, debris, varied, wind } = fx;

  /**
   * The dust of a collapse, from the first crack to the haze it leaves. The site: m: material; ext: reach of the footprint; perim: its outline
   * in units of 100; H: height, hk: sqrt(H / 100); S: scale of the cloud; g: ground; fall: s the walls take to come down.
   */
  function dust(ev: Ev<'collapse'>, { m: material, ext, perim, H: height, hk, S: size, g: floor, fall }: Collapse) {
    const [wx, wz] = wind();
    const crackLook = CO.crack;
    for (let index = 0, amount = count(crackLook.dust * perim * em, 3); index < amount; index++) {
      const point = outline(ev, Math.random()), sp = crackLook.speed * Math.sqrt(height) * rand(0.6, 1.3);
      smokePuff(
        point.x, floor + rand(2, 8), point.z, point.nx * sp, rand(5, 20), point.nz * sp, material.dustC,
        size * crackLook.size[0], size * crackLook.size[1], pick(crackLook.life), 6, 2.5, rand(0, 0.08), floor
      );
    }
    const FD = CO.fallDust;
    for (let index = 0, amount = count(Math.min(FD.max, FD.perEdge * perim) * em, 3); index < amount; index++) {
      const share = Math.random(), point = outline(ev, Math.random()), sp = FD.speed * rand(0.5, 1.3);
      smokePuff(point.x + point.nx * 4, floor + height * (1 - share) * rand(0.8, 1), point.z + point.nz * 4, point.nx * sp, -rand(0, 30), point.nz * sp, material.dustC,
        size * FD.size[0], size * FD.size[1], pick(FD.life), 0, 1.4, share * fall, floor, 0, FD.gravity);
    }
    const billowLook = CO.billow;
    for (let index = 0, amount = count(Math.min(billowLook.max, billowLook.per * perim * hk) * em, 4); index < amount; index++) {
      const point = index % 4 ? outline(ev, Math.random()) : inside(ev);
      const sp = billowLook.speed * Math.sqrt(height) * rand(0.55, 1.3), tan = rand(-0.5, 0.5);
      smokePuff(point.x, floor + size * 0.25, point.z, (point.nx - point.nz * tan) * sp + wx, rand(4, 18), (point.nz + point.nx * tan) * sp + wz, material.dustC,
        size * billowLook.size[0], size * billowLook.size[1] * rand(0.8, 1.2), pick(billowLook.life), billowLook.rise, billowLook.drag, fall * billowLook.delay + rand(0, 0.35), floor);
    }
    const HZ = CO.haze;
    for (let index = 0, amount = count(Math.min(HZ.max, HZ.count * Math.min(2, ext / 80)) * em, 2); index < amount; index++) {
      const point = inside(ev);
      smokePuff(point.x, floor + size * 0.5, point.z, wx * HZ.wind + point.nx * 10, 2, wz * HZ.wind + point.nz * 10, material.dustC,
        size * HZ.size[0], size * HZ.size[1], pick(HZ.life), HZ.rise, 0.05, pick(HZ.delay), floor, 0, null, HZ.opacity);
    }
  }

  function rubble(ev: Ev<'collapse'>, { m: material, perim, H: height, hk, S: size, g: floor }: Collapse) {
    const debrisLook = CO.debris, dsz = clamp(size / 80, 0.6, 1.6);
    for (let index = 0, amount = count(Math.min(debrisLook.max, debrisLook.per * perim * hk) * em, 3); index < amount; index++) {
      const point = inside(ev), sp = debrisLook.speed * rand(0.2, 1);
      const shape = material.shapeIds[index % material.shapeIds.length];
      debris.launch(point.x, floor + height * rand(0.25, 0.85), point.z, floor, point.nx * sp, sp * pick(debrisLook.up), point.nz * sp, pick(debrisLook.size) * dsz,
        varied(material.chunkC, rand(0.75, 1.2)), 0, shape, pick(debrisLook.life), material.bounce);
    }
  }

  /** Glass panes bursting along the facades as it comes down: bright falling glints and a few shards. */
  function glints(event: Ev<'collapse'>, height: number, perim: number, fall: number, gain: number) {
    const glintsLook = CO.glints, glass = materialByName('glass');
    const amount = count(Math.min(glintsLook.max, glintsLook.per * perim * Math.sqrt(height / 100) * gain) * em, 2);
    for (let index = 0; index < amount; index++) {
      const point = outline(event, Math.random()), elevation = height * rand(0.1, 1), sp = glintsLook.speed * rand(0.3, 1);
      spark(point.x + point.nx * 2, ground(point.x, point.z) + elevation, point.z + point.nz * 2, point.nx * sp + rand(-20, 20), rand(-20, 60), point.nz * sp + rand(-20, 20),
        GLINT, rand(0.6, 1.4), pick(glintsLook.life), glintsLook.width, glintsLook.width * 0.4, glintsLook.gravity, 0.6, 0.02, ground(point.x, point.z) + 0.5, (1 - elevation / height) * fall * rand(0.6, 1));
    }
    for (let index = 0, scale = Math.ceil(amount / 6); index < scale; index++) {
      const point = outline(event, Math.random()), sp = glintsLook.speed * rand(0.4, 1);
      debris.launch(point.x, ground(point.x, point.z) + height * rand(0.2, 0.9), point.z, ground(point.x, point.z), point.nx * sp, rand(0, 80), point.nz * sp, rand(1.5, 3.5),
        glass.chunkC, 0, SHAPE.shard, rand(3, 5), glass.bounce);
    }
  }

  /** Metal frames tearing: short spark showers at random points on the outline while it falls. */
  function metalSparks(event: Ev<'collapse'>, height: number, fall: number) {
    const sparksLook = CO.sparks;
    for (let index = 0; index < sparksLook.bursts; index++) {
      const point = outline(event, Math.random()), gy = ground(point.x, point.z), elevation = height * rand(0.1, 0.9), delay = rand(0, fall);
      for (let slot = 0, amount = count(sparksLook.count * em, 2); slot < amount; slot++) {
        const angle = Math.random() * TAU, sp = sparksLook.speed * rand(0.3, 1);
        spark(point.x, gy + elevation, point.z, Math.cos(angle) * sp * 0.6 + point.nx * sp * 0.5, rand(-0.2, 0.8) * sp, Math.sin(angle) * sp * 0.6 + point.nz * sp * 0.5,
          METAL_SPARK, rand(0.7, 1.3), sparksLook.life * rand(0.6, 1.2), sparksLook.width, sparksLook.width * 0.3, 800, 1.2, 0.04, gy + 0.5, delay);
      }
      flash(point.x, gy + elevation, point.z, 6, METAL_SPARK, 1.2, 0.06, 1.3, delay);
    }
  }

  return function collapse(ev: Ev<'collapse'>) {
    const material = materialOf(ev.kind, ev.style);
    const { hw, hh } = ev;
    const box = hw !== undefined && hw > 0 && hh !== undefined;
    const ext = box ? Math.hypot(hw, hh) : ev.r || 20;
    const perim = (box ? 4 * (hw + hh) : TAU * (ev.r || 20)) / 100;
    const height = Math.max(10, ev.height || 40), hk = Math.sqrt(height / 100);
    const size = clamp(0.5 * ext + 0.25 * height, 30, 260);
    const groundY = ground(ev.x, ev.y);
    const fall = CO.fall[0] + CO.fall[1] * height;
    const site = { m: material, ext, perim, H: height, hk, S: size, g: groundY, fall };
    dust(ev, site);
    rubble(ev, site);
    if (WINDOWED.has(ev.kind) || material.glints) glints(ev, height, perim, fall, material.glints ? 2 : 1);
    if (material.sparks) metalSparks(ev, height, fall);
    decals.add(ev.x, ev.y, ext * CO.decal, DECAL.DUST, fx.now);
  };
}
