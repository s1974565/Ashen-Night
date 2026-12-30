// Guns: bullets in flight (one round in a few as a tracer, the rest as faint heat streaks; the mech's other main guns: maingun.js),
// rockets, enemy bolts, world muzzle flashes for allies and turrets, the gun turret's fire and smoke, and spent casings.
import * as THREE from 'three';
import { ALLIES, VISUALS, FX } from '../../config/index.js';
import { TAU, clamp } from '../../core/math.js';
import { rgb, rand, pick, hash, memo, budget, emits, NO_FLOOR } from './util.js';
import { createMainGuns } from './maingun.js';
import { muzzleOf } from './siegeshells.js';

const T = VISUALS.team;
const TR = FX.tracer;
const M = FX.muzzleFx;
const G = FX.gatling;
const B = FX.casing;
const TURRET = VISUALS.sentries;
const SIDES = [-1, 1];
const CASING = Object.keys(FX.debris.shapes).indexOf('casing');
/** Barrel tips of the turrets: [ahead, up] of where they stand. */
const TIP = {
  gun: [(TURRET.barrel.from + TURRET.barrel.length) * TURRET.scale.gun, TURRET.axis * TURRET.scale.gun],
  rocket: [TURRET.scale.rocket, TURRET.axis * TURRET.scale.rocket],
  turret: [TURRET.turret.tip * TURRET.turret.scale, TURRET.turret.axis * TURRET.turret.scale],
  light: [TURRET.town.tip * TURRET.town.scale, TURRET.town.axis * TURRET.town.scale],
};

/** Weapon effects on the shared toolkit: returns {handlers, draw(world, dt)}. */
export function createWeapons(fx) {
  const { smokePuff, droplet, spark, flash, streaks, lights, debris, ground } = fx;
  const C = {
    tracer: Object.fromEntries(Object.entries(TR.color).map(([k, v]) => [k, rgb(v)])), shimmer: rgb(TR.shimmer.color),
    rocket: rgb(TR.rocketColor), trailSmoke: fx.C.trailSmoke, ally: rgb(TR.color.ally), sentry: rgb(TR.color.sentry),
    boltCore: rgb(FX.bolt.coreColor), gunSmoke: rgb(M.smokeColor), overcharge: rgb(TR.overcharge.color), hotSmoke: rgb(G.smoke.color), brass: rgb(B.color),
  };
  const guns = createMainGuns(fx);
  /** Colour of the bolts an enemy fires. */
  const boltColor = memo((enemy) => rgb(FX.bolt.colors[enemy] || T.enemyShot));

  /** Is this round a tracer? Stable for a bullet's whole flight (its velocity never changes, but for the fall of a lobbed one), so no per-bullet state. */
  const isTracer = (b, every) => hash(b.vx * 0.0731 + b.vy * 0.0173 + (b.fall ? 0 : b.vz || 0) * 0.11) * every < 1;

  const starts = new WeakMap(), tip = new THREE.Vector3(); // shot of the player's -> {dx, dy, dz (the drawn barrel's end off where it left), seen}
  const seen = { b: null, gun: null, x: 0, y: 0, high: 0, ux: 0, s: 0, uz: 0, room: 0, first: false };
  /**
   * How a round of the player's looks: it leaves the end of the drawn barrel, which is not quite where the simulation has it start, and is on its
   * true path by the point it was aimed at. In its first frame its trace reaches back to the barrel, however far it has come by then.
   */
  function fromBarrel(b, ux, s, uz) {
    const { shot } = b, d = Math.hypot(b.x - shot.x, b.y - shot.y);
    if (!starts.has(shot)) {
      fx.muzzleAt(shot.side, tip);
      starts.set(shot, { dx: tip.x - shot.x, dy: tip.y - shot.z, dz: tip.z - shot.y, seen: fx.now });
    }
    const o = starts.get(shot), goal = Math.min(shot.goal, TR.straighten), off = Math.max(0, 1 - d / goal);
    const first = o.seen === fx.now, bend = !d ? 0 : first ? (1 - off) / d : off && 1 / goal;
    return Object.assign(seen, {
      b, gun: b.gun, x: b.x + o.dx * off, y: b.y + o.dz * off, high: b.z + o.dy * off,
      ux: ux - o.dx * bend, s: s - o.dy * bend, uz: uz - o.dz * bend, room: d, first,
    });
  }

  function drawBullets(w) {
    const p = w.player;
    const pilot = p?.mode === 'pilot', O = p?.overcharge > 0 ? TR.overcharge : null;
    for (const b of w.bullets) {
      const sp = Math.hypot(b.vx, b.vy);
      if (!(sp > 0)) continue;
      const mine = b.owner === 'player';
      if (b.shot) { drawShot(b, sp, O); continue; }
      const room = mine ? Math.hypot(b.x - p.x, b.y - p.y) - TR.clip : Infinity;
      if (room <= 0) continue;
      const len = Math.min(room, clamp(sp * TR.speedLen, TR.minLen, TR.maxLen));
      const ux = b.vx / sp, uz = b.vy / sp;
      // 3D shots fly their true path (vz per unit of ground travel); the rest at their owner's height
      const s = b.z !== undefined ? b.vz / sp : 0;
      const y = b.z ?? ground(b.x, b.y) + (mine ? (pilot ? TR.height.pilot : TR.height.player) : TR.height[b.owner] ?? TR.height.ally);
      if (b.rocket) { drawRocket(b, ux, s, uz, y, sp, len); continue; }
      if (guns.rounds[b.gun]) guns.rounds[b.gun](b, ux, s, uz, y, sp, room, 1);
      else drawRound(b, b, ux, s, uz, y, len, C.tracer[b.owner] ? b.owner : 'ally', null);
    }
  }

  function drawShot(b, sp, hot) {
    if (b.x === b.shot.x && b.y === b.shot.y) return; // it leaves next
    const { ux, s, uz, high: y, room, first } = fromBarrel(b, b.vx / sp, b.vz / sp, b.vy / sp), fast = first ? Infinity : sp;
    if (guns.rounds[b.gun]) guns.rounds[b.gun](seen, ux, s, uz, y, sp, room, hot ? hot.gain : 1, fast);
    else drawRound(b, seen, ux, s, uz, y, first ? room : Math.min(room, clamp(sp * TR.speedLen, TR.minLen, TR.maxLen)), 'player', hot);
  }

  /** A plain round b at `at`: a tracer, or no more than a shimmer. */
  function drawRound(b, at, ux, s, uz, y, len, who, hot) {
    if (isTracer(b, hot ? hot.every : TR.every[who])) {
      streaks.add(at.x - ux * len, y - s * len, at.y - uz * len, at.x, y, at.y, TR.width[who] * (hot ? hot.width : 1), hot ? C.overcharge : C.tracer[who],
        TR.intensity[who] * (hot ? hot.gain : 1), TR.tail);
    } else {
      const L = len * TR.shimmer.len;
      streaks.add(at.x - ux * L, y - s * L, at.y - uz * L, at.x, y, at.y, TR.shimmer.width, C.shimmer, TR.shimmer.gain, 0);
    }
  }

  function drawRocket(b, ux, s, uz, y, sp, len) {
    streaks.add(b.x - ux * len * 0.6, y - s * len * 0.6, b.y - uz * len * 0.6, b.x, y, b.y, TR.rocketWidth, C.rocket, 2.5, 0);
    streaks.glow(b.x, y, b.y, TR.rocketWidth * 2.2, C.rocket, 2.2);
    if (Math.random() < (sp * fx.dt) / TR.rocketSmokeEvery) {
      smokePuff(b.x, y, b.y, rand(-8, 8), rand(4, 12), rand(-8, 8), C.trailSmoke, 3, 14, 1.8, 6, 1.5, 0, NO_FLOOR);
      spark(b.x, y, b.y, -ux * 60, 0, -uz * 60, C.rocket, 1.5, 0.12, 2, 0.8, 0, 2, 0.02, NO_FLOOR);
    }
  }

  function drawEnemyShots(w) {
    const B = FX.bolt;
    for (const s of w.enemyShots) {
      const sp = Math.hypot(s.vx, s.vy);
      if (!(sp > 0)) continue;
      const len = Math.max(B.minLen, sp * B.len);
      const ux = s.vx / sp, uz = s.vy / sp;
      const y = ground(s.x, s.y) + (s.z ?? B.height), c = boltColor(s.enemy);
      streaks.add(s.x - ux * len, y, s.y - uz * len, s.x, y, s.y, B.size, c, B.intensity, 0.1);
      streaks.glow(s.x, y, s.y, B.size * B.head, c, B.intensity);
      streaks.glow(s.x, y, s.y, B.size * B.core, C.boltCore, B.coreGain);
      if (Math.random() < fx.dt / B.trailEvery) {
        spark(s.x, y, s.y, rand(-15, 15), rand(-5, 15), rand(-15, 15), c, 1.5, 0.3, B.size * 0.8, 0.3, 40, 1, 0, NO_FLOOR);
      }
    }
  }

  const rich = budget(M.rich), brass = budget(B.rate);
  const near = (x, z, range) => (x - fx.camPos.x) ** 2 + (z - fx.camPos.z) ** 2 < range ** 2;

  /**
   * Muzzle flash at sim (x, z), height h, firing along angle a and `up` radians above the level: a brief flame tongue of random length and a round flash; near the
   * camera, for as many as the budget allows, also side prongs, a stray spark, and a wisp of gun smoke left hanging.
   */
  function muzzle(x, z, h, a, scale, c, up = 0) {
    const g = ground(x, z), y = g + h;
    const life = pick(M.life), size = pick(M.size) * scale, L = size * pick(M.length);
    const ux = Math.cos(a) * Math.cos(up), uz = Math.sin(a) * Math.cos(up);
    spark(x, y, z, (ux * L) / life, (Math.sin(up) * L) / life, (uz * L) / life, c, M.gain, life, size * 0.32, size * 0.1, 0, 0, life, NO_FLOOR);
    flash(x, y, z, size * rand(0.6, 1), c, M.gain * 0.8, life);
    if (!near(x, z, M.range) || !rich(fx.now)) return;
    if (Math.random() < M.prongs) {
      for (const sd of SIDES) {
        const px = ux * 0.5 - uz * sd, pz = uz * 0.5 + ux * sd;
        spark(x, y, z, (px * L * 0.35) / life, 0, (pz * L * 0.35) / life, c, M.gain * 0.7, life, size * 0.18, size * 0.05, 0, 0, life, NO_FLOOR);
      }
    }
    for (let i = 0; i < M.sparks; i++) {
      const sp = rand(150, 320), sd = rand(-0.4, 0.4);
      spark(x, y, z, (ux - uz * sd) * sp, rand(-30, 60), (uz + ux * sd) * sp, c, 2, 0.12, 0.4, 0.15, 300, 1, 0.03, g);
    }
    if (Math.random() < M.smoke) {
      const s = pick(M.smokeSize) * scale;
      droplet(x + ux * 4, y, z + uz * 4, ux * 25, 6, uz * 25, C.gunSmoke, s * 0.4, s, pick(M.smokeLife), 6, 2, 0.02, g, 0, null, 0.5);
    }
  }

  /** Smoke blown out of the back of a rocket launcher at height y. */
  function backblast(x, y, z, a) {
    const K = M.backblast, ux = Math.cos(a), uz = Math.sin(a), g = ground(x, z);
    for (let i = 0; i < K.count; i++) {
      const sp = K.speed * rand(0.4, 1);
      droplet(x - ux * 6, y, z - uz * 6, -ux * sp + rand(-14, 14), rand(-4, 14), -uz * sp + rand(-14, 14), C.gunSmoke, K.size[0],
        K.size[1], pick(K.life), 8, 2.4, 0, g, 0, null, 0.6);
    }
  }

  /** A spent casing leaving a gun at three (x, y, z) that points along angle a, to its right (side 1) or left (-1). */
  function casing(x, y, z, a, side, size = B.size) {
    if (!brass(fx.now)) return;
    const [out, up, back] = B.speed, rx = -Math.sin(a) * side, rz = Math.cos(a) * side, v = out * rand(0.7, 1.3), w = back * rand(0.4, 1.4);
    debris.launch(x, y, z, ground(x, z), rx * v - Math.cos(a) * w, up * rand(0.7, 1.3), rz * v - Math.sin(a) * w, size, C.brass, 0, CASING, B.life, B.bounce);
  }

  const heat = new WeakMap(); // gun turret -> how hot its barrels are, 0..1
  /** The turrets' fire while they fire (redrawn every frame, so it flickers like a rotary gun), and their smoke after. */
  function drawTurrets(w, dt) {
    for (const s of w.sentries) {
      if (s.kind !== 'gun') continue;
      const h = clamp((heat.get(s) || 0) + (s.firing ? dt / G.heat : -dt / G.cool), 0, 1);
      heat.set(s, h);
      if (h <= 0) continue;
      const a = s.aim || 0, p = s.pitch || 0, flat = Math.cos(p), uy = Math.sin(p), ux = Math.cos(a) * flat, uz = Math.sin(a) * flat, g = ground(s.x, s.y) + s.up;
      const x = s.x + ux * TIP.gun[0], y = g + TIP.gun[1] + uy * TIP.gun[0], z = s.y + uz * TIP.gun[0];
      const S = G.smoke;
      if (near(x, z, M.range)) {
        for (let i = 0, n = emits((s.firing ? S.hot : S.after * h) * dt); i < n; i++) {
          smokePuff(x - ux * rand(0, 12), y + 1, z - uz * rand(0, 12), rand(-4, 4), S.rise * 0.5, rand(-4, 4), C.hotSmoke, S.size[0],
            S.size[1] * rand(0.7, 1.2), pick(S.life), S.rise, 1.4, 0, NO_FLOOR, 0, null, S.opacity);
        }
      }
      if (!s.firing) continue;
      const k = pick(G.gain), L = G.size * pick(G.length);
      streaks.add(x + ux * L, y + uy * L, z + uz * L, x, y, z, G.size * G.width, C.sentry, k, 1);
      streaks.glow(x + ux * 2, y + uy * 2, z + uz * 2, G.size * G.glow * rand(0.7, 1.15), C.sentry, k * 0.6);
      for (let i = 0, turn = Math.random() * TAU; i < G.arms; i++) { // a star of short flames around the barrels
        const b = turn + (i / G.arms) * TAU, r = G.size * pick(G.arm), side = Math.cos(b) * r;
        streaks.add(x - uz * side + ux * r * 0.6, y + Math.sin(b) * r, z + ux * side + uz * r * 0.6, x, y, z, G.size * G.width * 0.5, C.sentry, k * 0.7, 1);
      }
      lights.pulse(x, y, z, TR.color.sentry, G.light * rand(0.6, 1.1), G.lightReach, 0.1, s);
    }
  }

  const eject = new THREE.Vector3();
  let twin = 1; // which of a walker's guns fires next
  const handlers = {
    explosion: (ev) => ev.source === 'autocannon' && guns.crack(ev),
    hit: (ev) => { if (ev.shell) guns.slam(ev.x, ev.z, ev.y); else guns.hit(ev); },
    reload: guns.vent,
    /** The player's own flash belongs to the view model; what else leaves the gun and the brass fly past the cockpit. */
    shot: (ev) => {
      if (ev.mode !== 'mech' || !fx.world) return;
      guns.muzzle(ev);
      const size = B.mech.size * (FX.guns[ev.gun]?.brass ?? 1);
      if (!size) return;
      const [x, y, z] = B.mech.at;
      eject.set(x * ev.side, y, z).applyMatrix4(fx.camera.matrixWorld);
      casing(eject.x, eject.y, eject.z, fx.world.player.aim || 0, ev.side, size);
    },
    allyShot: (ev) => {
      if (ev.second) { // from the roof of a tank
        const { up, ahead } = VISUALS.allies[ev.allyType].second;
        muzzle(ev.x + Math.cos(ev.aim) * ahead, ev.y + Math.sin(ev.aim) * ahead, up, ev.aim, M.ally.walker, C.ally);
        return;
      }
      // the queue overwrites a payload field named `type` with the event name, so the shooter's type comes as allyType
      const { muzzle: [reach, high, right], hinge = 0, twin: both } = VISUALS.allies[ev.allyType], def = ALLIES[ev.allyType];
      const p = ev.pitch ?? 0, ahead = hinge + (reach - hinge) * Math.cos(p), up = high + (reach - hinge) * Math.sin(p);
      const a = ev.aim ?? 0, side = both ? right * (twin = -twin) : right, d = ahead - def.radius; // the event stands a radius ahead already
      const x = ev.x + Math.cos(a) * d - Math.sin(a) * side, z = ev.y + Math.sin(a) * d + Math.cos(a) * side;
      muzzle(x, z, up, a, M.ally[ev.allyType], def.rocket ? C.rocket : C.ally, p);
      if (def.hunts) guns.cannonade(x, ground(x, z) + up, z, a);
      if (def.rocket) backblast(x - Math.cos(a) * ahead, ground(x, z) + up, z - Math.sin(a) * ahead, a);
    },
    sentryShot: (ev) => {
      if (ev.kind === 'siege') {
        const { x, y, z } = muzzleOf(ev, ground(ev.x, ev.y));
        muzzle(x, z, y - ground(x, z), ev.aim, M.siege, C.rocket, ev.pitch);
        guns.cannonade(x, y, z, ev.aim);
        return;
      }
      const a = ev.aim ?? 0, p = ev.pitch ?? 0, y = ground(ev.x, ev.y) + ev.up, [reach, high] = TIP[ev.kind], d = reach * Math.cos(p), up = high + reach * Math.sin(p), rocket = ev.kind === 'rocket';
      const beside = ev.kind === 'turret' ? (ev.side ?? 0) * TURRET.apart * TURRET.turret.scale : 0, mx = ev.x + Math.cos(a) * d - Math.sin(a) * beside, mz = ev.y + Math.sin(a) * d + Math.cos(a) * beside;
      if (ev.kind !== 'gun') muzzle(mx, mz, up + y - ground(mx, mz), a, rocket ? M.rocket : M.town, rocket ? C.rocket : C.sentry, p);
      if (rocket) backblast(ev.x, y + high, ev.y, a);
      else if (near(ev.x, ev.y, B.range)) casing(ev.x, y + high, ev.y, a, -1);
    },
    wingShot: (ev) => {
      const { x, y: z, z: y, aim: a } = ev;
      muzzle(x, z, y - ground(x, z), a, M.wing, C.ally, ev.pitch);
      if (near(x, z, B.range)) casing(x, y, z, a, 1);
    },
    enemyShot: (ev) => {
      if (VISUALS.giants[ev.enemy]) return; // from its mortars: giants.js
      const y = ground(ev.x, ev.y) + (ev.z ?? FX.bolt.height);
      flash(ev.x, y, ev.y, FX.bolt.flash, boltColor(ev.enemy), 1.6, M.life[1] * 1.5);
    },
  };

  return {
    handlers,
    /** Bullets, rockets and bolts in flight, and firing turrets. */
    draw(w, dt) {
      drawBullets(w);
      guns.draw();
      drawEnemyShots(w);
      drawTurrets(w, dt);
    },
  };
}
