import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Compiler } from 'inkjs/compiler/Compiler';
import { createStory } from '../src/story/story.ts';
import { applyMissionResult, factsOf, missionModsFromStory } from '../src/story/consequences.ts';
import { ABILITIES, FREE_PARTS, NIGHT_ORDER, STRIKES, STRIKE_LEVELS, UPGRADES, WEAPONS } from '../src/config/index.ts';
import { keepNight, nightAgain } from '../src/app/replays.ts';
import { kitFor, newCampaign, partsSpent, refundClosed, sellAll, unlockAbility, unlockStrike, unlockWeapon, withFreeParts, fitLevels } from '../src/core/campaign/progress.ts';

const levelCost = (prices, levels = prices.length) => prices.slice(0, levels).reduce((sum, price) => sum + price, 0);

const ink = fs.readFileSync(new URL('../src/text/ko/story.ink', import.meta.url), 'utf8');
const json = new Compiler(ink).Compile().ToJson();

function playthrough(choice) {
  const st = createStory(json);
  const missions = [], unlocks = [];
  let ending = false;
  for (let guard = 0; guard < 5000; guard++) {
    const step = st.next();
    if (step.kind === 'end') return { missions, unlocks, ending };
    if (step.kind === 'choices') { st.choose(step.choices.at(choice).index); continue; }
    if (step.tags.unlock) unlocks.push(step.tags.unlock);
    if (step.tags.ending) ending = true;
    if (step.tags.mission) {
      const id = +step.tags.mission;
      missions.push(id);
      missionModsFromStory(id, st); // must not throw
      applyMissionResult(id, st, { won: true, structureAlive: true, trucksSaved: 6, trucksTotal: 6 });
    }
  }
  assert.fail('Story did not end for choice ' + choice);
}

test('both defence choices reach the ending in campaign order', () => {
  for (const choice of [0, -1]) {
    const r = playthrough(choice);
    assert.deepEqual(r.missions, NIGHT_ORDER, `choice ${choice}`);
    assert.ok(r.ending, `choice ${choice}`);
    for (const u of r.unlocks) assert.ok(STRIKES[u], `unknown unlock ${u}`);
    assert.equal(r.unlocks.filter((id) => id === 'sunlance').length, 1, `choice ${choice}: the sunlance is given once, whatever was chosen`);
  }
});

test('the convoy is longer when the station was not held', () => {
  const cars = (defended, held) => {
    const story = createStory(json);
    story.set('defended', defended);
    story.set('n2_held', held);
    return missionModsFromStory(5, story).trucks;
  };
  const held = cars('clinic', true);
  assert.ok(cars('clinic', false) > held && cars('generator', true) > held);
});

test('replaying with different results keeps the original record and applies the replay budget', () => {
  const before = globalThis.localStorage, held = new Map();
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (k) => held.get(k) ?? null, setItem: (k, v) => held.set(k, v) } });
  try {
    const { campaign } = nightAgain(6, json);
    keepNight(6, { ...campaign, salvage: 12, upgrades: { armor: 2 }, storyState: 'long' }, { ...factsOf(createStory(json)), saved: 5 });
    const again = nightAgain(6, json);
    assert.equal(again.campaign.salvage, FREE_PARTS - levelCost(UPGRADES.armor.costs, 2));
    assert.deepEqual(again.campaign.upgrades, { armor: 2 });
    assert.equal(again.campaign.storyState, null);
    assert.ok(again.results.recorded);
    const original = again.results.mods.escort;
    again.results.pick('trucks', '10');
    keepNight(6, again.campaign);
    assert.notEqual(again.results.mods.escort, original);
    assert.equal(nightAgain(6, json).results.mods.escort, original);
    keepNight(2, again.campaign);
    assert.equal(nightAgain(2, json).results.recorded, false, 'nor does a night played from the menu become a record');
  } finally {
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: before });
  }
});

test('giving everything back returns all parts and keeps what the story gave', () => {
  const campaign = newCampaign('normal'), fresh = structuredClone(campaign);
  unlockStrike(campaign, 'sunlance');
  unlockStrike(campaign, 'cluster');
  unlockWeapon(campaign, Object.keys(WEAPONS).find((id) => WEAPONS[id].cost));
  unlockAbility(campaign, 'dash');
  campaign.upgrades.armor = 2;
  campaign.strikeLevels.cluster = STRIKE_LEVELS.costs.length;
  const bought = campaign.weapons[1], spent = STRIKES.cluster.cost + WEAPONS[bought].cost + ABILITIES.dash.cost
    + levelCost(UPGRADES.armor.costs, 2) + levelCost(STRIKE_LEVELS.costs);
  assert.equal(partsSpent(campaign), spent);
  campaign.salvage = 7;
  sellAll(campaign);
  assert.deepEqual(campaign, { ...fresh, salvage: 7 + spent, unlocked: [...fresh.unlocked, 'sunlance'] });
  assert.equal(partsSpent(campaign), 0);
});

test('a closed strike is refunded only once across reloads and replay budgets', () => {
  const paid = levelCost(STRIKE_LEVELS.costs, 2), had = { squad: 2, barrage: 1 };
  let campaign = { ...newCampaign('normal'), salvage: 5, strikeLevels: { ...had } };
  const whole = campaign.salvage + partsSpent(campaign), sum = () => campaign.salvage + partsSpent(campaign);
  refundClosed(campaign, 6);
  assert.deepEqual([campaign.salvage, campaign.strikeLevels, campaign.refunds], [5, had, {}]);
  const sixth = structuredClone(campaign);
  for (let i = 0; i < 2; i++) {
    refundClosed(campaign, 7);
    assert.deepEqual([campaign.salvage, campaign.strikeLevels, campaign.refunds, sum()], [5 + paid, { barrage: 1 }, { squad: paid }, whole]);
    campaign = JSON.parse(JSON.stringify(campaign));
  }
  const again = withFreeParts(sixth);
  refundClosed(again, 6);
  assert.deepEqual([again.salvage + partsSpent(again), again.strikeLevels], [FREE_PARTS, had]);
  const last = withFreeParts(campaign);
  refundClosed(last, 7);
  assert.deepEqual([last.salvage + partsSpent(last), last.refunds], [FREE_PARTS, {}]);
  sellAll(last);
  assert.equal(last.salvage, FREE_PARTS);
});

test('a campaign from the storage has no more levels of an upgrade than there are', () => {
  const kept = { ...newCampaign('normal'), upgrades: { armor: UPGRADES.armor.costs.length + 1, uplink: 1 } };
  assert.deepEqual(fitLevels(kept).upgrades, { armor: UPGRADES.armor.costs.length, uplink: 1 });
});

test('a purchased air boost survives reload and returns its price on reset', () => {
  const campaign = newCampaign('normal');
  assert.deepEqual(kitFor(campaign, 1).abilities, []);
  unlockAbility(campaign, 'airJump');
  const loaded = fitLevels(JSON.parse(JSON.stringify(campaign)));
  assert.deepEqual(kitFor(loaded, 1).abilities, ['airJump']);
  assert.equal(partsSpent(loaded), ABILITIES.airJump.cost);
  sellAll(loaded);
  assert.equal(loaded.salvage, ABILITIES.airJump.cost);
  assert.deepEqual(kitFor(loaded, 1).abilities, []);
});
