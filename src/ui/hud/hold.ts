// The gauge of a place that fills while the player stands in it: a side objective, the house that the distress signal comes from, the dropship at the landing zone, or the carrier home. It stands over the
// crosshair for as long as it matters: what fills and how many seconds are left, or that one has to go back in.
import { ENDLESS, HOLD_UI, PICKUP, SIDE_RULES, SIGNAL } from '../../config/index.ts';
import { isSearching } from '../../sim/director.ts';
import { T } from '../../text/index.ts';
import { h, createDiff } from '../dom.ts';
import type { World } from '../../sim/types.ts';

interface Place { id: string | number; name: string; kind: string; look: string; share: number; left: number }

const { life, minShare, settle } = HOLD_UI;

/** @returns 'filling', 'left' (the player is outside; the progress stays), 'done' or 'failed' */
const lookOf = ({ state, holding }: { state: string; holding?: boolean }) => (state !== 'active' ? state : holding ? 'filling' : 'left');
const isOver = ({ look }: Place) => look === 'done' || look === 'failed';

/** Every place that fills, as {id, kind, name, look, share 0..1, left (s)}. */
function placesOf(world: World) {
  const { sides, signal, extract, lift, player } = world;
  if (player.mode === 'dropping') return []; // on the way back into the battle: nowhere
  const places: Place[] = sides.map((side) => ({
    id: side.id, kind: 'side', name: side.name, look: lookOf(side), share: side.progress, left: (1 - side.progress) * SIDE_RULES.hold,
  }));
  if (signal && isSearching(world)) {
    const { state, progress, holding } = signal;
    places.push({
      id: 'signal', kind: 'side', name: T.hud.goals.signal,
      look: lookOf({ state: state === 'open' ? 'active' : 'done', holding }), share: progress,
      left: (1 - progress) * SIGNAL.hold
    });
  }
  if (extract && extract.state !== 'inbound') {
    const { state, board, holding } = extract, look = lookOf({ state: state === 'boarding' ? 'active' : state, holding });
    places.push({ id: 'extract', kind: 'extract', name: T.hud.hold.board, look, share: board, left: (1 - board) * ENDLESS.extract.board });
  }
  if (lift?.state === 'waiting') places.push({
    id: 'lift', kind: 'extract', name: T.hud.hold.lift, look: lift.holding ? 'filling' : 'left',
    share: lift.board, left: (1 - lift.board) * PICKUP.board
  });
  return places;
}

/** The name and state of a place under each look, as [name, state]. */
const TEXT: Record<string, (place: Place, words: typeof T.hud.hold) => [string, string]> = {
  filling: ({ name, left }) => [name, T.hud.seconds(Math.ceil(left))],
  left: (place, words) => [words.away, ''],
  done: ({ name }, words) => [words.done(name), '✓'],
  failed: ({ name }, words) => [name, words.failed],
};

export function createHoldGauge() {
  const set = createDiff(), name = h('span', { class: 'nm' }), state = h('b', { class: 'st' }), fill = h('i');
  const el = h('div', { class: 'hud-hold' }, h('div', { class: 'ln' }, name, state), h('div', { class: 'bar' }, fill));
  let shown: { id: Place['id']; since: number; look: string; trueAt: number } | null = null; // {id, look, since, trueAt (when the place last looked like that)}

  /** The place to show: one that has just ended, else the one the player stands in (the fullest), else the one just left. */
  function choose(places: Place[], now: number) {
    const last = places.find(({ id }) => id === shown?.id), lasts = (duration: number) => shown!.look !== last!.look || now < shown!.since + duration;
    if (last && isOver(last) && lasts(life.over)) return last;
    const inside = places.filter(({ look }) => look === 'filling');
    if (inside.length) return inside.reduce((best, candidate) => (candidate.share > best.share ? candidate : best));
    return last?.look === 'left' && last.share >= minShare && lasts(life.left) ? last : null;
  }

  /** The look it is shown with: a change counts once it has lasted, because at the rim of the circle one is in and out. */
  function settled(place: Place, now: number) {
    const { id, look } = place;
    if (shown?.id !== id || (shown.look !== look && (isOver(place) || now >= shown.trueAt + settle))) shown = { id, look, since: now, trueAt: now };
    if (shown.look === look) shown.trueAt = now;
    return shown.look;
  }

  return { el, update(world: World) {
    const now = world.time, place = choose(placesOf(world), now);
    set('on', !!place, (value) => el.classList.toggle('on', value));
    if (!place) { shown = null; return; }
    const look = settled(place, now), [title, status] = TEXT[look](place, T.hud.hold);
    set('kind', place.kind, (value) => { el.dataset.kind = value; });
    set('look', look, (value) => { el.dataset.look = value; });
    set('title', title, (value) => { name.textContent = value; });
    set('status', status, (value) => { state.textContent = value; });
    set('share', Math.round(place.share * 500), (value) => { fill.style.transform = `translateX(${value / 5 - 100}%)`; });
  } };
}
