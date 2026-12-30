import type { Player, Enemy, Ally, World } from './types.ts';
// How a panel of the swarm's roof (roof.ts) comes down: it cracks, gives way, and its pieces come down along a front that runs out from where it broke and crush whoever is still under it.
import { BREACH, ENEMIES, ENEMY_AI } from '../config/index.ts';
import { STRAY, panelAt, roofPanels } from '../core/world/roof.ts';
import { damageAlly, damageEnemy, hurtPlayer, killEnemy } from './combat.ts';
import { reach, standing, underRoof } from './roof.ts';

const ROOF = BREACH.roof, { fall: FALL, crush: CRUSH } = ROOF, [ARENA_WIDTH] = BREACH.arena;

/** Panel `i` begins to crack: from (x, y) on it is about to give way (BREACH.roof.fall). */
function crack(world: World, index: number, worldX: number, worldY: number) {
  const { from, to, x0, x1 } = roofPanels[index], astray = ROOF.torn.by / 2, far = Math.hypot(
    Math.max(worldX - Math.max(0, x0 - astray), Math.min(ARENA_WIDTH, x1 + astray) - worldX),
    Math.max(from + STRAY - worldY, worldY - Math.max(0, to))
  );
  world.falls.push({ panel: index, x: worldX, y: worldY, far, t: 0, met: new Set() });
  world.events.emit('roofCrack', { panel: index, x: worldX, y: worldY, t: FALL.cracks + FALL.lands });
}

/** It gives way: nothing keeps strikes off there any more, and what stands under it is stunned. */
function fell(world: World, { panel, x: worldX, y: worldY }: World['falls'][number]) {
  const { roof } = world;
  roof!.up[panel] = false;
  for (const enemy of world.enemies) if (!enemy.dead && !ROOF.bursts.includes(enemy.type) && panelAt(enemy.x, enemy.y) === panel) enemy.stun = Math.max(enemy.stun, ROOF.stun);
  const left = standing(world);
  if (left.length) roof!.south = Math.max(...left.map((otherPanel) => otherPanel.from));
  else world.roof = null;
  world.events.emit('roofFall', { panel, x: worldX, y: worldY });
}

/** Its pieces hit the ground along a front that runs out from where it broke: whoever that meets under this panel is crushed, once. What is dug in stays as it is. */
function crush(world: World, fall: World['falls'][number], was: number) {
  const { panel, met } = fall, from = reach(was) - CRUSH.early, to = reach(fall.t), { player } = world;
  if (to < 0) return;
  const meets = (unit: Player | Ally | Enemy) => {
    const distance = Math.hypot(unit.x - fall.x, unit.y - fall.y);
    if (distance <= from || distance > to || met.has(unit) || panelAt(unit.x, unit.y) !== panel) return false;
    met.add(unit);
    return true;
  };
  if (meets(player)) hurtPlayer(world, player.mode === 'mech' ? player.maxHp * CRUSH.mech : player.maxHp, { crushed: true });
  for (const ally of world.allies) if (!ally.dead && meets(ally)) damageAlly(world, ally, ally.maxHp * CRUSH.ally);
  for (const enemy of world.enemies) {
    const { static: rooted, boss, radius } = ENEMIES[enemy.type];
    if (enemy.dead || rooted || ROOF.bursts.includes(enemy.type) || !meets(enemy)) continue;
    if (boss || radius >= ENEMY_AI.bigRadius) damageEnemy(world, enemy, enemy.maxHp * CRUSH.large, 0, 0, 0, 'env');
    else killEnemy(world, enemy, 'env');
  }
}

/** The gate `gate` of wall `line` lies open: what hung on its furnaces cracks, from behind the gate at x on. */
export function openRoof(world: World, line: number, gate: number, worldX: number) {
  const index = roofPanels.findIndex((panel) => panel.line === line && panel.gate === gate);
  if (world.roof?.up[index] && !world.falls.some((fall) => fall.panel === index)) crack(world, index, worldX, BREACH.lines[line].y - ROOF.behind);
}

/** Who is too tall for it breaks through where they walk: it cracks long before they come up to it. */
function breakThrough(world: World) {
  for (const enemy of world.bigEnemies) {
    if (!world.roof || enemy.dead || !ROOF.bursts.includes(enemy.type)) continue;
    for (const ahead of [ENEMIES[enemy.type].speed * FALL.cracks, 0]) { // and where it stands already
      const worldX = enemy.x + Math.cos(enemy.facing) * ahead, worldY = enemy.y + Math.sin(enemy.facing) * ahead, index = panelAt(worldX, worldY);
      if (underRoof(world, worldX, worldY) && !world.falls.some((fall) => fall.panel === index)) crack(world, index, worldX, worldY);
    }
  }
}

export function updateRoof(world: World, dt: number) {
  breakThrough(world);
  for (const fall of world.falls) {
    const was = fall.t;
    fall.t += dt;
    FALL.groans.forEach((left, count) => { if (was < FALL.cracks - left && fall.t >= FALL.cracks - left) world.events.emit(
      'roofGroan', { panel: fall.panel, x: fall.x, y: fall.y, n: count, of: FALL.groans.length }
    ); });
    if (was < FALL.cracks && fall.t >= FALL.cracks) fell(world, fall);
    crush(world, fall, was);
  }
  if (world.falls.length) world.falls = world.falls.filter((fall) => reach(fall.t) < fall.far);
}
