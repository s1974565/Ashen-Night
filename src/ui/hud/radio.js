// Radio lines on the HUD: the mission's timed lines, one line for the first event of a kind and the first sight of an enemy,
// and reactions to what happens, in rotation and rate-limited (config/ui.js RADIO_RATE).
import { ENEMIES, HUD } from '../../config/index.js';
import { RADIO_RATE } from '../../config/ui.js';
import { dist } from '../../core/math.js';
import { dawnAt } from '../../sim/director.js';
import { SPEAKERS, SPEAKER_ALLY, eventLine, firstSeenLine, timedLines } from '../../story/radio.js';
import { T } from '../../text/index.js';
import { h } from '../dom.js';
import { createFeed } from './feed.js';

/** The rate of one kind of callout. */
function calloutRate(kind) {
  const { near, gap, cooldown, kinds } = RADIO_RATE.callout;
  return { near, gap, cooldown: kinds[kind] ?? cooldown };
}

export function createRadio(world) {
  const el = h('div', { class: 'hud-radio' });
  const feed = createFeed(el, HUD.radioMax, HUD.radioLife);
  const timed = timedLines(world.missionId), isDue = ({ t, before }) => world.time >= (t ?? dawnAt(world) - before);
  const said = new Set(), seen = new Set(); // event types and enemy types that had their line
  const again = {}, turn = {}; // by reaction: time it may speak again, index of its last line
  const waiting = []; // lines until the one before them has been read: {who, name, text, since, forget: it may be given up, after which this is called}
  let last = -Infinity, free = -Infinity; // time of the latest line (reactions keep a gap from any other), and when it has been read

  /** Say a line of T.radio: [speaker id, words with {vars}]; the speaker null is the ally named in vars. */
  function say([who, words], vars = {}, forget = null) {
    waiting.push({ who, name: who ? T.speakers[who] : vars.ally, text: words.replace(/\{(\w+)\}/g, (_, key) => vars[key] ?? ''), since: world.time, forget });
    next();
  }

  /** The next line that waits, once the one before it has been read. */
  function next() {
    const now = world.time, { least, letter, patience } = RADIO_RATE.read;
    while (now >= free && waiting.length) {
      const { who, name, text, since, forget } = waiting.shift();
      if (forget && now - since > patience) { forget(); continue; }
      last = now;
      free = now + least + letter * (text.length + (text.match(/[가-힣]/g)?.length ?? 0));
      feed.push(h('div', { class: 'msg', style: `--c:${who ? SPEAKERS[who] : SPEAKER_ALLY}` }, h('b', {}, name), text), now);
    }
  }

  /** Say the next line of a reaction unless the radio spoke recently, the reaction is cooling down or it is too far away; true if said. */
  function react(type, ev, { lines = T.radio.react[type], rate = RADIO_RATE[type], vars = {} } = {}) {
    const now = world.time, p = world.player, gap = rate.gap ?? RADIO_RATE.gap;
    if (!lines?.length || (gap > 1 && (waiting.length || now < free)) || now - last < gap || now < (again[type] ?? 0) || (rate.once && type in turn)) return false;
    if (rate.near !== undefined && ev.x !== undefined && dist(p.x, p.y, ev.x, ev.y) > rate.near) return false;
    turn[type] = (turn[type] ?? -1) + 1;
    say(lines[turn[type] % lines.length], vars, () => {});
    again[type] = now + rate.cooldown;
    return true;
  }

  /** The mission's line for an event type or other key of T.radio.events, if it has one that was not said yet; of several the others follow it. */
  function once(key) {
    const line = eventLine(world.missionId, key);
    if (!line || said.has(key)) return;
    said.add(key);
    const lines = Array.isArray(line[0]) ? line : [line];
    for (const each of lines) say(each, {}, lines.length > 1 ? null : () => said.delete(key));
  }

  /** A type of machine turns up for the first time; what stands there from the start is met later (meetGarrison). */
  function firstSeen(type) {
    if (!type || seen.has(type) || world.time <= 1) return;
    seen.add(type);
    const line = firstSeenLine(type), name = ENEMIES[type]?.name;
    if (line && name) say(line, { name }, () => seen.delete(type));
  }

  /** The line for what is dug in around a nest comes once its name stands in the world (targets.js) and the radio is quiet. */
  function meetGarrison(targets) {
    if (waiting.length || world.time < free || world.time - last < RADIO_RATE.gap) return;
    const met = targets.find((t) => t.marker && t.label && T.radio.firstSeen[t.kind] && !seen.has(t.kind));
    if (met) firstSeen(met.kind);
  }

  return {
    el, say, react, once, firstSeen,
    /** A machine of the squad speaks under its call sign (or an existing voice); Dara speaks for the one she runs by remote. */
    callout(ev) {
      const lines = (ev.allyType === 'proxy' ? T.radio.proxy : T.radio.callout)[ev.kind];
      if (!lines) return;
      const ally = ev.name || world.allies.find((a) => a.id === ev.id)?.name || T.hud.ally;
      react(`callout:${ev.kind}`, ev, { lines, rate: calloutRate(ev.kind), vars: { ally } });
    },
    update(targets) {
      if (world.dawn) timed.length = 0;
      const due = timed.findIndex(isDue);
      if (due >= 0) say(timed.splice(due, 1)[0].line);
      next();
      meetGarrison(targets);
      feed.update(world.time);
    },
  };
}
