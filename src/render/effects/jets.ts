import type { Beacon, JetDef } from '../../sim/types.ts';
import type { Toolkit } from './toolkit.ts';
import type { FromShip } from './fromship.ts';
import * as THREE from 'three';
import { FX, SHIP } from '../../config/index.ts';
import { planFlight } from '../../core/flight/sortie.ts';
import { approach, clamp, dist2, lerp, smoothstep } from '../../core/math.ts';
import { jetRun, passStarts, rowRuns } from '../../sim/salvo.ts';
import { buildBomberModel, buildFighterModel } from '../models.ts';
import { craftMaterials } from './craftmaterial.ts';
import { newTrail } from './trails.ts';
import { rgb } from './util.ts';
import { colorOf } from './combat.ts';

type FlightPose = Parameters<ReturnType<typeof planFlight>>[2];
type Craft = keyof typeof jetLook.craft;
type Run = import('../types.ts').Ev<'jet'>;
type Target = Pick<Beacon, 'id' | 'x' | 'y' | 'dirX' | 'dirY' | 'top'>;

const jetLook = FX.strike.jet, HOME = SHIP.aircraft.home;
const at: FlightPose = { x: 0, y: 0, z: 0, dx: 0, dy: 0, dz: 0, turn: 0, bank: 0 }, before = { ...at }, ahead = { ...at }; // scratch points on a flight

/**
 * Step generator: the pool of strike planes. They leave the ship's hangar as the beacon of their strike is thrown, fly their lane and go back
 * into the hangar (core/flight/sortie.ts, on the sim's time): engine glow, contrails and blinking wingtip lights.
 */
export function* buildJets(fx: Toolkit, fromShip: FromShip) {
  const { scene, tracers, trails, camPos } = fx;
  const colors = {
    engine: rgb(jetLook.engine, jetLook.glowGain), contrail: rgb(jetLook.contrail, jetLook.smoke.gain),
    port: rgb(jetLook.nav[0], jetLook.glowGain), starboard: rgb(jetLook.nav[1], jetLook.glowGain)
  };
  const models = { fighter: yield* buildFighterModel(), bomber: yield* buildBomberModel() };
  const crafts: Craft[] = ['fighter', 'bomber'];
  const { body, glow } = craftMaterials(jetLook);
  const looks = Object.fromEntries(crafts.map((craft) => [craft, { width: jetLook.smoke.width.map((width) => width * jetLook.craft[craft].light), life: jetLook.smoke.life }]));
  const pool = Array.from({ length: jetLook.pool }, (_, index) => {
    const group = new THREE.Group(), model = models[crafts[index % crafts.length]];
    if (!model.glow) throw new Error('Strike plane has no glow geometry');
    const hull = new THREE.Mesh(model.body, body), lamps = new THREE.Mesh(model.glow, glow);
    group.add(hull, lamps);
    group.rotation.order = 'YZX';
    group.visible = false;
    scene.add(group);
    const plane = { g: group, smoke: [newTrail(), newTrail()], x: 0, y: 0, z: 0 };
    return { plane, hull, lamps, active: null as Jet | null };
  });

  type Jet = {
    g: THREE.Group; smoke: ReturnType<typeof newTrail>[]; x: number; y: number; z: number;
    craft: Craft; way: ReturnType<typeof planFlight>; mid: ReturnType<typeof jetRun>; run: ReturnType<typeof rowRuns>[number];
    pass: number; c: ReturnType<typeof colorOf>; t: number; from: number; to: number; begun: boolean; late: number;
  };

  /** Where a plane is at time t of its run. */
  function course(jet: Jet, time: number, out: FlightPose) {
    const look = jetLook.craft[jet.craft];
    return jet.way(time, jet.run.offset * ('apart' in look ? look.apart : 0), out);
  }

  /** An idle plane, otherwise the first one due back at its hangar. */
  function nextPlane() {
    let slot = pool[0], soonest = Infinity;
    for (const candidate of pool) {
      const jet = candidate.active;
      if (!jet) return candidate;
      if (jet.to - jet.t < soonest) {
        soonest = jet.to - jet.t;
        slot = candidate;
      }
    }
    return slot;
  }

  /** Pass `pass` of strike `id`: a plane over each row, at the height `top`, the first of them on its run in `wait` s, `out` s after it has left the ship. */
  function launchPass(id: string, def: JetDef, mid: ReturnType<typeof jetRun>, top: number, pass: number, out: number, wait: number) {
    const way = planFlight(mid, fromShip.place(), top, out);
    for (const run of rowRuns(def, mid, pass)) {
      const slot = nextPlane(), craft = def.jet.craft, model = models[craft];
      if (!model.glow) throw new Error('Strike plane has no glow geometry');
      slot.hull.geometry = model.body;
      slot.lamps.geometry = model.glow;
      slot.active = Object.assign(slot.plane, {
        craft, way, mid, run, pass, c: colorOf(id), t: -wait - run.after, from: -out, to: run.dur + HOME, begun: false, late: 0,
      });
      for (const trail of slot.plane.smoke) trail.on = false;
      slot.plane.g.visible = false; // until it leaves
    }
  }

  const onPass = (jet: Jet) => jet.t >= 0 && jet.t <= jet.run.dur;
  /** How much of a plane shows, 0..1: not at once as it comes out of the hangar and goes back into it. */
  const shown = (jet: Jet) => clamp(Math.min(jet.t - jet.from, jet.to - jet.t) / jetLook.fade, 0, 1);

  /** Nose along the flight, banked into the turn. */
  function steer(jet: Jet) {
    const near = fromShip.nearer(jet);
    jet.g.position.set(lerp(camPos.x, jet.x, near), lerp(camPos.y, jet.y, near), lerp(camPos.z, jet.z, near));
    jet.g.rotation.set(at.bank, -Math.atan2(at.dz, at.dx), Math.atan2(at.dy, Math.hypot(at.dx, at.dz)));
    jet.g.scale.setScalar(jetLook.craft[jet.craft].scale * near * Math.max(shown(jet), 0.01));
  }

  /** The glowing way behind a plane, which dies down over its lane; away from it, it shows from afar and in fog. */
  function drawFarTrail(jet: Jet) {
    const { seconds, segments, width, gain, back } = jetLook.far, { dur } = jet.run;
    const share = shown(jet) * (jet.t < dur ? (1 - Math.max(0, jet.t / dur)) ** 2 : smoothstep(0, back, jet.t - dur));
    if (!share) return;
    course(jet, Math.max(jet.from, jet.t - seconds), before);
    for (let index = 1; index <= segments; index++) {
      course(jet, Math.max(jet.from, jet.t - seconds * (1 - index / segments)), ahead);
      tracers.add(before.x, before.y, before.z, ahead.x, ahead.y, ahead.z, fromShip.wide(width, ahead), jet.c,
        gain * share * (index / segments) ** 2, ((index - 1) / index) ** 2);
      Object.assign(before, ahead);
    }
  }

  /** Afterburner, blinking wingtip lights and, around its lane, the contrail of plane j. */
  function drawTrail(jet: Jet, now: number) {
    const { flame, navLight, smoke } = jetLook, { scale, light, tail, out, wing } = jetLook.craft[jet.craft], factor = scale * shown(jet), brightness = light * shown(jet); // of its places, of its lights
    const speed = Math.hypot(at.dx, at.dy, at.dz) || 1, dx = at.dx / speed, dy = at.dy / speed, dz = at.dz / speed;
    const tx = jet.x - dx * tail * factor, ty = jet.y - dy * tail * factor, tz = jet.z - dz * tail * factor;
    const flat = Math.hypot(dx, dz) || 1, sx = -dz / flat, sz = dx / flat; // toward the right wing
    for (const side of out) {
      const ex = tx + sx * side * factor, ez = tz + sz * side * factor;
      tracers.add(ex - dx * flame.len * brightness, ty - dy * flame.len * brightness, ez - dz * flame.len * brightness, ex, ty, ez, flame.width * brightness, colors.engine, flame.gain, 0);
      tracers.glow(ex, ty, ez, fromShip.wide(flame.glow * brightness, jet, jetLook.far.least), colors.engine, flame.glowGain);
    }
    const blink = (now * jetLook.navBlink) % 1 < navLight.on ? 1 : navLight.dim;
    for (let side = 1; side >= -1; side -= 2) {
      const half = wing.half * factor * side, back = wing.back * factor;
      tracers.glow(
        jet.x - dx * back + sx * half, jet.y + wing.lift * factor, jet.z - dz * back + sz * half,
        fromShip.wide(navLight.size * brightness, jet, navLight.least),
        side > 0 ? colors.starboard : colors.port, navLight.gain * blink
      );
    }
    const thick = clamp(Math.min(jet.t + smoke.before, jet.run.dur + smoke.after - jet.t) / smoke.fade, 0, 1);
    if (thick) out.forEach((side, index) => trails.lay(jet.smoke[index], tx + sx * side * factor, ty, tz + sz * side * factor, looks[jet.craft], colors.contrail, thick * smoke.opacity));
  }

  return {
    /** A strike with planes is called at the beacon {id, x, y, dirX, dirY, top (how high they fly)}: its first pass begins in `wait` s, `out` s after its planes have left the ship. */
    launch(beacon: Target, def: JetDef, out: number, wait = out) {
      const { top } = beacon;
      if (top === undefined) return;
      const mid = jetRun(beacon, def);
      passStarts(def).forEach((after, pass) => launchPass(beacon.id, def, mid, top, pass, out, wait + after));
    },
    /** A pass begins now: its planes fall in with it, whatever the frames in between did. */
    begin(run: Run, def: JetDef) {
      if (!Number.isFinite(run.x0 + run.y0 + run.x1 + run.y1 + run.dur) || run.dur <= 0) return;
      let found = false;
      for (const { active } of pool) {
        if (!active || active.pass !== run.pass || active.t > active.run.dur) continue;
        if (dist2(active.mid.x0, active.mid.y0, run.x0, run.y0) < 1) {
          active.begun = true;
          found = true;
        }
      }
      if (!found) launchPass(run.id, def, run, run.top, run.pass, def.delay, 0);
    },
    /** The plane of the kind `craft` on a pass that is nearest to (x, y), or null. */
    nearest(posX: number, posY: number, craft: Craft) {
      let best = null, nearest = Infinity;
      for (const { active } of pool) {
        if (!active || active.craft !== craft || !onPass(active)) continue;
        const distance = (active.x - posX) ** 2 + (active.z - posY) ** 2;
        if (distance < nearest) { nearest = distance; best = active; }
      }
      return best;
    },
    update(dt: number, now: number) {
      for (const slot of pool) {
        const jet = slot.active;
        if (!jet) continue;
        jet.t += dt;
        if (jet.begun) jet.late = clamp(jet.t, -jet.run.after, dt - jet.run.after) - jet.t; // it began within this frame
        jet.begun = false;
        const caughtUp = jet.late * approach(jetLook.catchUp, dt);
        jet.late -= caughtUp;
        jet.t += caughtUp;
        if (jet.t >= jet.to) slot.active = null;
        jet.g.visible = !!slot.active && jet.t > jet.from;
        if (!jet.g.visible) continue;
        course(jet, jet.t, at);
        jet.x = at.x; jet.y = at.y; jet.z = at.z;
        steer(jet);
        drawTrail(jet, now);
        drawFarTrail(jet);
      }
    },
    dispose() {
      for (const { plane } of pool) scene.remove(plane.g);
      for (const id of crafts) { models[id].body.dispose(); models[id].glow?.dispose(); }
      body.dispose(); glow.dispose();
    },
  };
}
