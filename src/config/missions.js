// Night definitions: objective, duration, spawn phases and scripted events.
// phases: from time t (s) `rate` enemies per second, picked by the weights in `mix`, are saved up and come as packs of `pack`
// ([least, most]) bodies (PACKS). Pacing per night: gentle start, a push, a breather, a bigger push, a last spike.
// New machine types arrive one or two at a time, first as a small scripted group so the player meets them in the open.
// events: {t, assault, mix?}: a one-sided assault (ASSAULT) of that many machines, or {t, spawn, count, at?} with at:
// 'front' (the side the swarm leans on, default), 'near' (ENEMY_AI.nearSpawn ring, ambush),
// 'flank' (a pincer from behind the player's view), 'burrow' (telegraphed: climbs out of the ground near the player),
// 'bossSpawn' (map.anchors.bossSpawn). None of them comes any more once the horde is announced.
// horde: {count, mix}: what covers a whole side before dawn (HORDE): so long before the end of a night with a `duration`, or once
// the objective of one without is met.
// sides: optional side objectives {t, kind (SIDES)} offered during the night.
// trucks, truckFirst, truckGap: how many cross on the convoy's night, s until the first leaves, s between two of them.
// recipe: what the map is built from, where it is not the night's own (NIGHT_RECIPES).
import { BREACH, BREACH_RECIPE } from './breach.js';
import { DEFENCE, DEFENCE_RECIPE } from './defence.js';

/** Two nights of the story are the two walled battles of free play in short (their maps and rules: DEFENCE, BREACH). */
const LINES = { arena: DEFENCE.arena, recipe: DEFENCE_RECIPE, objective: 'lines', siteBias: DEFENCE.siteBias };
const BREAKTHROUGH = { arena: BREACH.arena, recipe: BREACH_RECIPE, duration: 0, objective: 'breach' };

export const MISSIONS = {
  1: {
    title: '첫째 밤 · 착륙지', arena: [4000, 4000], duration: 225, objective: 'survive',
    brief: '날이 밝을 때까지 착륙지를 지키세요.', tutorial: true, pack: [90, 120],
    phases: [ // nothing with a thick shell: the mech has no rockets yet
      { t: 0, rate: 5, mix: { mite: 1 } },
      { t: 15, rate: 10, mix: { mite: 1 } },
      { t: 45, rate: 14, mix: { mite: 0.98, leaper: 0.02 } }, // first push
      { t: 75, rate: 4, mix: { mite: 1 } }, // breather
      { t: 88, rate: 16, mix: { mite: 0.98, leaper: 0.02 } },
      { t: 115, rate: 20, mix: { mite: 0.9, leaper: 0.02, flyer: 0.08 } }, // fliers arrive late
    ],
    events: [
      { t: 40, spawn: 'leaper', count: 3 },
      { t: 50, assault: 340 }, // first assault: a wall of bodies from one side
      { t: 113, spawn: 'flyer', count: 14 },
      { t: 106, assault: 640, mix: { mite: 40, leaper: 1 } },
      { t: 134, spawn: 'leaper', count: 5 },
    ],
    horde: { count: 1700, mix: { mite: 50, leaper: 1 } },
    reward: 60,
  },
  2: {
    title: '둘째 밤 · 지킬 것', arena: [4400, 4400], duration: 255, objective: 'defend',
    brief: '동이 틀 때까지 건물을 지키세요.', pack: [100, 135],
    phases: [
      { t: 0, rate: 6, mix: { mite: 0.96, flyer: 0.04 } },
      { t: 25, rate: 11, mix: { mite: 0.88, beetle: 0.04, flyer: 0.05, spitter: 0.015 } },
      { t: 55, rate: 15, mix: { mite: 0.84, beetle: 0.04, flyer: 0.05, spitter: 0.015, bomber: 0.04 } },
      { t: 85, rate: 5, mix: { mite: 0.92, flyer: 0.08 } }, // breather
      { t: 100, rate: 17, mix: { mite: 0.83, beetle: 0.04, flyer: 0.05, spitter: 0.015, bomber: 0.04, charger: 0.01 } },
      { t: 140, rate: 9, mix: { mite: 0.94, beetle: 0.03, spitter: 0.015 } }, // short breather
      { t: 150, rate: 20, mix: { mite: 0.83, beetle: 0.04, flyer: 0.05, spitter: 0.015, bomber: 0.04, charger: 0.01 } },
    ],
    events: [
      { t: 9, spawn: 'beetle', count: 4 }, // the first shells, for the first rockets
      { t: 34, spawn: 'spitter', count: 3 },
      { t: 62, assault: 420 },
      { t: 52, spawn: 'bomber', count: 12 },
      { t: 92, spawn: 'brood', count: 1 },
      { t: 102, spawn: 'charger', count: 2 },
      { t: 150, spawn: 'brood', count: 1 },
      { t: 132, assault: 760, mix: { mite: 18, bomber: 1 } },
      { t: 118, spawn: 'mite', count: 30, at: 'flank' },
      { t: 160, spawn: 'flyer', count: 24 },
      { t: 166, spawn: 'charger', count: 2 },
    ],
    sides: [{ t: 60, kind: 'survivors' }],
    horde: { count: 1800, mix: { mite: 24, beetle: 1, flyer: 1 } },
    reward: 65,
  },
  3: {
    title: '셋째 밤 · 둥지', arena: [5000, 5000], duration: 0, objective: 'nests',
    brief: '둥지 셋을 부수세요.', nests: 3, pack: [90, 125],
    phases: [
      { t: 0, rate: 5, mix: { mite: 0.94, beetle: 0.04, spitter: 0.015 } },
      { t: 30, rate: 7, mix: { mite: 0.84, beetle: 0.04, spitter: 0.015, leaper: 0.025, flyer: 0.05 } },
      { t: 75, rate: 4, mix: { mite: 0.92, flyer: 0.08 } }, // breather
      { t: 90, rate: 9, mix: { mite: 0.82, beetle: 0.04, spitter: 0.015, leaper: 0.025, bomber: 0.03, flyer: 0.03 } },
      { t: 150, rate: 11, mix: { mite: 0.81, beetle: 0.04, spitter: 0.015, leaper: 0.025, bomber: 0.03, flyer: 0.03, charger: 0.01 } },
      { t: 220, rate: 12, mix: { mite: 0.8, beetle: 0.04, spitter: 0.015, leaper: 0.03, bomber: 0.03, flyer: 0.03, charger: 0.01 } },
    ],
    events: [
      { t: 32, spawn: 'leaper', count: 4, at: 'burrow' },
      { t: 60, spawn: 'mortar', count: 1 },
      { t: 92, assault: 380 },
      { t: 105, spawn: 'brood', count: 1 },
      { t: 125, spawn: 'mortar', count: 1 },
      { t: 160, spawn: 'leaper', count: 7, at: 'burrow' },
      { t: 180, spawn: 'mite', count: 30, at: 'flank' },
      { t: 200, spawn: 'charger', count: 3 },
      { t: 215, assault: 500, mix: { mite: 14, leaper: 1 } },
      { t: 240, spawn: 'mortar', count: 1 },
    ],
    sides: [{ t: 45, kind: 'beacon' }],
    horde: { count: 2000, mix: { mite: 22, beetle: 1, flyer: 1, leaper: 1 } },
    reward: 70,
  },
  4: {
    ...LINES, title: '넷째 밤 · 세 관문', duration: 335,
    brief: '동이 틀 때까지 유도탑을 지키세요. 관문이 뚫리면 다음 줄로 물러나요.', pack: [90, 125],
    phases: [
      { t: 0, rate: 8, mix: { mite: 0.96, beetle: 0.04 } },
      { t: 35, rate: 12, mix: { mite: 0.92, beetle: 0.04, spitter: 0.015 } },
      { t: 90, rate: 6, mix: { mite: 0.94, flyer: 0.06 } }, // breather
      { t: 105, rate: 15, mix: { mite: 0.87, beetle: 0.05, spitter: 0.015, bomber: 0.04 } },
      { t: 180, rate: 18, mix: { mite: 0.85, beetle: 0.05, spitter: 0.015, bomber: 0.04, leaper: 0.03, charger: 0.01 } },
    ],
    events: [
      { t: 45, assault: 300 },
      { t: 80, spawn: 'charger', count: 2 },
      { t: 118, assault: 460, mix: { mite: 14, bomber: 1 } },
      { t: 150, spawn: 'brood', count: 2 },
      { t: 190, assault: 620, mix: { mite: 14, bomber: 1, leaper: 1 } },
      { t: 225, spawn: 'charger', count: 3 },
    ],
    horde: { count: 1500, mix: { mite: 22, beetle: 1, leaper: 1 } },
    reward: 50,
  },
  5: {
    title: '다섯째 밤 · 다리', arena: [4600, 4600], duration: 0, objective: 'convoy',
    brief: '피난 차량이 다리를 건널 때까지 지키세요.', trucks: 4, truckFirst: 4, truckGap: 30, bridgeX: 0.5, pack: [120, 160],
    phases: [
      { t: 0, rate: 10, mix: { mite: 0.89, beetle: 0.04, spitter: 0.015, flyer: 0.04 } },
      { t: 30, rate: 15, mix: { mite: 0.83, beetle: 0.04, spitter: 0.015, bomber: 0.04, leaper: 0.03, flyer: 0.03 } },
      { t: 70, rate: 7, mix: { mite: 0.92, flyer: 0.08 } }, // breather
      { t: 85, rate: 19, mix: { mite: 0.82, beetle: 0.04, spitter: 0.015, bomber: 0.04, leaper: 0.03, charger: 0.01, reaver: 0.005, flyer: 0.03 } },
      { t: 130, rate: 23, mix: { mite: 0.82, beetle: 0.04, spitter: 0.015, bomber: 0.04, leaper: 0.03, charger: 0.01, reaver: 0.005, flyer: 0.03 } },
    ],
    events: [
      { t: 35, spawn: 'reaver', count: 1 }, // first walker: meet it alone
      { t: 48, assault: 540, mix: { mite: 14, leaper: 1 } },
      { t: 75, spawn: 'brood', count: 1 },
      { t: 88, spawn: 'reaver', count: 2 },
      { t: 115, spawn: 'mortar', count: 2 },
      { t: 100, spawn: 'mite', count: 30, at: 'flank' },
      { t: 122, assault: 860, mix: { mite: 18, bomber: 1 } },
      { t: 150, spawn: 'reaver', count: 3 },
      { t: 160, spawn: 'leaper', count: 5, at: 'burrow' },
      { t: 175, spawn: 'flyer', count: 30 },
    ],
    sides: [{ t: 50, kind: 'cache' }],
    horde: { count: 2200, mix: { mite: 20, beetle: 1, flyer: 2, leaper: 1 } },
    reward: 75,
  },
  6: {
    ...BREAKTHROUGH, title: '여섯째 밤 · 뚫고 가기',
    brief: '방어벽 셋을 뚫고 대규모 기지를 부수세요.', pack: [90, 120],
    phases: [
      { t: 0, rate: 5, mix: { mite: 0.95, beetle: 0.03, spitter: 0.015 } },
      { t: 40, rate: 9, mix: { mite: 0.88, beetle: 0.04, spitter: 0.015, flyer: 0.05 } },
      { t: 150, rate: 11, mix: { mite: 0.85, beetle: 0.04, spitter: 0.015, bomber: 0.03, leaper: 0.03, flyer: 0.03 } },
      { t: 300, rate: 14, mix: { mite: 0.84, beetle: 0.04, spitter: 0.015, bomber: 0.03, leaper: 0.03, flyer: 0.03, charger: 0.01 } },
      { t: 480, rate: 18, mix: { mite: 0.83, beetle: 0.04, spitter: 0.015, bomber: 0.04, leaper: 0.03, flyer: 0.03, charger: 0.01 } },
    ],
    events: [
      { t: 110, spawn: 'charger', count: 2 },
      { t: 200, spawn: 'reaver', count: 2 },
      { t: 290, spawn: 'brood', count: 1 },
      { t: 380, spawn: 'reaver', count: 3 },
    ],
    horde: { count: 1400, mix: { mite: 22, beetle: 1, leaper: 1 } },
    reward: 20, // the base itself pays (BASES)
  },
  7: {
    title: '마지막 밤 · 잿빛 새벽', arena: [5000, 5000], duration: 0, objective: 'boss',
    brief: '거상을 쓰러뜨리세요.', pack: [130, 170],
    phases: [
      { t: 0, rate: 10, mix: { mite: 0.86, beetle: 0.04, spitter: 0.015, bomber: 0.03, flyer: 0.04 } },
      { t: 25, rate: 14, mix: { mite: 0.83, beetle: 0.04, spitter: 0.015, bomber: 0.03, leaper: 0.02, charger: 0.01, flyer: 0.025 } },
      { t: 45, rate: 8, mix: { mite: 0.93, flyer: 0.07 } }, // the colossus arrives: room to face it
      { t: 95, rate: 12, mix: { mite: 0.83, beetle: 0.04, spitter: 0.015, bomber: 0.03, leaper: 0.02, charger: 0.01, flyer: 0.025 } },
      { t: 160, rate: 16, mix: { mite: 0.82, beetle: 0.04, spitter: 0.015, bomber: 0.03, leaper: 0.02, charger: 0.01, reaver: 0.005, flyer: 0.03 } },
      { t: 230, rate: 10, mix: { mite: 0.9, bomber: 0.05, flyer: 0.05 } }, // breather
      { t: 250, rate: 21, mix: { mite: 0.82, beetle: 0.04, spitter: 0.015, bomber: 0.03, leaper: 0.02, charger: 0.01, reaver: 0.005, flyer: 0.03 } },
    ],
    events: [
      { t: 20, spawn: 'reaver', count: 2 },
      { t: 26, assault: 500, mix: { mite: 18, bomber: 1 } },
      { t: 45, spawn: 'colossus', count: 1, at: 'bossSpawn' },
      { t: 85, spawn: 'bomber', count: 16 },
      { t: 100, assault: 600, mix: { mite: 18, leaper: 1 } },
      { t: 125, spawn: 'brood', count: 2 },
      { t: 140, spawn: 'mortar', count: 1 },
      { t: 170, spawn: 'reaver', count: 2 },
      { t: 200, spawn: 'leaper', count: 8, at: 'burrow' },
      { t: 225, spawn: 'mite', count: 34, at: 'flank' },
      { t: 182, assault: 720, mix: { mite: 20, leaper: 1 } },
      { t: 255, assault: 880, mix: { mite: 14, flyer: 1, bomber: 1 } },
    ],
    sides: [{ t: 70, kind: 'survivors' }, { t: 150, kind: 'beacon' }],
    horde: { count: 3000, mix: { mite: 18, beetle: 1, flyer: 2, leaper: 1 } },
    reward: 0,
  },
  // free play: a generated map from the skirmish options, waves without end (ENDLESS drives the pacing)
  skirmish: {
    title: '자유 전투 · 끝없는 밤', arena: [4800, 4800], duration: 0, objective: 'endless',
    brief: '증원이 바닥날 때까지 버티세요.',
    phases: [], events: [], reward: 0,
  },
  // the three-line defence: every pack and assault comes down the ways to the gates that are held (DEFENCE, director/defence.js)
  defence: {
    ...LINES, title: '세 겹 방어선', duration: 635,
    brief: '동이 틀 때까지 유도탑을 지키세요. 관문이 뚫리면 다음 줄로 물러나요.', pack: [100, 140],
    phases: [
      { t: 0, rate: 9, mix: { mite: 0.96, beetle: 0.04 } },
      { t: 45, rate: 14, mix: { mite: 0.92, beetle: 0.05, spitter: 0.015 } },
      { t: 110, rate: 17, mix: { mite: 0.87, beetle: 0.05, spitter: 0.015, bomber: 0.05 } },
      { t: 200, rate: 19, mix: { mite: 0.85, beetle: 0.05, spitter: 0.015, bomber: 0.04, leaper: 0.03 } },
      { t: 300, rate: 21, mix: { mite: 0.84, beetle: 0.05, spitter: 0.015, bomber: 0.04, leaper: 0.03, charger: 0.01 } },
      { t: 420, rate: 23, mix: { mite: 0.83, beetle: 0.05, spitter: 0.015, bomber: 0.04, leaper: 0.035, charger: 0.015 } },
    ],
    events: [
      { t: 60, assault: 320 },
      { t: 100, spawn: 'charger', count: 3 },
      { t: 135, assault: 520, mix: { mite: 14, bomber: 1 } },
      { t: 180, spawn: 'brood', count: 2 },
      { t: 215, assault: 640, mix: { mite: 14, bomber: 1, leaper: 1 } },
      { t: 260, spawn: 'reaver', count: 3 },
      { t: 295, assault: 720, mix: { mite: 14, bomber: 1, leaper: 1 } },
      { t: 340, spawn: 'charger', count: 6 },
      { t: 375, assault: 800, mix: { mite: 12, bomber: 1, leaper: 1 } },
      { t: 420, spawn: 'colossus', count: 1, at: 'bossSpawn' },
      { t: 455, assault: 880, mix: { mite: 12, bomber: 1, leaper: 1 } },
      { t: 500, spawn: 'brood', count: 3 },
      { t: 525, assault: 900, mix: { mite: 14, bomber: 1, leaper: 1 } },
    ],
    horde: { count: 2200, mix: { mite: 20, beetle: 1, leaper: 1 } },
    reward: 0,
  },
  // the same turned round: the swarm holds the lines, and what stands at the end of them is its large base (BREACH, director/breach.js)
  breach: {
    ...BREAKTHROUGH, title: '뚫기',
    brief: '관문 뒤 화로 둘을 부숴 방어벽을 뚫으세요. 셋을 뚫으면 기지가 나와요.', pack: [100, 135],
    phases: [
      { t: 0, rate: 7, mix: { mite: 0.95, beetle: 0.03, spitter: 0.015 } },
      { t: 40, rate: 11, mix: { mite: 0.88, beetle: 0.04, spitter: 0.015, flyer: 0.05 } },
      { t: 130, rate: 14, mix: { mite: 0.85, beetle: 0.04, spitter: 0.015, bomber: 0.03, leaper: 0.03, flyer: 0.03 } },
      { t: 270, rate: 17, mix: { mite: 0.84, beetle: 0.04, spitter: 0.015, bomber: 0.03, leaper: 0.03, flyer: 0.03, charger: 0.01 } },
      { t: 420, rate: 20, mix: { mite: 0.83, beetle: 0.04, spitter: 0.015, bomber: 0.04, leaper: 0.03, flyer: 0.03, charger: 0.015 } },
      // no time to lose from here on
      { t: 600, rate: 24, mix: { mite: 0.82, beetle: 0.05, spitter: 0.015, bomber: 0.04, leaper: 0.03, flyer: 0.03, charger: 0.015 } },
    ],
    events: [
      { t: 60, assault: 300 },
      { t: 120, spawn: 'charger', count: 3 },
      { t: 190, spawn: 'reaver', count: 2 },
      { t: 260, spawn: 'brood', count: 2 },
      { t: 340, spawn: 'reaver', count: 4 },
      { t: 430, spawn: 'charger', count: 5 },
      { t: 520, spawn: 'brood', count: 3 },
    ],
    horde: { count: 1800, mix: { mite: 20, beetle: 1, leaper: 1 } },
    reward: 0,
  },
};

/**
 * What the story's choices and results change on the nights after them (story/consequences.js): multipliers and counts of
 * world.mods. The forces that join are STORY_ALLIES.
 */
export const STORY_EFFECTS = {
  earlyBridge: { trucks: 2, truckGap: 26 }, // the convoy left at once, before all of it was ready
  frontGate: { held: 3, spawnMult: 0.9 }, // with all three lines standing after the gates' night, fewer come round by the river
  escortLeft: 0.5, // share of the machines taken to the breakthrough that stand again on the last night; story.ink says half
  clinicHeld: { pilotMult: 1.5, regenMult: 1.4 },
  mechanics: { saved: 3, cooldownMult: 0.85 }, // from so many saved trucks on they repair the relay
  lullaby: { bossHpMult: 0.85 },
  refuse: { spawnMult: 0.9 },
  salvagedPerTruck: 2, // stopped guard machines the people of one saved truck get running again; story.ink names the same number
  proxyFrom: 2, // how close 다라 has to be to run a machine by remote
};
