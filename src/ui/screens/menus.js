// Menus that only ask for a pick: title, difficulty, controls, pause, a lost night, the ending.
import { CONTROLS, GAME, MISSIONS } from '../../config/index.js';
import { MODE_LINES } from '../../config/ui.js';
import { esc, h, keyLabel } from '../dom.js';
import { lockIcon } from '../icons.js';
import { panel } from './kit.js';

const kbds = (codes) => codes.map((c) => `<kbd>${keyLabel(c)}</kbd>`).join('');

/** [action, markup of its keys] */
const CONTROL_ROWS = [
  ['시야 · 조준', '<b>마우스</b>'],
  ['이동', '<kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd>'],
  ['주무기', '<b>왼쪽 클릭</b> 누르고 있기'],
  ['로켓', '<b>오른쪽 클릭</b>'],
  ['돌진', '<kbd>Shift</kbd>'],
  ['점프', kbds(CONTROLS.jump)],
  ['폭격 코드', '<kbd>↑</kbd><kbd>↓</kbd><kbd>←</kbd><kbd>→</kbd>'],
  ['신호기 던지기', '코드를 누른 뒤 <b>왼쪽 클릭</b>'],
  ['폭격 취소', kbds(CONTROLS.cancel)],
  ['전체 지도', `${kbds(CONTROLS.map)} 누르고 있기`],
  ['일시 정지', kbds(CONTROLS.pause)],
  ['이야기 넘기기', '<b>클릭</b> <kbd>Space</kbd>'],
  ['이야기 건너뛰기', kbds(CONTROLS.skipStory)],
  ['강화 고르기 (자유 전투)', kbds(CONTROLS.pick.map((k) => k[0]))],
  ['철수 요청 (자유 전투)', kbds(CONTROLS.extract)],
];

/** The ways to play beside the story, in the order of the title screen: [mission id, name]. */
const FREE_NAMES = [['defence', MISSIONS.defence.title], ['breach', MISSIONS.breach.title], ['skirmish', '자유 전투']];

/** '셋째 밤', as the title of that night has it; nothing for a number past the last. */
const nightName = (night) => MISSIONS[night]?.title.split(' · ')[0];

const ENDINGS = { purge: '정화', lullaby: '자장가', refuse: '떠나는 길' };

/** perfCopy() -> node with the button that copies the performance record, or null. */
export function createMenus({ show, menu, button }, perfCopy) {
  return {
    /** The story in the middle, the other modes under it. night: the one a save goes on with, null without a save; modesOpen: may the others be played. */
    title: ({ night, modesOpen }) => menu((done) => h('div', { class: 'overlay light' },
      h('div', { class: 'title-wrap main' },
        h('h1', { class: 'title' }, GAME.title),
        h('div', { class: 'subtitle' }, GAME.subtitle),
        h('div', { class: 'story-start' }, night === null
          ? button('이야기 시작', () => done('new'), { primary: true })
          : [button(['이어하기', nightName(night) && h('small', {}, nightName(night))], () => done('continue'), { primary: true }),
            button('새로 시작', () => done('new'), { quiet: true })]),
        h('div', { class: `modes ${modesOpen ? '' : 'locked'}` }, FREE_NAMES.map(([id, name]) => button(
          modesOpen ? [h('b', {}, name), h('small', {}, MODE_LINES[id])] : [h('span', { class: 'lock', html: lockIcon }), name],
          () => done(id), { disabled: !modesOpen }))),
        modesOpen ? null : h('div', { class: 'modes-note' }, '이야기를 끝내면 열려요'),
        h('div', { class: 'row links' }, button('조작법', () => done('controls'), { quiet: true }), button('설정', () => done('settings'), { quiet: true })),
        h('div', { class: 'foot' }, `헤드폰 권장 · v${GAME.version}`)))),

    difficulty: () => menu((done) => panel({ width: 520 },
      h('h2', {}, '난이도'),
      button(['이야기', h('small', {}, '적이 적고 약해요')], () => done('story')),
      button(['보통', h('small', {}, '처음 하는 분께 권해요')], () => done('normal'), { primary: true }),
      button(['고난', h('small', {}, '적이 많고 아프게 때려요')], () => done('hard')),
      button('뒤로', () => done(null)))),

    controls: () => menu((done) => panel({ width: 480 },
      h('h2', {}, '조작법'),
      h('table', { class: 'controls' }, CONTROL_ROWS.map(([a, b]) => h('tr', {}, h('td', { class: 'muted' }, a), h('td', { html: b })))),
      button('닫기', () => done(), { primary: true }))),

    pause: () => menu((done) => panel({ width: 420 },
      h('h2', {}, '일시 정지'),
      button('계속하기', () => done('resume'), { primary: true }),
      button('조작법', () => done('controls')),
      button('설정', () => done('settings')),
      button('이 밤 다시 시작', () => done('restart')),
      button('처음 화면으로', () => done('title')),
      perfCopy())),

    fail: (canEase) => menu((done) => panel({ width: 480 },
      h('h2', {}, '조종사가 쓰러졌다'),
      button('다시 시도', () => done('retry'), { primary: true }),
      canEase ? button('한 단계 쉽게 다시 시도', () => done('ease')) : null,
      button('처음 화면으로', () => done('title')))),

    /** opened: the other modes have just become playable. */
    ending: (kind, opened) => menu((done) => h('div', { class: 'overlay' }, h('div', { class: 'title-wrap' },
      h('div', { class: 'subtitle' }, '끝'),
      h('h1', { class: 'title', style: 'font-size:clamp(36px,6vw,64px)' }, ENDINGS[kind] || '끝'),
      h('p', { class: 'muted' }, '세 결말 중 하나예요'),
      opened ? h('p', { class: 'opened' }, '다른 모드가 열렸어요') : null,
      button('처음 화면으로', () => done('title'), { primary: true })))),

    error: (text) => show(h('div', { id: 'boot-err' }, h('div', { class: 'panel', html: esc(text) }))),
  };
}
