import * as THREE from 'three';
import { ENEMIES, FX, SHIP } from '../../config/index.js';
import { planFlight } from '../../core/flight.js';
import { approach, clamp, dist2, lerp, smoothstep } from '../../core/math.js';
import { jetRun, passStarts, rowRuns } from '../../sim/salvo.js';
import { buildBomberModel, buildJetModel } from '../models.js';
import { rgb, rand, NO_FLOOR } from './util.js';
import { colorOf } from './combat.js';

const J = FX.strike.jet, HOME = SHIP.aircraft.home;
const at = {}, before = {}, ahead = {}; // scratch points on a flight

/**
 * Step generator: the pool of strike planes. They leave the ship's hangar as the beacon of their strike is thrown, fly their lane and go back
 * into the hangar (core/flight.js, on the sim's time): engine glow, contrails and blinking wingtip lights.
 */
export function* buildJets(fx, fromShip) {
  const { scene, ground, tracers, smokePuff, em, camPos } = fx;
  const C = { engine: rgb(J.engine, J.glowGain), contrail: rgb(J.contrail), port: rgb(J.nav[0], J.glowGain), starboard: rgb(J.nav[1], J.glowGain) };
  const models = { fighter: yield* buildJetModel(), bomber: yield* buildBomberModel() }, crafts = Object.keys(models);
  const body = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: J.roughness, metalness: J.metalness });
  const glow = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  const pool = Array.from({ length: J.pool }, (_, i) => {
    const g = new THREE.Group(), craft = crafts[i % crafts.length], model = models[craft]; // each kind is in the scene from the start
    g.add(new THREE.Mesh(model.body, body), new THREE.Mesh(model.glow, glow));
    g.rotation.order = 'YZX';
    g.visible = false;
    scene.add(g);
    // craft: which model it is; way: planFlight's of its pass and top: how high, mid: the run of the middle of that; run: its own (rowRuns); t: s since that
    // began (< 0: before it), from, to: when it leaves the hangar and is back in it; begun: its pass began since the last frame, late: s its strike is
    // ahead of it; puffs: how many of its contrail are due
    return { g, craft, way: null, top: 0, mid: null, run: null, pass: 0, c: null, t: 0, from: 0, to: 0, begun: false, late: 0, puffs: 0, on: false, x: 0, y: 0, z: 0 };
  });

  /** The top of the tallest machine on the field, wherever it is: the planes come in from far off. */
  function giants() {
    let top = -Infinity;
    for (const e of fx.world?.enemies ?? []) {
      const { height } = ENEMIES[e.type];
      if (height >= J.tall && !e.dead) top = Math.max(top, ground(e.x, e.y) + height + J.over);
    }
    return top;
  }

  /** How high the planes fly over their lane: level, over the highest ground under it, clear of mountains near its ends and of giants. */
  function level({ x0, y0, x1, y1, dur }) {
    const past = J.beyond / dur;
    let top = giants();
    for (let i = 0; i <= J.looks; i++) {
      const u = lerp(-past, 1 + past, i / J.looks), over = u < 0 || u > 1 ? J.clear : J.altitude;
      top = Math.max(top, ground(lerp(x0, x1, u), lerp(y0, y1, u)) + over);
    }
    return top;
  }

  /** Where plane j is at time t of its run. */
  const course = (j, t, out) => j.way(t, j.run.side, out);

  /** Makes a plane of the pool one of the kind `craft`. */
  function fit(j, craft) {
    j.craft = craft;
    [j.g.children[0].geometry, j.g.children[1].geometry] = [models[craft].body, models[craft].glow];
  }

  /** Pass `pass` of strike `id`: a plane over each row, the first of them on its run in `wait` s, `out` s after it has left the ship. */
  function launchPass(id, def, mid, pass, out, wait) {
    const top = level(mid), way = planFlight(mid, fromShip.place(), top, out);
    for (const run of rowRuns(def, mid)) {
      const j = pool.find((p) => !p.on) ?? pool.reduce((a, b) => (b.to - b.t < a.to - a.t ? b : a)), t = -wait - run.after;
      fit(j, def.jet.craft);
      Object.assign(j, { way, top, mid, run, pass, c: colorOf(id), t, from: -out, to: run.dur + HOME, begun: false, late: 0, puffs: 0, on: true });
      j.g.visible = false; // until it leaves
    }
  }

  const onPass = (j) => j.on && j.t >= 0 && j.t <= j.run.dur;
  /** How much of a plane shows, 0..1: not at once as it comes out of the hangar and goes back into it. */
  const shown = (j) => clamp(Math.min(j.t - j.from, j.to - j.t) / J.fade, 0, 1);

  /** Nose along the flight, banked into the turn. */
  function steer(j) {
    const near = fromShip.nearer(j);
    j.g.position.set(lerp(camPos.x, j.x, near), lerp(camPos.y, j.y, near), lerp(camPos.z, j.z, near));
    j.g.rotation.set(at.bank, -Math.atan2(at.dz, at.dx), Math.atan2(at.dy, Math.hypot(at.dx, at.dz)));
    j.g.scale.setScalar(J.scale * near * Math.max(shown(j), 0.01));
  }

  /** The glowing way behind a plane, which dies down over its lane; away from it, it shows from afar and in fog. */
  function drawFarTrail(j) {
    const { seconds, segments, width, gain, back } = J.far, { dur } = j.run;
    const share = shown(j) * (j.t < dur ? (1 - Math.max(0, j.t / dur)) ** 2 : smoothstep(0, back, j.t - dur));
    if (!share) return;
    course(j, Math.max(j.from, j.t - seconds), before);
    for (let i = 1; i <= segments; i++) {
      course(j, Math.max(j.from, j.t - seconds * (1 - i / segments)), ahead);
      tracers.add(before.x, before.y, before.z, ahead.x, ahead.y, ahead.z, fromShip.wide(width, ahead), j.c,
        gain * share * (i / segments) ** 2, ((i - 1) / i) ** 2);
      Object.assign(before, ahead);
    }
  }

  /** Afterburner, blinking wingtip lights and, around its lane, the contrail of plane j. */
  function drawTrail(j, dt, now) {
    const { flame: F, navLight: N, puff: P } = J, s = J.scale * shown(j), { tail, out, wing, every } = J.craft[j.craft];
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
    const thick = Math.min(j.t + P.before, j.run.dur + P.after - j.t) / P.fade;
    if (thick <= 0) return;
    for (j.puffs += (dt * em * Math.min(1, thick)) / every; j.puffs >= 1; j.puffs--) {
      const f = Math.random() * dt * speed, side = out[Math.floor(Math.random() * out.length)] * s; // spread the puffs along this frame's path
      smokePuff(tx - dx * f + sx * side, ty, tz - dz * f + sz * side, rand(-P.drift, P.drift), rand(-P.drift, P.drift), rand(-P.drift, P.drift), C.contrail,
        P.size[0] * s, P.size[1] * s, P.life, 0, P.drag, 0, NO_FLOOR);
    }
  }

  return {
    /** A strike with planes is called at the beacon {id, x, y, dirX, dirY}: its first pass begins in `wait` s, `out` s after its planes have left the ship. */
    launch(beacon, def, out, wait = out) {
      const mid = jetRun(beacon, def);
      passStarts(def).forEach((after, pass) => launchPass(beacon.id, def, mid, pass, out, wait + after));
    },
    /** A pass begins now: its planes fall in with it, whatever the frames in between did. */
    begin(run, def) {
      if (!Number.isFinite(run.x0 + run.y0 + run.x1 + run.y1 + run.dur) || run.dur <= 0) return;
      const planes = pool.filter((p) => p.on && p.pass === run.pass && p.t <= p.run.dur && dist2(p.mid.x0, p.mid.y0, run.x0, run.y0) < 1);
      for (const j of planes) j.begun = true;
      if (!planes.length) launchPass(run.id, def, run, run.pass, def.delay, 0);
    },
    /** How high the planes of the run `mid` fly. */
    topOf: (mid) => pool.find((p) => p.on && dist2(p.mid.x0, p.mid.y0, mid.x0, mid.y0) < 1)?.top ?? level(mid),
    /** The plane of the kind `craft` on a pass that is nearest to (x, y), or null. */
    nearest(x, y, craft) {
      let best = null, bd = Infinity;
      for (const j of pool) if (j.craft === craft && onPass(j)) { const d = (j.x - x) ** 2 + (j.z - y) ** 2; if (d < bd) { bd = d; best = j; } }
      return best;
    },
    update(dt, now) {
      for (const j of pool) {
        if (!j.on) continue;
        j.t += dt;
        if (j.begun) j.late = clamp(j.t, -j.run.after, dt - j.run.after) - j.t; // it began within this frame
        j.begun = false;
        const caughtUp = j.late * approach(J.catchUp, dt);
        j.late -= caughtUp;
        j.t += caughtUp;
        j.on = j.t < j.to;
        j.g.visible = j.on && j.t > j.from;
        if (!j.g.visible) continue;
        course(j, j.t, at);
        j.x = at.x; j.y = at.y; j.z = at.z;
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
