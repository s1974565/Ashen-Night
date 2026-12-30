// The fleet at work (world.fleet): what its two ships, and our own beside them, fire at the field. Every shell leaves a barrel of the turret that has turned to it,
// the rail guns follow the largest of the enemy; the blasts on the ground are the `explosion` events of the simulation. The planes are fleetplanes.js, what the ark fires arkgun.js and arkblast.js.
// Made only for a battle in which the fleet can come (core/fleet.js).
import { ARMADA, ENEMIES, FLEET, FX } from '../../config/index.js';
import { rgb, rand } from './util.js';
import { createArkBlast } from './arkblast.js';
import { createArkGun } from './arkgun.js';
import { createFalls } from './fromship.js';
import { createLaunches } from './launches.js';
import { createGunDeck } from './gundeck.js';
import { buildFleetPlanes } from './fleetplanes.js';
import { createShipJump } from './shipjump.js';
import { createStreaks } from './streaks.js';

const L = FLEET.fire, { land: SIGNAL } = FX.beacon.great, { rail: R } = FX.strike;

/** Step generator. ownGuns: the gun deck of our own ship (fromship.js), which gets the rounds of ship 0. */
export function* buildFleetEffects(fx, ownGuns) {
  const { env, transient } = fx, C = { shell: rgb(L.shell.color), rail: rgb(L.rail.color) };
  const tracers = createStreaks(fx.scene, L.max, { ...fx.U, uShip: env.fleet.drawn }, true), falls = createFalls(fx, tracers);
  const lives = [env.ship, ...env.fleet.ships], decks = [ownGuns, ...FLEET.ships.map((design, i) => createGunDeck(env.fleet.ships[i].guns, design))];
  const planes = yield* buildFleetPlanes(fx, tracers, falls), jumps = FLEET.ships.map(({ ends }) => createShipJump(fx, tracers, ends));
  const ark = createArkGun(fx), blast = createArkBlast(fx), launches = createLaunches(fx, tracers);
  yield;
  const flying = [], muzzles = []; // {ship, x, y, z, from, lands, flight}, {from, to, c, until}
  const giants = []; // of the enemy, in this frame, the largest first

  /** A point on the way from a muzzle at (x, y, z) on into the ground, for a shot that goes through what it hits. */
  function through(from, x, y, z) {
    const g = fx.ground(x, z), on = (y - g) / Math.max(from.y - y, 1), gx = x + (x - from.x) * on, gz = z + (z - from.z) * on;
    return { x: gx, y: fx.ground(gx, gz), z: gz };
  }

  /** A rail gun fires: the beam is there at once, and the air glows where it went. */
  function railShot(ship, x, y, z) {
    const deck = decks[ship], { life, wake, rings } = L.rail;
    deck.layRail(x, y, z);
    deck.railShot();
    const from = { ...deck.railEnd }, end = through(from, x, y, z), lx = (from.x - x) / (from.y - y), lz = (from.z - z) / (from.y - y);
    transient('rail', end.x, end.z, end.y, from.y, life, C.rail, from.x, from.z);
    transient('railWake', end.x, end.z, end.y, from.y, wake, C.rail, from.x, from.z);
    for (const up of rings.at) transient('railRing', x + lx * up, z + lz * up, y + up, rings.size, rings.life, C.rail, lx, lz);
    transient('shock', end.x, end.z, end.y, R.ring, R.life * 1.3, C.rail, 1.6);
    transient('shockDome', end.x, end.z, end.y, R.ring * 0.8, R.life, C.rail);
    fx.lights.pulse(x, y + 80, z, L.rail.color, R.light, R.lightReach, R.life);
    muzzles.push({ from, to: end, c: C.rail, until: fx.world.time + L.rail.flash.life, ...L.rail.flash });
    lives[ship].fire = 1;
  }

  /** Where the guns look while they have nothing to fire: over the field, the rail guns at the largest of the enemy, each at another. */
  function aimGuns(w, now) {
    if (now < ARMADA.shells.first - L.ready) return;
    giants.length = 0;
    for (const e of w.enemies) if (!e.dead && ENEMIES[e.type].height >= L.rail.tall) giants.push(e);
    giants.sort((a, b) => ENEMIES[b.type].height - ENEMIES[a.type].height || a.id - b.id);
    const x = w.arena.w / 2, z = w.arena.h * 0.4, y = fx.ground(x, z);
    decks.forEach((deck, i) => {
      if (!i) return; // our own does what the player calls
      const prey = giants[(i - 1) % Math.max(1, giants.length)];
      deck.expect(x, y, z);
      if (prey) deck.expectRail(prey.x, fx.ground(prey.x, prey.y) + ENEMIES[prey.type].height * 0.6, prey.y);
      else deck.expectRail(x, y, z);
    });
  }

  function drawShells(now) {
    let kept = 0;
    for (const s of flying) {
      const left = s.lands - now;
      if (left <= 0) continue;
      flying[kept++] = s;
      falls.falling('shell', s.from, s.x, s.y, s.z, left, s.flight, C.shell, L.shell);
    }
    flying.length = kept;
    kept = 0;
    for (const m of muzzles) {
      const k = (m.until - now) / m.life;
      if (k <= 0) continue;
      muzzles[kept++] = m;
      falls.flash(m.from, m.to, m.c, k * m.gain);
    }
    muzzles.length = kept;
  }

  return {
    handlers: {
      fleetSalvo({ ship, x, y: z, kind, delay, lift = 0 }) {
        const { world: w } = fx, y = fx.ground(x, z) + lift;
        if (!w?.fleet || !decks[ship] || env.fleet.at < 0) return;
        if (kind === 'rail') railShot(ship, x, y, z);
        else decks[ship].order(x, y, z, w.time + delay);
      },
      wingRun: planes.send,
      planeRun: planes.send,
      arkShot: (ev) => ark.fire(ev),
      explosion: ({ source, x, y, radius }) => { if (source === 'ark') blast.land(x, y, radius); },
    },
    draw(w, dt) {
      tracers.begin();
      if (w.fleet && env.fleet.at >= 0) {
        FLEET.ships.forEach((_, i) => {
          const live = lives[i + 1];
          decks[i + 1].begin(live.now, dt, w.time);
          live.fire = Math.max(0, live.fire - dt / FX.strike.fromShip.muzzle.life);
        });
        aimGuns(w, w.fleet.call?.t ?? 0);
        decks.forEach((deck, i) => deck.leaving((o, from, side) => {
          const dx = o.x - from.x, dz = o.z - from.z, wide = (L.shell.pair * side) / Math.hypot(dx, dz), late = side > 0 ? 0.05 : 0;
          flying.push({ x: o.x - dz * wide, y: o.y, z: o.z + dx * wide, from, lands: o.lands + late, flight: o.lands - w.time });
          lives[i].fire = rand(0.7, 1);
        }));
        drawShells(w.time);
        planes.draw(w, dt);
        jumps.forEach((jump, i) => jump(lives[i + 1].now, lives[i + 1].berth));
        launches.draw(w);
      }
      tracers.end();
      ark.draw(w, dt);
      blast.draw(w, dt);
    },
    /** What lights up the whole land now, the brightest of them: the beam of the ark, its blast, or the beacon as it goes off. */
    glare() {
      const beam = ark.glare(), burst = blast.glare(), own = (beam?.light ?? 0) > (burst?.light ?? 0) ? beam : burst, call = fx.world?.fleet?.call, k = call ? Math.max(0, 1 - call.t / SIGNAL.life) ** 2 : 0;
      return k && !(own?.light > SIGNAL.light * k) ? { light: SIGNAL.light * k, sky: SIGNAL.sky * k, x: call.x, y: fx.ground(call.x, call.y) + SIGNAL.up, z: call.y } : own;
    },
    dispose() { ark.dispose(); blast.dispose(); tracers.dispose(); planes.dispose(); },
  };
}
