// Radio lines on the HUD: the mission's timed lines, one line for the first event of a kind and the first sight of an enemy,
// and reactions to what happens, in rotation and rate-limited (config/ui.js RADIO_RATE).
import { ENEMIES, HUD } from '../../config/index.js';
import { RADIO_RATE } from '../../config/ui.js';
import { dist } from '../../core/math.js';
import { dawnAt } from '../../sim/director.js';
import {
  RADIO, RADIO_EVENTS, RADIO_EVENTS_IN, RADIO_REACT, RADIO_CALLOUT, RADIO_PROXY, SPEAKERS, SPEAKER_ALLY, FIRST_SEEN, FIRST_SEEN_DEFAULT,
} from '../../story/radio.js';
import { h } from '../dom.js';
import { createFeed } from './feed.js';

const CALLOUT_RATE = Object.fromEntries(Object.keys(RADIO_CALLOUT).map((k) => {
  const { near, gap, cooldown, kinds } = RADIO_RATE.callout;
  return [k, { near, gap, cooldown: kinds[k] ?? cooldown }];
}));

export function createRadio(world) {
  const el = h('div', { class: 'hud-radio' });
  const feed = createFeed(el, HUD.radioMax, HUD.radioLife);
  const timed = [...RADIO[world.missionId] || []], isDue = ({ t, before }) => world.time >= (t ?? dawnAt(world) - before);
  const events = { ...RADIO_EVENTS, ...RADIO_EVENTS_IN[world.missionId] };
  const said = new Set(), seen = new Set(); // event types and enemy types that had their line
  const next = {}, turn = {}; // by reaction: time it may speak again, index of its last line
  let last = -Infinity; // time of the latest line: reactions keep a gap from any other

  function say({ who, text, color = SPEAKERS[who] || SPEAKERS.모루 }) {
    last = world.time;
    feed.push(h('div', { class: 'msg', style: `--c:${color}` }, h('b', {}, who), text), world.time);
  }

  /** Say the next line of a reaction unless the radio spoke recently, the reaction is cooling down or it is too far away; true if said. */
  function react(type, ev, { lines = RADIO_REACT[type], rate = RADIO_RATE[type], vars = {} } = {}) {
    const now = world.time, p = world.player;
    if (!lines?.length || now - last < (rate.gap ?? RADIO_RATE.gap) || now < (next[type] ?? 0) || (rate.once && type in turn)) return false;
    if (rate.near !== undefined && ev.x !== undefined && dist(p.x, p.y, ev.x, ev.y) > rate.near) return false;
    turn[type] = (turn[type] ?? -1) + 1;
    const line = lines[turn[type] % lines.length];
    // `who: null` lines are spoken by the ally named in vars
    say({ who: line.who ?? vars.ally, color: line.who ? undefined : SPEAKER_ALLY, text: line.text.replace(/\{(\w+)\}/g, (_, key) => vars[key] ?? '') });
    next[type] = now + rate.cooldown;
    return true;
  }

  /** The mission's line for an event type or other key of RADIO_EVENTS, if it has one that was not said yet. */
  function once(key) {
    if (!events[key] || said.has(key)) return;
    said.add(key);
    say(events[key]);
  }

  /** A type of machine turns up for the first time; what stands there from the start is met later (meetGarrison). */
  function firstSeen(type) {
    if (!type || seen.has(type) || world.time <= 1) return;
    seen.add(type);
    const line = FIRST_SEEN[type] === undefined ? FIRST_SEEN_DEFAULT : FIRST_SEEN[type];
    const name = ENEMIES[type]?.name;
    if (line && name) say({ who: line.who, text: line.text.replace('{name}', name) });
  }

  /** The line for what is dug in around a nest comes once its name stands in the world (targets.js) and the radio is quiet. */
  function meetGarrison(targets) {
    if (world.time - last < RADIO_RATE.gap) return;
    const met = targets.find((t) => t.marker && t.label && FIRST_SEEN[t.kind] && !seen.has(t.kind));
    if (met) firstSeen(met.kind);
  }

  return {
    el, say, react, once, firstSeen,
    /** A machine of the squad speaks under its call sign (or an existing voice); 다라 speaks for the one she runs by remote. */
    callout(ev) {
      const lines = (ev.allyType === 'proxy' ? RADIO_PROXY : RADIO_CALLOUT)[ev.kind];
      if (!lines) return;
      const ally = ev.name || world.allies.find((a) => a.id === ev.id)?.name || '기계 아군';
      react(`callout:${ev.kind}`, ev, { lines, rate: CALLOUT_RATE[ev.kind], vars: { ally } });
    },
    update(targets) {
      if (world.dawn) timed.length = 0;
      const due = timed.findIndex(isDue);
      if (due >= 0) say(timed.splice(due, 1)[0]);
      meetGarrison(targets);
      feed.update(world.time);
    },
  };
}
