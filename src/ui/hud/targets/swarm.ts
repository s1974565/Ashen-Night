// The swarm: its bases and gates, what is dug in around its nests, who is left after dawn, its largest and its assaults.
// Each source takes (world, add(kind, x, y, height)) and fills in the targets it is given (hud/targets.ts).
import { ENEMIES, HUD_COLORS, RAMPART } from '../../../config/index.ts';
import { BASE_UI, DAWN_UI, FURNACE_UI, GARRISON_UI, MAPVIEW, TARGETS, WORLD_HUD } from '../../../config/presentation/ui.ts';
import { angleDiff, angleTo, dist, dist2 } from '../../../core/math.ts';
import { bosses, burning, eachLeft, fieldBases, giantAfar, markedGiant, strikeWanted, walking } from '../../../sim/director.ts';
import { stillHeld } from '../../../sim/sites.ts';
import { T } from '../../../text/index.ts';
import { codeText } from '../../dom.ts';
import { gathering, retreating } from '../goals.ts';
import { assaultSpots, enemyTop, healthLeft, isBuried, seconds } from '../util.ts';
import type { AddTarget, Target } from '../targets.ts';
import type { World, Enemy, Player } from '../../../sim/types.ts';

/** A machine that is about to hurt the player: its label turns into a warning, with an arrow while it is out of view. */
function warnOf(target: Target, text: string) {
  target.urgent = target.edge = true;
  target.color = HUD_COLORS.danger;
  target.label = text;
}

/** The radio wants this strike on it, with its own `words`: its mark has that one's picture, colour and arrows. */
function callFor(target: Target, def: { kind: string; color: string; code: readonly string[] }, words: string) {
  target.icon = def;
  target.color = def.color;
  target.strong = true;
  target.label = `${words} ${codeText(def.code)}`;
}

/** Mark the furnaces of `owner` (a gate of the swarm's or a base) that still burn and can be hit. */
function markFurnaces(player: Player, { furnaces }: { furnaces: Enemy[] }, add: AddTarget) {
  for (const furnace of furnaces) {
    if (furnace.dead || furnace.sheltered || furnace.screened) continue;
    const target = add('furnace', furnace.x, furnace.y, enemyTop(furnace));
    target.marker = dist(player.x, player.y, furnace.x, furnace.y) < FURNACE_UI.near;
    target.label = `${ENEMIES[furnace.type].name} ${healthLeft(furnace)}%`;
  }
}

/** In a breakthrough: the bases before the wall that stands, or the large one behind the last. */
const isGoal = (world: World, base: World['bases'][number]) => !!world.breach && fieldBases(world).includes(base);

/** A base's name and what is left of what stands in the way: its shield, its furnaces, its core. */
function baseLabel(baseEntry: World['bases'][number]) {
  const { name, core, shield } = baseEntry;
  if (shield) return T.hud.marks.shield(name, healthLeft(shield));
  if (core?.screened) return T.hud.marks.furnacesLeft(name, burning(baseEntry));
  return core ? `${name} ${healthLeft(core)}%` : name;
}

/** How far a mine is, if that is near enough to name it: at the player's feet, or a little farther under the crosshair. */
function nameable(player: Player, enemy: Enemy) {
  const distance = dist(player.x, player.y, enemy.x, enemy.y), { mineNear, mineAimed, aimSlack } = GARRISON_UI;
  if (distance < mineNear) return distance;
  const off = Math.abs(angleDiff(player.aim, angleTo(player.x, player.y, enemy.x, enemy.y)));
  return distance < mineAimed && off < Math.PI / 2 && distance * Math.sin(off) < aimSlack ? distance : Infinity;
}

export function bases(world: World, add: AddTarget) {
  const player = world.player;
  for (const baseEntry of world.bases ?? []) {
    const target = add('base', baseEntry.x, baseEntry.y, baseEntry.core ? enemyTop(baseEntry.core) : BASE_UI.height), { core, shield } = baseEntry;
    ({ shape: target.shape, blip: target.blip, color: target.color } = MAPVIEW.bases[baseEntry.size as keyof typeof MAPVIEW.bases]);
    target.name = baseEntry.name;
    target.done = baseEntry.state === 'done';
    if (target.done) target.far = target.marker = false;
    else {
      target.r = shield?.r ?? baseEntry.r;
      target.edge = isGoal(world, baseEntry);
      target.marker = target.edge || dist(player.x, player.y, baseEntry.x, baseEntry.y) < BASE_UI.near;
      target.label = baseLabel(baseEntry);
      if (core?.screened && dist(player.x, player.y, baseEntry.x, baseEntry.y) < BASE_UI.near) markFurnaces(player, baseEntry, add);
    }
  }
}

/** What is dug in around the nests: thorn towers, and mines only where the player is about to walk; one of those has its name. */
export function garrisons(world: World, add: AddTarget) {
  const player = world.player;
  let nearest = null, best = Infinity;
  for (const { members } of world.garrisons) {
    for (const enemy of members) {
      if (enemy.dead || enemy.type === 'furnace' || !TARGETS[enemy.type as keyof typeof TARGETS]) continue; // furnaces: with what they feed
      const distance = dist(player.x, player.y, enemy.x, enemy.y), buried = isBuried(enemy);
      if (buried && distance > GARRISON_UI.mineAimed) continue;
      const target = add(enemy.type, enemy.x, enemy.y, enemyTop(enemy)), { name } = ENEMIES[enemy.type];
      if (enemy.type === 'gland') {
        target.marker = distance < GARRISON_UI.glandNear;
        target.label = `${name} ${healthLeft(enemy)}%`;
        continue;
      }
      if (!buried) {
        target.marker = distance < GARRISON_UI.thornNear;
        target.label = name;
        if (target.marker && enemy.state !== 'idle' && enemy.tk === 'player') warnOf(target, T.hud.marks.firing(name));
        continue;
      }
      target.marker = false;
      if (distance > GARRISON_UI.mineRadar) target.blip = 0;
      if (enemy.state === 'fuse') {
        target.marker = true;
        warnOf(target, T.hud.marks.blowing(name));
        continue;
      }
      const reach = nameable(player, enemy);
      if (reach < best) { best = reach; nearest = target; }
    }
  }
  if (!nearest) return;
  nearest.marker = true;
  nearest.label = ENEMIES.mine.name;
}

/** The machines that are left after dawn, so that nobody has to search for them: groups with their number, the last ones one by one. The arrow leads to the nearest. */
export function stragglers(world: World, add: AddTarget, remnants: () => { x: number; y: number; n: number }[]) {
  const left = world.signal?.state === 'clearing' ? world.signal.left : world.dawn?.left;
  if (!left) return;
  const player = world.player, single = left <= DAWN_UI.markLast;
  if (world.mission.sweeps && !single) return; // the fleet looks for the others
  let nearest: Target | undefined, best = Infinity;
  const mark = (pointX: number, pointY: number, height: number, label: string) => {
    const target = add('straggler', pointX, pointY, height), distance = dist2(player.x, player.y, pointX, pointY);
    target.label = label;
    if (distance < best) { best = distance; nearest = target; }
  };
  if (single) eachLeft(world, (pointX, pointY, enemy) => { if (!enemy?.objective) mark(pointX, pointY, enemy ? enemyTop(enemy) + (enemy.z || 0) : DAWN_UI.h, ''); });
  if (!single) for (const { x: pointX, y: pointY, n: count } of remnants()) mark(pointX, pointY, DAWN_UI.h, T.hud.marks.stragglers(count));
  if (!nearest) return;
  nearest.edge = true;
  nearest.label ||= T.hud.marks.straggler;
}

/**
 * The gates of the swarm's walls: bars on the radar, with their furnaces once their shield is gone; an arrow leads to the nearest one. Those still
 * shut in a broken wall are no goal any more: only a bar, and their furnaces.
 */
export function barriers(world: World, add: AddTarget) {
  const player = world.player;
  let nearest = null, best = Infinity;
  for (const gate of world.barriers) {
    if (gate.dead) continue;
    const target = add('barrier', gate.x, gate.y, WORLD_HUD.screen.h);
    target.half = gate.half;
    target.rot = gate.rot;
    if (gate.sealed) {
      target.color = HUD_COLORS.sealed;
      target.blip = 0;
      target.far = target.marker = false;
      continue;
    }
    target.name = gate.name;
    if (!gate.shield) markFurnaces(player, gate, add);
    if (stillHeld(world, gate)) {
      target.far = target.marker = false;
      continue;
    }
    const distance = dist(player.x, player.y, gate.x, gate.y);
    target.label = gate.shield ? T.hud.marks.shield(gate.name, healthLeft(gate.shield)) : T.hud.marks.furnacesLeft(gate.name, burning(gate));
    if (distance < best) { best = distance; nearest = target; }
  }
  if (nearest) nearest.edge = !gathering(world);
}

export function boss(world: World, add: AddTarget) {
  const player = world.player;
  for (const leader of world.lift?.waits ? walking(world) : bosses(world)) { // while one keeps the carrier up there, each of them counts
    // a giant's head is out of sight from close by: its marker slides down its body to stay in view
    const target = add('boss', leader.x, leader.y, Math.min(enemyTop(leader), WORLD_HUD.tall.from + dist(player.x, player.y, leader.x, leader.y) * WORLD_HUD.tall.climb));
    target.name = target.label = ENEMIES[leader.type].name;
    target.r = ENEMIES[leader.type].radius;
    if (leader === markedGiant(world)) callFor(target, world.arsenal[RAMPART.cutters.strike], T.hud.marks.callBarrage);
  }
  const drill = strikeWanted(world);
  if (drill) callFor(add('prey', drill.x, drill.y, WORLD_HUD.rally.h), world.arsenal[RAMPART.prelude.drill.strike], T.hud.marks.callHere);
}

/** The giant beyond the border. */
export function giant(world: World, add: AddTarget) {
  const enemy = giantAfar(world);
  if (!enemy) return;
  const target = add('titan', enemy.x, enemy.y, enemyTop(enemy));
  target.name = target.label = ENEMIES[enemy.type].name;
}

export function assault(world: World, add: AddTarget) {
  const assault = world.assault;
  if (!assault || retreating(world)) return;
  const spots = assaultSpots(assault, world.heads);
  const name = world.horde ? T.hud.marks.horde : T.hud.marks.pack, time = assault.phase === 'warn' ? ` · ${seconds(assault.t)}` : '';
  for (const [index, [pointX, pointY]] of spots.entries()) {
    const target = add('assault', pointX, pointY, WORLD_HUD.danger.assaultH);
    target.label = `${name}${time}`;
    target.edge = index === spots.length >> 1; // they lie on one side: one arrow is enough
  }
}
