// The breakthrough (config/breach.js): the swarm holds three walls, the player breaks through one after another to the large base behind them.
// Over a gate of theirs (world.barriers) and its furnaces stands a shield (sim/shields.js) that keeps out the player's side and all its fire until it is shot down; it alone, the other gates
// have their own. Then the way in is free as far as the next wall (world.frontier, sim/sites.js), and with its last furnace that gate opens. The first of a wall to open breaks the line; the others
// hold until their own furnaces are out. A roof that strikes burst on (world.roof, sim/roof.js) begins well before
// the first wall, over the shields of its gates, and some way behind each of the others; with each gate a panel of it falls, soon after.
// Every gate that opens becomes a camp of the player's: guns, a crew, supplies and a tank or two by carrier. Two more come down beside the player at the start and go with them.
// The field before each wall has bases of its own, and what comes grows with every wall (the mission's `stages`); squads for the
// player's side drop at the camps of the foremost line that is held (camps.js), more of them at once with the gates (BREACH.squads), and push on toward world.breach.aims by themselves (sim/squad/push.js).
// world.breach: {lines [{name, y, gates, bases}], index (the line that stands; past the last: the base lies open), lull (s without anything
// new after one fell, nothing wears the next shields yet; then they can be shot down and an assault answers), base (the large one, of world.bases),
// assaultT, bigT, dropT, tankT (s to the next assault and group of big machines, to the next of the first squads and until the carriers with the player's own tanks set out), tanks (how many of the night's have set out), spare (those in reserve, counted like the squads: relief.js), opening (how many of the first squads are still to come), due [{gate, first}] (open gates that have no camp yet), camps, lookT (s to the next look at them; camps.js), bigs (how many big groups came), colossusT (s to the next colossi; it stands still while a massif is about), colossi (how many turns of them were taken), ebbT (s for which a swarm that has spent itself still holds back, at most: press.js), fieldT (s of fighting before the same wall or base), doneT (s since the large base fell), aims (what the push goes for)}.
// Events: lineBreak {index, name, next, x, y, left (gates of it still shut), last}, gateOpen {name, x, y} (a further gate of a broken wall), allyDrop {x, y, n} (the first squads), allyTank {x, y}, campUp {ids (of its barricades)}, barrierTouch {x, y}, scream {x, y}, screamAnswer {x, y}, and those of furnaces and bases.
import { isSpent } from './horde.js';
import { BREACH, GIANT, RESERVES, campAt } from '../../config/index.js';
import { nextShare, scaled } from '../../core/heads.js';
import { quicken } from '../calls.js';
import { sendCarrier } from '../carriers.js';
import { callOff } from '../crowd.js';
import { onTheWay, squadNow, strengthOf } from '../squad/room.js';
import { gainReinforcement } from '../perks.js';
import { createRelief, sendSquad, updateRelief, refill } from './relief.js';
import { isClear, raiseRoof, underSky } from '../roof.js';
import { openRoof, updateRoof } from '../rooffall.js';
import { earn } from '../salvage.js';
import { dropShield, raiseShield } from '../shields.js';
import { hasWay } from '../sites.js';
import { giveStation } from '../supply.js';
import { raiseCamp, stowCamps } from '../terrain.js';
import { bringBosses } from './bosses.js';
import { addCamp, landingPlace, watchCamps } from './camps.js';
import { burning, furnacesOf, tendFurnaces } from './furnaces.js';
import { digIn, postGuards } from './garrison.js';
import { giantsAbout, rouseGiant } from './giant.js';
import { manPosts, mountGuns } from './posts.js';
import { press, sendColossi, surge } from './press.js';

const B = BREACH, SOUTH = Math.PI / 2;

/** The line that stands in the way, or undefined once all are broken. */
export const wallOf = (world) => world.breach.lines[world.breach.index];
/** Nothing new sets off right after a line has fallen. */
export const isRegrouping = (world) => world.breach?.lull > 0;
export const linesBroken = (world) => world.breach.index;
/** What comes while the wall that stands does: {rate, mix, size (the stream), assault, big, surge}. */
export const stageOf = (world) => world.mission.stages[world.breach.index];
/** The swarm has spent itself and draws breath (press.js): no stream either. */
export const isEbbing = (world) => world.breach?.ebbT > 0;
/** The bases of the field the fight is in: before the wall that stands, or the large one behind the last. */
export const fieldBases = (world) => wallOf(world)?.bases ?? [world.breach.base];
export const breachDone = (world) => world.breach.base.state === 'done';

/** Score for each line, for the base and how soon it fell, and for the dawn. */
export function breachBonus(world) {
  const { line, base, dawn, par, perSecond } = B.score;
  const swift = world.metAt === null ? 0 : Math.max(0, Math.round((par - world.metAt) * perSecond));
  return line * linesBroken(world) + (breachDone(world) ? base + swift : 0) + (world.dawn ? dawn : 0);
}

/** A gate of the swarm's: looks like a site (sim/sites.js) and is none, its hp are those of its furnaces; under a shield, as a base is. `dead` once it lies open. */
function raiseGate(world, { name, x, force }, { y, line, shield }) {
  const gate = {
    id: world.nextId++, state: 'active', size: 'gate', def: { shield: { ...B.shield, hp: shield } }, shield: null, kind: 'gate', hostile: true, name, x, y, half: B.gate.half, rot: 0, radius: B.gate.thick, line, dead: false, sealed: line > 0, flash: 0,
    furnaces: [], lit: 0, hp: 0, maxHp: 0,
  };
  gate.furnaces = furnacesOf(digIn(world, gate, force, { face: SOUTH }));
  for (const f of gate.furnaces) f.hp = f.maxHp = B.furnace * world.diff.enemyHp;
  gate.lit = gate.furnaces.length;
  gate.hp = gate.maxHp = gate.furnaces.reduce((sum, f) => sum + f.maxHp, 0);
  raiseShield(world, gate);
  gate.shield.locked = gate.sealed;
  world.barriers.push(gate);
  return gate;
}

/** After the bases (BREACH_RECIPE lists them in this order): the large one is what all of this is about. Each keeps its raids to itself until its field is reached. */
export function setupBreach(world) {
  const [base, ...outposts] = world.bases;
  const lines = B.lines.map(({ name, y, gates, shield, bases }, line) => ({
    name, y, gates: gates.map((g) => raiseGate(world, g, { y, line, shield })), bases: outposts.splice(0, bases.length),
  }));
  world.breach = { lines, index: 0, lull: 0, base, touchT: 0, assaultT: B.press[0], bigT: B.press[1], dropT: B.squads.first, opening: squadsAt(0), tankT: B.tankAtStart.after, tanks: 0, spare: createRelief(scaled(B.squads.tanks.charges, world.swarm), B.squads.tanks.refill), bigs: 0, due: [], camps: [], lookT: 0, colossusT: B.colossi.begin, colossi: 0, escorted: false, last: null, ebbT: 0, fieldT: 0, doneT: 0 };
  for (const b of world.bases) {
    b.raids = b.raidT = Infinity; // without end, once their field is reached
  }
  for (const f of base.furnaces) f.screened = true;
  if (base.shield) base.shield.locked = true;
  world.relief = createRelief(B.squads.charges[world.difficulty], B.squads.refill);
  world.breach.aims = aims(world);
  stowCamps(world.map);
  raiseRoof(world);
  faceWall(world);
  openField(world);
  unseal(world);
}

/** The player's side gets as far as the first wall whose gates are all under their shields. */
function setFrontier(world) {
  const wall = world.breach.lines.find((l) => !hasWay(l));
  world.frontier = wall ? wall.y + B.gate.thick : null;
}

/** Where the swarm comes from and how far the player's side can go, by the wall that stands. */
function faceWall(world) {
  const wall = wallOf(world);
  world.heads = wall ? wall.gates.map((g) => [g.x, wall.y - B.headStart]) : B.baseHeads;
  setFrontier(world);
}

/** The bases of this field put out their guards and send raids from now on. */
function openField(world) {
  for (const base of fieldBases(world)) {
    if (base.state === 'done') continue;
    postGuards(world, base);
    base.raidT = world.rng.range(...B.raidAfter);
  }
}

/** What comes next can be shot at: the shields of the wall that stands, or the base's furnaces once all are down. */
function unseal(world) {
  const wall = wallOf(world);
  for (const g of wall?.gates ?? []) {
    g.sealed = false;
    if (g.shield) g.shield.locked = false;
  }
  if (!wall) for (const f of world.breach.base.furnaces) f.screened = false;
}

/** Where machines come down at the camp around {x, y}: behind it, or as near as there is open sky. */
const rallyOf = (world, { x, y }) => underSky(world, x, y + B.rally);

/** Nothing more is brought up to these guns: from now on what they fire is gone. */
function countRounds(guns) {
  for (const s of guns) {
    s.def = { ...s.def, refills: true };
    s.ammo = s.maxAmmo = Math.round(s.def.rate * B.lastRounds);
  }
}

/** The place around {x, y} is the player's: barricades come up, guns and a crew hold it. kit: of BREACH.camps; veterans: who of the crews so far moves up to it. */
function pitchCamp(world, { x, y }, { turrets, crew }, veterans) {
  const up = raiseCamp(world.map, campAt(x, y));
  const guns = mountGuns(world, { x, y }, turrets, B.guns);
  if (breachDone(world)) countRounds(guns);
  manPosts(world, { sites: [{ x, y }], crew, rally: rallyOf(world, { x, y }), veterans });
  world.events.emit('campUp', { x, y, ids: up.map((o) => o.id) });
}

/** The camp the push sets out from, once the world has its allies. */
export function pitchFirstCamp(world) {
  pitchCamp(world, B.start, B.camps[0]);
  addCamp(world, B.start, -1, rallyOf(world, B.start));
}

/** What the machines on the push go for next: the bases of the field, then the gates of the wall, then the large base. */
function aims(world) {
  const near = fieldBases(world).filter((b) => b.state !== 'done');
  return near.length ? near : wallOf(world)?.gates ?? [];
}

/** `gate` lies open: what guarded it dies (garrison.js), and the player's side sets up a camp there as soon as nothing more comes down on it (settle). The first of the wall that stands breaks the line. */
function openGate(world, gate) {
  const first = gate.line === world.breach.index;
  Object.assign(gate, { dead: true, hp: 0 });
  if (gate.shield) dropShield(world, gate);
  openRoof(world, gate.line, world.breach.lines[gate.line].gates.indexOf(gate), gate.x);
  if (first) breakLine(world, gate);
  else world.events.emit('gateOpen', { name: gate.name, x: gate.x, y: gate.y });
  world.breach.due.push({ gate, first });
}

/** The camps of open gates whose sky is clear: each of its line, with supplies and a tank or two, which come down further back while the swarm fills it. The crews move up to the first gate of a wall; at a further one a crew of its own comes. */
function settle(world) {
  const b = world.breach;
  b.due = b.due.filter(({ gate, first }) => {
    if (!isClear(world, gate.x, gate.y)) return true;
    const rally = rallyOf(world, gate), kit = B.camps[gate.line + 1];
    pitchCamp(world, gate, kit, first ? undefined : []);
    giveStation(world, B.station, ...rally);
    const { lost } = addCamp(world, gate, gate.line, rally), place = lost ? landingPlace(world) : rally;
    if (Array.from({ length: kit.tanks ?? 1 }, () => sendTank(world, ...place, 'push')).some(Boolean)) world.events.emit('allyTank', { x: place[0], y: place[1] });
    return false;
  });
}

/** The way through the wall is free at `gate`: the fight moves on, and whatever was on its way is thrown into confusion. */
function breakLine(world, gate) {
  const b = world.breach, wall = wallOf(world), R = B.reward;
  for (const base of wall.bases) base.raidT = Infinity; // the fight has moved on
  b.index++;
  b.lull = B.lull;
  b.fieldT = 0;
  if (!world.horde) { // the last wave before dawn comes, whatever falls
    world.assault = null;
    callOff(world);
  }
  faceWall(world);
  openField(world);
  rouseGiant(world, b.index);
  if (!wallOf(world) && b.base.shield) b.base.shield.locked = false;
  gainReinforcement(world, R.reinforce);
  quicken(world, R.cooldownCut);
  earn(world, 'bases', R.salvage);
  b.assaultT = b.bigT = 0; // what answers it, as soon as the lull is over
  world.events.emit('lineBreak', { index: b.index, name: wall.name, next: wallOf(world)?.name ?? b.base.name, x: gate.x, y: gate.y,
    left: wall.gates.filter((g) => !g.dead).length, last: !wallOf(world) });
}

function tendGate(world, gate) {
  const hp = gate.furnaces.reduce((sum, f) => sum + (f.dead ? 0 : f.hp), 0);
  if (hp < gate.hp) gate.flash = 0.12;
  gate.hp = hp;
  tendFurnaces(world, gate);
}

/** Sparks where the player leans on a wall that lets nobody over it. */
function feelScreen(world, dt) {
  const b = world.breach, p = world.player;
  b.touchT = Math.max(0, b.touchT - dt);
  if (b.touchT) return;
  if (world.frontier === null || p.y > world.frontier + p.radius + 1) return;
  b.touchT = B.touch;
  world.events.emit('barrierTouch', { x: p.x, y: world.frontier });
}

/** How many tanks of the player's side stand or are on their way. */
const tanks = ({ allies, toBring, carriers }) => [...allies.filter((a) => !a.dead), ...toBring.list, ...carriers.filter((c) => c.job === 'bring' && !c.down)].filter(({ type }) => type === B.tank).length;

/** The tanks that come along with a squad from the reserve while too few stand. */
function sendSpare(world, [x, y]) {
  const { breach: { spare, index }, swarm } = world, { keep, atOnce } = B.squads.tanks, wanted = scaled(keep.findLast(([walls]) => index >= walls)[1], swarm);
  const n = Math.min(wanted - tanks(world), atOnce, spare.charges);
  if (n <= 0) return;
  spare.charges -= n;
  for (let i = 0; i < n; i++) sendCarrier(world, B.tank, x, y, -SOUTH, 'push');
  world.events.emit('allyTank', { x, y });
}

/** The next tank of the night sets out, or as many as the player's setting makes of it by now: it may be none, or two. True if any does. */
function sendTank(world, x, y, mode) {
  const b = world.breach, n = nextShare(b.tanks++, 1, world.swarm);
  for (let i = 0; i < n; i++) sendCarrier(world, B.tank, x, y, -SOUTH, mode);
  return n > 0;
}

/** The squads that the night begins with, one after the other; no reserve pays for them. */
function sendFirst(world) {
  const b = world.breach, n = b.opening * strengthOf(squadNow(world, B.squads.squad).force), [x, y] = sendSquad(world, B.squads.squad);
  if (b.opening === squadsAt(0)) world.events.emit('allyDrop', { x, y, n });
  b.dropT = --b.opening ? RESERVES.gap : 0;
}

/** How many squads are on the push at most while so many gates are open. */
const squadsAt = (open) => B.squads.atOnce.findLast(([gates]) => open >= gates)[1];

/** Machines that the squads on the push are short of, not counting those that are on their way. */
function missing(world) {
  const open = world.breach.lines.reduce((n, l) => n + l.gates.filter((g) => g.dead).length, 0), there = world.allies.filter((a) => !a.dead && a.mode === 'push' && a.type !== B.tank).length;
  return squadsAt(open) * strengthOf(squadNow(world, B.squads.squad).force) - there - onTheWay(world, (b) => b.brings?.mode === 'push');
}

/** The player's own tanks and the first squads set out soon after the player lands; from then on the reserve makes up for who falls. */
function reinforce(world, dt) {
  const { breach: b, player: p } = world;
  if (b.tankT > 0 && (b.tankT -= dt) <= 0) for (const beside of B.tankAtStart.beside) sendTank(world, p.x + beside, p.y, 'follow'); // no `allyTank`: that one tells of a further tank
  if (b.dropT > 0 && (b.dropT -= dt) <= 0) sendFirst(world);
  refill(b.spare, dt);
  const place = b.opening ? null : updateRelief(world, dt, B.squads.squad, missing(world), landingPlace);
  if (place) sendSpare(world, place);
}

/** The large base has fallen: what lay under it cries out, and from beyond the horizon others answer. */
function outcry(world, dt) {
  const b = world.breach, { after, answer, hold } = B.scream, before = b.doneT;
  if (!breachDone(world)) return;
  if (!before) {
    world.held += hold;
    countRounds(world.sentries.filter((s) => Object.values(B.guns).includes(s.def)));
  }
  b.doneT += dt;
  const { x, y } = b.base, passed = (t) => before < t && b.doneT >= t;
  if (passed(after)) world.events.emit('scream', { x, y: y - b.base.r });
  if (passed(answer)) world.events.emit('screamAnswer', { x, y });
}

/** What the swarm has left of its strength after t s before the same wall or base (BREACH.wane). */
function strengthLeft(t) {
  const { after, every, step, most } = B.wane;
  return t < after ? 1 : 1 - Math.min(most, step * (1 + Math.floor((t - after) / every)));
}

/** As the massifs come so do so many colossi beside them, once, unless one still walks. */
function escort(world, b) {
  if (b.escorted || !world.bigEnemies.some((e) => e.type === GIANT.enemy && !e.dead)) return;
  b.escorted = true;
  if (!world.bigEnemies.some((e) => e.type === 'colossus' && !e.dead)) bringBosses(world, 'colossus', B.colossi.escort);
}

/** The last assault brings colossi of its own, until all of it is out. */
function withHorde(world, b, dt) {
  if (!b.last) b.last = { colossusT: B.colossi.last.begin, colossi: 0 };
  if (!isSpent(world)) sendColossi(world, b.last, B.colossi.last, dt);
}

export function updateBreach(world, dt) {
  updateRoof(world, dt);
  const b = world.breach;
  for (const g of world.barriers) g.flash = Math.max(0, g.flash - dt);
  setFrontier(world);
  outcry(world, dt);
  b.aims = aims(world);
  feelScreen(world, dt);
  watchCamps(world, dt);
  reinforce(world, dt);
  if (b.lull > 0) {
    b.lull = Math.max(0, b.lull - dt);
    if (!b.lull) unseal(world);
  } else if (!world.horde) {
    const left = strengthLeft(b.fieldT += dt);
    if (surge(world, b, stageOf(world), dt, left) && !breachDone(world)) press(world, b, stageOf(world), dt, left);
  }
  if (giantsAbout(world)) {
    Object.assign(b, { colossusT: B.colossi.late.begin, colossi: 0 }); // none while a massif is about, and then the clock starts anew
    escort(world, b);
  } else if (world.horde) withHorde(world, b, dt);
  else if (!breachDone(world)) sendColossi(world, b, b.escorted ? B.colossi.late : B.colossi, dt);
  for (const g of world.barriers) {
    if (g.dead || g.sealed) continue;
    tendGate(world, g);
    if (!burning(g)) openGate(world, g);
  }
  settle(world);
}
