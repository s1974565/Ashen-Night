// Scutes: plates of chitin that stand all around a nest (ENEMIES[type].scutes {n, hp, armor}). Each covers a slice of it. While one stands, whatever comes from its side
// meets it and nothing else; where one has come off the body lies open. A blast works on all that face it, and gets at the body by the share of them that is gone.
// e.scutes: [hp left], the first one's slice begins at e.facing. Events: scuteOff {id, enemy, i, x, y, left (that still stand), of}.
import { ARMOR, ENEMIES } from '../../config/index.js';
import { TAU } from '../../core/math.js';
import { penetration } from './armor.js';

const { beside: BESIDE, above: ABOVE } = ARMOR.scutes;

export const growScutes = (def, toughness) => (def.scutes ? Array.from({ length: def.scutes.n }, () => def.scutes.hp * toughness) : null);

/** The direction the middle of scute i faces. */
export const scuteAngle = (e, i) => e.facing + ((i + 0.5) / e.scutes.length) * TAU;
export const scutesLeft = (e) => e.scutes.reduce((n, hp) => n + (hp > 0 ? 1 : 0), 0);

/** The scute that stands between e and something at the offset (dx, dy) from its middle, or -1 where it has come off. */
export function scuteToward(e, dx, dy) {
  const n = e.scutes.length, turn = (Math.atan2(dy, dx) - e.facing) / TAU, i = Math.floor((turn - Math.floor(turn)) * n) % n;
  return e.scutes[i] > 0 ? i : -1;
}

function wear(world, e, i, amount) {
  if (!(e.scutes[i] > 0) || !(amount > 0)) return;
  e.scutes[i] = Math.max(0, e.scutes[i] - amount);
  if (e.scutes[i] > 0) return;
  const a = scuteAngle(e, i), { radius } = ENEMIES[e.type];
  world.events.emit('scuteOff', { id: e.id, enemy: e.type, i, x: e.x + Math.cos(a) * radius, y: e.y + Math.sin(a) * radius, left: scutesLeft(e), of: e.scutes.length });
}

/** A round or a rocket (splash) of level `ap` meets scute i. Returns the share of its damage that counted. */
export function hitScute(world, e, i, ap, damage, splash = false) {
  const share = e.screened || e.sheltered ? 0 : penetration(ap, ENEMIES[e.type].scutes.armor), n = e.scutes.length;
  wear(world, e, i, damage * share);
  if (splash) for (const k of [i + 1, i + n - 1]) wear(world, e, k % n, damage * share * BESIDE);
  return share;
}

/** A blast of level `ap` that pushes along (kx, ky), 0 right on top. Returns the share of it that gets at the body. */
export function blowScutes(world, e, ap, damage, kx = 0, ky = 0) {
  const share = e.screened || e.sheltered ? 0 : penetration(ap, ENEMIES[e.type].scutes.armor), top = !kx && !ky;
  let open = 0, all = 0;
  for (let i = 0; i < e.scutes.length; i++) {
    const a = scuteAngle(e, i), faces = top ? ABOVE : Math.max(0, -Math.cos(a) * kx - Math.sin(a) * ky);
    all += faces;
    if (e.scutes[i] > 0) wear(world, e, i, damage * share * faces);
    else open += faces;
  }
  return all ? open / all : 0;
}
