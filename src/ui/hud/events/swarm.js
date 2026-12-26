// The swarm: who comes and from where, its bosses and the giant, its bases and gates as they fall.
import { ENEMIES } from '../../../config/index.js';
import { BASE_GUIDE, WORLD_HUD } from '../../../config/ui.js';
import { RADIO_REACT } from '../../../story/radio.js';
import { wallOf } from '../gates.js';
import { bossName, compassWord, dirTo } from '../util.js';
import { baseReward } from './reward.js';

export function swarmEvents({ world, banner, notice, radio, title, titan, targets, approaches }) {
  const dir = (ev) => dirTo(world.player, ev.x, ev.y);

  /** Where a crowd comes from: the way to turn, or that it covers more than one. */
  function whence(ev) {
    if (!(world.heads?.length > 1)) return dir(ev);
    return world.defence || (world.breach && wallOf(world)) ? '모든 관문' : '여러 갈래';
  }

  /** Each wave of a horde is announced; the radio speaks of the first. */
  function horde(ev) {
    const { wave, of } = world.horde || {};
    banner(`${world.endless ? '대공세' : '마지막 공세'}${wave && of ? ` ${wave}/${of}` : ''} · ${whence(ev)}`, 'danger');
    if (wave > 1) return;
    radio.react('horde', ev, { vars: { side: compassWord(ev.a) }, lines: RADIO_REACT.horde[world.missionId] ?? RADIO_REACT.horde.default });
  }

  return {
    spawn: (ev) => radio.firstSeen(typeof ev.enemy === 'string' ? ev.enemy : ev.enemy?.type),
    pack: (ev) => approaches.pack(ev.a),
    raid: (ev) => {
      approaches.pack(ev.a);
      notice(`${ev.name}에서 무리 출발`, 'warn');
    },
    wave: (ev) => {
      const def = ENEMIES[ev.spawn];
      if (ev.n) banner(`${ev.n}번째 물결`, 'warn');
      else if (!def.boss) banner(`${def.name}${ev.count > 1 ? ` ${ev.count}기` : ''} 접근`, 'warn');
    },
    breather: (ev) => banner(`${ev.n}번째 물결 격퇴`, 'ally'),
    surge: () => notice('무리가 거세져요', 'warn'),
    assault: (ev) => {
      if (ev.phase !== 'warn') return;
      if (ev.horde) horde(ev);
      else banner(`큰 무리 접근 · ${whence(ev)}`, 'danger');
    },

    bossArrive: () => {
      banner(`${bossName(world)} 출현`, 'danger');
      targets.clearWarning('titan');
      radio.once(`${world.boss?.type}Arrive`);
    },
    titanWarn: (ev) => {
      const { name } = ENEMIES.massif;
      title.titan('초대형 개체', name, `${dir(ev)} · ${Math.ceil(ev.t)}초 뒤`, world.time);
      titan.warn(ev);
      targets.warn({ id: 'titan', kind: 'titan', x: ev.x, y: ev.y, t: ev.t, label: name, hgt: WORLD_HUD.danger.titanH });
    },
    titanLeave: () => banner('산괴가 물러가요', 'ally'),

    baseAlert: (ev) => notice(`${ev.name} · ${BASE_GUIDE[ev.size]}`, 'base'),
    baseDown: (ev) => {
      const reward = baseReward(ev, world);
      banner('적 기지 파괴', 'win');
      if (reward) notice(reward, 'side');
      radio.react('baseDown', ev);
    },
    furnaceDown: (ev) => {
      if (ev.left) notice(`화로 ${ev.left}개 남음`, 'base'); // after the last one lineBreak or coreBared speaks
    },
    lineBreak: (ev) => {
      banner(`${ev.name} 돌파`, 'win');
      radio.react('lineBreak', ev);
    },
    coreBared: (ev) => {
      banner('핵이 드러났어요', 'win');
      radio.react('coreBared', ev);
    },
  };
}
