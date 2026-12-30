// How a panel of the swarm's roof (roof.js) comes down: it cracks, gives way, and its pieces come down along a front that runs out from where it broke and crush whoever is still under it.
import { BREACH, ENEMIES, ENEMY_AI } from '../config/index.js';
import { STRAY, panelAt, roofPanels } from '../core/roof.js';
import { damageAlly, damageEnemy, hurtPlayer, killEnemy } from './combat.js';
import { reach, standing, underRoof } from './roof.js';

const R = BREACH.roof, { fall: F, crush: C } = R, [W] = BREACH.arena;

/** Panel `i` begins to crack: from (x, y) on it is about to give way (BREACH.roof.fall). */
function crack(world, i, x, y) {
  const { from, to, x0, x1 } = roofPanels[i], astray = R.torn.by / 2, far = Math.hypot(Math.max(x - Math.max(0, x0 - astray), Math.min(W, x1 + astray) - x), Math.max(from + STRAY - y, y - Math.max(0, to)));
  world.falls.push({ panel: i, x, y, far, t: 0, met: new Set() });
  world.events.emit('roofCrack', { panel: i, x, y, t: F.cracks + F.lands });
}

/** It gives way: nothing keeps strikes off there any more, and what stands under it is stunned. */
function fell(world, { panel, x, y }) {
  const { roof } = world;
  roof.up[panel] = false;
  for (const e of world.enemies) if (!e.dead && !R.bursts.includes(e.type) && panelAt(e.x, e.y) === panel) e.stun = Math.max(e.stun, R.stun);
  const left = standing(world);
  if (left.length) roof.south = Math.max(...left.map((p) => p.from));
  else world.roof = null;
  world.events.emit('roofFall', { panel, x, y });
}

/** Its pieces hit the ground along a front that runs out from where it broke: whoever that meets under this panel is crushed, once. What is dug in stays as it is. */
function crush(world, fall, was) {
  const { panel, met } = fall, from = reach(was) - C.early, to = reach(fall.t), { player: p } = world;
  if (to < 0) return;
  const meets = (o) => {
    const d = Math.hypot(o.x - fall.x, o.y - fall.y);
    if (d <= from || d > to || met.has(o) || panelAt(o.x, o.y) !== panel) return false;
    met.add(o);
    return true;
  };
  if (meets(p)) hurtPlayer(world, p.mode === 'mech' ? p.maxHp * C.mech : p.maxHp, { crushed: true });
  for (const a of world.allies) if (!a.dead && meets(a)) damageAlly(world, a, a.maxHp * C.ally);
  for (const e of world.enemies) {
    const { static: rooted, boss, radius } = ENEMIES[e.type];
    if (e.dead || rooted || R.bursts.includes(e.type) || !meets(e)) continue;
    if (boss || radius >= ENEMY_AI.bigRadius) damageEnemy(world, e, e.maxHp * C.large, 0, 0, 0, 'env');
    else killEnemy(world, e, 'env');
  }
}

/** The gate `gate` of wall `line` lies open: what hung on its furnaces cracks, from behind the gate at x on. */
export function openRoof(world, line, gate, x) {
  const i = roofPanels.findIndex((p) => p.line === line && p.gate === gate);
  if (world.roof?.up[i] && !world.falls.some((f) => f.panel === i)) crack(world, i, x, BREACH.lines[line].y - R.behind);
}

/** Who is too tall for it breaks through where they walk: it cracks long before they come up to it. */
function breakThrough(world) {
  for (const e of world.bigEnemies) {
    if (!world.roof || e.dead || !R.bursts.includes(e.type)) continue;
    for (const ahead of [ENEMIES[e.type].speed * F.cracks, 0]) { // and where it stands already
      const x = e.x + Math.cos(e.facing) * ahead, y = e.y + Math.sin(e.facing) * ahead, i = panelAt(x, y);
      if (underRoof(world, x, y) && !world.falls.some((f) => f.panel === i)) crack(world, i, x, y);
    }
  }
}

export function updateRoof(world, dt) {
  breakThrough(world);
  for (const fall of world.falls) {
    const was = fall.t;
    fall.t += dt;
    F.groans.forEach((left, n) => { if (was < F.cracks - left && fall.t >= F.cracks - left) world.events.emit('roofGroan', { panel: fall.panel, x: fall.x, y: fall.y, n, of: F.groans.length }); });
    if (was < F.cracks && fall.t >= F.cracks) fell(world, fall);
    crush(world, fall, was);
  }
  if (world.falls.length) world.falls = world.falls.filter((f) => reach(f.t) < f.far);
}
