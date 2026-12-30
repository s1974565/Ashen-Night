// Settings screen, and the button that copies the performance record.
import { DIFFICULTY, SETTINGS } from '../../config/index.js';
import { LANGUAGES, T } from '../../text/index.js';
import { h } from '../dom.js';
import { teachAgain } from '../taught.js';
import { panel, sectionHead } from './kit.js';

const percent = (v) => Math.round(v * 100) + '%';

/** Returns a maker of the copy button; where the page may not use the clipboard, the text shows in a box to select. */
export function createPerfCopy({ button, toast, copy }, perfText) {
  return () => {
    if (!perfText) return null;
    const box = h('textarea', { class: 'perf-text hidden', readonly: true, rows: 7, 'aria-label': T.screens.perf.record });
    const press = async () => {
      box.value = perfText();
      if (await copy(box.value, T.screens.perf.copied)) return;
      box.classList.remove('hidden');
      box.focus();
      box.select();
      toast(T.screens.perf.byHand);
    };
    return h('div', {}, button(T.screens.perf.copy, press), box);
  };
}

/** settings(current) resolves with the edited copy (volumes, mouse, video, and where it has them the language and the difficulty); volumes are heard at once, those of weapons and strikes by a sample once let go. */
export function createSettings({ audio, menu, button, segmented, toast }, perfCopy) {
  return (current) => menu((done) => {
    const s = { ...current }, words = T.screens.options;
    const row = (tag, label, control, value = h('span')) => h(tag, { class: 'set-row' }, h('span', { class: 'muted' }, label), control, value);
    const range = (key, label, limits, text, live, settled) => {
      const value = h('span', { class: 'v' }, text(s[key]));
      const slide = (e) => {
        s[key] = +e.target.value;
        value.textContent = text(s[key]);
        live?.(s[key]);
      };
      return row('label', label, h('input', { type: 'range', ...limits, value: s[key], oninput: slide, onchange: settled }), value);
    };
    const volume = (key, label, trial = false) => range(key, label, SETTINGS.volume, percent, (v) => audio.setVolume({ [key]: v }), trial && (() => audio.trial(key)));
    const check = (key, label) => row('label', label, h('input', { type: 'checkbox', checked: s[key], onchange: (e) => { s[key] = e.target.checked; } }));
    const pick = (key, label, options) => row('div', label, segmented(Object.entries(options), s[key], (id) => { s[key] = id; }));

    return panel({ width: 560 },
      h('h2', {}, T.screens.settings),
      s.language ? pick('language', words.language, LANGUAGES) : null,
      sectionHead(words.play),
      range('sensitivity', words.sensitivity, SETTINGS.sensitivity, (v) => v.toFixed(2)),
      check('invertY', words.invertY),
      check('fullscreen', words.fullscreen),
      sectionHead(words.screen),
      range('fov', words.fov, SETTINGS.fov, (v) => v + '°'),
      pick('quality', words.quality, words.qualities),
      range('swarm', words.swarm, SETTINGS.swarm, (v) => `×${v.toFixed(1)}`),
      h('div', { class: 'note small' }, words.swarmNote),
      check('reduceShake', words.reduceShake),
      check('perf', words.perf),
      perfCopy(),
      sectionHead(words.sound),
      volume('master', words.master), volume('music', words.music),
      volume('weapons', words.weapons, true), volume('strikes', words.strikes, true), volume('sfx', words.sfx), volume('ambience', words.ambience),
      sectionHead(words.game),
      s.difficulty ? pick('difficulty', words.nextDifficulty, Object.fromEntries(Object.entries(DIFFICULTY).map(([id, d]) => [id, d.label]))) : null,
      check('allModes', words.allModes),
      button(words.teachAgain, () => { teachAgain(); toast(words.teachesAgain); }),
      button(T.screens.done, () => done(s), { primary: true, style: 'margin-top:16px' }));
  });
}
