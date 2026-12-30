// Friendly strike visuals, each in the colour of its strike: beacons (beacons.js), strike areas, what falls and shines from the ship
// (fromship.js), bombs, rail, lance, fields (napalm, EMP), gun runs and the strike jets.
import { ALLIES, ENEMIES, FLIGHT, STRIKES, FX, SHIP } from '../../config/index.js';
import { bayOf } from '../../core/fleet.js';
import { clamp, lerp, norm, TAU } from '../../core/math.js';
import { beaconSpot, throwPoint } from '../../sim/calls.js';
import { fallsOn } from '../../sim/hull.js';
import { bendOver } from '../../sim/landway.js';
import { endOf, roundEnd, wayOf } from '../../sim/reach.js';
import { roofTop } from '../../sim/roof.js';
import { byGuns } from '../../sim/gunnery.js';
import { bombAt } from '../../sim/planes.js';
import { laneHalf, landsAt, offsetOf, opensAt, packedWith, passSpeed, passStarts, salvoSpan } from '../../sim/salvo.js';
import { shieldTop } from '../../sim/shields.js';
import { obstaclesNear } from '../../sim/terrain.js';
import { oursUnder } from '../../sim/underfire.js';
import { judge } from '../../sim/ward.js';
import { rgb, rand, count, NO_FLOOR } from './util.js';
import { createBeacons } from './beacons.js';
import { MARK } from './marks.js';
import { DOME } from './domes.js';
import { colorOf, eachPop } from './combat.js';
import { createEscorts } from './escorts.js';
import { buildJets } from './jets.js';
import { createFromShip } from './fromship.js';
import { eachPod } from '../units.js';

const X = FX.explosion;
const S = FX.strike;
const TG = FX.telegraph;
const bombNow = {}, bombThen = {}, bay = {}; // scratch: a bomb, and where it was; where a pod left a ship of the fleet
const A = FX.strike.area;

/** Radius of a strike's circle: as far as it scatters, seeks or works. */
const reachOf = (def) => (def.spread ? def.spread + def.splash : def.seek ?? def.radius ?? def.dropRadius);

/** Step generator: strike effects on the shared toolkit -> {handlers, draw(world, dt), dispose()}. */
export function* buildStrikes(fx) {
  const { fireball, smokePuff, spark, sparkBurst, flash, puff, dustRing, transient, streaks, marks, domes, lights, discGround, outline, DUST } = fx;
  const ground = (x, z) => fx.ground(x, z) + (fx.world ? shieldTop(fx.world, x, z) : 0); // what is thrown ends on the shield of a base
  const landing = (x, z) => fx.ground(x, z) + Math.max(fallsOn(fx.world, x, z), roofTop(fx.world, x, z)); // what comes straight down also on the back of a large machine or on the swarm's roof
  const pointOf = ({ x, y, lift, stopped }) => ({ x, y: fx.ground(x, y) + lift, z: y, stopped });
  /** Where what the ship sends to (x, z) for a strike of `def` ends (sim/reach.js): { x, y, z, stopped (by the roof or the land) }. A beam goes through a machine. */
  function endAt(def, x, z) {
    const kind = wayOf(def), end = pointOf(endOf(fx.world, fx.world.ship, kind, x, z));
    if (kind === 'beam' && !end.stopped) end.y = ground(x, z);
    return end;
  }
  const em = fx.em;
  const C = { ...fx.C, fireTint: rgb(S.fire.color, X.fire.gain), fireGlow: rgb(S.fire.glowColor), barred: rgb(A.barred), ours: rgb(A.ours.color) };
  let barrel = 1, arsenal = STRIKES; // the player's own from the first frame on
  const fromShip = createFromShip(fx);
  const beacons = createBeacons(fx, ground);
  const jets = yield* buildJets(fx, fromShip), escorts = createEscorts(fx, fromShip);

  /**
   * Outline of where a strike lands: a lane with arrows, a file of them for each row of bombs, for what planes fly in to drop, a circle for
   * the rest; the ground a scattered salvo can reach gets a bright beating edge to keep out of.
   */
  function strikeArea(def, x, z, dirX, dirY, c, k) {
    if (def.jet) {
      const back = def.splash; // the first impact reaches behind the beacon
      outline.lane(x - dirX * back, z - dirY * back, dirX, dirY, def.length + back, laneHalf(def), c, k, fx.now * A.slide, def.formation && { n: def.formation.waves[0], gap: def.formation.gap });
      return;
    }
    if (!reachOf(def)) return; // comes to the player, not to the beacon
    const beat = def.spread ? A.gain[0] + A.gain[1] * Math.sin(fx.now * A.pulse * TAU) : 1;
    outline.ring(x, z, reachOf(def), c, k * beat, 1, fx.now * A.turn, def.spread ? A.posts : 0);
  }

  /** The shells of a salvo around (x, z) on their way, t s into it: shell n lands on points[n]. */
  function drawShells(id, def, points, from, t, c, x, z) {
    const { flight } = SHIP.falls.shell;
    const mid = def.split ? { x, y: landing(x, z), z } : endAt(def, x, z);
    fromShip.guns.fire(points, mid.x, mid.y, mid.z, (def.split ? opensAt(def, 0) : 0) - t - flight, salvoSpan(def) - t > flight);
    if (def.split) return drawPacked(id, def, points, from, t, c, x, z);
    for (let n = from; n < points.length; n++) {
      const left = landsAt(def, n) - t;
      if (left > flight) break;
      const end = endAt(def, ...points[n]);
      fromShip.shell(id, points, n, end.x, end.y, end.z, left, c);
    }
  }

  const packed = new WeakMap(); // of a salvo that comes packed, by its points: { skies: the height each carrier opens at, by its first round, spots: where the bomblets of each round land, opened: the first round of the next one, waves: passes that have struck }

  /** How high a carrier opens whose rounds are n.. of a salvo: over the ground, and well above whatever stands under it or where they land. */
  function skyOver(def, points, n) {
    const { height, clear } = def.split, [, , ox, oz] = points[n], floor = fx.ground(ox, oz);
    let top = landing(ox, oz);
    for (let m = n; m < points.length && packedWith(def, m) === n; m++) top = Math.max(top, landing(points[m][0], points[m][1]));
    obstaclesNear(fx.world.map, ox, oz, 1, (o) => { top = Math.max(top, floor + o.height); });
    return Math.max(floor + height, top + clear);
  }

  /** Where the bomblets of a round at (x, z) land: x, y, z of each. */
  function spotsOf(pops, x, z) {
    const spots = [];
    eachPop(pops, x, z, (i, px, pz) => spots.push(px, landing(px, pz), pz));
    return spots;
  }

  /** A salvo that comes packed: its carriers on their way from the ship, and what has burst out of those that are open. */
  function drawPacked(id, def, points, from, t, c, x0, z0) {
    const { flight } = SHIP.falls.shell, P = X.sources[id].pops, late = P.gap * (P.n - 1) + S.split.bomblet.trail;
    if (!packed.has(points)) packed.set(points, { skies: [], spots: [], opened: 0, waves: 0 });
    const salvo = packed.get(points), starts = passStarts(def);
    for (; salvo.waves < starts.length && t >= starts[salvo.waves]; salvo.waves++) waveStrikes(id, def, x0, z0, c);
    for (let n = Math.max(0, from - def.count); n < points.length; n++) {
      const left = landsAt(def, n) - t, open = opensAt(def, n) - t, first = packedWith(def, n), [x, z, ox, oz] = points[n];
      if (open > flight) break;
      if (left < -late) continue;
      const oy = salvo.skies[first] ??= skyOver(def, points, first);
      if (open <= 0) {
        if (n >= salvo.opened) {
          salvo.opened = n + 1;
          if (n === first) carrierOpens(ox, oy, oz, c);
        }
        const spots = salvo.spots[n] ??= spotsOf(P, x, z);
        for (let i = 0; i < P.n; i++) drawBomblet(ox, oy, oz, spots[i * 3], spots[i * 3 + 1], spots[i * 3 + 2], left + i * P.gap, left - open + i * P.gap, c);
      } else if (n === first) fromShip.shell(id, points, n, ox, oy, oz, open, c);
    }
  }

  /** A carrier bursts open in the air. */
  function carrierOpens(x, y, z, c) {
    const O = S.split.open;
    flash(x, y, z, O.flash[0], c, O.flash[1], O.flash[2]);
    flash(x, y, z, O.flash[0] * 0.4, C.white, O.flash[1], O.flash[2]);
    transient('railRing', x, z, y, O.ring[0], O.ring[1], c, 0, 0);
    sparkBurst(x, y, z, count(O.sparks[0] * em, 6), O.sparks[1], c, O.sparks[2], O.sparks[3], 300, 0.05, NO_FLOOR);
    puff(x, y, z, count(O.smoke[0] * em, 1), O.smoke[1], C.smoke, O.smoke[2], 0, 0.3);
    lights.pulse(x, y, z, STRIKES.cluster.color, O.light[0], O.light[1], O.light[2]);
  }

  /** The blow of a whole pass around (x, z): a ring that runs over all it covers, and its light. */
  function waveStrikes(id, def, x, z, c) {
    const W = S.split.wave, y = ground(x, z);
    transient('shock', x, z, y, reachOf(def), W.life, c, W.gain);
    lights.pulse(x, y + W.light[1], z, STRIKES[id].color, W.light[0], reachOf(def) * W.light[2], W.light[3]);
  }

  /**
   * A bomblet on its way from (ax, ay, az), where its carrier opened, to (x, y, z), there in `left` of its `fall` s: thrown outward, then racing down.
   * What glows behind it runs into the ground after it.
   */
  function drawBomblet(ax, ay, az, x, y, z, left, fall, c) {
    const B = S.split.bomblet, u = clamp(1 - left / fall, 0, 1), v = clamp(1 - (left + B.trail) / fall, 0, 1);
    if (v >= 1) return;
    const out = 1 - (1 - u) ** B.throw, was = 1 - (1 - v) ** B.throw, down = u ** B.drop, before = v ** B.drop;
    const px = lerp(ax, x, out), py = lerp(ay, y, down), pz = lerp(az, z, out), at = { x: px, y: py, z: pz };
    streaks.add(lerp(ax, x, was), lerp(ay, y, before), lerp(az, z, was), px, py, pz, fromShip.wide(B.width, at, B.least), c, B.gain, 0.1);
    if (left <= 0) return;
    streaks.glow(px, py, pz, fromShip.wide(B.head, at, B.least * 2), c, B.gain);
  }

  /** The canister a strike sends ahead, or the thin beam that finds its spot. */
  function drawForerunner(b, def) {
    if (wayOf(def) === 'canister') {
      const end = endAt(def, b.x, b.y);
      fromShip.drop('canister', 0, end.x, end.y, end.z, b.timer, def.delay, colorOf(b.id), bendOver(fx.world.map, 'canister', fx.world.ship, b.x, b.y));
    }
    const G = S.fromShip.guide, q = 1 - b.timer / G.lead;
    if (q > 0 && def.kind === 'lance') {
      const at = b.prey ?? b, end = intoBody(b.prey, at.x, at.y, endAt(def, at.x, at.y));
      fromShip.beam('lamp', end.x, end.y, end.z, G.width, colorOf(b.id), G.gain * q);
    }
  }

  /** Bombs out of the bombers, falling under them for the last FLIGHT.bomb.fall seconds before each impact: on the ground, or on the roof where that is in their way. */
  function drawBombs(s, def) {
    const B = S.bomb, { fall } = FLIGHT.bomb, c = colorOf(s.id), speed = passSpeed(def), { apart } = S.jet.craft[def.jet.craft];
    for (let n = s.n; n < s.points.length; n++) {
      const left = landsAt(def, n) - s.t;
      if (left >= fall) break;
      const { x, y: z, lift } = roundEnd(fx.world, s, ...s.points[n]), y = fx.ground(x, z) + lift;
      const side = offsetOf(def, n) * apart - ((z - s.y) * s.dirX - (x - s.x) * s.dirY); // from under its plane, which flies farther to the side
      const at = (t, out) => {
        bombAt(x, y, z, s.dirX, s.dirY, speed, s.top, t, out);
        out.x -= (s.dirY * side * t) / fall;
        out.z += (s.dirX * side * t) / fall;
        return out;
      };
      at(Math.max(0, left), bombNow);
      if (left <= 0) continue;
      at(Math.min(fall, left + B.trail), bombThen);
      const lit = Math.min(1, (fall - left) / B.lights) * B.gain;
      streaks.add(bombThen.x, bombThen.y, bombThen.z, bombNow.x, bombNow.y, bombNow.z, fromShip.wide(B.width, bombNow, B.least), c, lit, 0.1);
      streaks.glow(bombNow.x, bombNow.y, bombNow.z, fromShip.wide(B.glow, bombNow, B.least * 2), c, lit);
      streaks.glow(bombNow.x, bombNow.y, bombNow.z, fromShip.wide(B.core, bombNow, B.least * 0.7), C.white, lit);
    }
  }

  /** Turns the guns that will fire a strike toward (x, z) before it is there. */
  function layGuns(def, x, z) {
    if (!byGuns(def)) return;
    const end = endAt(def, x, z);
    if (def.kind === 'rail') fromShip.guns.fireRail(end.x, end.y, end.z, Infinity);
    else fromShip.guns.expect(end.x, end.y, end.z);
  }

  /** Whoever of the player's own side it would hit there: a beating ring in the colour of that side around each, with posts that show it over a crowd. */
  function markOurs(p, ours) {
    if (!ours?.n) return;
    const O = A.ours, k = O.gain * (0.55 + 0.45 * Math.sin(fx.now * O.pulse * TAU));
    for (const { x, y, radius, up = 0, type } of [...ours.allies, ...ours.turrets]) {
      outline.ring(x, y, radius + O.room, C.ours, k, 1, 0, Math.hypot(x - p.x, y - p.y) < O.near ? 0 : O.post + up, O.width); // no posts right before the eyes
      streaks.glow(x, ground(x, y) + up + (ALLIES[type]?.height ?? O.tall) + O.over, y, O.lamp, C.ours, k); // over its head, where a crowd does not hide it
    }
    for (const s of ours.sites) {
      if (s.half) outline.box(s.x, s.y, s.rot ?? 0, s.half, s.radius + O.room, C.ours, k, O.post, O.width);
      else outline.ring(s.x, s.y, s.radius + O.room, C.ours, k, 1, 0, O.post, O.width);
    }
    for (const o of ours.walls) outline.box(o.x, o.y, o.rot ?? 0, o.hw ?? o.r, (o.hh ?? o.r) + O.room, C.ours, k, O.post, O.width);
  }

  /** The ground a ready strike would cover if its beacon were thrown now, and who of ours stands in it. */
  function drawAim(w) {
    const id = w.call.ready, p = w.player;
    if (!id) return;
    const at = throwPoint(p, p.aim, fx.env.aimPoint());
    const spot = beaconSpot(w, at.x, at.y), [dirX, dirY] = norm(at.x - p.x, at.y - p.y);
    const off = judge(w, id, spot, dirX, dirY).barred; // it is refused there (sim/ward.js): barred, in the swarm's colour
    strikeArea(w.arsenal[id], spot.x, spot.y, dirX, dirY, off ? C.barred : colorOf(id), A.aim);
    if (off) outline.cross(spot.x, spot.y, A.bar, C.barred, A.aim);
    else markOurs(p, oursUnder(w, id, spot, dirX, dirY));
    layGuns(w.arsenal[id], spot.x, spot.y);
  }

  function drawBeacons(w) {
    for (const b of w.beacons) {
      const def = w.arsenal[b.id], c = colorOf(b.id);
      beacons.draw(b, def, c);
      strikeArea(def, b.tx, b.ty, b.dirX, b.dirY, c, b.landed ? A.alpha : A.ahead);
      if (!b.landed) {
        layGuns(def, b.tx, b.ty);
        continue;
      }
      if (b.points && !def.jet) drawShells(b.id, def, b.points, 0, -b.timer, c, b.x, b.y);
      if (def.kind === 'rail') drawRail(b, def, c);
      drawForerunner(b, def);
    }
    if (w.fleet?.call) beacons.burn(w.fleet.call, STRIKES.armada, colorOf('armada'));
    eachPod(w, drawPod);
    for (const s of w.strikes) {
      const def = s.def, c = colorOf(s.id);
      strikeArea(def, s.x, s.y, s.dirX, s.dirY, c, A.alpha);
      if (def.kind === 'airstrike') drawBombs(s, def);
      else if (!def.jet) drawShells(s.id, def, s.points, s.n, s.t, c, s.x, s.y);
    }
  }

  /** The next shot of a rail gun: its beam charges, then the slug is there in an instant. */
  function drawRail(b, def, c) {
    const R = S.rail, at = b.prey ?? b.spot ?? b, left = b.timer + (b.fired ?? 0) * def.gap;
    const end = endAt(def, at.x, at.y);
    fromShip.guns.fireRail(end.x, end.y, end.z, left);
    if (left >= R.charge) return;
    const { gx, g, gz } = railWay(end.x, end.z, end.stopped ? 0 : b.prey ? ENEMIES[b.prey.type].height : b.spot?.h);
    if (left <= R.slug.flight) fromShip.slug(gx, g, gz, left, c, R.slug);
    else drawRailCharge(gx, g, gz, 1 - left / R.charge, c);
  }

  /** The rail cannon's aiming beam on its target, narrowing and brightening as the shot charges (q 0 → 1). */
  function drawRailCharge(x, g, y, q, c) {
    const R = S.rail;
    const flick = 0.75 + 0.25 * Math.sin(fx.now * 60);
    fromShip.beam('rail', x, g, y, R.aim * (1.4 - q), c, R.intensity * q * q * flick);
    marks.add(MARK.GLOW, x, g + TG.lift, y, 0, R.ring * 0.6 * (1 - q * 0.7), R.ring * 0.6 * (1 - q * 0.7), 0, c, q * 1.5, 0, 0);
  }

  /** Re-entry of drop pod n: the fiery way from its bay, shed sparks, a smoke trail and glow on the ground. */
  function drawPod(n, x, z, left, delay, big, key, id, by) {
    if (big) return; // a machine on its platform: effects/platform.js
    const P = S.pod, c = colorOf(id), g = ground(x, z), { world } = fx, ship = by ? bayOf(world, by, n, bay) : world.ship;
    const at = fromShip.drop('pod', n, x, g, z, left, delay, c, bendOver(world.map, 'pod', ship, x, z), by ? bay : undefined);
    if (!at || at.y - g > P.near) return;
    if (Math.random() < fx.dt / P.smokeEvery) {
      smokePuff(at.x + rand(-4, 4), at.y + 20, at.z + rand(-4, 4), rand(-15, 15), 40, rand(-15, 15), C.trailSmoke, 10, 34, rand(1.6, 2.6), 10, 0.8, 0, NO_FLOOR, 0.8);
      spark(at.x, at.y, at.z, rand(-120, 120), rand(60, 200), rand(-120, 120), c, 1.5, 0.4, 1.2, 0.4, 300, 1.2, 0.04, g);
    }
    lights.pulse(at.x, at.y, at.z, STRIKES[id].color, P.light, 500, 0.1, key);
  }

  function drawFields(w, dt) {
    for (const f of w.fields) {
      const def = f.def || {};
      const life = def.life || 1;
      const fade = clamp(Math.min(f.t / S.fieldFade, (life - f.t) / S.fieldFade), 0, 1);
      const r = def.radius || 100;
      const g = discGround(f.x, f.y, r), c = colorOf(f.id);
      outline.ring(f.x, f.y, r, c, S.fieldEdge * fade, 1, fx.now * A.turn);
      switch (def.kind) {
        case 'fire': drawFires(f, def, fade, dt); break;
        case 'lance': drawLance(f, intoBody(f.prey, f.x, f.y, endAt(def, f.x, f.y)), r, fade, dt, c); break;
        case 'emp': drawEmp(f, r, g, fade * (1 - (1 - S.emp.rest) * (f.t / life)), c); break;
      }
    }
  }

  const caught = new WeakMap(); // of a sea of fire, by its field: when each of its fires was first seen

  /** The fires that canisters have lit so far; each flares up as it catches, and a few of them light the place. */
  function drawFires(f, def, fade, dt) {
    const F = S.fire, pools = f.pools ?? [[f.x, f.y]], r = f.pools ? def.splash : def.radius, area = 1 / (f.pools ? def.count : 1);
    if (!caught.has(f)) caught.set(f, []);
    const since = caught.get(f);
    pools.forEach(([x, z], i) => {
      const flare = 1 + F.flare.more * Math.max(0, 1 - (fx.now - (since[i] ??= fx.now)) / F.flare.time);
      fx.flameField(x, z, ground(x, z), r, fade, dt, F, C.fireTint, C.fireGlow, since, area * flare, false);
    });
    if (pools.length) lights.pulse(f.x, ground(f.x, f.y) + F.lightHeight, f.y, F.glowColor, F.light * fade * rand(0.8, 1.2) * (pools.length / def.count || 1), def.radius * F.lightReach, 0.2, f);
  }

  /**
   * A slanting beam at the feet of a tall machine would pass beside its body: once the lance stands at (x, z) on its `prey`, it ends in the middle of the body instead, at the share `through`
   * of its height. Adds to `end` {x, y, z} the point `burn` where it goes into the hull; none on the ground.
   */
  function intoBody(prey, x, z, end) {
    if (!prey || prey.dead || end.stopped || !ENEMIES[prey.type].strides) return end;
    const { radius, height } = ENEMIES[prey.type], { through, skin, settles } = S.lance, near = clamp(1 + settles - Math.hypot(prey.x - x, prey.y - z) / radius, 0, 1);
    if (near === 0) return end;
    const from = fromShip.port('lamp', 0), y = end.y + height * through * near;
    const dx = from.x - end.x, dy = from.y - y, dz = from.z - end.z, k = (radius * skin * near) / (Math.hypot(dx, dz) || 1);
    return { ...end, y, burn: { x: end.x + dx * k, y: y + dy * k, z: end.z + dz * k } };
  }

  /** The orbital lance: a searing beam with a white core, molten ground glow, boiling sparks and smoke. */
  function drawLance(f, { x, y: g, z, burn }, r, fade, dt, c) {
    const L = S.lance;
    const lr = r * L.radius;
    const flick = 0.9 + 0.1 * Math.sin(fx.now * 37);
    fromShip.beam('lamp', x, g, z, lr, c, L.intensity * fade * flick, 0.5);
    fromShip.beam('lamp', x, g, z, lr * 0.25, C.white, L.core * fade, 0.6);
    if (burn) { // into a body high over the ground
      const { x: bx, y: by, z: bz } = burn;
      streaks.glow(bx, by, bz, lr * 3, c, 1.6 * fade);
      sparkBurst(bx, by, bz, Math.ceil(L.sparksPerSec * em * dt * fade), 420, c, 0.7, 1.2, 600, 0.05, by - 400, 0.5);
      if (Math.random() < L.boil * dt) fireball(bx + rand(-lr, lr), by + rand(-lr, lr), bz + rand(-lr, lr), 0, 40, 0, c, 0.8, lr * 0.8, lr * 2, 0.7, 60, 1.5, 0, by - 400);
      lights.pulse(bx, by, bz, STRIKES[f.id].color, L.light * fade, r * 6, 0.2, f);
      return;
    }
    streaks.glow(x, g + 6, z, lr * 2.2, c, 1.4 * fade);
    marks.add(MARK.GLOW, x, g + TG.lift, z, 0, r * 1.4, r * 1.4, 0, c, 1.4 * fade, 0, 14);
    sparkBurst(x, g + 4, z, Math.ceil(L.sparksPerSec * em * dt * fade), 320, c, 0.7, 1.2, 600, 0.05, g + 0.5, 0.5);
    if (Math.random() < L.boil * dt) fireball(x + rand(-lr, lr), g + 8, z + rand(-lr, lr), 0, 40, 0, c, 0.8, lr * 0.8, lr * 2, 0.7, 60, 1.5, 0, g);
    if (Math.random() < 0.4) puff(x, g, z, 1, r, C.smoke, 2.5, 50, 0.6);
    lights.pulse(x, g + 60, z, STRIKES[f.id].color, L.light * fade, r * 6, 0.2, f);
  }

  /** EMP: a crackling dome of strength k with jagged arcs dancing over its surface while it lasts. */
  function drawEmp(f, r, g, k, c) {
    const E = S.emp;
    domes.add(f.x, g, f.y, r, r * 0.7, c, E.alpha * k, DOME.CRACKLE, f.t);
    for (let i = 0; i < E.arcs; i++) {
      if (Math.random() > 0.6) continue;
      let a = Math.random() * TAU, e = rand(0.1, 1.2);
      let px = f.x + Math.cos(a) * Math.cos(e) * r, py = g + Math.sin(e) * r * 0.7, pz = f.y + Math.sin(a) * Math.cos(e) * r;
      for (let s = 0; s < E.arcSegs; s++) {
        a += rand(-1, 1) * E.arcJitter * 2;
        e = clamp(e + rand(-1, 1) * E.arcJitter * 2, 0.05, 1.4);
        const nx = f.x + Math.cos(a) * Math.cos(e) * r, ny = g + Math.sin(e) * r * 0.7, nz = f.y + Math.sin(a) * Math.cos(e) * r;
        streaks.add(px, py, pz, nx, ny, nz, E.arcWidth, c, 3 * k, 1);
        px = nx; py = ny; pz = nz;
      }
    }
  }

  /** What hangs in the air for a moment where a shell came down. */
  function shellTrail(ev) {
    const L = S.shellStreak, y = fx.ground(ev.x, ev.y) + (ev.lift ?? 0);
    if (!L.sources.includes(ev.source)) return;
    const { x, y: h, z } = fromShip.guns.muzzle();
    transient('shell', ev.x, ev.y, y, L.height, L.life, colorOf(ev.source), (x - ev.x) / h, (z - ev.y) / h);
  }

  const beamEnd = (x, z) => endAt(STRIKES.railgun, x, z).y;

  /**
   * The way of a rail gun's shot at a machine h high at (x, z), which it runs through: aim: the height it strikes at, (lx, lz): how far it leans
   * for every unit up, (gx, g, gz): where it goes into the ground.
   */
  function railWay(x, z, h = 0) {
    const from = fromShip.port('rail', 0), y = beamEnd(x, z), aim = y + h * S.rail.through;
    const lx = (from.x - x) / (from.y - aim), lz = (from.z - z) / (from.y - aim), gx = x - lx * (aim - y), gz = z - lz * (aim - y);
    return { from, aim, lx, lz, gx, gz, g: beamEnd(gx, gz) };
  }

  /** A shot of the railgun: a blinding beam and the air it tore open, flashes and splinters where it goes into a big hull and out of it, shock rings, and the ground torn up. */
  function railHit({ id, x, y: z, h = 0, r = 0 }) {
    const R = S.rail, c = colorOf(id), { from, aim, lx, lz, gx, gz, g } = railWay(x, z, h);
    transient('rail', gx, gz, g, from.y, R.life, c, from.x, from.z);
    transient('railWake', gx, gz, g, from.y, R.wake, c, from.x, from.z);
    for (const up of R.rings.at) if (aim + up > g + 20) transient('railRing', x + lx * up, z + lz * up, aim + up, R.rings.size, R.rings.life, c, lx, lz);
    const n = count(R.sparks * em, 10), rise = r / Math.hypot(lx, lz);
    if (h * R.through > 40) {
      for (const up of [rise, -rise]) {
        flash(x + lx * up, aim + up, z + lz * up, R.flash, c, 1.7, 0.18, 0.8);
        sparkBurst(x + lx * up, aim + up, z + lz * up, n, R.sparkSpeed, c, 1.1, 2, 700, 0.06, g + 0.5, 0.2);
      }
    }
    transient('shock', gx, gz, g, R.ring, R.life * 1.3, c, 1.6);
    transient('shockDome', gx, gz, g, R.ring * 0.8, R.life, c);
    flash(gx, g + 40, gz, R.flash, c, 1.7, 0.18, 0.8);
    sparkBurst(gx, g + 4, gz, n, R.sparkSpeed, c, 0.9, 1.4, 700, 0.06, g + 0.5, 0.6);
    dustRing(gx, gz, g, R.dust[0], R.dust[1], DUST.blast);
    lights.pulse(gx, g + 80, gz, STRIKES[id].color, R.light, R.lightReach, R.life);
  }

  function empBlast(ev) {
    const E = S.emp, c = colorOf(ev.id);
    const y = ground(ev.x, ev.y);
    const r = ev.r;
    transient('shock', ev.x, ev.y, y, r, E.life, c);
    transient('dome', ev.x, ev.y, y, r, E.life * 0.8, c);
    flash(ev.x, y + 30, ev.y, r * E.flash, c, 1.6, 0.2);
    sparkBurst(ev.x, y + 20, ev.y, count(E.sparks * em, 8), r * 2.5, c, 0.6, 1, 200, 0.05);
    lights.pulse(ev.x, y + 50, ev.y, STRIKES[ev.id].color, E.light, r * 2.5, 0.6);
  }

  /** One round of a gun run: a tracer line from a gun of the plane, sparks and a puff of dust where it lands. */
  function strafeHit(ev) {
    const G = S.strafe, c = colorOf(ev.id);
    const y = fx.ground(ev.x, ev.y) + ev.lift;
    const j = jets.nearest(ev.x, ev.y, STRIKES[ev.id].jet.craft);
    let sx = ev.x - G.fallback, sy = y + FLIGHT.altitude.fighter, sz = ev.y;
    if (j) {
      const { x0, y0, x1, y1 } = j.run, [dx, dz] = norm(x1 - x0, y1 - y0), [ahead, up, out] = G.guns.map((v) => v * S.jet.craft[j.craft].scale), side = (barrel = -barrel) * out; // its guns take turns
      sx = j.x + dx * ahead - dz * side; sy = j.y + up; sz = j.z + dz * ahead + dx * side;
    }
    transient('line', ev.x, ev.y, y + 2, sy, G.life, c, sx, sz);
    sparkBurst(ev.x, y + 2, ev.y, count(G.sparks * em, 2), G.sparkSpeed, c, 0.4, 0.9, 700, 0.04, y + 0.5);
    if (j) flash(sx, sy, sz, G.muzzle, c, 2, 0.05);
    puff(ev.x, y, ev.y, 1, G.dust, C.dust, 1.2, 20);
  }

  function podLanding(ev) {
    if (ev.big) return; // a platform's
    const P = S.pod.landing;
    const y = ground(ev.x, ev.y);
    dustRing(ev.x, ev.y, y, ...P.dust);
    sparkBurst(ev.x, y + 6, ev.y, count(P.sparks * em, 4), P.sparkSpeed, colorOf(ev.id), 0.7, 1.2, 800, 0.05, y + 0.5, 0.4);
  }

  const handlers = {
    explosion: shellTrail,
    rail: railHit,
    emp: empBlast,
    beacon: (ev) => {
      const def = arsenal[ev.id];
      beacons.land(ev, def, colorOf(ev.id));
      if (def.jet && ev.free) jets.launch(ev, def, def.delay);
    },
    throw({ id, tx, ty, dirX, dirY, flight, late, top }) {
      const def = arsenal[id], out = flight + def.delay;
      if (def.jet) jets.launch({ id, x: tx, y: ty, dirX, dirY, top }, def, out, out + late);
    },
    jet: (ev) => jets.begin(ev, arsenal[ev.id]),
    strafe: strafeHit,
    pod: podLanding,
  };

  return {
    handlers,
    guns: fromShip.guns,
    /** Draws beacons, salvos and fields; flies the jets. */
    draw(w, dt) {
      ({ arsenal } = w);
      fromShip.begin(w, dt);
      drawAim(w);
      drawBeacons(w);
      drawFields(w, dt);
      jets.update(dt, fx.now);
      escorts.draw(w);
    },
    dispose() { jets.dispose(); },
  };
}
