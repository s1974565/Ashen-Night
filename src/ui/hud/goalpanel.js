// The goals of ui/hud/goals.js on the page: the main one on its plate, a compact row for each side goal.
import { OBJECTIVE_UI } from '../../config/ui.js';
import { clock } from '../../core/text.js';
import { T } from '../../text/index.js';
import { h, createDiff } from '../dom.js';
import { percentLeft } from './util.js';

const time = (t) => (t === undefined ? '' : clock(Math.ceil(t)));

/** A bar that is gone while it has no share: {el, show(percent | null, of (cells it is divided into))}. */
function createBar() {
  const set = createDiff(), fill = h('i'), el = h('div', { class: 'pb hidden' }, fill);
  return { el, show(pct, of = 0) {
    set('on', pct !== null, (v) => el.classList.toggle('hidden', !v));
    set('of', of, (v) => el.setAttribute('style', v ? `--of:${v}` : ''));
    if (pct !== null) set('pct', pct, (v) => { fill.style.transform = `scaleX(${v / 100})`; });
  } };
}

/** A line of the panel, with a marker, lamps if there are any, and a bar: {el, set, show(text, percent | null)}. */
export function createRow(cls, name, lamps = []) {
  const set = createDiff(), state = h('span', { class: 'st' }), bar = createBar();
  const el = h('div', { class: `task ${cls}` }, h('div', { class: 'ln' }, h('b', { class: 'ic' }), h('span', { class: 'nm' }, name), ...lamps, state), bar.el);
  return { el, set, show(text, pct) {
    set('text', text, (v) => { state.textContent = v; });
    bar.show(pct);
  } };
}

/** The main goal; `more` stands under it on the same plate. */
export function createMainGoal(more) {
  const set = createDiff(), bar = createBar();
  const line = h('div', { class: 'line' }), left = h('div', { class: 'clk' }), count = h('span', { class: 'n' });
  const progress = h('div', { class: 'pr' }, bar.el, count);
  const el = h('div', { class: 'goal' }, h('div', { class: 'lbl' }, T.hud.panel.main), line, left, progress, more);
  return { el, update({ text, n, of, share = of ? n / of : null, clock: t, look = '' }) {
    set('text', text, (v) => line.replaceChildren(h('div', { class: 'tx' }, v))); // a new element: its flash starts over
    set('look', look, (v) => { el.dataset.look = v; });
    set('clock', time(t), (v) => { left.textContent = v; });
    set('count', of ? `${n}/${of}` : n ?? (share === null ? '' : `${percentLeft(share)}%`), (v) => {
      count.textContent = v;
      progress.classList.toggle('hidden', v === '');
    });
    bar.show(share === null ? null : percentLeft(share), of);
  } };
}

/** The rows of the side goals. One that is over is ticked or struck, stays a moment and does not come back; one that is no longer listed goes at once. */
export function createSideGoals() {
  const set = createDiff(), list = h('div'), el = h('div', { class: 'tasks hidden' }, h('div', { class: 'lbl' }, T.hud.panel.sides), list);
  const rows = new Map(), { maxSides, doneLife, fade } = OBJECTIVE_UI;

  function open({ id, text, clock: t }) {
    const row = { ...createRow('side', text), seen: 0, endAt: Infinity };
    if (t === undefined) list.append(row.el);
    else list.prepend(row.el); // what runs out stands first
    rows.set(id, row);
    return row;
  }
  function show(row, { n, of, share = null, clock: t, state, contested }, now) {
    const active = state === 'active', pct = share === null || !active ? null : percentLeft(share);
    row.seen = now;
    if (!active) row.endAt = Math.min(row.endAt, now + doneLife);
    row.set('state', state, (v) => { row.el.dataset.state = v; });
    row.set('contested', !!contested && active, (v) => row.el.classList.toggle('contested', v));
    const progress = of ? `${n}/${of}` : contested ? T.hud.panel.contested : `${pct}%`;
    row.show(active ? [progress, time(t)].filter(Boolean).join(' · ') : state === 'done' ? T.hud.panel.done : T.hud.panel.failed, pct);
  }
  return { el, update(goals, now) {
    for (const goal of goals) {
      const row = rows.get(goal.id) ?? (goal.state === 'active' && rows.size < maxSides ? open(goal) : null);
      if (row) show(row, goal, now);
    }
    for (const [id, row] of rows) {
      const over = row.endAt < Infinity;
      if (now >= row.endAt) row.el.classList.add('gone');
      if (over ? now < row.endAt + fade : row.seen === now) continue;
      row.el.remove();
      rows.delete(id);
    }
    set('on', rows.size > 0, (v) => el.classList.toggle('hidden', !v));
  } };
}
