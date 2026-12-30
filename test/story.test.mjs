import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Compiler } from 'inkjs/compiler/Compiler';
import { T } from '../src/text/index.ts';
import { createStory } from '../src/story/story.ts';
import { applyMissionResult, factsOf, missionModsFromStory } from '../src/story/consequences.ts';
import { ABILITIES, FINALE, FIRST_LOADOUT, FREE_PARTS, MISSIONS, NIGHT_ORDER, STRIKES, STRIKE_LEVELS, UPGRADES, WEAPONS } from '../src/config/index.ts';
import { keepNight, nightAgain } from '../src/app/replays.ts';
import { LOADOUT_STRIKES, closedStrikes, freeCampaign, kitFor, newCampaign, partsSpent, refundClosed, sellAll, unlockAbility, unlockStrike, unlockWeapon, withFreeParts, fitLevels, nthOf } from '../src/core/campaign/progress.ts';
import { ordersOf } from '../src/ui/orders.ts';
import { CACHE_GAIN, baseReward } from '../src/ui/hud/events/reward.ts';
import { skipTo, skirmishOf } from '../src/app/shortcuts.ts';

const inkOf = (language) => fs.readFileSync(new URL(`../src/text/${language}/story.ink`, import.meta.url), 'utf8');
const json = new Compiler(inkOf('ko')).Compile().ToJson();

function playthrough(seed) {
  let s = seed;
  const rand = () => ((s = (s * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
  const st = createStory(json);
  const missions = [], unlocks = [];
  let ending = false;
  for (let guard = 0; guard < 5000; guard++) {
    const step = st.next();
    if (step.kind === 'end') return { missions, unlocks, ending };
    if (step.kind === 'choices') { st.choose(step.choices[Math.floor(rand() * step.choices.length)].index); continue; }
    if (step.tags.unlock) unlocks.push(step.tags.unlock);
    if (step.tags.ending) ending = true;
    if (step.tags.mission) {
      const id = +step.tags.mission;
      missions.push(id);
      missionModsFromStory(id, st); // must not throw
      applyMissionResult(id, st, { won: true, structureAlive: rand() < 0.6, peopleLost: rand() < 0.5 ? 3 : 0, peopleStruck: rand() < 0.3 ? 3 : 0, trucksSaved: Math.floor(rand() * 7), trucksTotal: 6 });
    }
  }
  assert.fail('Story did not end for seed ' + seed);
}

test('sampled story paths reach the ending in campaign order', () => {
  for (let seed = 1; seed <= 32; seed++) {
    const r = playthrough(seed);
    assert.deepEqual(r.missions, NIGHT_ORDER, `seed ${seed}`);
    assert.ok(r.ending, `seed ${seed}`);
    for (const u of r.unlocks) assert.ok(STRIKES[u], `unknown unlock ${u}`);
    assert.equal(r.unlocks.filter((id) => id === 'sunlance').length, 1, `seed ${seed}: the sunlance is given once, whatever was chosen`);
  }
});

test('the convoy is longer when the station was not held', () => {
  const cars = (defended, held) => {
    const story = createStory(json);
    story.set('defended', defended);
    story.set('n2_held', held);
    return missionModsFromStory(5, story).trucks;
  };
  assert.equal(cars('clinic', true), MISSIONS[5].trucks);
  for (const lost of [cars('clinic', false), cars('generator', true), cars('generator', false)]) assert.ok(lost > MISSIONS[5].trucks);
});

function nextDecision(story) {
  const lines = [];
  for (let i = 0; i < 500; i++) {
    const step = story.next();
    if (step.kind === 'choices') return { choices: step.choices };
    assert.equal(step.kind, 'line');
    if (step.tags.mission) return { night: +step.tags.mission, lines };
    lines.push(step.text);
  }
  assert.fail('No choices or mission reached');
}

test('Echo questions can be skipped or asked once in either order before the convoy', () => {
  const questions = (step) => step.choices.filter((choice) => !choice.tags.default);
  for (const limit of [0, 1, Infinity]) for (const reverse of [false, true]) {
    const story = createStory(json);
    story.goTo('after3');
    let step = nextDecision(story);
    const remaining = new Set(questions(step).map((choice) => choice.text));
    assert.ok(remaining.size);
    for (let asked = 0; remaining.size && asked < limit; asked++) {
      const options = questions(step);
      assert.deepEqual(new Set(options.map((choice) => choice.text)), remaining);
      const choice = options.at(reverse ? -1 : 0);
      story.choose(choice.index);
      remaining.delete(choice.text);
      step = nextDecision(story);
    }
    if (remaining.size) {
      story.choose(step.choices.find((choice) => choice.tags.default).index);
      step = nextDecision(story);
    }
    assert.equal(step.night, 5);
  }
});

test('the morning after night two distinguishes casualties from friendly fire', () => {
  const dawn = (defended, structureAlive, peopleLost, peopleStruck) => {
    const story = createStory(json);
    story.set('defended', defended);
    applyMissionResult(2, story, { won: true, structureAlive, peopleLost, peopleStruck });
    story.goTo('after2');
    return nextDecision(story).lines;
  };
  for (const site of ['clinic', 'generator']) {
    assert.notDeepEqual(dawn(site, true, 0, 0), dawn(site, true, 4, 0));
    for (const held of [true, false]) assert.notDeepEqual(dawn(site, held, 4, 0), dawn(site, held, 4, 2));
  }
});

test('half of the city is dark from the third night on unless the power station was held', () => {
  const dark = (defended, held, night) => {
    const story = createStory(json);
    story.set('defended', defended);
    story.set('n2_held', held);
    return !!missionModsFromStory(night, story).cityDark;
  };
  for (let night = 3; night <= 7; night++) assert.deepEqual([dark('generator', true, night), dark('generator', false, night), dark('clinic', true, night)], [false, true, true]);
  assert.ok(!dark('clinic', true, 2));
});

test('the address shortcuts reach every night and read a free-play place', () => {
  for (let night = 1; night <= 7; night++) assert.ok(skipTo(createStory(json), night, (id) => assert.ok(STRIKES[id], id)), `night ${night}`);
  assert.ok(!skipTo(createStory(json), 9, () => {}));
  const { skirmish, seed } = skirmishOf(new URLSearchParams('skirmish=metro:rain&seed=7'));
  assert.deepEqual([skirmish.biome, skirmish.weather, skirmish.time, skirmish.size, seed], ['metro', 'rain', 'random', 'medium', 7]);
  assert.equal(skirmishOf(new URLSearchParams('')), null);
});

test('a night played again has what it was begun with, or what the story gives by then, and always the same parts', () => {
  const before = globalThis.localStorage, held = new Map();
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (k) => held.get(k) ?? null, setItem: (k, v) => held.set(k, v) } });
  try {
    for (let night = 1; night <= 7; night++) {
      const { campaign, results } = nightAgain(night, json);
      assert.equal(campaign.salvage, FREE_PARTS, `night ${night}`);
      assert.equal(results.recorded, false);
    }
    assert.ok(nightAgain(7, json).campaign.unlocked.includes('sunlance'));
    assert.ok(!nightAgain(2, json).campaign.unlocked.includes('sunlance'));
    const { campaign } = nightAgain(6, json);
    keepNight(6, { ...campaign, salvage: 12, upgrades: { armor: 2 }, storyState: 'long' }, { ...factsOf(createStory(json)), saved: 5 });
    const again = nightAgain(6, json);
    assert.deepEqual([again.campaign.salvage, again.campaign.upgrades, again.campaign.storyState, again.results.mods.escort, again.results.recorded], [FREE_PARTS - 85, { armor: 2 }, null, 20, true]);
    // another result than one's own is for that once: what is remembered stays the story's
    again.results.pick('trucks', '10');
    keepNight(6, again.campaign);
    assert.deepEqual([again.results.mods.escort, nightAgain(6, json).results.mods.escort], [40, 20]);
    keepNight(2, again.campaign);
    assert.equal(nightAgain(2, json).results.recorded, false, 'nor does a night played from the menu become a record');
    assert.equal(nightAgain(7, json).campaign.salvage, FREE_PARTS);
    // the story may have paid more by then: down to the sum, with what was bought as long as that pays for it
    keepNight(6, { ...again.campaign, salvage: 9000 });
    assert.deepEqual(nightAgain(6, json).campaign, again.campaign);
    const all = Object.fromEntries(Object.entries(UPGRADES).map(([id, { costs }]) => [id, costs.length]));
    const levels = Object.fromEntries(Object.keys(STRIKES).map((id) => [id, 3]));
    keepNight(6, { ...again.campaign, salvage: 9000, upgrades: all, strikeLevels: levels, unlocked: [...again.campaign.unlocked, ...LOADOUT_STRIKES], weapons: Object.keys(WEAPONS), abilities: Object.keys(ABILITIES) });
    const greedy = nightAgain(6, json).campaign;
    assert.deepEqual([greedy.salvage, partsSpent(greedy), new Set(greedy.unlocked)], [FREE_PARTS, 0, new Set(again.campaign.unlocked)]);
  } finally {
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: before });
  }
});

test('parts are told of where they are kept: in the story, not in a night played again', () => {
  const story = { missionId: 5 }, again = { missionId: 5, replay: true };
  assert.deepEqual([CACHE_GAIN.salvage(15, again), baseReward({ salvage: 20 }, again)], ['', '']);
  assert.ok(CACHE_GAIN.salvage(15, story) && baseReward({ salvage: 20 }, story));
});

test('giving everything back returns all parts and keeps what the story gave', () => {
  const campaign = newCampaign('normal'), fresh = structuredClone(campaign);
  unlockStrike(campaign, 'sunlance');
  unlockStrike(campaign, 'cluster');
  unlockWeapon(campaign, Object.keys(WEAPONS).find((id) => WEAPONS[id].cost));
  unlockAbility(campaign, 'dash');
  campaign.upgrades.armor = 2;
  campaign.strikeLevels.cluster = 3;
  const bought = campaign.weapons[1], spent = 45 + WEAPONS[bought].cost + 35 + (35 + 50) + (20 + 30 + 50);
  assert.equal(partsSpent(campaign), spent);
  campaign.salvage = 7;
  sellAll(campaign);
  assert.deepEqual(campaign, { ...fresh, salvage: 7 + spent, unlocked: [...fresh.unlocked, 'sunlance'] });
  assert.equal(partsSpent(campaign), 0);
});

test('a night that closes a strike gives back what went into it, once, however often it is begun; nights played again keep theirs', () => {
  const paid = STRIKE_LEVELS.costs[0] + STRIKE_LEVELS.costs[1], had = { squad: 2, barrage: 1 };
  let campaign = { ...newCampaign('normal'), salvage: 5, strikeLevels: { ...had } };
  const whole = campaign.salvage + partsSpent(campaign), sum = () => campaign.salvage + partsSpent(campaign);
  refundClosed(campaign, 6);
  assert.deepEqual([campaign.salvage, campaign.strikeLevels, campaign.refunds], [5, had, {}]);
  const sixth = structuredClone(campaign);
  for (let i = 0; i < 3; i++) { // begun, lost, and once more after the page was closed
    refundClosed(campaign, 7);
    assert.deepEqual([campaign.salvage, campaign.strikeLevels, campaign.refunds, sum()], [5 + paid, { barrage: 1 }, { squad: paid }, whole]);
    campaign = JSON.parse(JSON.stringify(campaign));
  }
  assert.deepEqual(campaign.loadout, FIRST_LOADOUT);
  assert.deepEqual(ordersOf(7, undefined, campaign.refunds).limits, [[STRIKES.squad.name, T.orders.closed(paid)]]);
  assert.deepEqual(ordersOf(7).limits, [[STRIKES.squad.name, T.orders.closed()]]);
  const again = withFreeParts(sixth);
  refundClosed(again, 6);
  assert.deepEqual([again.salvage + partsSpent(again), again.strikeLevels], [FREE_PARTS, had]);
  const last = withFreeParts(campaign);
  refundClosed(last, 7);
  assert.deepEqual([last.salvage + partsSpent(last), last.refunds], [FREE_PARTS, {}]);
  sellAll(last);
  assert.equal(last.salvage, FREE_PARTS);
  for (const id of closedStrikes(7)) assert.ok(!STRIKES[id].cost, 'its price would have to come back too');
});

test('a campaign from the storage has no more levels of an upgrade than there are', () => {
  const kept = { ...newCampaign('normal'), upgrades: { armor: 9, uplink: 1 } };
  assert.deepEqual(fitLevels(kept).upgrades, { armor: UPGRADES.armor.costs.length, uplink: 1 });
});

test('a free mode starts as a new campaign with parts, and keeps what they pay for', () => {
  const fresh = freeCampaign(null, 'hard'), start = newCampaign('hard');
  assert.deepEqual({ ...fresh, seed: 0 }, { ...start, seed: 0, salvage: FREE_PARTS, unlocked: fresh.unlocked });
  assert.deepEqual(new Set(fresh.unlocked), new Set([...start.unlocked, 'sunlance']));
  assert.deepEqual(kitFor(fresh).abilities, []);
  const last = structuredClone(fresh);
  unlockStrike(last, 'cluster');
  unlockWeapon(last, 'autocannon');
  Object.assign(last, { difficulty: 'normal', strikeLevels: { cluster: 3, sentry: 1 }, salvage: 0 });
  assert.deepEqual(freeCampaign(structuredClone(last), 'hard'), { ...last, salvage: FREE_PARTS - WEAPONS.autocannon.cost - STRIKES.cluster.cost - 100 - 20 });
});

test('every campaign mission has its position in the night order', () => {
  assert.deepEqual(NIGHT_ORDER.slice().sort(), Object.keys(MISSIONS).map(Number).filter(Boolean));
  NIGHT_ORDER.forEach((night, index) => assert.equal(nthOf(night), index + 1));
});

test('the final briefing distinguishes a full return, a shortage and no survivors', () => {
  const briefing = (machinesLeft) => {
    const story = createStory(json);
    applyMissionResult(6, story, { won: true, machinesLeft });
    story.goTo('after6');
    return nextDecision(story).lines;
  };
  const full = FINALE.returned.reserve;
  const short = { ...full, trooper: full.trooper - 1 };
  assert.notDeepEqual(briefing(full), briefing(short));
  assert.notDeepEqual(briefing(short), briefing({}));
});
