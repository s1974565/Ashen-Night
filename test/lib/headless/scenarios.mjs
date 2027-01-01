// What dev-headless.mjs plays: each scenario is one visit to the page, on its own. `page`: what openPage() gets; run(player, note) plays
// it with the hands of player.mjs and throws where the game does not go on; note(text) goes into the report.
import fs from 'node:fs';
import { Compiler } from 'inkjs/compiler/Compiler';
import { skipTo } from '../../../src/app/shortcuts.ts';
import { BASES, CONVOY, FIRST_WEAPON, FREE_PARTS, GAME, HORDE, MISSIONS, NIGHT_ORDER, PROJECT, SETTINGS as OPTIONS, STRIKES, STRIKE_LEVELS } from '../../../src/config/index.ts';
import { LOADOUT_STRIKES, newCampaign, partsSpent, picksLeft, slotsOn, takenTo, unlockStrike } from '../../../src/core/campaign/progress.ts';
import { launchStrike } from '../../../src/sim/calls.ts';
import { createStory } from '../../../src/story/story.ts';
import { T, language, setLanguage } from '../../../src/text/index.ts';
import { TRIAL } from '../../../trial.mjs';
import { codeInputs } from './player.mjs';

setLanguage(process.env.GAME_LANGUAGE ?? 'ko');

export const SETTINGS = OPTIONS.storageKey;
const SAVE = GAME.saveKey, FINISHED = `${SAVE}:finished`, REPLAYS = `${SAVE}:replay`;
const OLD_SAVE = 'ashen-night-save-v2';
const ALL_MODES = { storage: { [FINISHED]: true } }; // the modes beside the story are open
const COARSE = 1 / 12; // s a frame stands for where the time only has to pass
const SHOT = { first: 20, every: 3, radius: 60, damage: 1e6 }; // the blasts that clear the field: s until the first, between two, how hard
const LAPSE = 720;
// When the guns hold through every deadline, Echo and fleet relief can push dawn past 740 s.
const FINALE_LAPSE = 810;
const BEFORE_DAWN = HORDE.lead + 2; // s left on a night's clock after the jump: the whole last horde comes
const BARRAGE = 'DURD';
const LAST_NIGHT = 7;
const NEWER = '999.0.0'; // a version later than any
const UPGRADES = { armor: 2, cannon: 1, uplink: 1 };
const CROWD = { settle: 4, seconds: 8, topUp: 60, count: +(process.env.CROWD || 600), finale: process.env.CROWD_NIGHT === '7' };

const check = (ok, what) => { if (!ok) throw new Error(`expected ${what}`); };
const heading = (g, words) => g.all('h2').some((el) => el.textContent.includes(words));
const showing = (g, words) => g.until(`the heading "${words}"`, () => heading(g, words));
/** What the title says of a newer version, once it does. */
const newerLine = (g) => g.all('.newer').find((el) => !el.classList.contains('hidden'));
/** While figures build up a press only finishes that. */
const figuresStand = (g) => g.until('the figures of the results', () => !g.all('.results.building').length);
function inMission(g) {
  const { missionId, time, enemies, stats } = g.world();
  return `${missionId}: ${time.toFixed(0)} s, ${enemies.length} enemies, ${stats.kills} kills`;
}

/** Everything the seat offers, within half a minute; the strike is thrown with the fire button. */
const HANDS = [
  { at: 0.2, press: 'KeyW', for: 3 }, { at: 0.5, look: [500, 0], for: 1 }, { at: 1.5, look: [-300, -60], for: 1 }, { at: 1, press: 'left', for: 2 },
  { at: 3, press: 'right' }, { at: 3.4, press: 'KeyD', for: 2 }, { at: 4, press: 'ShiftLeft' }, { at: 4.6, press: 'KeyS', for: 1 },
  { at: 5, press: 'Space' }, { at: 5.6, press: 'KeyA', for: 1.5 }, { at: 6, press: 'Space', for: 0.6 },
  ...codeInputs(7, BARRAGE), { at: 8, press: 'left' }, { at: 9, press: 'Tab', for: 1 },
  ...codeInputs(10.5, 'UU'), { at: 11, press: 'KeyX' }, { at: 11.5, press: 'KeyM', for: 0.5 }, { at: 12, press: 'left', for: 4 }, { at: 12, look: [120, 0], for: 6 },
];

/** The convoy follows the player, so one that has it goes ahead of it on its road. */
function leadOn({ convoy, dawn, player }) {
  if (!convoy || dawn) return;
  const { pts, cum } = convoy.road, k = cum.findIndex((s) => s > convoy.lead + CONVOY.drive.follow.far), [x, y] = pts.at(k);
  Object.assign(player, { x: Math.min(x, CONVOY.arena[0] - 60), y });
}

/** Once the last nest of the canyon is gone they stand before the house that the signal comes from. */
function lookInto({ signal: s, player }) {
  if (s?.state === 'open') Object.assign(player, { x: s.x, y: s.y });
}

/** The fleet waits for its beacon, and the night with it. */
function signalFleet(world) {
  const { fleet, player: { x, y } } = world;
  if (fleet?.firing && !fleet.called) launchStrike(world, 'armada', x, y - 600, 0, -1);
}

/** Lets the battle run in coarse steps with the player unhurt and the field cleared now and then, until ready(world) or the night is over. */
async function lapse(g, ready = () => false) {
  const limit = g.world().finale ? FINALE_LAPSE : LAPSE;
  let blast = SHOT.first;
  const played = await g.play(limit, { dt: COARSE, each: (world) => {
    if (ready(world)) return true;
    world.player.hp = world.player.maxHp;
    leadOn(world);
    lookInto(world);
    signalFleet(world);
    if ((blast -= COARSE) > 0) return false;
    blast = SHOT.every;
    for (const e of [...world.enemies]) g.app().explode(e.x, e.y, SHOT.radius, SHOT.damage);
    return false;
  } });
  check(played < limit, `an end of the night within ${limit} s`);
}

/** From a running night to its results, with the figures standing; a night that ends by the clock is moved close to its dawn first. */
async function toDawn(g, note) {
  const world = g.world(), { duration } = world.mission;
  if (duration) world.time = Math.max(world.time, duration - BEFORE_DAWN);
  let most = 0;
  g.page.counts.linked.length = 0;
  await lapse(g, (w) => { most = Math.max(most, w.enemies.length); return w.dawn; });
  note(`dawn of ${inMission(g)}, at most ${most} at once`);
  if (world.lullaby) check(world.lullaby.state === 'beaten', 'Echo to have sung before dawn'), note('Echo sang');
  await goHome(g, note);
  if (g.page.counts.linked.length) note(`compiled in the battle: ${[...new Set(g.page.counts.linked)].join(', ')}`);
  await showing(g, T.screens.results.title);
  await figuresStand(g);
}

/** Where a carrier takes the player home: wait for it, stand under it, ride up. */
async function goHome(g, note) {
  if (!g.world().mission.lift) return lapse(g);
  await lapse(g, ({ lift }) => lift?.state === 'waiting');
  const { player, lift } = g.world();
  check(player.mode === 'mech' || player.mode === 'pilot', `somebody to take home, not ${player.mode}`);
  Object.assign(player, { x: lift.x, y: lift.y, vx: 0, vy: 0 });
  note(`the carrier takes ${player.mode} home`);
  return lapse(g);
}

/** Break the shield over a gate of the swarm's or a base as soon as it can be hurt. */
async function breakShield(g, owner) {
  await lapse(g, () => !owner.shield.locked); // until the lull after the wall before is over
  const { x, y, hp } = owner.shield;
  g.app().explode(x, y, SHOT.radius, (hp * 1.1) / BASES.shield.blast);
  await lapse(g, () => !owner.shield);
}

/** Blow up the furnaces of a gate of the swarm's, once its shield is down, or of the last base, whose own stand outside of it, one after the other, with the player unhurt. */
async function putOut(g, owner) {
  const { furnaces } = owner, each = ({ player }) => { player.hp = player.maxHp; };
  if (owner.shield && furnaces[0].sheltered) await breakShield(g, owner);
  await lapse(g, () => !furnaces[0].screened);
  for (const { x, y } of furnaces) {
    g.app().explode(x, y, SHOT.radius, SHOT.damage);
    await g.play(1, { each });
  }
}

/** Pause with the key, look into both sub-screens, go on. */
async function pauseAndBack(g) {
  g.key('KeyP');
  await showing(g, T.screens.pause.title);
  await g.press(T.screens.controls);
  await g.press(T.screens.close);
  await g.press(T.screens.settings);
  await g.press(T.screens.done);
  await g.press(T.screens.perf.copy);
  await g.until('the copied record', () => g.page.copied);
  const { time } = g.world();
  await g.play(0.5);
  check(g.world().time === time, 'a paused world to stand still');
  await g.press(T.screens.pause.resume);
  await g.until('the seat after the pause', () => g.app().input.state.locked);
}

function buyEverything(g) {
  let n = 0;
  const priced = () => g.all('.card .btn').find((b) => !b.disabled && b.textContent.includes(T.screens.prep.price('')));
  for (let buy; n < 60 && (buy = priced()); n++) g.click(buy);
  return n;
}

/** Every control of the settings screen, there and back. */
async function turnEverything(g) {
  await g.press(T.screens.settings);
  await showing(g, T.screens.settings);
  for (const input of g.all('.set-row input')) {
    if (input.getAttribute('type') === 'checkbox') {
      for (const checked of [!input.checked, input.checked]) { input.checked = checked; g.page.dispatch(input, 'change'); }
    } else {
      const { value } = input;
      for (const v of [input.getAttribute('min'), input.getAttribute('max'), value]) { input.value = v; g.page.dispatch(input, 'input'); }
    }
  }
}

async function continueSave(g, note, upgrades) {
  await g.press(T.screens.title.resume);
  await g.readTo(T.screens.drop);
  const same = Object.entries(upgrades).every(([id, level]) => g.app().campaign.upgrades[id] === level);
  check(same, `the upgrades ${JSON.stringify(upgrades)}, not ${JSON.stringify(g.app().campaign.upgrades)}`);
  await g.press(T.screens.drop);
  await g.drop();
  check(g.world().cannonMult > 1, 'the better cannon in the battle');
  await g.play(3, { inputs: HANDS });
  note(inMission(g));
  await toDawn(g, note);
  const { upgrades: kept } = JSON.parse(localStorage.getItem(SAVE));
  check(Object.entries(upgrades).every(([id, level]) => kept[id] === level), 'the upgrades in the save after the night');
  await g.press(T.screens.next);
}

/** Night `n` is lost with what was to be held, `held(world)`: the battle goes on for a while with the player at the controls, then the screen says with what, and one tries again. */
const loss = (n, held) => ({
  page: { query: `night=${n}` },
  async run(g, note) {
    if (n > 1) await g.press(T.screens.drop);
    await g.drop();
    await g.play(6, { inputs: HANDS });
    const world = g.world(), { time } = world;
    for (const s of held(world)) {
      s.hp = 0;
      if (s.kind) world.events.emit('structureDown', { x: s.x, y: s.y, kind: s.kind, name: s.name });
    }
    await g.play(Math.min(...Object.values(GAME.aftermath)) - 1, { inputs: HANDS });
    check(world.status === 'lost' && world.time > time + 3 && !g.text('h2'), 'the battle to go on');
    note(`${world.lost}: ${g.text('.hud-radio')}`);
    await g.until('the end', () => g.button(T.screens.fail.retry));
    check(g.text('h2') === T.screens.fail.lost[world.lost], 'the title to say what fell');
    await g.press(T.screens.fail.retry);
    await g.until('the night again', () => g.button(T.screens.drop) || g.all('.loading').length);
  },
});

/** Night `n` from its own address to the next one's preparation, or to the ending. */
const night = (n) => ({
  page: { query: `night=${n}` },
  async run(g, note) {
    await g.until('the shop', () => g.button(T.screens.drop));
    note(`bought ${buyEverything(g)}`);
    await g.press(T.screens.drop);
    await g.drop();
    await g.play(4, { inputs: HANDS });
    await toDawn(g, note);
    await g.press(T.screens.next);
    if (n < LAST_NIGHT) return g.readTo(T.screens.drop, n % 3);
    await g.readTo(T.screens.toTitle);
    await g.press(T.screens.toTitle);
    await g.until('the title', () => g.button(T.screens.title.start));
    check(g.button(T.screens.freePlay), 'the other modes to be open after the ending');
    return check(!g.button(T.screens.title.resume), 'no save to go on with after the ending');
  },
});

/** The whole story in one visit, from the title to the ending: at every choice the answer number `answer`, all parts spent before every night. */
const campaign = (answer) => ({
  limit: 1800,
  async run(g, note) {
    const said = [], before = T.screens.drop;
    const read = async (words) => {
      await g.readTo(words, answer);
      const { mods } = g.app();
      said.push(JSON.stringify(mods ?? {}));
    };
    await g.press(T.screens.title.start);
    await g.press(T.screens.difficulties.normal);
    for (const n of NIGHT_ORDER) {
      const first = n === NIGHT_ORDER[0];
      await read(first ? null : before);
      const { campaign: { salvage } } = g.app();
      note(`night ${n}: ${salvage} parts, bought ${buyEverything(g)}, ${said.at(-1)}`);
      if (!first) await g.press(before);
      await g.drop();
      check(g.world().missionId === n, `night ${n}, not ${g.world().missionId}`);
      await g.play(4, { inputs: HANDS });
      await toDawn(g, note);
      await g.press(T.screens.next);
    }
    await g.readTo(T.screens.toTitle, answer);
    check(g.text('.title-wrap .title') === T.screens.ending.end, 'the ending');
    await g.press(T.screens.toTitle);
    await g.until('the title', () => g.button(T.screens.title.start));
    check(!g.button(T.screens.title.resume), 'no save to go on with after the ending');
  },
});

/** A campaign as the game stores it with `night` about to begin. Its `print` is not the page's: the story goes on by its knots (story/resume.ts). */
function savedAt(night, more = {}) {
  const ink = fs.readFileSync(new URL('../../../src/text/ko/story.ink', import.meta.url), 'utf8');
  const campaign = { ...newCampaign('normal'), print: 0, pendingMission: night, ...more }, story = createStory(new Compiler(ink).Compile().ToJson());
  skipTo(story, night, (id) => unlockStrike(campaign, id));
  return { ...campaign, storyState: story.save() };
}

const goOn = (night, more) => ({
  get page() { return { storage: { [SAVE]: savedAt(night, { ...more, upgrades: UPGRADES }) } }; }, // made when it is played, not for the list
  run: (g, note) => continueSave(g, note, UPGRADES),
});

export const SCENARIOS = {
  /** For somebody who has only played before the key of the saves was raised: a new game, with everything locked. */
  menus: {
    page: { released: NEWER, storage: { [OPTIONS.benchmarkKey]: false, [OLD_SAVE]: { pendingMission: 5, storyState: '{}' }, [`${OLD_SAVE}:finished`]: true } },
    async run(g, note) {
      await g.press(T.screens.story.skip);
      check(localStorage.getItem(OPTIONS.benchmarkKey) === 'true', 'the performance offer to be dismissed for future visits');
      await g.until('the story on the title', () => g.button(T.screens.title.start));
      check(!g.button(T.screens.title.resume), 'nothing to go on with');
      check(g.all('.modes .btn').length === 2 && g.all('.modes .btn').every((b) => b.disabled), 'the other modes to be locked');
      await g.until('word of the newer version', () => newerLine(g)?.textContent.includes(NEWER));
      check(newerLine(g).querySelectorAll('a')[0].getAttribute('href') === PROJECT.play, 'a link to the newest version');
      await g.press(T.screens.credits.title);
      await showing(g, T.screens.credits.title);
      const { repository, play, license, notices } = PROJECT, links = g.all('.credits a').map((a) => a.getAttribute('href'));
      for (const address of [repository, play, license.address, notices]) check(links.includes(address), `a link to ${address}`);
      await g.press(T.screens.close);
      await g.press(T.screens.controls);
      await g.press(T.screens.close);
      await turnEverything(g);
      await g.press(T.screens.benchmark.auto);
      await g.press(T.screens.back);
      await showing(g, T.screens.settings);
      const all = g.all('.set-row').find((row) => row.textContent.includes(T.screens.options.allModes)).querySelectorAll('input')[0];
      all.checked = true;
      g.page.dispatch(all, 'change');
      await g.press(T.screens.done);
      await g.press(T.screens.freePlay);
      for (const pick of await g.until('the options', () => (g.all('.seg .btn').length ? g.all('.seg .btn') : null))) g.click(pick);
      await g.press(T.screens.free.reroll);
      await g.press(T.screens.pickLoadout);
      const chosen = g.all('.card.sel').length;
      g.all('.card.sel')[0].focus();
      g.key('Space');
      check(g.all('.card.sel').length === chosen - 1, 'a strike put down by keyboard');
      check(!g.button(T.screens.drop) && g.all('.btn.waits')[0].textContent.includes(T.screens.prep.pickMore(1)), 'no drop with a slot left empty');
      g.key('Space');
      check(g.button(T.screens.drop) && !g.all('.waits').length, 'the drop once every slot is filled');
      await g.press(T.screens.back);
      await g.press(T.screens.back);
      await g.press(T.screens.replay);
      await g.press(MISSIONS[6].title);
      await g.until('the shop', () => g.button(T.screens.drop));
      check(g.button(T.screens.back), 'a way back from a night played again');
      await g.press(T.screens.back);
      await g.press(T.screens.back);
      await g.press(T.screens.title.start);
      await g.press(T.screens.back);
      await g.press(T.screens.title.start);
      await g.press(T.screens.difficulties.story);
      note(`${await g.readTo(null, 1)} presses to the first night, which loads at once`);
    },
  },

  /** The trial page (build.mjs --trial), beside a save of the game: every night can be begun at once with nothing bought and parts for all there is, and it stores under keys of its own. */
  trial: {
    trial: true,
    get page() { return { released: NEWER, storage: { [SAVE]: savedAt(4) } }; },
    async run(g, note) {
      const kept = new Set(), { setItem } = localStorage;
      localStorage.setItem = (key, value) => { kept.add(key); setItem(key, value); };
      await g.until('the story on the title', () => g.button(T.screens.title.start));
      check(document.title === TRIAL.titles[language], `the title of the trial page, not ${document.title}`);
      check(g.all('.modes .btn').every((b) => !b.disabled), 'every mode to be open');
      check(!newerLine(g), 'no word of a newer version on the trial page');
      await g.press(T.screens.replay);
      for (const n of NIGHT_ORDER) {
        await g.press(MISSIONS[n].title);
        await g.until('the shop', () => g.button(T.screens.drop));
        const { campaign: mech } = g.app();
        check(g.all('.stock b')[1].textContent === `${takenTo(n, mech).length}/${slotsOn(n)}`, `the strikes of night ${n} and how many it lets in, not ${g.all('.stock b')[1].textContent}`);
        check(picksLeft(n, mech) === 0, `all available strikes equipped up to the slot limit on night ${n}`);
        check(!partsSpent(mech) && !mech.abilities.length && mech.weapons.join() === FIRST_WEAPON, `nothing bought before night ${n}`);
        if (n === NIGHT_ORDER[0]) {
          const { salvage } = mech, bought = buyEverything(g);
          const unequipped = LOADOUT_STRIKES.length - takenTo(n, mech).length;
          const upgrades = unequipped * STRIKE_LEVELS.costs.reduce((sum, price) => sum + price, 0);
          note(`${salvage} parts, bought ${bought}, ${mech.salvage} left`);
          check(mech.salvage === upgrades, `as many left as the upgrades of the strikes that stay behind cost, ${upgrades}`);
        }
        await g.press(T.screens.back);
      }
      await g.press(T.screens.back);
      await g.press(T.screens.title.start);
      await g.press(T.screens.difficulties.normal);
      await g.readTo(null);
      check(g.app().campaign.salvage === 0, 'a new game without parts');
      check(kept.size > 1 && [...kept].every((key) => key.startsWith(TRIAL.stored)), `keys of its own, not ${[...kept].join(', ')}`);
    },
  },

  /** A night won twice from the title, begun with more parts than there are to have, beside a save that must stay as it is. */
  replay: {
    get page() { return { storage: { [FINISHED]: true, [SAVE]: savedAt(4), [REPLAYS]: { 3: { campaign: savedAt(3, { upgrades: UPGRADES, salvage: 9000 }), mods: {} } } } }; },
    async run(g, note) {
      await g.until('the title', () => g.button(T.screens.replay));
      const saved = () => localStorage.getItem(SAVE), before = saved();
      await g.press(T.screens.replay);
      const begin = async () => {
        await g.press(MISSIONS[3].title);
        await g.until('the shop', () => g.button(T.screens.drop));
      };
      const win = async () => {
        await g.press(T.screens.drop);
        await g.drop();
        await toDawn(g, note);
        check(!g.all('.results .gain').length, 'no parts promised that are not kept');
        await g.press(T.screens.next);
        await g.until('the nights', () => g.button(MISSIONS[7].title));
      };
      const total = () => g.app().campaign.salvage + partsSpent(g.app().campaign);
      await begin();
      check(total() === FREE_PARTS, `${FREE_PARTS} parts in all, not ${total()}`);
      await g.press(T.screens.prep.reset);
      const { salvage } = g.app().campaign, bought = buyEverything(g), left = g.app().campaign.salvage;
      check(bought > 0 && left < salvage, 'something bought');
      await g.press(T.screens.prep.reset);
      check(g.app().campaign.salvage === salvage, `the ${salvage} parts back, not ${g.app().campaign.salvage}`);
      check(g.all('.stock b')[0].textContent === String(salvage), 'the parts in the bar at the top');
      note(`bought ${bought}, gave it back, bought ${buyEverything(g)}`);
      const kept = g.app().campaign.salvage;
      for (let wins = 1; wins <= 2; wins++) {
        await win();
        await begin();
        check(g.app().campaign.salvage === kept && total() === FREE_PARTS, `${kept} parts left after win ${wins}, not ${g.app().campaign.salvage}`);
      }
      check(saved() === before, 'the save of the story to stay as it was');
    },
  },

  night1: {
    async run(g, note) {
      await g.press(T.screens.title.start);
      await g.press(T.screens.difficulties.normal);
      await g.readTo(null);
      check(!g.button(T.screens.drop), 'no preparation before the first night');
      await g.drop();
      const { x, y } = g.world().player;
      await g.play(20, { inputs: HANDS });
      const { player, stats } = g.world();
      check(Math.hypot(player.x - x, player.y - y) > 50, 'the player to have walked');
      check(stats.strikesCalled > 0, 'a strike called by its code');
      note(inMission(g));
      await pauseAndBack(g);
      await g.play(4, { inputs: HANDS });
      await toDawn(g, note);
      await g.press(T.screens.next);
      await g.readTo(T.screens.drop);
      check(g.app().campaign.salvage > 0, 'the parts of the night');
      note(`${g.app().campaign.salvage} parts, bought ${buyEverything(g)}; met ${g.all('.foe').map((foe) => foe.textContent).join(', ')}`);
      await g.press(T.screens.drop);
      await g.drop();
      await g.play(4, { inputs: HANDS });
      note(inMission(g));
    },
  },

  'campaign-a': campaign(0), 'campaign-b': campaign(1), // both places of the second night
  night2: night(2), night3: night(3), night4: night(4), night5: night(5), night6: night(6), night7: night(7),

  'lost-dam': loss(4, (world) => { world.defence.index = world.defence.stands.length - 1; return world.defence.stands.at(-1).sites; }),
  'lost-refuge': loss(1, ({ structures }) => [structures[0]]),
  'lost-convoy': loss(5, ({ trucks }) => trucks),

  /** Falling, trying again an easier way, and leaving in the middle. */
  lost: {
    get page() { return { storage: { [SAVE]: savedAt(2) } }; },
    async run(g, note) {
      await g.press(T.screens.title.resume);
      await g.press(T.screens.drop);
      await g.drop();
      await g.play(120, { dt: COARSE, each: (world) => {
        world.reinforce = 0;
        g.app().explode(world.player.x, world.player.y, SHOT.radius, SHOT.damage);
      } });
      await g.press(T.screens.fail.ease);
      await g.press(T.screens.drop);
      await g.drop();
      check(g.app().campaign.difficulty === 'story', 'the easier difficulty');
      await g.play(2, { inputs: HANDS });
      note(inMission(g));
      g.key('KeyP');
      await g.press(T.screens.pause.restart);
      await g.press(T.screens.drop);
      await g.drop();
      g.key('KeyP');
      await g.press(T.screens.toTitle);
      await g.press(T.screens.title.resume);
      await g.until('the shop', () => g.button(T.screens.drop));
      check(g.app().campaign.difficulty === 'story', 'the easier difficulty to have been kept');
    },
  },

  skirmish: {
    page: { query: 'skirmish=metro:storm&seed=7' },
    async run(g, note) {
      await g.drop();
      await g.play(12, { inputs: HANDS });
      let wave = 0, picks = 0, asked = 0;
      await lapse(g, (world) => {
        wave = world.endless.wave;
        if (world.picks && world.time - asked > 1) { asked = world.time; picks++; g.key(`Digit${1 + (picks % 3)}`); }
        if (world.canExtract) g.key('KeyV');
        const { extract, player } = world;
        if (extract) Object.assign(player, { x: extract.x, y: extract.y });
        return false;
      });
      note(`wave ${wave}, ${picks} perks picked`);
      await showing(g, T.screens.results.title);
      await figuresStand(g);
      check(picks > 0, 'a perk to pick');
      await g.press(T.screens.results.samePlace);
      await g.drop();
      await g.play(4, { inputs: HANDS });
      note(inMission(g));
    },
  },

  /** Free play from its own screen, left and taken up again: the map of the preview is the one that is played. */
  freeplay: {
    page: ALL_MODES,
    async run(g, note) {
      for (let i = 0; i < 2; i++) {
        await g.press(T.screens.freePlay);
        await g.press(T.screens.pickLoadout);
        if (!i) check(buyEverything(g) > 10, 'parts for many upgrades');
        await g.press(T.screens.drop);
        await g.drop();
        const { cannonMult, arsenal, abilities } = g.world();
        check(cannonMult > 1 && arsenal.barrage.count > STRIKES.barrage.count && abilities.has('dash'), 'what was bought in the battle, and remembered');
        await g.play(4, { inputs: HANDS });
        note(inMission(g));
        g.key('KeyP');
        await g.press(T.screens.toTitle);
      }
      await g.until('the title', () => g.button(T.screens.title.start));
    },
  },

  /** The gates of night 4, lost line by line: the fall back, the door that waits, and what is left at dawn. */
  defence: {
    page: { query: 'night=4' },
    async run(g, note) {
      await g.until('the shop', () => g.button(T.screens.drop));
      await g.press(T.screens.drop);
      await g.drop();
      await g.until('the two gates of the first line on the HUD', () => g.all('.gate').length === 2);
      await g.play(12, { inputs: HANDS });
      note(inMission(g));
      for (let line = 1; line < 3; line++) {
        const { defence, events } = g.world(), site = defence.stands[defence.index].sites[0];
        site.hp = 0;
        events.emit('structureDown', { x: site.x, y: site.y, kind: site.kind, name: site.name });
        await g.play(2);
        check(defence.phase === 'fallback', 'a fall back to the next line');
        defence.t = 100;
        const { rally: [x, y], player } = g.world();
        Object.assign(player, { x, y }); // the door waits for whoever is still outside
        await lapse(g, (world) => world.defence.phase === 'hold');
        await g.play(2);
        check(defence.index === line, `the line ${line + 1} to be held`);
      }
      const { defence } = g.world(); // the last line may fall too with nobody at the controls
      await toDawn(g, note);
      check(g.text('.figure.main').includes(`${defence.stands.length - 1 - defence.index} / 3`), 'the lines that still stand on the results');
    },
  },

  /** The breakthrough of night 6: the first wall by its middle gate, the held map before and after, then on to the base. */
  breach: {
    page: { query: 'night=6' },
    async run(g, note) {
      await g.until('the bases explained', () => g.text('.base-guide').includes(BASES.sizes.large.label));
      await g.press(T.screens.drop);
      await g.drop();
      await g.until('the walls on the HUD, three gates and two nests before the first', () => g.all('.wall[data-state="now"] .n').map((n) => n.textContent).join() === '3/3,2/2');
      await g.play(12, { inputs: HANDS });
      const { breach } = g.world(), { lines, base } = breach;
      await putOut(g, lines[0].gates[1]);
      check(breach.index === 1, 'the first wall to fall');
      await g.until('the lull on the HUD', () => g.text('.goal').includes(T.hud.goals.regroup));
      await g.play(3, { inputs: [{ at: 0.5, press: 'Tab', for: 2 }] });
      check(g.all('.wall[data-state="now"] .n')[0].textContent === '2/2' && g.all('.wall[data-state="past"]').length === 1, 'the second wall, the first ticked off');
      for (const { gates } of lines.slice(1)) await putOut(g, gates[0]);
      await lapse(g, () => g.text('.goal').includes(T.hud.goals.baseFurnaces) && !base.furnaces[0].screened);
      await putOut(g, base);
      check(!base.core.screened, 'the core laid bare');
      if (base.shield) await breakShield(g, base);
      note(`through three walls: ${inMission(g)}`);
      await g.play(2);
      await toDawn(g, note);
      check(g.text('.figure.main').includes('3 / 3'), 'three walls on the results');
    },
  },

  'save-pending': goOn(4), 'save-won': goOn(3, { pendingMission: null }), // left before a night, and after one

  /** The other presets in the middle of a battle, and a graphics context that goes and comes back. */
  quality: {
    page: { query: 'night=1', storage: { [SETTINGS]: { quality: 'high' } } },
    async run(g, note) {
      await g.drop();
      await g.play(3, { inputs: HANDS });
      for (const name of [T.screens.options.qualities.low, T.screens.options.qualities.medium]) {
        g.key('KeyP');
        await g.press(T.screens.settings);
        await g.press(name);
        await g.press(T.screens.done);
        await g.press(T.screens.pause.resume);
        await g.until('the seat', () => g.world() && g.app().input.state.locked);
        await g.play(2, { inputs: HANDS });
        note(`${name}: ${g.app().renderer.stats().calls} draws`);
      }
      const lose = g.page.ids.game.getContext('webgl2').getExtension('WEBGL_lose_context');
      lose.loseContext();
      await g.play(0.3);
      lose.restoreContext();
      await g.press(T.screens.pause.resume); // draws the scene anew and asks again, because the seat needs a click
      await showing(g, T.screens.pause.title);
      await g.press(T.screens.pause.resume);
      await g.until('the seat', () => g.world() && g.app().input.state.locked);
      await g.play(2, { inputs: HANDS });
      note(`after the lost context: ${inMission(g)}`);
    },
  },

  /** What a frame costs the processor with CROWD machines about; nothing is checked, so that only the game is measured. */
  crowd: {
    page: {
      query: CROWD.finale ? 'night=7' : 'night=1', checks: false,
      storage: { [SETTINGS]: process.env.CROWD_QUALITY ? { quality: process.env.CROWD_QUALITY } : {} },
    },
    async run(g, note) {
      if (CROWD.finale) await g.press(T.screens.drop);
      await g.drop();
      const world = g.world(), { page } = g;
      const firstFrame = page.frames;
      const keep = () => {
        world.player.hp = world.player.maxHp;
        if (CROWD.finale || (page.frames - firstFrame) % CROWD.topUp || world.enemies.length >= CROWD.count) return;
        world.mission.events.push({ t: world.time, spawn: 'mite', count: CROWD.count - world.enemies.length, at: 'front' });
      };
      if (CROWD.finale) await g.play(120, { dt: COARSE, each: keep });
      await g.play(CROWD.settle, { each: keep });
      Object.assign(page.counts, { calls: 0, instances: 0, triangles: 0, uploadBytes: 0 });
      const costs = [], alive = [];
      await g.play(CROWD.seconds, { inputs: [{ at: 0, press: 'left', for: CROWD.seconds }], each: () => { keep(); costs.push(page.cost); alive.push(world.enemies.length); } });
      const n = costs.length, mean = (list) => list.reduce((sum, v) => sum + v, 0) / n, ranked = [...costs].sort((a, b) => a - b);
      const { sections } = g.app().perf.snapshot(), { calls, instances, triangles } = page.counts;
      note(`${mean(alive).toFixed(0)} enemies: ${mean(costs).toFixed(2)} ms a frame (a tenth under ${ranked[Math.floor(n / 10)].toFixed(2)}, half under ${ranked[n >> 1].toFixed(2)}, 95% under ${ranked[Math.floor(n * 0.95)].toFixed(2)})`);
      note(Object.entries(sections).map(([name, { avg }]) => `${name} ${avg.toFixed(2)}`).join(', ') + ' ms');
      note(`${world.tide?.left ?? 0} in the tide, ${Math.round(page.counts.uploadBytes / n)} bytes of buffer updates per frame`);
      note(`${(calls / n).toFixed(0)} draws, ${(instances / n).toFixed(0)} instances, ${(triangles / n / 1e6).toFixed(2)}M triangles a frame`);
    },
  },
};
