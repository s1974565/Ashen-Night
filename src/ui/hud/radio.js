// Radio lines on the HUD: the mission's timed lines, one line for the first event of a kind and the first sight of an enemy,
// and reactions to what happens, in rotation and rate-limited (config/ui.js RADIO_RATE). A line that teaches is said once in the whole game (ui/taught.js).
import { ENEMIES, HUD } from '../../config/index.js';
import { RADIO_RATE } from '../../config/ui.js';
import { dist } from '../../core/math.js';
import { OPENING_TIME } from '../../core/opening.js';
import { ROLES_ON, SPEAKERS, eventLesson, eventLine, firstSeenLesson, firstSeenLine, lessonAt, timedLines } from '../../story/radio.js';
import { T } from '../../text/index.js';
import { h } from '../dom.js';
import { isTaught, setTaught } from '../taught.js';
import { createFeed } from './feed.js';

export function createRadio(world) {
  const el = h('div', { class: 'hud-radio' });
  const feed = createFeed(el, HUD.radioMax, HUD.radioLife);
  const clock = () => world.time + (world.opening ? world.opening.t - OPENING_TIME : 0); // the battle's, which stands still during the drop
  const timed = timedLines(world.missionId), isDue = ({ t }) => clock() >= t;
  const said = new Set(), seen = new Set(); // event types and enemy types that had their line
  const again = {}, turn = {}; // by reaction: time it may speak again, index of its last line
  const spoken = new Set(), lately = []; // the lines of reactions that were said; times of all lines of the last minute
  const waiting = []; // lines until the one before them has been read: {who, name, text, since, forget: it may be given up, after which this is called, lesson: what it teaches}
  let last = -Infinity, free = -Infinity, hushed = -Infinity; // time of the latest line (reactions keep a gap from any other), when it has been read, and until when nothing is remarked on

  /** Say a line of T.radio: [speaker id, words with {vars}]. atOnce: before all that wait, over the line that is being read. */
  function say([who, words], vars = {}, forget = null, { atOnce = false, through = atOnce, lesson } = {}) {
    if (atOnce) free = -Infinity;
    waiting[atOnce ? 'unshift' : 'push']({ who, name: T.speakers[who], text: words.replace(/\{(\w+)\}/g, (_, key) => vars[key] ?? ''), since: clock(), forget, lesson, through });
    next();
  }

  /** The next line that waits, once the one before it has been read. */
  function next() {
    const now = clock(), { least, letter, patience } = RADIO_RATE.read;
    while (now >= free && waiting.length && (now >= hushed || waiting[0].through)) {
      const { who, name, text, since, forget, lesson } = waiting.shift();
      if (forget && now - since > patience) { forget(); continue; }
      const role = world.missionId === ROLES_ON && T.roles[who];
      if (lesson) setTaught(lesson);
      last = now;
      lately.push(now);
      free = now + least + letter * (text.length + (text.match(/[가-힣]/g)?.length ?? 0));
      feed.push(h('div', { class: 'msg', style: `--c:${SPEAKERS[who]}` }, h('b', {}, name, role ? h('i', { class: 'role' }, ` · ${role}`) : null), text), now);
    }
  }

  /** Whether the radio has said as much within the last minute as it may before it is left alone. */
  function busy(now) {
    while (lately.length && now - lately[0] >= 60) lately.shift();
    return lately.length >= RADIO_RATE.most;
  }

  /** The index of the reaction's next line, in rotation, that was not said yet tonight; -1: each of them was. */
  function nextLine(type, lines) {
    const from = (turn[type] ?? -1) + 1;
    for (let i = 0; i < lines.length; i++) if (!spoken.has(lines[(from + i) % lines.length])) return from + i;
    return -1;
  }

  /**
   * Say the next line of a reaction unless the radio spoke recently or a lot, the reaction is cooling down, it is too far away or all its words have
   * been said tonight (answers to the player, `atOnce`, and what is news `again` take turns instead); true if said. What may break in (a rate with a gap of a second or less) comes in any case.
   */
  function react(type, ev, { lines = T.radio.react[type], rate = RADIO_RATE[type], vars = {}, lesson = lessonAt(`react.${type}`) } = {}) {
    const kind = rate.as ?? type, now = clock(), p = world.player, gap = rate.gap ?? RADIO_RATE.gap, idle = gap > 1;
    if (!lines?.length || (now < hushed && !rate.atOnce) || (idle && (waiting.length || now < free || busy(now))) || now - last < gap || now < (again[kind] ?? 0) || (rate.once && kind in turn)) return false;
    if (rate.near !== undefined && ev.x !== undefined && dist(p.x, p.y, ev.x, ev.y) > rate.near) return false;
    if (lesson && isTaught(lesson)) return false;
    const at = rate.atOnce || rate.again ? (turn[kind] ?? -1) + 1 : nextLine(kind, lines);
    if (at < 0) return false;
    const line = lines[at % lines.length];
    turn[kind] = at;
    spoken.add(line);
    say(line, vars, () => {}, { atOnce: rate.atOnce, lesson });
    again[kind] = now + rate.cooldown;
    return true;
  }

  /** The mission's line for an event type or other key of T.radio.events, if it has one that was not said yet; of several the others follow it. vars: for the {words} in them. */
  function once(key, vars = {}) {
    const line = eventLine(world.missionId, key), { lesson, always } = eventLesson(world.missionId, key);
    if (!line || said.has(key) || (!always && isTaught(lesson))) return;
    said.add(key);
    const lines = Array.isArray(line[0]) ? line : [line], through = RADIO_RATE.atOnce.includes(key);
    if (through) for (const { forget } of waiting.splice(0)) forget?.(); // what waited is out of date
    lines.forEach((each, i) => say(each, vars, lines.length > 1 ? null : () => said.delete(key), { lesson, through, atOnce: through && !i }));
  }

  /** A type of machine turns up for the first time; what stands there from the start is met later (meetGarrison). */
  function firstSeen(type) {
    if (!type || seen.has(type) || clock() <= 1) return;
    seen.add(type);
    const line = firstSeenLine(world.missionId, type), name = ENEMIES[type]?.name, lesson = firstSeenLesson(type);
    if (line && name && !isTaught(lesson)) say(line, { name }, () => seen.delete(type), { lesson });
  }

  /** The line for what is dug in around a nest comes once its name stands in the world (targets.js) and the radio is quiet. */
  function meetGarrison(targets) {
    if (waiting.length || clock() < free || clock() - last < RADIO_RATE.gap) return;
    const met = targets.find((t) => t.marker && t.label && T.radio.firstSeen[t.kind] && !seen.has(t.kind));
    if (met) firstSeen(met.kind);
  }

  return {
    el, say, react, once, firstSeen,
    /** For `seconds` nobody speaks but who answers a call of the player's or has something that cannot wait (`atOnce`); the others do after that. */
    rest(seconds) { hushed = clock() + seconds; },
    update(targets) {
      if (world.dawn) timed.length = 0;
      if (world.ending) hushed = Infinity; // the night is lost: what cannot wait is all that is still said
      const due = timed.findIndex(isDue);
      if (due >= 0) {
        const { line, lesson } = timed.splice(due, 1)[0];
        if (!lesson || !isTaught(lesson)) say(line, {}, null, { lesson });
      }
      next();
      meetGarrison(targets);
      feed.update(clock());
    },
  };
}
