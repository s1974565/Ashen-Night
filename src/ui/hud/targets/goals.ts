// What the night is about, for the player: where to go, what to hold, break or lead home, and the ways out.
// Each source takes (world, add(kind, x, y, height)) and fills in the targets it is given (hud/targets.ts).
import { CARRIER, CONVOY, ENEMIES, HUD, HUD_COLORS, TRAIN } from '../../../config/index.ts';
import { OBJECTIVE_UI, TRAIN_UI, WORLD_HUD } from '../../../config/presentation/ui.ts';
import { clamp } from '../../../core/math.ts';
import { wayOut } from '../../../core/world/roof.ts';
import { clock } from '../../../core/text.ts';
import { scutesLeft } from '../../../sim/combat.ts';
import { convoyLeft, runLeft, standOf } from '../../../sim/director.ts';
import { fallOver } from '../../../sim/roof.ts';
import { T } from '../../../text/index.ts';
import { activeExtract } from '../extraction.ts';
import { gathering, isFarFromRally, retreating, troubleOf, underAttack } from '../goals.ts';
import { enemyTop, healthLeft, percentLeft, seconds, stageOf } from '../util.ts';
import type { AddTarget } from '../targets.ts';
import type { World, Enemy } from '../../../sim/types.ts';

/** What the night is about, and what still stands in the way: the shield over it, its scutes, then its own strength. */
function nestLabel({ mother }: World, enemy: Enemy) {
  const name = ENEMIES[enemy.type].name;
  if (mother?.nest === enemy && mother.shield) return T.hud.marks.shield(name, healthLeft(mother.shield));
  if (enemy.scutes) {
    const left = scutesLeft(enemy);
    if (left === enemy.scutes.length) return T.hud.marks.scutes(name, left);
  }
  return `${name} ${healthLeft(enemy)}%`;
}

export function sides(world: World, add: AddTarget) {
  for (const side of world.sides ?? []) {
    if (side.state !== 'active') continue;
    const position = side.reward.kind === 'position';
    const target = add('side', side.x, side.y, position ? OBJECTIVE_UI.positionHeight : OBJECTIVE_UI.sideHeight);
    if (position) {
      target.of = side;
      target.marker = !side.holding; // keep the map circle, leave the crosshair to the hold gauge
    }
    target.r = side.r || 0;
    target.name = side.name || T.hud.marks.side;
    if (side.holding) continue; // the gauge over the crosshair says it (hold.ts)
    target.label = side.progress > 0 ? `${target.name} ${percentLeft(side.progress)}%` : target.name;
    if (side.t > 0) target.label += ` · ${clock(Math.ceil(side.t))}`;
  }
}

/** The evacuation trains at their platforms, with what is left of their hull. */
export function trains(world: World, add: AddTarget) {
  const player = world.player;
  for (const train of world.trains) {
    if (train.hp <= 0 || train.state === 'away') continue;
    const at = clamp(player.y, train.y - train.half * 0.7, train.y + train.half * 0.7), mark = add('train', train.x, at, TRAIN_UI.height), trouble = stageOf(train, TRAIN.warnAt);
    mark.marker = true;
    mark.label = T.hud.marks.train(healthLeft(train));
    mark.bar = train.hp / train.maxHp;
    mark.edge = trouble > 0 && train.calm < TRAIN_UI.calm;
    if (trouble) mark.color = HUD_COLORS[trouble > 1 ? 'danger' : 'low'];
  }
}

/** The gates of the line that is held: bars on radar and map; an arrow leads only to one that needs help. */
export function gates(world: World, add: AddTarget) {
  for (const site of world.structures) {
    if (!site.half || site.hp <= 0 || site.sealed) continue;
    const target = add('site', site.x, site.y, WORLD_HUD.gate.h), trouble = troubleOf(site);
    target.half = site.half;
    target.rot = site.rot;
    target.name = site.name;
    target.label = `${site.name} ${healthLeft(site)}%`;
    target.edge = trouble > 0 || underAttack(site);
    if (trouble) target.color = HUD_COLORS[trouble > 1 ? 'danger' : 'low'];
  }
}

/** Where everybody falls back to or gathers; behind a wall that was broken through it stays as the place reinforcements drop. */
export function rally(world: World, add: AddTarget) {
  if (world.defence && world.rally && retreating(world)) {
    const { name } = standOf(world), target = add('rally', ...world.rally, WORLD_HUD.rally.h);
    target.name = name;
    target.label = world.defence.waits ? T.hud.marks.doorWaits : `${T.hud.marks.fallBack(name)} · ${seconds(runLeft(world))}`;
  } else if (world.breach && world.rally) {
    const lull = gathering(world), target = add(lull ? 'rally' : 'camp', ...world.rally, WORLD_HUD.rally.h);
    target.name = T.hud.marks.rally;
    if (lull) target.label = `${target.name} · ${seconds(world.breach.lull)}`;
  } else if (world.rampart && !world.dawn && world.rally) {
    const target = add(isFarFromRally(world) ? 'rally' : 'camp', ...world.rally, WORLD_HUD.rally.h);
    target.name = target.label = world.prelude?.stage === 'way' ? T.hud.marks.wall : T.hud.marks.rally;
  }
}

export function objectives(world: World, add: AddTarget) {
  for (const site of world.structures) {
    if (site.hp <= 0 || site.sealed || site.half) continue;
    add('site', site.x, site.y, site.radius * HUD.marker.headroom).label = `${site.name} ${healthLeft(site)}%`;
  }
  convoyLeft(world).forEach((truck, index) => { // the first one stands for all of them; another gets a label once it is in trouble
    if (truck.s < 0 && index) return;
    const target = add('truck', truck.x, truck.y, truck.radius * 2), trouble = stageOf(truck, CONVOY.care.warnAt) > 0;
    target.name = truck.name;
    if (trouble) target.label = `${truck.name} ${healthLeft(truck)}%`;
    else if (!index) target.label = T.hud.marks.trucks;
    target.edge = target.far = !index || trouble;
    target.marker = !index || trouble;
  });
  for (const enemy of world.enemies) if (enemy.objective && !enemy.dead) add('prey', enemy.x, enemy.y, enemyTop(enemy)).label = nestLabel(world, enemy);
}

/** The house that the distress signal comes from, once it can be found. */
export function signal({ signal }: World, add: AddTarget) {
  if (signal?.state !== 'open') return;
  const target = add('signal', signal.x, signal.y, OBJECTIVE_UI.sideHeight);
  target.r = signal.r;
  target.name = T.hud.marks.signal;
  if (!signal.holding) target.label = target.name; // else the gauge over the crosshair says it (hold.ts)
}

/** What still lies over the convoy's road: every heap on radar and map; the first of the next block has its name, what is left of it and the arrow. */
export function blocks(world: World, add: AddTarget) {
  const { convoy } = world;
  if (!convoy) return;
  for (const { name, index, heaps } of convoy.blocks) {
    let first = index === convoy.index;
    for (const enemy of heaps) {
      if (enemy.dead) continue;
      const target = add('block', enemy.x, enemy.y, enemyTop(enemy));
      target.half = ENEMIES.heap.radius;
      target.rot = enemy.facing + Math.PI / 2;
      target.name = name;
      target.marker = target.edge = first;
      target.label = `${name} ${healthLeft(enemy)}%`;
      first = false;
    }
  }
}

export function extraction(world: World, add: AddTarget) {
  const extraction = activeExtract(world);
  if (!extraction) return;
  const target = add('extract', extraction.x, extraction.y, OBJECTIVE_UI.lzHeight);
  target.r = extraction.r || OBJECTIVE_UI.extractRadius;
  target.name = T.hud.marks.landing;
  if (!extraction.holding) target.label = extraction.state === 'inbound' ? `${target.name} · ${seconds(extraction.t)}` : T.hud.marks.boarding(percentLeft(extraction.board));
}

/** The carrier that waits to take the player home; how near it is to taking hold is on the gauge (hold.ts). */
export function lift(world: World, add: AddTarget) {
  if (!world.lift || world.lift.from) return;
  const { x: pointX, y: pointY, r: radius, state, waits, holding, carrier } = world.lift, mark = add('lift', pointX, pointY, OBJECTIVE_UI.liftHeight);
  mark.r = radius;
  mark.name = T.hud.marks.lift;
  if (!holding) mark.label = state === 'coming' && !waits ? `${mark.name} · ${seconds(CARRIER.arrive - carrier.t)}` : mark.name;
}

/** The way out from under a roof that is coming down on the player. */
export function escape(world: World, add: AddTarget) {
  const { x: pointX, y: pointY } = world.player, over = fallOver(world, pointX, pointY);
  if (!over?.fall) return;
  const { dx, dy, left } = wayOut(over.fall.panel, pointX, pointY), target = add(
    'escape', pointX + dx * (left + OBJECTIVE_UI.outside), pointY + dy * (left + OBJECTIVE_UI.outside),
    OBJECTIVE_UI.sideHeight
  );
  target.label = T.hud.marks.escape;
}
