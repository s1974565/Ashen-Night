// The sheet all results are written on: the heading with the verdict, a few large figures that build up, quiet rows under them, what to do next.
import { RESULTS_UI } from '../../config/ui.js';
import { T } from '../../text/index.js';
import { h } from '../dom.js';
import { panel, sectionHead } from './kit.js';

const PRESSING = ['Space', 'Enter', 'NumpadEnter']; // keys that press a button

/** A row of marks, each filled by its share (0..1). */
const marksEl = (marks) => h('div', { class: 'marks' }, marks.map((share) => h('i', { style: `--fill:${share}` })));

const listEl = ({ title, rows, look = '' }) => rows.length > 0 && h('div', { class: `list ${look}` }, title && sectionHead(title),
  h('div', { class: 'rows' }, rows.map(([label, value]) => h('div', { class: 'ln' }, h('span', {}, label), h('b', {}, value)))));

/** Counts the figures up from nothing: {running(), finish()}. figures: [{el, count, format}]. onEnd() runs once all stand. */
function countUp(figures, onEnd) {
  let from = null, running = true;
  const write = (share) => { for (const { el, count, format } of figures) el.textContent = format(Math.round(count * share)); };
  function finish() {
    if (!running) return;
    running = false;
    write(1);
    onEnd();
  }
  function step(now) {
    if (!running) return;
    from ??= now;
    const left = 1 - (now - from) / RESULTS_UI.build;
    if (left <= 0) return finish();
    write(1 - left ** 3);
    requestAnimationFrame(step);
  }
  write(0);
  requestAnimationFrame(step);
  return { running: () => running, finish };
}

/**
 * Shows a battle's results; resolves with the pick of the button that was pressed. While the figures build up, a press only
 * finishes that, and a key still held from the fight presses nothing. still: they stand from the start.
 * content: {verdict: {text, look}, place, about: [text], lists: [{title, rows: [[label, value]], look}], foot (node),
 *   figures: [{label, text or count with format(n), marks: [share], than (what to compare it with), tag, look, main, bad}],
 *   choices: [[text, pick], ...], the first one the usual}; what is missing is left out.
 */
export function resultSheet({ menu, button }, still, { verdict, place, about = [], figures, lists, foot, choices }) {
  const counted = [];
  function figureEl({ label, text, count, format = (n) => n.toLocaleString(), marks, than, tag, look = '', main, bad }) {
    const el = h('div', { class: 'v' }, text ?? format(count));
    if (text === undefined) counted.push({ el, count, format });
    return h('div', { class: `figure ${look} ${main ? 'main' : ''} ${bad ? 'bad' : ''}` },
      h('div', { class: 'k' }, label, tag && h('span', { class: 'tag' }, tag)), el,
      marks && marksEl(marks), than && h('div', { class: 'than' }, than));
  }

  return menu((done) => {
    const details = about.filter(Boolean).join(' · ');
    const press = (pick) => (build?.running() ? build.finish() : done(pick));
    const sheet = panel({ width: RESULTS_UI.width, cls: `results ${still ? '' : 'building'}` },
      h('div', { class: 'head' }, h('h2', {}, T.screens.results.title), verdict && h('div', { class: `verdict ${verdict.look ?? ''}` }, verdict.text)),
      h('div', { class: 'place' }, place, details && h('span', { class: 'muted' }, details)),
      h('div', { class: 'figures' }, figures.map(figureEl)),
      h('div', { class: 'lists' }, lists.map(listEl)),
      foot,
      h('div', { class: 'row actions' }, choices.map(([text, pick], i) => button(text, () => press(pick), { primary: i === 0 }))));
    sheet.addEventListener('keydown', (e) => { if (e.repeat && PRESSING.includes(e.code)) e.preventDefault(); });
    const build = still ? null : countUp(counted, () => sheet.firstChild.classList.remove('building'));
    return sheet;
  });
}
