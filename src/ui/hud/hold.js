// The gauge of a place that fills while the player stands in it: a side objective, or the dropship at the landing zone. It stands over the
// crosshair for as long as it matters: what fills and how many seconds are left, or why it has stopped.
import { ENDLESS, HOLD_UI, SIDES, SIDE_RULES } from '../../config/index.js';
import { T } from '../../text/index.js';
import { h, createDiff } from '../dom.js';

const { life, minShare, settle } = HOLD_UI;

/** @returns 'filling', 'paused' (crowded by the swarm), 'left' (the player is outside; the progress stays), 'done' or 'failed' */
const lookOf = ({ state, holding, contested }) => (state !== 'active' ? state : !holding ? 'left' : contested ? 'paused' : 'filling');
const isOver = ({ look }) => look === 'done' || look === 'failed';
const isInside = ({ look }) => look === 'filling' || look === 'paused';

/** Every place that fills, as {id, kind, name, look, share 0..1, left (s), crowd (machines that have to go first)}. */
function placesOf({ sides, extract, player }) {
  if (player.mode === 'dropping') return []; // on the way back into the battle: nowhere
  const places = sides.map((s) => ({
    id: s.id, kind: 'side', name: s.name, look: lookOf(s), share: s.progress, left: (1 - s.progress) * SIDES[s.kind].hold,
    crowd: s.foes - SIDE_RULES.contest + 1,
  }));
  if (extract && extract.state !== 'inbound') {
    const { state, board, holding } = extract, look = lookOf({ state: state === 'boarding' ? 'active' : state, holding });
    places.push({ id: 'extract', kind: 'extract', name: T.hud.hold.board, look, share: board, left: (1 - board) * ENDLESS.extract.board, crowd: 0 });
  }
  return places;
}

/** The name and state of a place under each look, as [name, state]. */
const TEXT = {
  filling: ({ name, left }) => [name, T.hud.seconds(Math.ceil(left))],
  paused: ({ crowd }, words) => [words.crowd(Math.max(1, crowd)), words.paused],
  left: (place, words) => [words.away, ''],
  done: ({ name }, words) => [words.done(name), '✓'],
  failed: ({ name }, words) => [name, words.failed],
};

export function createHoldGauge() {
  const set = createDiff(), name = h('span', { class: 'nm' }), state = h('b', { class: 'st' }), fill = h('i');
  const el = h('div', { class: 'hud-hold' }, h('div', { class: 'ln' }, name, state), h('div', { class: 'bar' }, fill));
  let shown = null; // {id, look, since, trueAt (when the place last looked like that)}

  /** The place to show: one that has just ended, else the one the player stands in (filling before paused, then the fullest), else the one just left. */
  function choose(places, now) {
    const last = places.find(({ id }) => id === shown?.id), lasts = (t) => shown.look !== last.look || now < shown.since + t;
    if (last && isOver(last) && lasts(life.over)) return last;
    const inside = places.filter(isInside), rank = ({ look, share }) => share + (look === 'filling');
    if (inside.length) return inside.reduce((a, b) => (rank(b) > rank(a) ? b : a));
    return last?.look === 'left' && last.share >= minShare && lasts(life.left) ? last : null;
  }

  /** The look it is shown with: a change counts once it has lasted, because in a crowd a pause comes and goes. */
  function settled(place, now) {
    const { id, look } = place;
    if (shown?.id !== id || (shown.look !== look && (isOver(place) || now >= shown.trueAt + settle))) shown = { id, look, since: now };
    if (shown.look === look) shown.trueAt = now;
    return shown.look;
  }

  return { el, update(world) {
    const now = world.time, place = choose(placesOf(world), now);
    set('on', !!place, (v) => el.classList.toggle('on', v));
    if (!place) { shown = null; return; }
    const look = settled(place, now), [title, status] = TEXT[look](place, T.hud.hold);
    set('kind', place.kind, (v) => { el.dataset.kind = v; });
    set('look', look, (v) => { el.dataset.look = v; });
    set('title', title, (v) => { name.textContent = v; });
    set('status', status, (v) => { state.textContent = v; });
    set('share', Math.round(place.share * 500), (v) => { fill.style.transform = `translateX(${v / 5 - 100}%)`; });
  } };
}
