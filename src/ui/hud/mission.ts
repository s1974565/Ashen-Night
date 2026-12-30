// Top-left panel: the main goal with what stands or falls, the side goals, a quiet line of kills and score, the extraction prompt and
// short notices. The bars of the top centre are here too: the boss's and that of the shield over the last base.
import { ENEMIES, HUD } from '../../config/index.ts';
import { OBJECTIVE_UI, WORLD_HUD } from '../../config/presentation/ui.ts';
import { domeLeft } from '../../sim/domehull.ts';
import { endlessScore, foeOf, foes } from '../../sim/director.ts';
import { T } from '../../text/index.ts';
import { h, createDiff } from '../dom.ts';
import { bestFor } from '../skirmish.ts';
import { createFeed } from './feed.ts';
import { createProgressRows } from './progress.ts';
import { createMainGoal, createSideGoals } from './goalpanel.ts';
import { mainGoal, sideGoals } from './goals.ts';
import type { World, Enemy } from '../../sim/types.ts';

/** prompt: the extraction prompt. onRecord() runs once, when the record of free play falls. */
export function createMissionPanel(world: World, prompt: HTMLElement, onRecord: () => void) {
  const set = createDiff(), best = world.endless ? bestFor(world.map.biome)?.score : undefined;
  const progress = createProgressRows(world), main = createMainGoal(progress.el), sides = createSideGoals();
  const tally = h('div', { class: 'tally' }), notices = h('div', { class: 'notices' }), feed = createFeed(notices, HUD.noticeMax, HUD.noticeLife);
  const el = h('div', { class: 'hud-obj' }, main.el, sides.el, tally, prompt, notices);
  let shownAt = Infinity; // when the player first sat in the mech: the panel stands large for a moment

  function tallyLine() {
    const dead = world.people?.lost, kills = [T.hud.panel.kills(world.stats.kills), dead && T.hud.panel.lost(dead)].filter(Boolean).join(' · ');
    if (!world.endless) return kills;
    const score = endlessScore(world), record = best !== undefined && score > best;
    set('record', record, (value) => { if (value) onRecord(); });
    return [kills, T.hud.panel.score(score.toLocaleString()), record ? T.hud.panel.newRecord : best && T.hud.panel.best(best.toLocaleString())].filter(Boolean).join(' · ');
  }
  return {
    el,
    notice(line: string, kind: string) { feed.push(h('div', { class: `nt ${kind}` }, line), world.time); },
    update() {
      const now = world.time;
      if (world.player.mode !== 'dropping') shownAt = Math.min(shownAt, now);
      set('intro', now < shownAt + OBJECTIVE_UI.intro, (value) => el.classList.toggle('intro', value));
      main.update(mainGoal(world));
      progress.update();
      sides.update(sideGoals(world), now);
      set('tally', tallyLine(), (value) => { tally.textContent = value; });
      feed.update(now);
    },
  };
}

/** How many bosses of each kind are left, but for a kind that `foe` alone is left of. */
function othersLeft(world: World, foe: Enemy) {
  const counts: Record<string, number> = {};
  for (const { type } of foes(world)) counts[type] = (counts[type] ?? 0) + 1;
  return Object.keys(counts).filter((type) => type !== foe.type || counts[type] > 1).map((type) => T.hud.events.bossesLeft(ENEMIES[type].name, counts[type])).join(' · ');
}

/** A bar of the top centre, hidden until it has something to show: show(null), or {name, left (words beside it), share (0..1)}. */
function createTopBar(kind = '') {
  const set = createDiff();
  const name = h('div', { class: 'nm' }), left = h('span', { class: 'left' }), percent = h('span', { class: 'pct' }), bar = h('i', { class: 'hp' }), trail = h('i', { class: 'trail' });
  const el = h('div', { class: `hud-boss ${kind} hidden` }, h('div', { class: 'head' }, name, left, percent), h('div', { class: 'bar' }, trail, bar));
  return {
    el,
    show(what: { name: string; left: string; share: number } | undefined | null) {
      set('on', !!what, (value) => el.classList.toggle('hidden', !value));
      if (!what) return;
      set('name', what.name, (value) => { name.textContent = value; });
      set('left', what.left, (value) => { left.textContent = value; });
      set('hp', Math.round(what.share * 1000) / 10, (value) => {
        bar.style.width = trail.style.width = value + '%'; // the trail follows after a CSS delay
        percent.textContent = `${value.toFixed(1)}%`; // a gun takes tenths, and one wants to see that it does
      });
    },
  };
}

/** The health of the boss the player fights, and how many others are left. */
export function createBossBar() {
  const { el, show } = createTopBar();
  let boss: Enemy | null = null;
  return {
    el,
    update(world: World) {
      boss = foeOf(world, boss);
      show(boss && { name: ENEMIES[boss.type].name, left: othersLeft(world, boss), share: boss.hp / boss.maxHp });
    },
  };
}

/** What is left of the shield that furnaces feed, over the last base, while the player or their strikes are at it or it has just lost a furnace. */
export function createShieldBar() {
  const { el, show } = createTopBar('shield');
  return {
    el,
    update(world: World) {
      const base = world.shielded.find((candidate) => 'takes' in candidate.def && candidate.def.takes && candidate.shield && world.time - candidate.shield.foughtAt < WORLD_HUD.shieldBar);
      show(base?.shield && { name: T.hud.events.baseShield, left: base.lit ? T.hud.events.furnacesLeft(base.lit) : '', share: domeLeft(base.shield) });
    },
  };
}
