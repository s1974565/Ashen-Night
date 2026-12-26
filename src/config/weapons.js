// The mech's main guns, one of which is taken out each night. All are fed for good; what sets them apart is what they are fired at:
// rate: shots/s; damage, ap: of each round against armour (armor.js); pierce: bodies a round flies on through as it kills them;
// pellets?: rounds per shot; splash?: the round also bursts that wide for `blast`, with the look and sound `source` of an explosion;
// burn?: the round bursts into flame: whatever stands within `radius` burns for `time` s at `dps`, met by its shell like any blast.
// role, desc: what a player chooses by. cost: parts it is bought for in the campaign; free play has them all.
export const WEAPONS = {
  gatling: {
    name: '개틀링', role: '만능', desc: '빠르게 쏟아붓지만 두꺼운 껍데기엔 튕김',
    rate: 30, damage: 20, ap: 2, speed: 1400, spread: 0.045, range: 820, radius: 4, knock: 20, pierce: 3, color: '#ffc766',
  },
  incendiary: {
    name: '소이탄', role: '무리 태우기', desc: '서서히 태우지만 두꺼운 적엔 약함',
    rate: 7, damage: 6, ap: 2, speed: 1000, spread: 0.03, range: 640, radius: 6, knock: 10, pierce: 0,
    burn: { radius: 40, time: 5, dps: 20, ap: 3 }, color: '#ff7a36', cost: 45,
  },
  scatter: {
    name: '산탄포', role: '코앞 정리', desc: '달려드는 무리를 밀쳐 냄',
    rate: 1.7, pellets: 16, damage: 24, ap: 3, speed: 1300, spread: 0.13, range: 440, radius: 5, knock: 90, pierce: 1, color: '#ffe0a0', cost: 40,
  },
  piercing: {
    name: '관통탄', role: '한 줄 꿰뚫기', desc: '한 줄로 선 적에 강하고 흩어지면 약함',
    rate: 4.5, damage: 95, ap: 4, speed: 2300, spread: 0.006, range: 1200, radius: 6, knock: 60, pierce: 9, color: '#a8e4ff', cost: 60,
  },
  autocannon: {
    name: '기관포', role: '장갑 부수기', desc: '갑충도 정면에서 깨지만 작은 적은 놓침',
    rate: 3, damage: 130, ap: 5, speed: 950, spread: 0.014, range: 920, radius: 6, knock: 140, pierce: 0,
    splash: 52, blast: 60, source: 'autocannon', color: '#ffb066', cost: 70,
  },
};

for (const id in WEAPONS) WEAPONS[id].id = id;

export const FIRST_WEAPON = 'gatling';

/**
 * Fire on machines (sim/combat/burning.js). burnTick: s between two bites; body: share of a machine's radius that catches; reach: extra
 * query radius for large ones.
 */
export const WEAPON_RULES = { burnTick: 0.25, body: 0.6, reach: 90 };
