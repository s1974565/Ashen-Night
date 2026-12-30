// The mech's main guns (WEAPONS): what each fires looks like in flight, throws out at the muzzle and does where it hits. The gatling's
// rounds are the plain tracers of weapons.js, the autocannon's bursts are explosions (combat.js) with a ring and rays of their own.
import * as THREE from 'three';
import { FX, WEAPONS } from '../../config/index.js';
import { TAU, lerp, norm } from '../../core/math.js';
import { rgb, rand, pick, count, NO_FLOOR } from './util.js';

const G = FX.guns;
const LINE = G.piercing.round;

/** Main gun effects on the shared toolkit. */
export function createMainGuns(fx) {
  const { fireball, droplet, spark, sparkBurst, flash, streaks, lights, transient, ground, C: { white, trailSmoke } } = fx;
  const colors = Object.fromEntries(Object.keys(WEAPONS).map((id) => [id, rgb(WEAPONS[id].color)]));
  const shellColor = rgb(FX.cannon.color), lineColor = rgb(LINE.color);

  // the lines that piercing rounds and the shells of tanks leave behind: each follows its round and fades once that has stopped
  const lines = Array.from({ length: LINE.max + FX.cannon.max }, () => ({ b: null, look: LINE, c: null, x0: 0, y0: 0, z0: 0, x: 0, y: 0, z: 0, k: 1, t: 0, seen: -1 }));
  let nextLine = 0;
  function lineOf(b) {
    for (const l of lines) if (l.b === b) return l;
    return null;
  }

  /** How a round of each gun flies: (b, ux, s, uz, y, speed, room behind it to the muzzle, k its brightness ×, fast: its speed, endless in its first frame). */
  const rounds = {
    autocannon(b, ux, s, uz, y, speed, room, k, fast) {
      const R = G.autocannon.round, len = Math.min(room, fast * R.len);
      streaks.add(b.x - ux * len, y - s * len, b.y - uz * len, b.x, y, b.y, R.width, colors.autocannon, R.gain * k, R.tail);
      streaks.add(b.x - ux * len * 0.6, y - s * len * 0.6, b.y - uz * len * 0.6, b.x, y, b.y, R.width * R.core, white, R.gain * k, R.tail);
    },
    scatter(b, ux, s, uz, y, speed, room, k, fast) {
      const R = G.scatter.round, len = Math.min(room, fast * R.len);
      streaks.add(b.x - ux * len, y - s * len, b.y - uz * len, b.x, y, b.y, R.width, colors.scatter, R.gain * k, R.tail);
    },
    /** A tank's shell: a white-hot bolt on the end of a thick line. */
    cannon(b, ux, s, uz, y, speed, room, k) {
      const R = FX.cannon;
      follow(b, b.x, b.y, ux, s, uz, y, Math.hypot(b.x - b.x0, b.y - b.y0), k, R, shellColor);
      streaks.glow(b.x, y, b.y, R.width * R.head, shellColor, R.gain);
    },
    piercing: ({ b, x, y: z }, ux, s, uz, y, speed, room, k) => follow(b, x, z, ux, s, uz, y, room, k, LINE, lineColor),
  };

  /** The line of a round that is now at (x, y, z), begun `room` behind it. */
  function follow(b, x, z, ux, s, uz, y, room, k, look, c) {
    let l = lineOf(b);
    if (!l) {
      l = lines[nextLine];
      nextLine = (nextLine + 1) % lines.length;
      Object.assign(l, { b, x0: x - ux * room, y0: y - s * room, z0: z - uz * room, k, look, c });
    }
    const long = Math.hypot(x - l.x0, y - l.y0, z - l.z0), cut = look.len && long > look.len ? 1 - look.len / long : 0; // a short one follows its round
    l.x0 += (x - l.x0) * cut;
    l.y0 += (y - l.y0) * cut;
    l.z0 += (z - l.z0) * cut;
    Object.assign(l, { x, y, z, t: 0, seen: fx.now });
  }

  function drawLines() {
    for (const l of lines) {
      if (!l.b) continue;
      if (l.seen !== fx.now) l.t += fx.dt;
      const { look, c } = l, left = 1 - l.t / look.life;
      if (left <= 0) { l.b = null; continue; }
      const k = look.gain * l.k * left * left;
      streaks.add(l.x0, l.y0, l.z0, l.x, l.y, l.z, look.width, c, k, look.tail);
      streaks.add(l.x0, l.y0, l.z0, l.x, l.y, l.z, look.width * look.core, white, k, look.tail);
    }
  }

  const at = new THREE.Vector3(), way = new THREE.Vector3();
  /** Fan of n sparks from three (x, y, z) around the unit way (dx, dy, dz). */
  function fan(x, y, z, dx, dy, dz, n, speed, spread, life, width, c) {
    for (let i = 0; i < n; i++) {
      const v = pick(speed), a = Math.random() * TAU, off = Math.sqrt(Math.random()) * spread, side = Math.cos(a) * off;
      spark(x, y, z, (dx - dz * side) * v, (dy + Math.sin(a) * off) * v, (dz + dx * side) * v, c, 2, pick(life), width, width * 0.3, 0, 2, 0.03, NO_FLOOR);
    }
  }

  /** A tongue of fire out of the muzzle at `at`, along `way`: the faster its parts, the smaller. */
  function flame([n, speed, size0, size1, life], c) {
    for (let i = 0, most = count(n * fx.em, 2); i < most; i++) {
      const u = (i + Math.random()) / most, v = lerp(speed[0], speed[1], u), size = lerp(size1, size0, u);
      fireball(at.x, at.y, at.z, way.x * v + rand(-20, 20), way.y * v + rand(-10, 20), way.z * v + rand(-20, 20),
        c, 1.3, size * 0.4, size, pick(life), 0, 3, 0, NO_FLOOR);
    }
  }

  /** What a gun blows out of its muzzle beyond the flash of the view model. */
  function muzzle({ side, gun }) {
    const M = G[gun]?.muzzle;
    if (!M) return;
    const c = colors[gun];
    fx.muzzleAt(side, at);
    fx.camera.getWorldDirection(way);
    if (M.fan) fan(at.x, at.y, at.z, way.x, way.y, way.z, count(M.fan[0] * fx.em, 2), M.fan[1], M.fan[2], M.fan[3], M.fan[4], c);
    if (M.flame) flame(M.flame, c);
    if (M.flash) flash(at.x, at.y, at.z, M.flash[0], c, M.flash[1], M.flash[2]);
    if (!M.smoke) return;
    const [n, size, life] = M.smoke;
    for (let i = 0; i < n; i++) {
      const v = rand(40, 130);
      droplet(at.x, at.y, at.z, way.x * v + rand(-14, 14), way.y * v + rand(2, 14), way.z * v + rand(-14, 14),
        trailSmoke, size * 0.3, size, life * rand(0.7, 1.3), 8, 2.4, 0.02, NO_FLOOR, 0, null, 0.4);
    }
  }

  /** Smoke rolling out of both barrels, hot from a whole magazine. */
  function vent({ gun }) {
    const [n, size, life] = G[gun].vent;
    fx.camera.getWorldDirection(way);
    for (let i = 0; i < n * 2; i++) {
      const v = rand(6, 46);
      fx.muzzleAt(i % 2 ? 1 : -1, at);
      droplet(at.x, at.y, at.z, way.x * v + rand(-5, 5), rand(6, 22), way.z * v + rand(-5, 5), trailSmoke, size * 0.25, size,
        life * rand(0.6, 1.3), 12, 1.6, 0.02, NO_FLOOR, 0, null, 0.32);
    }
  }

  /** A shell of the autocannon cracking: a hard ring and a star of splinters over the sparks of its blast. */
  function crack({ x, y: z, radius: r, lift = 0 }) {
    const B = G.autocannon.burst, y = ground(x, z) + lift + 6, c = colors.autocannon, turn = Math.random() * TAU;
    transient('shock', x, z, y, r * B.ring, B.life, c, B.gain);
    for (let i = 0; i < B.rays; i++) {
      const a = turn + ((i + rand(-0.3, 0.3)) / B.rays) * TAU, d = r * pick(B.ray), up = rand(0.15, 0.8);
      transient('line', x + Math.cos(a) * d, z + Math.sin(a) * d, y + d * up, y, B.life * rand(0.6, 1.2), c, x, z);
    }
  }

  /** A round going through a body along (ux, uz): a sharp point of light and a thin jet of sparks out of the far side. */
  function puncture({ x, y: z, z: h }, [ux, uz], c) {
    const P = G.piercing.puncture, y = h ?? ground(x, z) + FX.hit.height;
    flash(x, y, z, P.flash[0], c, P.flash[1], P.flash[2]);
    fan(x, y, z, ux, 0, uz, count(P.sparks * fx.em, 2), P.speed, P.spread, P.life, P.width, c);
  }

  return {
    rounds, muzzle, vent, crack,
    /** A round met something. Only the player's piercing gun and the shells of tanks answer here; the common hit is combat.js's. */
    hit(ev) {
      const w = fx.world, p = w?.player;
      if (ev.pierced) return puncture(ev, ev.pierced, shellColor);
      if (ev.owner === 'player' && !ev.ground && !ev.bounce && !ev.rocket && p?.mode === 'mech' && w.weapon?.id === 'piercing') puncture(ev, norm(ev.x - p.x, ev.y - p.y), colors.piercing);
    },
    draw: drawLines,
    /** A tank fires from (x, y, z) at the sim angle a. */
    cannonade(x, y, z, a) {
      const [size, gain, life] = FX.cannon.flash, [n, big, last] = FX.cannon.smoke;
      flash(x, y, z, size, shellColor, gain, life);
      for (let i = 0; i < n; i++) {
        const v = rand(20, 210), side = rand(-0.5, 0.5);
        droplet(x, y, z, (Math.cos(a) - Math.sin(a) * side) * v, rand(4, 26), (Math.sin(a) + Math.cos(a) * side) * v, trailSmoke, big * 0.3, big, last * rand(0.6, 1.2), 10, 1.8, 0.02, NO_FLOOR, 0, null, 0.45);
      }
    },
    /** Its shell goes into a giant at (x, y, z). */
    slam(x, y, z) {
      const { flash: [size, gain, life], ring: [r, time] } = FX.cannon.hit;
      flash(x, y, z, size, shellColor, gain, life);
      transient('shockDome', x, z, y, r, time, shellColor);
      sparkBurst(x, y, z, count(26 * fx.em, 6), 420, shellColor, 0.6, 1.6, 300, 0.05, NO_FLOOR, 0.4);
    },
  };
}
