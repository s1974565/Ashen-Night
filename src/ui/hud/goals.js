// What the player is after, as data: the main goal of this moment and the side goals beside it. All their words are here, by mission.objective.
// A goal is {text, n, of (n of so many), share (0..1), clock (s left for it), look ('alarm' | 'dawn')}; whatever does not apply is left out.
import { DEFENCE } from '../../config/index.js';
import { dist } from '../../core/math.js';
import { withObject } from '../../core/text.js';
import { burning, dawnAt, isLull, nestsLeft, standOf, wallOf } from '../../sim/director.js';
import { gathering } from './gates.js';
import { activeExtract } from './extraction.js';

/** Seconds until dawn, once it has a time. */
function untilDawn(w) {
  const left = dawnAt(w) - w.time;
  return Number.isFinite(left) ? Math.max(0, left) : undefined;
}

const holdOut = (w) => ({ text: '동이 틀 때까지 버티세요', clock: untilDawn(w) });

/** The horde: get ready while its first wave is on the way, then stand it. */
function lastStand(w) {
  const { horde, assault } = w, name = w.endless ? '대공세' : '마지막 공세';
  if (!horde) return null;
  if (assault?.phase === 'warn' && !(horde.wave > 1)) return { text: `${name}에 대비하세요`, clock: assault.t, look: 'alarm' };
  return { text: `${name}를 버티세요`, n: horde.wave, of: horde.of, clock: untilDawn(w), look: 'alarm' };
}

/** goal(world): what the night asks for (none: to hold out until dawn), until it is done. now(world): what goes before everything else, or null. */
const GOALS = {
  survive: {},
  defend: { goal({ structures: [site] }, night) { return site.hp > 0 && { ...night, text: `${withObject(site.name)} 지키세요` }; } },
  nests: { goal: (w) => ({ text: '둥지를 부수세요', n: w.mission.nests - nestsLeft(w), of: w.mission.nests }) },
  lines: { // the names of all stands end in a consonant, which 으로 relies on
    now(w) {
      if (!isLull(w)) return null;
      const { name } = standOf(w), { t, total } = w.defence, there = dist(w.player.x, w.player.y, ...w.rally) < DEFENCE.rallied;
      return { text: there ? `${name}에 자리 잡으세요` : `${name}으로 물러나세요`, clock: Math.max(0, total - t), look: 'alarm' };
    },
    goal: (w, night) => ({ ...night, text: `${withObject(standOf(w).name)} 지키세요` }),
  },
  breach: {
    now: (w) => (gathering(w) ? { text: '집결지로 모이세요', clock: w.breach.lull } : null),
    goal(w) {
      const { index, lines, base } = w.breach, { core, furnaces } = base, wall = wallOf(w);
      if (wall) return { text: `${withObject(wall.name)} 뚫으세요`, n: index, of: lines.length };
      if (core.screened) return { text: '기지의 화로를 끄세요', n: furnaces.length - burning(base), of: furnaces.length };
      return { text: '기지의 핵을 부수세요', share: core.hp / core.maxHp };
    },
  },
  convoy: { goal: (w) => ({ text: '피난 차량을 지키세요', n: w.trucks.filter((t) => t.state === 'arrived').length, of: w.convoy.total }) },
  boss: { goal: ({ boss }) => (boss ? { text: '거상을 쓰러뜨리세요', share: boss.hp / boss.maxHp } : { text: '거상에 대비하세요' }) },
  endless: {
    now(w) {
      const x = activeExtract(w);
      return x && { text: x.state === 'boarding' && x.holding ? '착륙 지점을 지키세요' : '착륙 지점으로 가세요' }; // its strip has the numbers
    },
    goal: ({ endless: { phase, wave, t } }) => ({ text: phase === 'push' ? `${wave}번째 물결을 버티세요` : `${wave + 1}번째 물결에 대비하세요`, clock: Math.max(0, t) }),
  },
};

/** What to do right now. */
export function mainGoal(w) {
  if (w.dawn) return { text: '남은 적을 정리하세요', n: w.dawn.left, look: 'dawn' };
  const { now, goal } = GOALS[w.mission.objective], night = holdOut(w);
  return now?.(w) || lastStand(w) || (w.metAt === null && goal?.(w, night)) || night;
}

const tally = (id, text, n, of) => ({ id, text, n, of, state: n < of ? 'active' : 'done' });

/**
 * What pays beside it: {id, state 'active' | 'done' | 'failed', contested?} besides a goal's own fields. The jobs of the night, the
 * swarm's bases, hidden supplies.
 */
export function sideGoals(w) {
  const jobs = w.sides.map(
    ({ id, name, state, progress, t, contested }) => ({ id, text: name, state, share: progress, clock: t > 0 ? t : undefined, contested })
  );
  if (w.dawn) return jobs;
  const bases = w.bases.filter((b) => b !== w.breach?.base), caches = w.map.caches ?? [];
  return [...jobs, tally('bases', '적 기지 부수기', bases.filter((b) => b.state === 'done').length, bases.length),
    tally('caches', '숨은 보급품 찾기', caches.filter((c) => c.taken).length, caches.length)];
}
