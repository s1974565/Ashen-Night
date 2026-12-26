// What a won night or an endless run came to.
import { BREACH, DEFENCE, DIFFICULTY, MISSIONS, WEAPONS } from '../../config/index.js';
import { clock, minutes } from '../../core/text.js';
import { h } from '../dom.js';
import { optionLabel, recordEndless } from '../skirmish.js';
import { walledBattle } from '../walled.js';
import { panel, stats } from './kit.js';

/** The run to compare with: the best so far, or the one that was just beaten; nothing after the first. */
function bestLine({ isNew, previous, best }) {
  const other = isNew ? previous : best;
  return other && h('div', { class: 'note small' }, `${isNew ? '이전 기록' : '최고 기록'} ${other.score.toLocaleString()}점 · ${clock(other.time)}`);
}

/** Figures of what fought beside the player; results from before the machines have none. */
function supportLines({ killsBy = {}, allyLosses }) {
  const kills = [['포탑 처치', killsBy.sentry], ['기계 아군 처치', killsBy.ally], ['폭격 처치', killsBy.strike]].filter(([, n]) => n);
  return allyLosses === undefined ? kills : [...kills, ['잃은 아군', allyLosses ? `${allyLosses}대` : '없음']];
}

/** What became of the base behind the walls of a breakthrough. */
const baseLine = ({ baseDown }) => (baseDown === undefined ? [] : [['대규모 기지', baseDown ? '파괴' : '남음']]);

/** Where the night's parts came from, under their total; a result without the list shows the total alone. */
function ledger({ salvage, parts = [] }) {
  const line = (label, amount, cls = '') => h('div', { class: `ln ${cls}` }, h('span', {}, label), h('span', { class: 'n' }, amount));
  return h('div', { class: 'ledger' }, line('얻은 부품', salvage, 'head'), parts.filter((p) => p.amount).map((p) => line(p.label, `+${p.amount}`)));
}

/** The small line over the heading: the mode, and what it was played with. */
const eyebrow = (...parts) => h('div', { class: 'eyebrow' }, parts.filter(Boolean).join(' · '));

const scoreStats = (score, { isNew }, lines) => stats(
  [['점수', isNew ? h('span', { class: 'new' }, '새 기록') : null], score.toLocaleString()], lines, isNew ? 'best' : ''
);

export function createResults({ menu, button, copy }) {
  /** Again as before, with another setup, or back to the title. */
  const nextRow = (again, done) => h('div', { class: 'row actions' }, button(again, () => done('retry'), { primary: true }),
    button('설정 바꾸기', () => done('setup')), button('처음 화면으로', () => done('menu')));

  return {
    /** An endless run is over: its record is stored here. setup is what skirmish() resolved. Resolves 'retry' (same place) | 'setup' | 'menu'. */
    endlessResults(res, { biome, code, name, weapon }) {
      const score = res.score ?? 0;
      const record = recordEndless(biome, { score, time: res.time, kills: res.kills, code, name, at: Date.now() });
      const lines = [['처치', res.kills], ['도달한 물결', res.wave ?? 0], ['부순 건물', res.wrecked ?? 0], ['찾은 보급품', res.caches ?? 0],
        ['부른 폭격', res.strikes ?? 0], ['사출', `${res.ejects || 0}번`], ...supportLines(res)];
      return menu((done) => panel({ width: 600, cls: 'endless' },
        eyebrow('자유 전투', optionLabel('biome', biome), WEAPONS[weapon]?.name),
        h('h2', {}, name || '끝없는 밤'),
        h('div', { class: 'survived' }, h('div', { class: 'k' }, '버틴 시간'), h('div', { class: 'v' }, clock(res.time))),
        scoreStats(score, record, lines),
        bestLine(record),
        h('div', { class: 'seed-share' }, h('span', { class: 'muted' }, '시드 코드'), h('b', {}, code),
          button('복사', () => copy(code, '시드 코드를 복사했어요'))),
        nextRow('같은 곳에서 다시', done)));
    },

    /** A walled battle (id 'defence' or 'breach') is over: its record is stored here. setup is what its setup screen resolved. Resolves like endlessResults. */
    walledResults(id, res, { difficulty, weapon }) {
      const { title, results: words, wallsText, record: recordRun } = walledBattle(id), record = recordRun(res, difficulty);
      const lines = [
        [words.time, clock(res.time)], ...baseLine(res), ['처치', res.kills], ['부른 폭격', res.strikes ?? 0], ['사출', `${res.ejects || 0}번`],
        ...supportLines(res),
      ];
      return menu((done) => panel({ width: 760, cls: 'endless' },
        eyebrow(title, DIFFICULTY[difficulty].label, WEAPONS[weapon]?.name),
        h('h2', {}, res.won ? words.won : words.lost),
        h('div', { class: 'survived' }, h('div', { class: 'k' }, words.count), h('div', { class: 'v' }, wallsText(res))),
        scoreStats(res.score, record, lines),
        bestLine(record),
        nextRow('다시 도전하기', done)));
    },

    results(res, missionId) {
      const { title, objective } = MISSIONS[missionId];
      const lines = [['걸린 시간', minutes(res.time)], ['부른 폭격', res.strikes]];
      if (objective === 'defend') lines.push(['지킨 건물', res.structureAlive ? `무사 (${Math.round(res.structureHp * 100)}%)` : '무너짐']);
      if (objective === 'lines') lines.push(['지킨 방어선', `${res.linesHeld} / ${DEFENCE.lines.length}`]);
      if (objective === 'breach') lines.push(['뚫은 방어벽', `${res.linesBroken} / ${BREACH.lines.length}`], ...baseLine(res));
      if (objective === 'convoy') lines.push(['건넌 차량', `${res.trucksSaved} / ${res.trucksTotal}`]);
      if (res.ejects) lines.push(['사출', res.ejects + '번']);
      lines.push(...supportLines(res));
      return menu((done) => panel({ width: 860 },
        h('div', { class: 'eyebrow' }, '작전 결과'),
        h('h2', {}, '동이 텄다'),
        h('p', { class: 'muted', style: 'margin:0' }, title),
        h('div', { class: 'night' }, stats(['처치', res.kills], lines), ledger(res)),
        h('div', { class: 'row actions' }, button('계속', () => done(), { primary: true }))));
    },
  };
}
