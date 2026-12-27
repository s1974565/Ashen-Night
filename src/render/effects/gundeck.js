// The guns of 등대 at work: which turret fires at what, how they turn there, and the barrel every shell leaves. What it says of them goes to
// the ship's model through env.ship.guns (render/sky/ship.js): lay: [{yaw, down}] of the turrets and last the rail gun, kick: 1 → 0 after a
// shot, of each barrel in the same order.
import { SHIP } from '../../config/index.js';
import { aboard, layGun, muzzleOf, onWay } from '../../core/ship.js';
import { angleDiff, clamp } from '../../core/math.js';

const { guns: G } = SHIP, TURRETS = G.mounts.length, RAIL = TURRETS;
const KICK = 0.45; // s until a barrel is back in place
const LATEST = 0.25; // s a gun has to turn to another target in the middle of a salvo
const SOFT = 0.12; // radians before the end at which a turning gun slows down

export const restingGuns = () => ({
  lay: [...G.mounts.map(() => G.rest), G.rail.rest].map(([yaw, down]) => ({ yaw, down })), kick: new Float32Array(TURRETS * 2 + 1),
});

const from = {}, start = {}, want = {}; // scratch

export function createGunDeck(guns) {
  const salvos = new Map(); // key -> {x, y, z, due, busy, seen (in this frame), shots, from: the muzzle of shell n, kept while it falls}
  const rail = { x: 0, y: 0, z: 0, due: 0, seen: false }, railEnd = {};
  let ship = null, aim = null, firing = [];

  /** Turns gun i toward the start of the way to a place, in time for its next shot. */
  function turn(i, mount, to, dt) {
    const lay = guns.lay[i];
    if (to) {
      onWay('shell', aboard(ship, mount, from), to.x, to.y, to.z, 0, start);
      start.x += start.dx; start.y += start.dy; start.z += start.dz;
      layGun(ship, mount, start, want);
    } else { [want.yaw, want.down] = i === RAIL ? G.rail.rest : G.rest; }
    const off = Math.max(Math.abs(angleDiff(lay.yaw, want.yaw)), Math.abs(want.down - lay.down));
    if (off < 1e-5) return;
    const usual = G.slew * clamp(off / SOFT, 0.1, 1), rate = to ? Math.max(usual, off / Math.max(to.due, LATEST)) : usual * 0.4;
    const k = Math.min(1, (rate * dt) / off);
    lay.yaw += angleDiff(lay.yaw, want.yaw) * k;
    lay.down += (want.down - lay.down) * k;
  }

  /** The turrets of a salvo: all of them, or its share while there are others. */
  const turretsOf = (salvo) => {
    const n = firing.length, i = Math.max(0, firing.indexOf(salvo));
    return n > TURRETS ? [i % TURRETS] : Array.from({ length: TURRETS }, (_, t) => t).filter((t) => t % Math.max(1, n) === i);
  };

  const muzzle = (turret, side, out) => muzzleOf(ship, G.mounts[turret], G.length, side * G.apart, guns.lay[turret], out);

  return {
    /** Before anything else in a frame: turns the guns to what the last one asked for. */
    begin(theShip, dt) {
      if (ship !== theShip) { // another battle
        salvos.clear();
        Object.assign(guns, restingGuns());
      }
      ship = theShip;
      for (const [key, s] of salvos) if (!s.seen) salvos.delete(key);
      firing = [...salvos.values()].filter((s) => s.busy);
      for (let t = 0; t < TURRETS; t++) {
        const to = firing.find((s) => turretsOf(s).includes(t)) ?? aim;
        turn(t, G.mounts[t], to, dt);
      }
      turn(RAIL, G.rail.mount, rail.seen ? rail : null, dt);
      muzzleOf(ship, G.rail.mount, G.rail.length, 0, guns.lay[RAIL], railEnd);
      for (let i = 0; i < guns.kick.length; i++) guns.kick[i] = Math.max(0, guns.kick[i] - dt / KICK);
      for (const s of firing) s.seen = false;
      rail.seen = false;
      aim = null;
    },
    /** The guns are wanted at a place, though nothing has been called yet. */
    expect(x, y, z) { aim = { x, y, z, due: Infinity }; },
    /** A salvo, known by any object of its own, fires at (x, y, z), first in `due` s; busy: it has shells left to fire. */
    fire(key, x, y, z, due, busy) {
      let s = salvos.get(key);
      if (!s) salvos.set(key, s = { shots: 0, from: [] });
      Object.assign(s, { x, y, z, due, busy, seen: true });
    },
    /** The rail gun fires at (x, y, z) in `due` s. */
    fireRail(x, y, z, due) { Object.assign(rail, { x, y, z, due, seen: true }); },
    /** Where shell n of a salvo left its barrel; the first time this is asked, it fires. */
    shot(key, n) {
      const s = salvos.get(key);
      if (s.from[n]) return s.from[n];
      const turrets = turretsOf(s), shot = s.shots++, t = turrets[shot % turrets.length], right = Math.floor(shot / turrets.length) % 2;
      guns.kick[t * 2 + right] = 1;
      return (s.from[n] = muzzle(t, right ? 1 : -1, {}));
    },
    railShot() { guns.kick[TURRETS * 2] = 1; },
    railEnd,
    /** A muzzle of the turrets, now. */
    muzzle: () => muzzle(TURRETS >> 1, 1, from),
  };
}
