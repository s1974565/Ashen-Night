// Each team places two troopers at the nose of its carrier and a walker and launcher at the rear.
import { ALLY_AI, CONVOY, ESCORT_FORCE } from '../../config/index.ts';
import { clamp } from '../../core/math.ts';
import { fitPost } from './ranks.ts';
import { addGroup, isCalm, squadState } from './state.ts';
import type { Convoy, Truck } from '../director/types.ts';
import type { Ally, Squad, World } from '../types.ts';

/** The group they all belong to; returns its id. */
export function escortGroup(world: World) {
  const squad = squadState(world), { mid } = world.convoy!;
  return (squad.escort ??= addGroup(world, mid!.x, mid!.y));
}

const { flank, ahead, gap } = ALLY_AI.ranks.escort, { edge } = ALLY_AI.steer;
const waitingRows = Math.max(1, Math.floor(2 * CONVOY.entry.escort / CONVOY.drive.gap));

/** The crew can wait for a lull only while the tail is still near the post. */
function joinColumn(world: World, squad: Squad, crew: Ally[], formation: ReturnType<typeof teamFiles>) {
  const convoy = world.convoy!;
  const tail = formation.driving.reduce((last, truck) => Math.min(last, truck.s), Infinity);
  for (const post of world.positions ?? []) {
    if (post.joinAt === undefined || post.group === undefined) continue;
    const group = squad.groups.get(post.group)!;
    if (post.members.some(({ t }) => 'ai' in t && !t.dead && t.flash > 0)) group.calmT = 0;
    if (post.state !== 'awake' || tail < post.joinAt) continue;
    if (tail < post.joinAt + CONVOY.join.forceAfter && (group.engaged || group.calmT < CONVOY.join.quiet)) continue;
    const joining: Ally[] = [];
    for (const { t } of post.members) if ('ai' in t && !t.dead && t.hp > 0) joining.push(t);
    if (joining.length) {
      for (const truck of formation.driving) if (!convoy.escorted.includes(truck)) convoy.escorted.push(truck);
      reinforce(crew, joining, squad.escort!, formation);
      world.events.emit('postJoined', { name: post.name });
    }
    post.members = post.members.filter(member => member.kind === 'sentry');
    squad.groups.delete(post.group);
    post.group = undefined;
    post.joinAt = undefined;
  }
}

function anchorFor(truck: Truck, index: number, file: number, convoy: Convoy) {
  if (truck.s < 0) return {
    truck, x: (index % waitingRows + 0.5) * CONVOY.drive.gap, y: convoy.road.pts[0][1],
    hx: 1, hy: 0, file: 1 + Math.floor(index / waitingRows),
  };
  return { truck, x: truck.x, y: truck.y, hx: Math.cos(truck.heading), hy: Math.sin(truck.heading), file };
}

/** Keep team numbers stable. Displaced and extra teams fan out from the rear. */
function teamFiles(convoy: Convoy, driving: Truck[]) {
  const files: ReturnType<typeof anchorFor>[] = [];
  let spare = 0;
  function fileFor({ ai }: Ally, slot = ai.slot) {
    const index = ai.role === 'line' ? Math.floor(slot / ESCORT_FORCE.trooper) : slot;
    while (files.length <= index) {
      const truck = convoy.escorted[files.length];
      if (truck?.state === 'driving') files.push(anchorFor(truck, files.length, 0, convoy));
      else {
        const rear = driving[driving.length - 1 - spare % driving.length];
        files.push(anchorFor(rear, files.length, 1 + Math.floor(spare / driving.length), convoy));
        spare++;
      }
    }
    return files[index];
  }
  return { driving, fileFor };
}

/** Fill the least guarded carriers first, counting survivors reassigned from lost carriers too. */
function reinforce(crew: Ally[], joining: Ally[], group: number, { driving, fileFor }: ReturnType<typeof teamFiles>) {
  const guards = new Map(driving.map(truck => [truck, 0]));
  const slots = new Map<string, Set<number>>();
  function occupy(ally: Ally) {
    const { truck } = fileFor(ally), { role, slot } = ally.ai;
    guards.set(truck, guards.get(truck)! + 1);
    if (!slots.has(role)) slots.set(role, new Set());
    slots.get(role)!.add(slot);
  }
  for (const ally of crew) occupy(ally);
  for (const ally of joining) {
    const { ai } = ally, taken = slots.get(ai.role), fewest = Math.min(...guards.values());
    let slot = 0;
    while (taken?.has(slot) || guards.get(fileFor(ally, slot).truck) !== fewest) slot++;
    ally.crew = false;
    ally.mode = 'escort';
    ai.slot = slot;
    ai.group = group;
    ai.think = 0;
    occupy(ally);
    crew.push(ally);
  }
}

/** One step of all of them; list: the living allies. */
export function updateEscort(world: World, squad: Squad, list: Ally[], dt: number) {
  const { convoy } = world;
  if (!convoy || squad.escort === undefined || convoy.over) return;
  const driving = world.trucks.filter(truck => truck.state === 'driving');
  if (!driving.length) return;
  const { mid } = convoy, group = squad.groups.get(squad.escort)!;
  const crew = list.filter(ally => ally.mode === 'escort');
  const formation = teamFiles(convoy, driving);
  joinColumn(world, squad, crew, formation);
  if (!crew.length) return;
  group.cx = mid!.x;
  group.cy = mid!.y;
  const width = flank * (isCalm(group) ? ALLY_AI.ranks.calm : 1);
  for (const ally of crew) {
    const { ai } = ally, front = ai.role === 'line';
    const anchor = formation.fileFor(ally);
    const walkerRight = ai.slot % 2 === 0;
    const right = front ? ai.slot % 2 === 1 : ai.role === 'heavy' ? walkerRight : !walkerRight;
    const lateral = (right ? 1 : -1) * (width + anchor.file * gap) + ai.offLat;
    fitPost(world, ally, anchor, (front ? ahead : -ahead) + ai.offDep, lateral, dt, anchor.truck.hull.wide + ally.radius);
    ai.postX = clamp(ai.postX, edge, world.arena.w - edge);
    ai.postY = clamp(ai.postY, edge, world.arena.h - edge);
  }
}
