import * as THREE from 'three';
import { FX, SHIP } from '../../config/index.js';
import { hermite } from '../../core/curve.js';
import { angleDiff, clamp } from '../../core/math.js';
import { jetRun, passStarts, rowRuns } from '../../sim/salvo.js';
import { buildBomberModel, buildJetModel } from '../models.js';
import { rgb, rand, NO_FLOOR } from './util.js';
import { colorOf } from './combat.js';

const J = FX.strike.jet, A = SHIP.aircraft;
const at = {}, before = {}, ahead = {}; // scratch points on a flight

/**
 * Step generator: the pool of strike planes. Those of a strike's first pass leave the ship's hangar when its beacon is down, the others
 * follow; each curves in to its straight run (rowRuns of the sim, on the sim's time) and climbs back to the ship: engine glow, contrails
 * and blinking wingtip lights.
 */
export function* buildJets({ scene, ground, tracers, smokePuff, em }, fromShip) {
  const C = { engine: rgb(J.engine, J.glowGain), contrail: rgb(J.contrail), port: rgb(J.nav[0], J.glowGain), starboard: rgb(J.nav[1], J.glowGain) };
  const models = { fighter: yield* buildJetModel(), bomber: yield* buildBomberModel() }, crafts = Object.keys(models);
  const body = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: J.roughness, metalness: J.metalness });
  const glow = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  const pool = Array.from({ length: J.pool }, (_, i) => {
    const g = new THREE.Group(), craft = crafts[i % crafts.length], model = models[craft]; // each kind is in the scene from the start
    g.add(new THREE.Mesh(model.body, body), new THREE.Mesh(model.glow, glow));
    g.scale.setScalar(J.scale);
    g.rotation.order = 'YZX';
    g.visible = false;
    scene.add(g);
    // craft: which model it is; t: s since it left the hangar (< 0: still inside); pass: which of its strike's, over run.mid; wait: when it
    // begins its run; from, to: when the plane is lined up and when it turns home; puffs: how many of its contrail are due
    return { g, craft, t: 0, pass: 0, c: null, wait: 0, from: 0, to: 0, puffs: 0, run: null, out: {}, home: {}, on: false, x: 0, y: 0, z: 0 };
  });

  /** Point of a plane's pass, t s into it. */
  function onRun({ x0, y0, x1, y1, dur }, t, out) {
    const k = t / dur;
    out.x = x0 + (x1 - x0) * k;
    out.z = y0 + (y1 - y0) * k;
    out.y = ground(out.x, out.z) + J.altitude;
    out.dx = (x1 - x0) / dur;
    out.dy = 0;
    out.dz = (y1 - y0) / dur;
    return out;
  }

  /** Where plane j is t s after its launch. */
  function course(j, t, out) {
    if (t < j.from) return hermite(j.out, clamp(t / j.from, 0, 1), out);
    if (t <= j.to) return onRun(j.run, t - j.wait, out);
    return hermite(j.home, clamp((t - j.to) / A.back, 0, 1), out);
  }

  /**
   * Plans the ways of a plane of strike `id` between the hangar, which it leaves in `after` s, and its run on pass `pass`, which starts `wait` s later
   * (0: the plane is already on it).
   */
  function launch(id, craft, run, pass, wait, after) {
    const j = pool.find((p) => !p.on) ?? pool.reduce((a, b) => (b.t - b.to > a.t - a.to ? b : a)), hangar = fromShip.port('hangar', 0), yaw = fromShip.facing();
    const ox = Math.sin(yaw), oz = Math.cos(yaw); // out of the hangar, over the ship's near flank
    fit(j, craft);
    Object.assign(j, { run, pass, c: colorOf(id), wait, t: -after, on: true, from: wait > 0 ? wait + (run.lead || 0) * A.lineUp : 0, to: wait + run.dur });
    onRun(run, j.from - wait, at);
    Object.assign(j.out, {
      x0: hangar.x, y0: hangar.y, z0: hangar.z, vx0: ox * A.kick, vy0: -A.kick * A.dive, vz0: oz * A.kick,
      x1: at.x, y1: at.y, z1: at.z, vx1: at.dx, vy1: 0, vz1: at.dz, T: j.from || 1,
    });
    onRun(run, run.dur, at);
    Object.assign(j.home, {
      x0: at.x, y0: at.y, z0: at.z, vx0: at.dx, vy0: 0, vz0: at.dz,
      x1: hangar.x, y1: hangar.y, z1: hangar.z, vx1: -ox * A.homeSpeed, vy1: 0, vz1: -oz * A.homeSpeed, T: A.back,
    });
    j.g.visible = false; // until it leaves the hangar
  }

  /** Makes a plane of the pool one of the kind `craft`. */
  function fit(j, craft) {
    j.craft = craft;
    [j.g.children[0].geometry, j.g.children[1].geometry] = [models[craft].body, models[craft].glow];
  }

  /** Pass `pass` of a strike: a plane over each row, leaving the hangar in `after` s, on their runs `wait` s after that. */
  function launchPass(id, def, mid, pass, wait, after = 0) {
    for (const run of rowRuns(def, mid)) launch(id, def.jet.craft, Object.assign(run, { mid }), pass, wait && wait + run.after, wait ? after : run.after);
  }

  const onPass = (j) => j.on && j.t >= j.from && j.t <= j.to;

  /** Nose along the flight, banked into the turn. */
  function steer(j) {
    const yaw = Math.atan2(at.dz, at.dx), step = 0.1;
    course(j, j.t + step, ahead);
    const turn = angleDiff(yaw, Math.atan2(ahead.dz, ahead.dx)) / step;
    j.g.rotation.set(clamp(turn * A.bank, -A.maxBank, A.maxBank), -yaw, Math.atan2(at.dy, Math.hypot(at.dx, at.dz)));
  }

  /** The glowing way behind a plane between the ship and its pass; it keeps showing far away and in fog. */
  function drawFarTrail(j) {
    const { seconds, segments, width, gain } = J.far, share = onPass(j) ? (1 - (j.t - j.from) / (j.to - j.from)) ** 2 : 1;
    course(j, Math.max(0, j.t - seconds), before);
    for (let i = 1; i <= segments; i++) {
      course(j, Math.max(0, j.t - seconds * (1 - i / segments)), ahead);
      tracers.add(before.x, before.y, before.z, ahead.x, ahead.y, ahead.z, fromShip.wide(width, ahead), j.c,
        gain * share * (i / segments) ** 2, ((i - 1) / i) ** 2);
      Object.assign(before, ahead);
    }
  }

  /** Afterburner, blinking wingtip lights and, on the pass, contrail puffs of plane j. */
  function drawTrail(j, dt, now) {
    const { flame: F, navLight: N, puff: P, scale: s } = J, { tail, out, wing, every } = J.craft[j.craft];
    const speed = Math.hypot(at.dx, at.dy, at.dz) || 1, dx = at.dx / speed, dy = at.dy / speed, dz = at.dz / speed;
    const tx = j.x - dx * tail * s, ty = j.y - dy * tail * s, tz = j.z - dz * tail * s;
    const flat = Math.hypot(dx, dz) || 1, sx = -dz / flat, sz = dx / flat; // toward the right wing
    for (const side of out) {
      const ex = tx + sx * side * s, ez = tz + sz * side * s;
      tracers.add(ex - dx * F.len * s, ty - dy * F.len * s, ez - dz * F.len * s, ex, ty, ez, F.width * s, C.engine, F.gain, 0);
      tracers.glow(ex, ty, ez, fromShip.wide(F.glow * s, j, J.far.least), C.engine, F.glowGain);
    }
    const blink = (now * J.navBlink) % 1 < N.on ? 1 : N.dim;
    for (let side = 1; side >= -1; side -= 2) {
      const half = wing.half * s * side, back = wing.back * s;
      tracers.glow(j.x - dx * back + sx * half, j.y + N.lift * s, j.z - dz * back + sz * half, N.size * s, side > 0 ? C.starboard : C.port, N.gain * blink);
    }
    if (!onPass(j)) return;
    for (j.puffs += (dt * em) / every; j.puffs >= 1; j.puffs--) {
      const f = Math.random() * dt * speed, side = out[Math.floor(Math.random() * out.length)] * s; // spread the puffs along this frame's path
      smokePuff(tx - dx * f + sx * side, ty, tz - dz * f + sz * side, rand(-P.drift, P.drift), rand(-P.drift, P.drift), rand(-P.drift, P.drift), C.contrail,
        P.size[0] * s, P.size[1] * s, P.life, 0, P.drag, 0, NO_FLOOR);
    }
  }

  return {
    /** A beacon for strike planes is down: launch them, the first to begin its pass when the strike does. */
    launch(beacon, def) {
      const run = jetRun(beacon, def);
      passStarts(def).forEach((after, pass) => launchPass(beacon.id, def, run, pass, def.delay, after));
    },
    /** The planes of a pass are on it now, whatever the frames in between did. */
    begin(run, def) {
      if (!Number.isFinite(run.x0 + run.y0 + run.x1 + run.y1 + run.dur) || run.dur <= 0) return;
      const planes = pool.filter((p) => p.on && p.wait > 0 && p.t <= p.to && p.pass === run.pass && p.run.mid.x0 === run.x0 && p.run.mid.y0 === run.y0);
      for (const j of planes) j.t = j.wait - j.run.after;
      if (!planes.length) launchPass(run.id, def, run, run.pass, 0);
    },
    /** The plane of the kind `craft` on a pass that is nearest to (x, y), or null. */
    nearest(x, y, craft) {
      let best = null, bd = Infinity;
      for (const j of pool) if (j.craft === craft && onPass(j)) { const d = (j.x - x) ** 2 + (j.z - y) ** 2; if (d < bd) { bd = d; best = j; } }
      return best;
    },
    update(dt, now) {
      for (const j of pool) {
        if (!j.on || (j.t += dt) < 0) continue;
        if (j.t >= j.to + A.back) { j.on = false; j.g.visible = false; continue; }
        j.g.visible = true;
        course(j, j.t, at);
        j.x = at.x; j.y = at.y; j.z = at.z;
        j.g.position.set(j.x, j.y, j.z);
        steer(j);
        drawTrail(j, dt, now);
        drawFarTrail(j);
      }
    },
    dispose() {
      for (const j of pool) scene.remove(j.g);
      for (const id of crafts) { models[id].body.dispose(); models[id].glow.dispose(); }
      body.dispose(); glow.dispose();
    },
  };
}
