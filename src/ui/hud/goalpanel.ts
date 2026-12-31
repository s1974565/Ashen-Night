// The goals of ui/hud/goals.ts on the page: the main one on its plate, a compact row for each side goal.
import { OBJECTIVE_UI } from '../../config/presentation/ui.ts';
import { clock } from '../../core/text.ts';
import { T } from '../../text/index.ts';
import { h, createDiff } from '../dom.ts';
import { percentLeft } from './util.ts';
import type { Goal, SideGoal } from './goals.ts';

const time = (remaining: number | undefined) => (remaining === undefined ? '' : clock(Math.ceil(remaining)));

/** A bar that is gone while it has no share: {el, show(percent | null, of (cells it is divided into))}. */
function createBar() {
  const set = createDiff(), fill = h('i'), el = h('div', { class: 'pb hidden' }, fill);
  return { el, show(pct: number | null, of = 0) {
    set('on', pct !== null, (value) => el.classList.toggle('hidden', !value));
    set('of', of, (value) => el.setAttribute('style', value ? `--of:${value}` : ''));
    if (pct !== null) set('pct', pct, (value) => { fill.style.transform = `scaleX(${value / 100})`; });
  } };
}

/** A line of the panel, with a marker and a bar: {el, set, bar (its element), show(text, percent | null)}. */
export function createRow(cls: string, name: string) {
  const set = createDiff(), state = h('span', { class: 'st' }), bar = createBar();
  const el = h('div', { class: `task ${cls}` }, h('div', { class: 'ln' }, h('b', { class: 'ic' }), h('span', { class: 'nm' }, name), state), bar.el);
  return { el, set, bar: bar.el, show(text: string, pct: number | null) {
    set('text', text, (value) => { state.textContent = value; });
    bar.show(pct);
  } };
}

/** The main goal; `more` stands under it on the same plate. */
export function createMainGoal(more: HTMLElement) {
  const set = createDiff(), bar = createBar();
  const line = h('div', { class: 'line' }), left = h('div', { class: 'clk' }), progressText = h('span', { class: 'n' });
  const progress = h('div', { class: 'pr' }, bar.el, progressText);
  const el = h('div', { class: 'goal' }, h('div', { class: 'lbl' }, T.hud.panel.main), line, left, progress, more);
  return { el, update({ text, n: count, of, share = of ? count! / of : null, clock: remaining, look = '' }: Goal) {
    set('text', text, (value) => line.replaceChildren(h('div', { class: 'tx' }, value))); // a new element: its flash starts over
    set('look', look, (value) => { el.dataset.look = value; });
    set('clock', time(remaining), (value) => { left.textContent = value; });
    set('count', of ? `${count}/${of}` : count ?? (share === null ? '' : `${percentLeft(share)}%`), (value) => {
      progressText.textContent = String(value);
      progress.classList.toggle('hidden', value === '');
    });
    bar.show(share === null ? null : percentLeft(share), of);
  } };
}

/** The rows of the side goals. One that is over is ticked or struck, stays a moment and does not come back; one that is no longer listed goes at once. */
export function createSideGoals() {
  const set = createDiff(), list = h('div'), el = h('div', { class: 'tasks hidden' }, h('div', { class: 'lbl' }, T.hud.panel.sides), list);
  type Row = ReturnType<typeof createRow> & { seen: number; endAt: number };
  const rows = new Map<SideGoal["id"], Row>(), { maxSides, doneLife, fade } = OBJECTIVE_UI;

  function open({ id, text, clock: remaining }: SideGoal) {
    const row = { ...createRow('side', text), seen: 0, endAt: Infinity };
    if (remaining === undefined) list.append(row.el);
    else list.prepend(row.el); // what runs out stands first
    rows.set(id, row);
    return row;
  }
  function show(row: Row, { n: count, of, share = null, clock: remaining, state }: SideGoal, now: number) {
    const active = state === 'active', pct = share === null || !active ? null : percentLeft(share);
    row.seen = now;
    if (!active) row.endAt = Math.min(row.endAt, now + doneLife);
    row.set('state', state, (value) => { row.el.dataset.state = value; });
    if (of) row.show(`${count}/${of}`, null);
    else if (active) row.show([`${pct}%`, time(remaining)].filter(Boolean).join(' · '), pct);
    else row.show(state === 'done' ? T.hud.panel.done : T.hud.panel.failed, null);
  }
  return { el, update(goals: SideGoal[], now: number) {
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
    set('on', rows.size > 0, (value) => el.classList.toggle('hidden', !value));
  } };
}
