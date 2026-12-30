// The fleet at work (world.fleet): what its two ships, and our own beside them, fire at the field. Every shell leaves a barrel of the turret that has turned to it,
// the rail guns follow the largest of the enemy; the blasts on the ground are the `explosion` events of the simulation. The planes are fleetplanes.ts, what the ark fires arkgun.ts and arkblast.ts.
// Made only for a battle in which the fleet can come (core/flight/fleet.ts).
import type { World } from '../../sim/types.ts';
import type { Position, Ev } from '../types.ts';
import type { Toolkit } from './toolkit.ts';
import type { GunDeck } from './gundeck.ts';
import { ARMADA, ENEMIES, FLEET, FX } from '../../config/index.ts';
import { rgb, rand } from './util.ts';
import { createArkBlast } from './arkblast.ts';
import { createArkGun } from './arkgun.ts';
import { createFalls } from './fromship.ts';
import { createLaunches } from './launches.ts';
import { createGunDeck } from './gundeck.ts';
import { buildFleetPlanes } from './fleetplanes.ts';
import { createShipJump } from './shipjump.ts';
import { createStreaks } from './streaks.ts';

type FlyingShell = Position & { from: Position; lands: number; flight: number };
interface Muzzle { gain: number; from: Position; to: Position; c: readonly number[]; until: number; life: number }

const fireLook = FLEET.fire, { land: SIGNAL } = FX.beacon.great, { rail } = FX.strike;

/** Step generator. ownGuns: the gun deck of our own ship (fromship.ts), which gets the rounds of ship 0. */
export function* buildFleetEffects(fx: Toolkit, ownGuns: GunDeck) {
  const { env, transient } = fx, colors = { shell: rgb(fireLook.shell.color), rail: rgb(fireLook.rail.color) };
  const tracers = createStreaks(fx.scene, fireLook.max, { ...fx.U, uShip: env.fleet.drawn }, true), falls = createFalls(fx, tracers);
  const lives = [env.ship, ...env.fleet.ships], decks = [ownGuns, ...FLEET.ships.map((design, index) => createGunDeck(env.fleet.ships[index].guns, design))];
  const planes = yield* buildFleetPlanes(fx, tracers, falls), jumps = FLEET.ships.map(({ ends }) => createShipJump(fx, tracers, ends));
  const ark = createArkGun(fx), blast = createArkBlast(fx), launches = createLaunches(fx, tracers);
  yield;
  const flying: FlyingShell[] = [], muzzles: Muzzle[] = []; // {ship, x, y, z, from, lands, flight}, {from, to, c, until}
  const giants: World['enemies'] = []; // of the enemy, in this frame, the largest first

  /** A point on the way from a muzzle at (x, y, z) on into the ground, for a shot that goes through what it hits. */
  function through(from: Position, posX: number, posY: number, posZ: number) {
    const groundY = fx.ground(posX, posZ), on = (posY - groundY) / Math.max(from.y - posY, 1), gx = posX + (posX - from.x) * on, gz = posZ + (posZ - from.z) * on;
    return { x: gx, y: fx.ground(gx, gz), z: gz };
  }

  /** A rail gun fires: the beam is there at once, and the air glows where it went. */
  function railShot(ship: number, posX: number, posY: number, posZ: number) {
    const deck = decks[ship], { life, wake, rings } = fireLook.rail;
    deck.layRail(posX, posY, posZ);
    deck.railShot();
    const from = { ...deck.railEnd }, end = through(from, posX, posY, posZ), lx = (from.x - posX) / (from.y - posY), lz = (from.z - posZ) / (from.y - posY);
    transient('rail', end.x, end.z, end.y, from.y, life, colors.rail, from.x, from.z);
    transient('railWake', end.x, end.z, end.y, from.y, wake, colors.rail, from.x, from.z);
    for (const up of rings.at) transient('railRing', posX + lx * up, posZ + lz * up, posY + up, rings.size, rings.life, colors.rail, lx, lz);
    transient('shock', end.x, end.z, end.y, rail.ring, rail.life * 1.3, colors.rail, 1.6);
    transient('shockDome', end.x, end.z, end.y, rail.ring * 0.8, rail.life, colors.rail);
    fx.lights.pulse(posX, posY + 80, posZ, fireLook.rail.color, rail.light, rail.lightReach, rail.life);
    muzzles.push({ from, to: end, c: colors.rail, until: fx.world.time + fireLook.rail.flash.life, ...fireLook.rail.flash });
    lives[ship].fire = 1;
  }

  /** Where the guns look while they have nothing to fire: over the field, the rail guns at the largest of the enemy, each at another. */
  function aimGuns(world: World, now: number) {
    if (now < ARMADA.shells.first - fireLook.ready) return;
    giants.length = 0;
    for (const enemy of world.enemies) if (!enemy.dead && ENEMIES[enemy.type].height >= fireLook.rail.tall) giants.push(enemy);
    giants.sort((first, second) => ENEMIES[second.type].height - ENEMIES[first.type].height || first.id - second.id);
    const posX = world.arena.w / 2, posZ = world.arena.h * 0.4, groundY = fx.ground(posX, posZ);
    decks.forEach((deck, index) => {
      if (!index) return; // our own does what the player calls
      const prey = giants[(index - 1) % Math.max(1, giants.length)];
      deck.expect(posX, groundY, posZ);
      if (prey) deck.expectRail(prey.x, fx.ground(prey.x, prey.y) + ENEMIES[prey.type].height * 0.6, prey.y);
      else deck.expectRail(posX, groundY, posZ);
    });
  }

  function drawShells(now: number) {
    let kept = 0;
    for (const shell of flying) {
      const left = shell.lands - now;
      if (left <= 0) continue;
      flying[kept++] = shell;
      falls.falling('shell', shell.from, shell.x, shell.y, shell.z, left, shell.flight, colors.shell, fireLook.shell);
    }
    flying.length = kept;
    kept = 0;
    for (const muzzle of muzzles) {
      const gain = (muzzle.until - now) / muzzle.life;
      if (gain <= 0) continue;
      muzzles[kept++] = muzzle;
      falls.flash(muzzle.from, muzzle.to, muzzle.c, gain * muzzle.gain);
    }
    muzzles.length = kept;
  }

  return {
    handlers: {
      fleetSalvo({ ship, x: posX, y: posZ, kind, delay, lift = 0 }: Ev<'fleetSalvo'>) {
        const { world } = fx, groundY = fx.ground(posX, posZ) + lift;
        if (!world?.fleet || !decks[ship] || env.fleet.at < 0) return;
        if (kind === 'rail') railShot(ship, posX, groundY, posZ);
        else decks[ship].order(posX, groundY, posZ, world.time + delay);
      },
      wingRun: planes.send,
      planeRun: planes.send,
      arkShot: (ev: Ev<'arkShot'>) => ark.fire(ev),
      explosion: ({ source, x: posX, y: posY, radius }: Ev<'explosion'>) => { if (source === 'ark') blast.land(posX, posY, radius); },
    },
    draw(world: World, dt: number) {
      tracers.begin();
      if (world.fleet && env.fleet.at >= 0) {
        FLEET.ships.forEach((_, index) => {
          const live = lives[index + 1];
          decks[index + 1].begin(live.now!, dt, world.time);
          live.fire = Math.max(0, live.fire - dt / FX.strike.fromShip.muzzle.life);
        });
        aimGuns(world, world.fleet.call?.t ?? 0);
        decks.forEach((deck, index) => deck.leaving((order, from, side) => {
          const dx = order.x - from.x, dz = order.z - from.z, wide = (fireLook.shell.pair * side) / Math.hypot(dx, dz), late = side > 0 ? 0.05 : 0;
          flying.push({ x: order.x - dz * wide, y: order.y, z: order.z + dx * wide, from, lands: order.lands + late, flight: order.lands - world.time });
          lives[index].fire = rand(0.7, 1);
        }));
        drawShells(world.time);
        planes.draw(world, dt);
        jumps.forEach((jump, index) => jump(lives[index + 1].now!, lives[index + 1].berth));
        launches.draw(world);
      }
      tracers.end();
      ark.draw(world, dt);
      blast.draw();
    },
    /** What lights up the whole land now, the brightest of them: the beam of the ark, its blast, or the beacon as it goes off. */
    glare() {
      const beam = ark.glare(), burst = blast.glare(), own = (beam?.light ?? 0) > (burst?.light ?? 0) ? beam : burst, call = fx.world?.fleet?.call, gain = call ? Math.max(0, 1 - call.t / SIGNAL.life) ** 2 : 0;
      return gain && !(own?.light! > SIGNAL.light * gain) ? { light: SIGNAL.light * gain, sky: SIGNAL.sky * gain, x: call!.x, y: fx.ground(call!.x, call!.y) + SIGNAL.up, z: call!.y } : own;
    },
    dispose() { ark.dispose(); blast.dispose(); tracers.dispose(); planes.dispose(); },
  };
}
