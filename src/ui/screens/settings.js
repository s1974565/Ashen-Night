// Settings screen, and the button that copies the performance record.
import { DIFFICULTY, SETTINGS } from '../../config/index.js';
import { h } from '../dom.js';
import { panel } from './kit.js';

const percent = (v) => Math.round(v * 100) + '%';

/** Returns a maker of the copy button; where the page may not use the clipboard, the text shows in a box to select. */
export function createPerfCopy({ button, toast, copy }, perfText) {
  return () => {
    if (!perfText) return null;
    const box = h('textarea', { class: 'perf-text hidden', readonly: true, rows: 7, 'aria-label': '성능 기록' });
    const press = async () => {
      box.value = perfText();
      if (await copy(box.value, '성능 기록을 복사했어요')) return;
      box.classList.remove('hidden');
      box.focus();
      box.select();
      toast('글을 직접 복사해 주세요');
    };
    return h('div', {}, button('성능 기록 복사', press), box);
  };
}

/** settings(current) resolves with the edited copy (volumes, mouse, video, and the difficulty where it has one); volumes are heard at once. */
export function createSettings({ audio, menu, button, segmented }, perfCopy) {
  return (current) => menu((done) => {
    const s = { ...current };
    const row = (tag, label, control, value = h('span')) => h(tag, { class: 'set-row' }, h('span', { class: 'muted' }, label), control, value);
    const section = (text) => h('div', { class: 'sec' }, text);
    const range = (key, label, limits, text, live) => {
      const value = h('span', { class: 'v' }, text(s[key]));
      const slide = (e) => {
        s[key] = +e.target.value;
        value.textContent = text(s[key]);
        live?.(s[key]);
      };
      return row('label', label, h('input', { type: 'range', ...limits, value: s[key], oninput: slide }), value);
    };
    const volume = (key, label) => range(key, label, SETTINGS.volume, percent, (v) => audio.setVolume({ [key]: v }));
    const check = (key, label) => row('label', label, h('input', { type: 'checkbox', checked: s[key], onchange: (e) => { s[key] = e.target.checked; } }));
    const pick = (key, label, options) => row('div', label, segmented(Object.entries(options), s[key], (id) => { s[key] = id; }));

    return panel({ width: 560 },
      h('h2', {}, '설정'),
      section('조작'),
      range('sensitivity', '마우스 감도', SETTINGS.sensitivity, (v) => v.toFixed(2)),
      check('invertY', '상하 반전'),
      check('fullscreen', '출격 시 전체 화면'),
      section('화면'),
      range('fov', '시야각', SETTINGS.fov, (v) => v + '°'),
      pick('quality', '화질', SETTINGS.qualities),
      range('swarm', '적 물량', SETTINGS.swarm, (v) => `×${v.toFixed(1)}`),
      h('div', { class: 'note small' }, '렉이 걸리면 적 물량이나 화질을 낮춰 보세요'),
      check('reduceShake', '흔들림·깜박임 줄이기'),
      check('perf', '성능 표시'),
      perfCopy(),
      section('소리'),
      volume('master', '전체 음량'), volume('music', '음악'), volume('sfx', '효과음'), volume('ambience', '환경음'),
      section('게임'),
      s.difficulty ? pick('difficulty', '다음 출격 난이도', Object.fromEntries(Object.entries(DIFFICULTY).map(([id, d]) => [id, d.label]))) : null,
      check('allModes', '모든 모드 열기'),
      button('확인', () => done(s), { primary: true, style: 'margin-top:16px' }));
  });
}
