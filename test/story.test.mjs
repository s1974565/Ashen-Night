import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Compiler } from 'inkjs/compiler/Compiler';
import { createStory } from '../src/story/story.js';
import { applyMissionResult, factsOf, missionModsFromStory } from '../src/story/consequences.js';
import { RADIO_TIMES, SPEAKERS, eventLine } from '../src/story/radio.js';
import { TABLES } from '../src/text/index.js';
import { ABILITIES, ALLY_CALLOUTS, FINALE, FIRST_LOADOUT, FREE_PARTS, MISSIONS, NIGHT_ORDER, STRIKES, STRIKE_LEVELS, UPGRADES, WEAPONS } from '../src/config/index.js';
import { keepNight, nightAgain } from '../src/app/replays.js';
import { LOADOUT_STRIKES, closedStrikes, freeCampaign, kitFor, newCampaign, partsSpent, refundClosed, sellAll, unlockAbility, unlockStrike, unlockWeapon, withFreeParts, fitLevels } from '../src/core/campaign.js';
import { nthOf } from '../src/core/nights.js';
import { ordersOf } from '../src/ui/orders.js';
import { CACHE_GAIN, baseReward } from '../src/ui/hud/events/reward.js';
import { skipTo, skirmishOf } from '../src/app/shortcuts.js';

const inkOf = (language) => fs.readFileSync(new URL(`../src/text/${language}/story.ink`, import.meta.url), 'utf8');
const json = new Compiler(inkOf('ko')).Compile().ToJson();

function playthrough(seed) {
  let s = seed;
  const rand = () => ((s = (s * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
  const st = createStory(json);
  const missions = [], unlocks = [], ended = []; // ended: what is said after the last mission
  let ending = false;
  for (let guard = 0; guard < 5000; guard++) {
    const step = st.next();
    if (step.kind === 'end') break;
    if (step.kind === 'choices') { st.choose(step.choices[Math.floor(rand() * step.choices.length)].index); continue; }
    if (missions.length === NIGHT_ORDER.length) ended.push(step.text);
    if (step.tags.unlock) unlocks.push(step.tags.unlock);
    if (step.tags.ending) ending = true;
    if (step.tags.mission) {
      const id = +step.tags.mission;
      missions.push(id);
      missionModsFromStory(id, st); // must not throw
      applyMissionResult(id, st, { won: true, structureAlive: rand() < 0.6, peopleLost: rand() < 0.5 ? 3 : 0, peopleStruck: rand() < 0.3 ? 3 : 0, trucksSaved: Math.floor(rand() * 7), trucksTotal: 6 });
    }
  }
  return { missions, unlocks, ending, ended };
}

test('every random playthrough reaches the ending through seven nights', () => {
  for (let seed = 1; seed <= 300; seed++) {
    const r = playthrough(seed);
    assert.deepEqual(r.missions, NIGHT_ORDER, `seed ${seed}`);
    assert.ok(r.ending, `seed ${seed}`);
    for (const u of r.unlocks) assert.ok(STRIKES[u], `unknown unlock ${u}`);
    assert.equal(r.unlocks.filter((id) => id === 'sunlance').length, 1, `seed ${seed}: the sunlance is given once, whatever was chosen`);
  }
});

test('nothing in either language is left of the swarm as the company\'s machines, or of endings that are gone', () => {
  const words = Object.keys(TABLES).map((id) => inkOf(id) + fs.readFileSync(new URL(`../src/text/${id}/radio.js`, import.meta.url), 'utf8')).join('\n');
  for (const gone of [/drone/i, /드론/, /refuse/i, /거부/, /purge/i, /정화/, /군체/, /표본/, /specimen/i, /뇌 지도/, /brain/i, /격리/, /quarantine/i, /보관소/, /archive/i, /진료소/, /핵이 하나 남/, /one heart left/, /불태운다/, /burn it/i, /off-key/, /음이 조금 틀린/]) assert.doesNotMatch(words, gone);
});

test('the convoy is longer when the station was not held, and nobody is sent another way', () => {
  const cars = (defended, held) => {
    const story = createStory(json);
    story.set('defended', defended);
    story.set('n2_held', held);
    return missionModsFromStory(5, story).trucks;
  };
  assert.equal(cars('clinic', true), MISSIONS[5].trucks);
  for (const lost of [cars('clinic', false), cars('generator', true), cars('generator', false)]) assert.ok(lost > MISSIONS[5].trucks);
  for (const id of Object.keys(TABLES)) assert.doesNotMatch(inkOf(id), /산길|convoy|by the mountain|mountain road/, id);
});

test('every line of the last morning and of what came after is said on some way through the story', () => {
  const ink = inkOf('ko'), ending = ink.slice(ink.indexOf('=== ending ==='));
  const said = new Set();
  for (let seed = 1; seed <= 300; seed++) for (const text of playthrough(seed).ended) said.add(text);
  const lines = ending.split('\n').flatMap((line) => line.replace(/ # .*/, '').replace(/^\{[^{}]*?: (.*)\}$/, '$1').replace(/^\* \[[^\]]*\] /, '').split(' | '))
    .map((line) => line.trim()).filter((line) => line && !/^(=|~|->|\{|\})/.test(line));
  assert.ok(lines.length > 18, `${lines.length} lines`);
  for (const line of lines) assert.ok([...said].some((text) => line.endsWith(text)), line);
});

test('Echo is asked what one likes, each question once and in any order, and after all of them, some or none, it goes to Crane', () => {
  /** On to the next choice, or to the next night with what was said before it. */
  const on = (story, said = []) => {
    for (;;) {
      const step = story.next();
      if (step.kind === 'choices') return { choices: step.choices };
      said.push(step.text);
      if (step.tags.mission) return { said, night: +step.tags.mission };
    }
  };
  const leaves = (c) => c.tags.default, ends = new Set();
  for (const order of [[], [1], [0, 1], [1, 0]]) {
    const story = createStory(json);
    story.goTo('after3');
    let at = on(story);
    const left = at.choices.filter((c) => !leaves(c)).map((c) => c.text), questions = [...left];
    assert.equal(questions.length, 2);
    for (const i of order) {
      assert.deepEqual(at.choices.filter((c) => !leaves(c)).map((c) => c.text), left);
      story.choose(at.choices.find((c) => c.text === questions[i]).index);
      left.splice(left.indexOf(questions[i]), 1);
      at = on(story);
    }
    if (left.length) { story.choose(at.choices.find(leaves).index); at = on(story); }
    assert.equal(at.night, 5, `nothing else is asked after ${order}`);
    ends.add(at.said.join('\n').slice(at.said.join('\n').indexOf('저한테 맡겨 줘요')));
  }
  assert.equal(ends.size, 1, 'it ends in the same words');
});

test('no number of people is named but those who wait at the station, and the Ark leaves nobody behind', () => {
  for (const id of Object.keys(TABLES)) assert.doesNotMatch(inkOf(id).replace(/아직 수천 명|thousands of people are still/, ''), /[백천만] 명|million|hundred (people|patients)|thousand/i, id);
  for (const line of [/이번엔 정말 아무도 없어요/, /절반은 남았다/]) assert.equal(line.test(inkOf('ko')), line.source.startsWith('이번엔'), String(line));
});

test('the rampart of the first night, the turns of the last, the scream before it and the roof over the pit have their lines, by known speakers', () => {
  const beats = ['lastColossi', 'lastFlood', 'titanWarn', 'lastStand', 'fleetCall', 'fleetSeen', 'fleetArrive', 'bombardReady', 'bombard', 'dawn'];
  for (const line of [...beats.map((key) => eventLine(7, key)), eventLine(6, 'scream'), ...['villageLanded', 'wallReached', 'fewComing', 'tryStrafing', 'strafingDone', 'massSeen', 'peopleFlee', 'manGuns', 'gunsWake', 'wallHolds', 'chargersRam', 'giantSeen', 'shellsBounce', 'weakSpotSeen', 'giantAims', 'wallCracks', 'wallBreaks', 'otherPosts', 'giantMarked', 'giantFallsToStrike', 'giantFallsToGuns', 'giantFallsToYou', 'lastBus', 'wallWorn'].map((key) => eventLine(1, key)), ...['trainIn', 'evacStart', 'evacHalf', 'evacDone', 'trainHit', 'trainLost', 'trainLostEmpty', 'peopleHunted', 'complexStart', 'worksGun', 'worksDone', 'outerBroken', 'crewLost', 'stationBroken'].map((key) => eventLine(2, key)), ...['ashVoice', 'ashBeacons', 'signal1', 'signal2', 'signal3', 'signalLeft', 'signalNear', 'signalFound', 'nestPlates', 'motherSeen', 'motherShield', 'giantInAsh', 'giantNear', 'giantMore'].map((key) => eventLine(3, key)), ...['strikeAsk', 'strikeOff', 'strikeSirens', 'strikeHitPeople', 'strikeMissedPeople', 'strikeHitCrew', 'strikeDenied', 'strikeDeniedStation', 'strikeDeniedPlatform', 'strikeDeniedPlant', 'strikeDeniedHomes', 'plantHit', 'plantLost', 'plantLast', 'trainLostAgain'].map((key) => TABLES.ko.radio.react[key]), ...['roofFirst', 'roofBlocks', 'roofLast'].flatMap((key) => [eventLine(6, key), eventLine('breach', key)])]) {
    for (const [who, text] of Array.isArray(line[0]) ? line : [line]) assert.ok(SPEAKERS[who] && text, `${who}: ${text}`);
  }
  for (const { radio } of Object.values(TABLES)) for (const [night, times] of Object.entries(RADIO_TIMES)) assert.equal(radio.timed[night].length, times.length, night);
});

test('the morning after the second night speaks of those a strike hit, and only then', () => {
  const dawn = (held, lost, struck, choice = '새터역을 지킨다') => {
    const story = createStory(json), said = [];
    let after = false;
    for (let step = story.next(); step.kind !== 'end' && said.length < 6; step = story.next()) {
      if (step.kind === 'choices') story.choose((step.choices.find(({ text }) => text.includes(choice)) ?? step.choices.at(-1)).index);
      else if (after) said.push(step.text);
      else if (step.tags.mission) {
        applyMissionResult(+step.tags.mission, story, { won: true, structureAlive: held, peopleLost: lost, peopleStruck: struck });
        after = +step.tags.mission === 2;
      }
    }
    return said.join('\n');
  };
  for (const held of [true, false]) {
    assert.match(dawn(held, 40, 12), /폭격에 맞은 주민들도 있었어요/);
    assert.doesNotMatch(dawn(held, 40, 0), /폭격/);
  }
  const works = '발전 단지를 지킨다';
  assert.match(dawn(true, 9, 4, works), /작업자 중에 우리 폭격에/);
  assert.match(dawn(true, 9, 0, works), /작업자 몇 명은 못 나왔어/);
  assert.doesNotMatch(dawn(true, 0, 0, works), /작업자/);
  assert.match(dawn(true, 0, 0), /한 명도 안 빠지고요/);
  assert.match(dawn(true, 40, 0), /희생자 이름/);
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
  assert.deepEqual(ordersOf(7, undefined, campaign.refunds).limits, [['기갑 분대', `사용 불가 (부품 ${paid} 반환)`]]);
  assert.deepEqual(ordersOf(7).limits, [['기갑 분대', '사용 불가']]);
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

test('the titles count the nights in the order in which the story plays them', () => {
  const count = { ko: ['첫째', '둘째', '셋째', '넷째', '다섯째', '여섯째', '마지막'], en: ['First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth', 'Final'] };
  assert.deepEqual(NIGHT_ORDER.slice().sort(), Object.keys(MISSIONS).map(Number).filter(Boolean));
  for (const [id, words] of Object.entries(count)) NIGHT_ORDER.forEach((night, i) => assert.ok(TABLES[id].missions[night].title.startsWith(words[i]), `${id} ${night}`));
  assert.deepEqual(NIGHT_ORDER.map(nthOf), [1, 2, 3, 4, 5, 6, 7]);
});

test('the last day says whether all who came back go down again, or the last reserves too, because too few did', () => {
  const day = (machinesLeft) => {
    const story = createStory(json), said = [];
    applyMissionResult(6, story, { won: true, machinesLeft });
    story.goTo('after6');
    for (let s = story.next(); !s.tags.mission; s = story.next()) said.push(s.text);
    return said.join(' ');
  };
  const { tank, ...line } = FINALE.returned.reserve; // what the last night begins with at least
  assert.match(day({ ...line }), /돌아온 기갑은 전부 다시/);
  assert.doesNotMatch(day({ ...line }), /예비/);
  assert.match(day({ ...line, trooper: line.trooper - 1, tank: 5 }), /돌아온 기갑이 얼마 없어요\. 남은 예비까지/);
  assert.match(day({}), /돌아온 기갑이 한 대도 없어요\. 남은 예비까지/);
});
