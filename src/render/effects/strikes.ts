// Friendly strike visuals, each in the colour of its strike: beacons (beacons.ts), strike areas, what falls and shines from the ship
// (fromship.ts), bombs, rail, lance, fields (napalm, EMP), gun runs and the strike jets.
import type { World, Field, Beacon, Strike, StrikeDef, SalvoDef, PackedDef } from '../../sim/types.ts';
import type { Point } from '../../core/math.ts';
import type { Position, Ev } from '../types.ts';
import type { Toolkit, Color } from './toolkit.ts';
import type { StrikeByKind } from '../../config/index.ts';
import { ALLIES, ENEMIES, FLIGHT, STRIKES, FX, SHIP } from '../../config/index.ts';
import { bayOf } from '../../core/flight/fleet.ts';
import { clamp, lerp, norm, TAU } from '../../core/math.ts';
import { beaconSpot, throwPoint } from '../../sim/calls.ts';
import { fallsOn } from '../../sim/hull.ts';
import { bendOver } from '../../sim/landway.ts';
import { endOf, roundEnd, wayOf } from '../../sim/reach.ts';
import { roofTop } from '../../sim/roof.ts';
import { byGuns } from '../../sim/gunnery.ts';
import { bombAt } from '../../sim/planes.ts';
import { isJet, isPacked, isSalvo, laneHalf, landsAt, offsetOf, opensAt, packedWith, passSpeed, passStarts, salvoSpan } from '../../sim/salvo.ts';
import { shieldTop } from '../../sim/shields.ts';
import { obstaclesNear } from '../../sim/terrain.ts';
import { oursUnder } from '../../sim/underfire.ts';
import { judge } from '../../sim/ward.ts';
import { rgb, rand, count, NO_FLOOR } from './util.ts';
import { createBeacons } from './beacons.ts';
import { MARK } from './marks.ts';
import { DOME } from './domes.ts';
import { colorOf, eachPop } from './combat.ts';
import { createEscorts } from './escorts.ts';
import { buildJets } from './jets.ts';
import { createFromShip } from './fromship.ts';
import { eachPod } from '../units/support.ts';

type Impact = ReturnType<typeof endOf>;
type Prey = Field['prey'];
type BeamEnd = Position & { stopped: Impact['stopped']; burn?: Position };
type Pops = Parameters<typeof eachPop>[0];
interface Salvo { skies: number[]; spots: number[][]; opened: number; waves: number }

const explosionLook = FX.explosion;
const strikeLook = FX.strike;
const TG = FX.telegraph;
const bombNow = { x: 0, y: 0, z: 0 }, bombThen = { ...bombNow }, bay = { ...bombNow }; // scratch: a bomb, and where it was; where a pod left a ship of the fleet
const areaLook = FX.strike.area;

/** Radius of a strike's circle: as far as it scatters, seeks or works. */
const reachOf = (def: StrikeDef) => (def.spread && def.splash !== undefined ? def.spread + def.splash : def.seek ?? def.radius ?? def.dropRadius);

/** Step generator: strike effects on the shared toolkit -> {handlers, draw(world, dt), dispose()}. */
export function* buildStrikes(fx: Toolkit) {
  const { fireball, smokePuff, spark, sparkBurst, flash, puff, dustRing, transient, streaks, marks, domes, lights, discGround, outline, DUST } = fx;
  const ground = (posX: number, posZ: number) => fx.ground(posX, posZ) + (fx.world ? shieldTop(fx.world, posX, posZ) : 0); // what is thrown ends on the shield of a base
  const landing = (posX: number, posZ: number) => fx.ground(posX, posZ) + Math.max(
    fallsOn(fx.world, posX, posZ), roofTop(fx.world, posX, posZ)
  ); // what comes straight down also on the back of a large machine or on the swarm's roof
  const pointOf = ({ x: posX, y: posY, lift, stopped }: Impact) => ({ x: posX, y: fx.ground(posX, posY) + lift, z: posY, stopped });
  /** Where what the ship sends to (x, z) for a strike of `def` ends (sim/reach.ts): { x, y, z, stopped (by the roof or the land) }. A beam goes through a machine. */
  function endAt(def: StrikeDef, posX: number, posZ: number) {
    const kind = wayOf(def), end = pointOf(endOf(fx.world, fx.world.ship, kind, posX, posZ));
    if (kind === 'beam' && !end.stopped) end.y = ground(posX, posZ);
    return end;
  }
  const em = fx.em;
  const colors = {
    ...fx.C, fireTint: rgb(strikeLook.fire.color, explosionLook.fire.gain),
    fireGlow: rgb(strikeLook.fire.glowColor), barred: rgb(areaLook.barred), ours: rgb(areaLook.ours.color)
  };
  let barrel = 1;
  const fromShip = createFromShip(fx);
  const beacons = createBeacons(fx, ground);
  const jets = yield* buildJets(fx, fromShip), escorts = createEscorts(fx, fromShip);

  /**
   * Outline of where a strike lands: a lane with arrows, a file of them for each row of bombs, for what planes fly in to drop, a circle for
   * the rest; the ground a scattered salvo can reach gets a bright beating edge to keep out of.
   */
  function strikeArea(def: StrikeDef, posX: number, posZ: number, dirX: number, dirY: number, color: Color, gain: number) {
    if (isJet(def)) {
      const back = def.splash; // the first impact reaches behind the beacon
      outline.lane(
        posX - dirX * back, posZ - dirY * back, dirX, dirY, def.length + back, laneHalf(def), color, gain,
        fx.now * areaLook.slide, def.formation && { n: def.formation.waves[0], gap: def.formation.gap }
      );
      return;
    }
    const reach = reachOf(def);
    if (!reach) return; // comes to the player, not to the beacon
    const beat = def.spread ? areaLook.gain[0] + areaLook.gain[1] * Math.sin(fx.now * areaLook.pulse * TAU) : 1;
    outline.ring(posX, posZ, reach, color, gain * beat, 1, fx.now * areaLook.turn, def.spread ? areaLook.posts : 0);
  }

  /** The shells of a salvo around (x, z) on their way, t s into it: shell n lands on points[n]. */
  function drawShells(id: string, def: SalvoDef, points: number[][], from: number, time: number, color: Color, posX: number, posZ: number) {
    const { flight } = SHIP.falls.shell;
    const split = isPacked(def);
    const mid = split ? { x: posX, y: landing(posX, posZ), z: posZ } : endAt(def, posX, posZ);
    fromShip.guns.fire(points, mid.x, mid.y, mid.z, (split ? opensAt(def, 0) : 0) - time - flight, salvoSpan(def) - time > flight);
    if (split) return drawPacked(id, def, points, from, time, color, posX, posZ);
    for (let start = from; start < points.length; start++) {
      const left = landsAt(def, start) - time;
      if (left > flight) break;
      const end = endAt(def, points[start][0], points[start][1]);
      fromShip.shell(id, points, start, end.x, end.y, end.z, left, color);
    }
  }

  const packed = new WeakMap<number[][], Salvo>(); // of a salvo that comes packed, by its points: { skies: the height each carrier opens at, by its first round, spots: where the bomblets of each round land, opened: the first round of the next one, waves: passes that have struck }

  /** How high a carrier opens whose rounds are n.. of a salvo: over the ground, and well above whatever stands under it or where they land. */
  function skyOver(def: PackedDef, points: number[][], index: number) {
    const { height, clear } = def.split, [, , ox, oz] = points[index], floor = fx.ground(ox, oz);
    let top = landing(ox, oz);
    for (let round = index; round < points.length && packedWith(def, round) === index; round++) top = Math.max(top, landing(points[round][0], points[round][1]));
    obstaclesNear(fx.world.map, ox, oz, 1, (obstacle) => { top = Math.max(top, floor + obstacle.height); });
    return Math.max(floor + height, top + clear);
  }

  /** Where the bomblets of a round at (x, z) land: x, y, z of each. */
  function spotsOf(pops: Pops, posX: number, posZ: number) {
    const spots: number[] = [];
    eachPop(pops, posX, posZ, (index, px, pz) => spots.push(px, landing(px, pz), pz));
    return spots;
  }

  /** A salvo that comes packed: its carriers on their way from the ship, and what has burst out of those that are open. */
  function drawPacked(id: string, def: PackedDef, points: number[][], from: number, time: number, color: Color, x0: number, z0: number) {
    const { flight } = SHIP.falls.shell, pops = explosionLook.sources[id].pops;
    if (!pops) throw new Error(`Missing packed-shell effects for ${id}`);
    const late = pops.gap * (pops.n - 1) + strikeLook.split.bomblet.trail;
    let salvo = packed.get(points);
    if (!salvo) {
      salvo = { skies: [], spots: [], opened: 0, waves: 0 };
      packed.set(points, salvo);
    }
    const starts = passStarts(def);
    for (; salvo.waves < starts.length && time >= starts[salvo.waves]; salvo.waves++) waveStrikes(id, def, x0, z0, color);
    for (let round = Math.max(0, from - def.count); round < points.length; round++) {
      const left = landsAt(def, round) - time, open = opensAt(def, round) - time, first = packedWith(def, round), [posX, posZ, ox, oz] = points[round];
      if (open > flight) break;
      if (left < -late) continue;
      const oy = salvo.skies[first] ??= skyOver(def, points, first);
      if (open <= 0) {
        if (round >= salvo.opened) {
          salvo.opened = round + 1;
          if (round === first) carrierOpens(ox, oy, oz, color);
        }
        const spots = salvo.spots[round] ??= spotsOf(pops, posX, posZ);
        for (let index = 0; index < pops.n; index++) drawBomblet(
          ox, oy, oz, spots[index * 3], spots[index * 3 + 1], spots[index * 3 + 2], left + index * pops.gap,
          left - open + index * pops.gap, color
        );
      } else if (round === first) fromShip.shell(id, points, round, ox, oy, oz, open, color);
    }
  }

  /** A carrier bursts open in the air. */
  function carrierOpens(posX: number, posY: number, posZ: number, color: Color) {
    const openLook = strikeLook.split.open;
    flash(posX, posY, posZ, openLook.flash[0], color, openLook.flash[1], openLook.flash[2]);
    flash(posX, posY, posZ, openLook.flash[0] * 0.4, colors.white, openLook.flash[1], openLook.flash[2]);
    transient('railRing', posX, posZ, posY, openLook.ring[0], openLook.ring[1], color, 0, 0);
    sparkBurst(posX, posY, posZ, count(openLook.sparks[0] * em, 6), openLook.sparks[1], color, openLook.sparks[2], openLook.sparks[3], 300, 0.05, NO_FLOOR);
    puff(posX, posY, posZ, count(openLook.smoke[0] * em, 1), openLook.smoke[1], colors.smoke, openLook.smoke[2], 0, 0.3);
    lights.pulse(posX, posY, posZ, STRIKES.cluster.color, openLook.light[0], openLook.light[1], openLook.light[2]);
  }

  /** The blow of a whole pass around (x, z): a ring that runs over all it covers, and its light. */
  function waveStrikes(id: string, def: PackedDef, posX: number, posZ: number, color: Color) {
    const waveLook = strikeLook.split.wave, groundY = ground(posX, posZ), reach = def.spread + def.splash;
    transient('shock', posX, posZ, groundY, reach, waveLook.life, color, waveLook.gain);
    lights.pulse(posX, groundY + waveLook.light[1], posZ, STRIKES[id].color, waveLook.light[0], reach * waveLook.light[2], waveLook.light[3]);
  }

  /**
   * A bomblet on its way from (ax, ay, az), where its carrier opened, to (x, y, z), there in `left` of its `fall` s: thrown outward, then racing down.
   * What glows behind it runs into the ground after it.
   */
  function drawBomblet(ax: number, ay: number, az: number, posX: number, posY: number, posZ: number, left: number, fall: number, color: Color) {
    const bombletLook = strikeLook.split.bomblet, progress = clamp(1 - left / fall, 0, 1), trailStart = clamp(1 - (left + bombletLook.trail) / fall, 0, 1);
    if (trailStart >= 1) return;
    const out = 1 - (1 - progress) ** bombletLook.throw, was = 1 - (1 - trailStart) ** bombletLook.throw, down = progress ** bombletLook.drop, before = trailStart ** bombletLook.drop;
    const px = lerp(ax, posX, out), py = lerp(ay, posY, down), pz = lerp(az, posZ, out), at = { x: px, y: py, z: pz };
    streaks.add(lerp(ax, posX, was), lerp(ay, posY, before), lerp(az, posZ, was), px, py, pz, fromShip.wide(bombletLook.width, at, bombletLook.least), color, bombletLook.gain, 0.1);
    if (left <= 0) return;
    streaks.glow(px, py, pz, fromShip.wide(bombletLook.head, at, bombletLook.least * 2), color, bombletLook.gain);
  }

  /** The canister a strike sends ahead, or the thin beam that finds its spot. */
  function drawForerunner(beacon: Beacon, def: StrikeDef) {
    if (wayOf(def) === 'canister') {
      const end = endAt(def, beacon.x, beacon.y);
      const flight = def.delay + (beacon.late ?? 0); // the order's delay before any wait for a ship in transit
      fromShip.drop('canister', 0, end.x, end.y, end.z, beacon.timer, flight, colorOf(beacon.id), bendOver(fx.world.map, 'canister', fx.world.ship, beacon.x, beacon.y));
    }
    const guideLook = strikeLook.fromShip.guide, share = 1 - beacon.timer / guideLook.lead;
    if (share > 0 && def.kind === 'lance') {
      const at = beacon.prey ?? beacon, end = intoBody(beacon.prey, at.x, at.y, endAt(def, at.x, at.y));
      fromShip.beam('lamp', end.x, end.y, end.z, guideLook.width, colorOf(beacon.id), guideLook.gain * share);
    }
  }

  /** Bombs out of the bombers, falling under them for the last FLIGHT.bomb.fall seconds before each impact: on the ground, or on the roof where that is in their way. */
  function drawBombs(strike: Strike, def: StrikeByKind['airstrike'], top: number) {
    const bombLook = strikeLook.bomb, { fall } = FLIGHT.bomb, color = colorOf(strike.id), speed = passSpeed(def);
    const { apart } = strikeLook.jet.craft[def.jet.craft];
    for (let bombIndex = strike.n; bombIndex < strike.points.length; bombIndex++) {
      const left = landsAt(def, bombIndex) - strike.t;
      if (left >= fall) break;
      const point = strike.points[bombIndex];
      const { x: posX, y: posZ, lift } = roundEnd(fx.world, strike, point[0], point[1]);
      const groundY = fx.ground(posX, posZ) + lift;
      const side = offsetOf(def, bombIndex) * apart - ((posZ - strike.y) * strike.dirX - (posX - strike.x) * strike.dirY); // from under its plane, which flies farther to the side
      const at = (time: number, out: Position) => {
        bombAt(posX, groundY, posZ, strike.dirX, strike.dirY, speed, top, time, out);
        out.x -= (strike.dirY * side * time) / fall;
        out.z += (strike.dirX * side * time) / fall;
        return out;
      };
      at(Math.max(0, left), bombNow);
      if (left <= 0) continue;
      at(Math.min(fall, left + bombLook.trail), bombThen);
      const lit = Math.min(1, (fall - left) / bombLook.lights) * bombLook.gain;
      streaks.add(bombThen.x, bombThen.y, bombThen.z, bombNow.x, bombNow.y, bombNow.z, fromShip.wide(bombLook.width, bombNow, bombLook.least), color, lit, 0.1);
      streaks.glow(bombNow.x, bombNow.y, bombNow.z, fromShip.wide(bombLook.glow, bombNow, bombLook.least * 2), color, lit);
      streaks.glow(bombNow.x, bombNow.y, bombNow.z, fromShip.wide(bombLook.core, bombNow, bombLook.least * 0.7), colors.white, lit);
    }
  }

  /** Turns the guns that will fire a strike toward (x, z) before it is there. */
  function layGuns(def: StrikeDef, posX: number, posZ: number) {
    if (!byGuns(def)) return;
    const end = endAt(def, posX, posZ);
    if (def.kind === 'rail') fromShip.guns.fireRail(end.x, end.y, end.z, Infinity);
    else fromShip.guns.expect(end.x, end.y, end.z);
  }

  /** Whoever of the player's own side it would hit there: a beating ring in the colour of that side around each, with posts that show it over a crowd. */
  function markOurs(point: Point, ours: ReturnType<typeof oursUnder>) {
    if (!ours?.n) return;
    const oursLook = areaLook.ours, gain = oursLook.gain * (0.55 + 0.45 * Math.sin(fx.now * oursLook.pulse * TAU));
    for (const group of [ours.allies, ours.turrets]) for (const unit of group) {
      const { x: posX, y: posY, radius, up = 0 } = unit, type = 'type' in unit ? unit.type : undefined;
      outline.ring(
        posX, posY, radius + oursLook.room, colors.ours, gain, 1, 0,
        Math.hypot(posX - point.x, posY - point.y) < oursLook.near ? 0 : oursLook.post + up, oursLook.width
      ); // no posts right before the eyes
      streaks.glow(
        posX,
        ground(posX, posY) + up + (type === undefined ? oursLook.tall : ALLIES[type].height) + oursLook.over,
        posY, oursLook.lamp, colors.ours, gain
      ); // over its head, where a crowd does not hide it
    }
    for (const site of ours.sites) {
      if (site.half) outline.box(site.x, site.y, site.rot ?? 0, site.half, site.radius + oursLook.room, colors.ours, gain, oursLook.post, oursLook.width);
      else outline.ring(site.x, site.y, site.radius + oursLook.room, colors.ours, gain, 1, 0, oursLook.post, oursLook.width);
    }
    for (const wall of ours.walls) outline.box(wall.x, wall.y, wall.rot ?? 0, wall.hw ?? wall.r, (wall.hh ?? wall.r) + oursLook.room, colors.ours, gain, oursLook.post, oursLook.width);
  }

  /** The ground a ready strike would cover if its beacon were thrown now, and who of ours stands in it. */
  function drawAim(world: World) {
    const id = world.call.ready, player = world.player;
    if (!id) return;
    const at = throwPoint(player, player.aim, fx.env.aimPoint());
    const spot = beaconSpot(world, at.x, at.y), [dirX, dirY] = norm(at.x - player.x, at.y - player.y);
    const off = judge(world, id, spot, dirX, dirY).barred; // it is refused there (sim/ward.ts): barred, in the swarm's colour
    strikeArea(world.arsenal[id], spot.x, spot.y, dirX, dirY, off ? colors.barred : colorOf(id), areaLook.aim);
    if (off) outline.cross(spot.x, spot.y, areaLook.bar, colors.barred, areaLook.aim);
    else markOurs(player, oursUnder(world, id, spot, dirX, dirY));
    layGuns(world.arsenal[id], spot.x, spot.y);
  }

  function drawBeacons(world: World) {
    for (const beacon of world.beacons) {
      const def = world.arsenal[beacon.id], color = colorOf(beacon.id);
      beacons.draw(beacon, def, color);
      strikeArea(def, beacon.tx, beacon.ty, beacon.dirX, beacon.dirY, color, beacon.landed ? areaLook.alpha : areaLook.ahead);
      if (!beacon.landed) {
        layGuns(def, beacon.tx, beacon.ty);
        continue;
      }
      if (beacon.points && isSalvo(def) && !isJet(def)) drawShells(beacon.id, def, beacon.points, 0, -beacon.timer, color, beacon.x, beacon.y);
      if (def.kind === 'rail') drawRail(beacon, def, color);
      drawForerunner(beacon, def);
    }
    if (world.fleet?.call) beacons.burn(world.fleet.call, STRIKES.armada, colorOf('armada'));
    eachPod(world, drawPod);
    for (const strike of world.strikes) {
      const def = strike.def, color = colorOf(strike.id);
      strikeArea(def, strike.x, strike.y, strike.dirX, strike.dirY, color, areaLook.alpha);
      if (def.kind === 'airstrike' && strike.top !== undefined) drawBombs(strike, def, strike.top);
      else if (!def.jet) drawShells(strike.id, def, strike.points, strike.n, strike.t, color, strike.x, strike.y);
    }
  }

  /** The next shot of a rail gun: its beam charges, then the slug is there in an instant. */
  function drawRail(beacon: Beacon, def: StrikeByKind['rail'], color: Color) {
    const railLook = strikeLook.rail, at = beacon.prey ?? beacon.spot ?? beacon, left = beacon.timer + (beacon.fired ?? 0) * def.gap;
    const end = endAt(def, at.x, at.y);
    fromShip.guns.fireRail(end.x, end.y, end.z, left);
    if (left >= railLook.charge) return;
    const { gx, g: floor, gz } = railWay(end.x, end.z, end.stopped ? 0 : beacon.prey ? ENEMIES[beacon.prey.type].height : beacon.spot?.h);
    if (left <= railLook.slug.flight) fromShip.slug(gx, floor, gz, left, color, railLook.slug);
    else drawRailCharge(gx, floor, gz, 1 - left / railLook.charge, color);
  }

  /** The rail cannon's aiming beam on its target, narrowing and brightening as the shot charges (q 0 → 1). */
  function drawRailCharge(posX: number, floor: number, posY: number, share: number, color: Color) {
    const railLook = strikeLook.rail;
    const flick = 0.75 + 0.25 * Math.sin(fx.now * 60);
    fromShip.beam('rail', posX, floor, posY, railLook.aim * (1.4 - share), color, railLook.intensity * share * share * flick);
    marks.add(MARK.GLOW, posX, floor + TG.lift, posY, 0, railLook.ring * 0.6 * (1 - share * 0.7), railLook.ring * 0.6 * (1 - share * 0.7), 0, color, share * 1.5, 0, 0);
  }

  /** Re-entry of drop pod n: the fiery way from its bay, shed sparks, a smoke trail and glow on the ground. */
  function drawPod(index: number, posX: number, posZ: number, left: number, delay: number, big: boolean, key: object, id: string, by?: number) {
    if (big) return; // a machine on its platform: effects/platform.ts
    const podLook = strikeLook.pod, color = colorOf(id), groundY = ground(posX, posZ), { world } = fx, ship = by ? bayOf(world, by, index, bay) : world.ship;
    const at = fromShip.drop('pod', index, posX, groundY, posZ, left, delay, color, bendOver(world.map, 'pod', ship, posX, posZ), by ? bay : undefined);
    if (!at || at.y - groundY > podLook.near) return;
    if (Math.random() < fx.dt / podLook.smokeEvery) {
      smokePuff(at.x + rand(-4, 4), at.y + 20, at.z + rand(-4, 4), rand(-15, 15), 40, rand(-15, 15), colors.trailSmoke, 10, 34, rand(1.6, 2.6), 10, 0.8, 0, NO_FLOOR, 0.8);
      spark(at.x, at.y, at.z, rand(-120, 120), rand(60, 200), rand(-120, 120), color, 1.5, 0.4, 1.2, 0.4, 300, 1.2, 0.04, groundY);
    }
    lights.pulse(at.x, at.y, at.z, STRIKES[id].color, podLook.light, 500, 0.1, key);
  }

  function drawFields(world: World, dt: number) {
    for (const field of world.fields) {
      const def = field.def;
      const life = def.life;
      const fade = clamp(Math.min(field.t / strikeLook.fieldFade, (life - field.t) / strikeLook.fieldFade), 0, 1);
      const radius = def.radius;
      const floor = discGround(field.x, field.y, radius), color = colorOf(field.id);
      outline.ring(field.x, field.y, radius, color, strikeLook.fieldEdge * fade, 1, fx.now * areaLook.turn);
      switch (def.kind) {
        case 'fire': drawFires(field, def, fade, dt); break;
        case 'lance': drawLance(field, intoBody(field.prey, field.x, field.y, endAt(def, field.x, field.y)), radius, fade, dt, color); break;
        case 'emp': drawEmp(field, radius, floor, fade * (1 - (1 - strikeLook.emp.rest) * (field.t / life)), color); break;
      }
    }
  }

  const caught = new WeakMap<Field, number[]>(); // of a sea of fire, by its field: when each of its fires was first seen

  /** The fires that canisters have lit so far; each flares up as it catches, and a few of them light the place. */
  function drawFires(field: Field, def: StrikeByKind['fire'], fade: number, dt: number) {
    const fireLook = strikeLook.fire, pools = field.pools ?? [[field.x, field.y]], radius = field.pools ? def.splash : def.radius, area = 1 / (field.pools ? def.count : 1);
    let since = caught.get(field);
    if (!since) caught.set(field, since = []);
    pools.forEach(([posX, posZ], index) => {
      const flare = 1 + fireLook.flare.more * Math.max(0, 1 - (fx.now - (since[index] ??= fx.now)) / fireLook.flare.time);
      fx.flameField(posX, posZ, ground(posX, posZ), radius, fade, dt, fireLook, colors.fireTint, colors.fireGlow, since, area * flare, false);
    });
    if (pools.length) lights.pulse(
      field.x, ground(field.x, field.y) + fireLook.lightHeight, field.y, fireLook.glowColor,
      fireLook.light * fade * rand(0.8, 1.2) * (pools.length / def.count || 1), def.radius * fireLook.lightReach,
      0.2, field
    );
  }

  /**
   * A slanting beam at the feet of a tall machine would pass beside its body: once the lance stands at (x, z) on its `prey`, it ends in the middle of the body instead, at the share `through`
   * of its height. Adds to `end` {x, y, z} the point `burn` where it goes into the hull; none on the ground.
   */
  function intoBody(prey: Prey, posX: number, posZ: number, end: BeamEnd) {
    if (!prey || prey.dead || end.stopped || !ENEMIES[prey.type].strides) return end;
    const { radius, height } = ENEMIES[prey.type], { through, skin, settles } = strikeLook.lance, near = clamp(1 + settles - Math.hypot(prey.x - posX, prey.y - posZ) / radius, 0, 1);
    if (near === 0) return end;
    const from = fromShip.port('lamp', 0), posY = end.y + height * through * near;
    const dx = from.x - end.x, dy = from.y - posY, dz = from.z - end.z, gain = (radius * skin * near) / (Math.hypot(dx, dz) || 1);
    return { ...end, y: posY, burn: { x: end.x + dx * gain, y: posY + dy * gain, z: end.z + dz * gain } };
  }

  /** The orbital lance: a searing beam with a white core, molten ground glow, boiling sparks and smoke. */
  function drawLance(field: Field, { x: posX, y: floor, z: posZ, burn }: BeamEnd, radius: number, fade: number, dt: number, color: Color) {
    const lanceLook = strikeLook.lance;
    const lr = radius * lanceLook.radius;
    const flick = 0.9 + 0.1 * Math.sin(fx.now * 37);
    fromShip.beam('lamp', posX, floor, posZ, lr, color, lanceLook.intensity * fade * flick, 0.5);
    fromShip.beam('lamp', posX, floor, posZ, lr * 0.25, colors.white, lanceLook.core * fade, 0.6);
    if (burn) { // into a body high over the ground
      const { x: bx, y: by, z: bz } = burn;
      streaks.glow(bx, by, bz, lr * 3, color, 1.6 * fade);
      sparkBurst(bx, by, bz, Math.ceil(lanceLook.sparksPerSec * em * dt * fade), 420, color, 0.7, 1.2, 600, 0.05, by - 400, 0.5);
      if (Math.random() < lanceLook.boil * dt) fireball(bx + rand(-lr, lr), by + rand(-lr, lr), bz + rand(-lr, lr), 0, 40, 0, color, 0.8, lr * 0.8, lr * 2, 0.7, 60, 1.5, 0, by - 400);
      lights.pulse(bx, by, bz, STRIKES[field.id].color, lanceLook.light * fade, radius * 6, 0.2, field);
      return;
    }
    streaks.glow(posX, floor + 6, posZ, lr * 2.2, color, 1.4 * fade);
    marks.add(MARK.GLOW, posX, floor + TG.lift, posZ, 0, radius * 1.4, radius * 1.4, 0, color, 1.4 * fade, 0, 14);
    sparkBurst(posX, floor + 4, posZ, Math.ceil(lanceLook.sparksPerSec * em * dt * fade), 320, color, 0.7, 1.2, 600, 0.05, floor + 0.5, 0.5);
    if (Math.random() < lanceLook.boil * dt) fireball(posX + rand(-lr, lr), floor + 8, posZ + rand(-lr, lr), 0, 40, 0, color, 0.8, lr * 0.8, lr * 2, 0.7, 60, 1.5, 0, floor);
    if (Math.random() < 0.4) puff(posX, floor, posZ, 1, radius, colors.smoke, 2.5, 50, 0.6);
    lights.pulse(posX, floor + 60, posZ, STRIKES[field.id].color, lanceLook.light * fade, radius * 6, 0.2, field);
  }

  /** EMP: a crackling dome of strength k with jagged arcs dancing over its surface while it lasts. */
  function drawEmp(field: Field, radius: number, floor: number, gain: number, color: Color) {
    const empLook = strikeLook.emp;
    domes.add(field.x, floor, field.y, radius, radius * 0.7, color, empLook.alpha * gain, DOME.CRACKLE, field.t);
    for (let index = 0; index < empLook.arcs; index++) {
      if (Math.random() > 0.6) continue;
      let angle = Math.random() * TAU, elevation = rand(0.1, 1.2);
      let px = field.x + Math.cos(angle) * Math.cos(elevation) * radius, py = floor + Math.sin(elevation) * radius * 0.7, pz = field.y + Math.sin(angle) * Math.cos(elevation) * radius;
      for (let step = 0; step < empLook.arcSegs; step++) {
        angle += rand(-1, 1) * empLook.arcJitter * 2;
        elevation = clamp(elevation + rand(-1, 1) * empLook.arcJitter * 2, 0.05, 1.4);
        const nx = field.x + Math.cos(angle) * Math.cos(elevation) * radius, ny = floor + Math.sin(elevation) * radius * 0.7, nz = field.y + Math.sin(angle) * Math.cos(elevation) * radius;
        streaks.add(px, py, pz, nx, ny, nz, empLook.arcWidth, color, 3 * gain, 1);
        px = nx; py = ny; pz = nz;
      }
    }
  }

  /** What hangs in the air for a moment where a shell came down. */
  function shellTrail(ev: Ev<'explosion'>) {
    const shellStreakLook = strikeLook.shellStreak, groundY = fx.ground(ev.x, ev.y) + (ev.lift ?? 0);
    if (!shellStreakLook.sources.includes(ev.source)) return;
    const { x: posX, y: height, z: posZ } = fromShip.guns.muzzle();
    transient('shell', ev.x, ev.y, groundY, shellStreakLook.height, shellStreakLook.life, colorOf(ev.source), (posX - ev.x) / height, (posZ - ev.y) / height);
  }

  const beamEnd = (posX: number, posZ: number) => endAt(STRIKES.railgun, posX, posZ).y;

  /**
   * The way of a rail gun's shot at a machine h high at (x, z), which it runs through: aim: the height it strikes at, (lx, lz): how far it leans
   * for every unit up, (gx, g, gz): where it goes into the ground.
   */
  function railWay(posX: number, posZ: number, height = 0) {
    const from = fromShip.port('rail', 0), posY = beamEnd(posX, posZ), aim = posY + height * strikeLook.rail.through;
    const lx = (from.x - posX) / (from.y - aim), lz = (from.z - posZ) / (from.y - aim), gx = posX - lx * (aim - posY), gz = posZ - lz * (aim - posY);
    return { from, aim, lx, lz, gx, gz, g: beamEnd(gx, gz) };
  }

  /** A shot of the railgun: a blinding beam and the air it tore open, flashes and splinters where it goes into a big hull and out of it, shock rings, and the ground torn up. */
  function railHit({ id, x: posX, y: posZ, h: height = 0, r: radius = 0 }: Ev<'rail'>) {
    const railLook = strikeLook.rail, color = colorOf(id), { from, aim, lx, lz, gx, gz, g: floor } = railWay(posX, posZ, height);
    transient('rail', gx, gz, floor, from.y, railLook.life, color, from.x, from.z);
    transient('railWake', gx, gz, floor, from.y, railLook.wake, color, from.x, from.z);
    for (const up of railLook.rings.at) if (aim + up > floor + 20) transient('railRing', posX + lx * up, posZ + lz * up, aim + up, railLook.rings.size, railLook.rings.life, color, lx, lz);
    const amount = count(railLook.sparks * em, 10), rise = radius / Math.hypot(lx, lz);
    if (height * railLook.through > 40) {
      for (const up of [rise, -rise]) {
        flash(posX + lx * up, aim + up, posZ + lz * up, railLook.flash, color, 1.7, 0.18, 0.8);
        sparkBurst(posX + lx * up, aim + up, posZ + lz * up, amount, railLook.sparkSpeed, color, 1.1, 2, 700, 0.06, floor + 0.5, 0.2);
      }
    }
    transient('shock', gx, gz, floor, railLook.ring, railLook.life * 1.3, color, 1.6);
    transient('shockDome', gx, gz, floor, railLook.ring * 0.8, railLook.life, color);
    flash(gx, floor + 40, gz, railLook.flash, color, 1.7, 0.18, 0.8);
    sparkBurst(gx, floor + 4, gz, amount, railLook.sparkSpeed, color, 0.9, 1.4, 700, 0.06, floor + 0.5, 0.6);
    dustRing(gx, gz, floor, railLook.dust[0], railLook.dust[1], DUST.blast);
    lights.pulse(gx, floor + 80, gz, STRIKES[id].color, railLook.light, railLook.lightReach, railLook.life);
  }

  function empBlast(ev: Ev<'emp'>) {
    const empLook = strikeLook.emp, color = colorOf(ev.id);
    const groundY = ground(ev.x, ev.y);
    const radius = ev.r;
    transient('shock', ev.x, ev.y, groundY, radius, empLook.life, color);
    transient('dome', ev.x, ev.y, groundY, radius, empLook.life * 0.8, color);
    flash(ev.x, groundY + 30, ev.y, radius * empLook.flash, color, 1.6, 0.2);
    sparkBurst(ev.x, groundY + 20, ev.y, count(empLook.sparks * em, 8), radius * 2.5, color, 0.6, 1, 200, 0.05);
    lights.pulse(ev.x, groundY + 50, ev.y, STRIKES[ev.id].color, empLook.light, radius * 2.5, 0.6);
  }

  /** One round of a gun run: a tracer line from a gun of the plane, sparks and a puff of dust where it lands. */
  function strafeHit(ev: Ev<'strafe'>) {
    const strafeLook = strikeLook.strafe, color = colorOf(ev.id);
    const groundY = fx.ground(ev.x, ev.y) + ev.lift;
    const def = STRIKES[ev.id];
    const plane = isJet(def) ? jets.nearest(ev.x, ev.y, def.jet.craft) : null;
    let sx = ev.x - strafeLook.fallback, sy = groundY + FLIGHT.altitude.fighter, sz = ev.y;
    if (plane) {
      const { x0, y0, x1, y1 } = plane.run, [dx, dz] = norm(x1 - x0, y1 - y0), [ahead, up, out] = strafeLook.guns.map((shift) => shift * strikeLook.jet.craft[plane.craft].scale), side = (barrel = -barrel) * out; // its guns take turns
      sx = plane.x + dx * ahead - dz * side; sy = plane.y + up; sz = plane.z + dz * ahead + dx * side;
    }
    transient('line', ev.x, ev.y, groundY + 2, sy, strafeLook.life, color, sx, sz);
    sparkBurst(ev.x, groundY + 2, ev.y, count(strafeLook.sparks * em, 2), strafeLook.sparkSpeed, color, 0.4, 0.9, 700, 0.04, groundY + 0.5);
    if (plane) flash(sx, sy, sz, strafeLook.muzzle, color, 2, 0.05);
    puff(ev.x, groundY, ev.y, 1, strafeLook.dust, colors.dust, 1.2, 20);
  }

  function podLanding(ev: Ev<'pod'>) {
    if (ev.big) return; // a platform's
    const landingLook = strikeLook.pod.landing;
    const groundY = ground(ev.x, ev.y);
    dustRing(ev.x, ev.y, groundY, ...landingLook.dust);
    sparkBurst(ev.x, groundY + 6, ev.y, count(landingLook.sparks * em, 4), landingLook.sparkSpeed, colorOf(ev.id), 0.7, 1.2, 800, 0.05, groundY + 0.5, 0.4);
  }

  const handlers = {
    explosion: shellTrail,
    rail: railHit,
    emp: empBlast,
    beacon: (ev: Ev<'beacon'>) => {
      const def = fx.world.arsenal[ev.id];
      beacons.land(ev, def, colorOf(ev.id));
      if (isJet(def) && ev.free) jets.launch(ev, def, def.delay);
    },
    throw({ id, tx, ty, dirX, dirY, flight, late, top }: Ev<'throw'>) {
      const def = fx.world.arsenal[id], out = flight + def.delay;
      if (isJet(def) && late !== undefined) jets.launch({ id, x: tx, y: ty, dirX, dirY, top }, def, out, out + late);
    },
    jet(ev: Ev<'jet'>) {
      const def = fx.world.arsenal[ev.id];
      if (isJet(def)) jets.begin(ev, def);
    },
    strafe: strafeHit,
    pod: podLanding,
  };

  return {
    handlers,
    guns: fromShip.guns,
    /** Draws beacons, salvos and fields; flies the jets. */
    draw(world: World, dt: number) {
      fromShip.begin(world, dt);
      drawAim(world);
      drawBeacons(world);
      drawFields(world, dt);
      jets.update(dt, fx.now);
      escorts.draw(world);
    },
    dispose() { jets.dispose(); },
  };
}
