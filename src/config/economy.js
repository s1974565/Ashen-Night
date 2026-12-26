// Machine parts ('부품'): where a night's come from and what they buy between nights. A campaign has six shopping trips; its
// parts pay for about a third of everything, so every trip is a choice. What each machine drops is `salvage` in enemies.js, a night's
// own reward `reward` in missions.js, what strikes, main guns and abilities cost is `cost` in strikes.js, weapons.js and abilities.js,
// what upgrades of strikes cost is STRIKE_LEVELS in strikes.js.

/** The lines of the results screen, in this order (sim/salvage.js books every part under one of them). */
export const SALVAGE_SOURCES = {
  night: '밤을 버틴 보상', kills: '부순 기계', caches: '보급 상자', sides: '보조 목표', bases: '무너뜨린 적 기지', giant: '쓰러뜨린 산괴',
};

export const UPGRADES = {
  armor: { name: '장갑 보강', desc: '최대 장갑 +15%', costs: [35, 70, 110, 160], per: 0.15 },
  cannon: { name: '포신 교체', desc: '주무기 피해 +15%', costs: [35, 70, 110, 160], per: 0.15 },
  uplink: { name: '궤도 통신', desc: '폭격 대기 -10%', costs: [45, 90, 140], per: 0.1 },
  pilot: { name: '탈출 장비', desc: '조종사 체력 +25%, 재호출 -15%', costs: [25, 50], per: 0.25, recall: 0.15 },
  walls: { name: '마을 방벽', desc: '지킬 건물 내구 +25%', costs: [25, 50, 75], per: 0.25 },
};

/** Supply caches hidden in settlements (map.caches): what touching one gives. */
export const CACHE_REWARDS = {
  reach: 34, // pickup distance beyond the player's radius
  salvage: { salvage: 15 },
  // rockets reloaded (before the mech has any: the main gun overcharged as by a supply station); recall: added to an ejected pilot's gauge
  ammo: { rockets: true, recall: 0.5 },
  medkit: { heal: 0.4 }, // share of max armour / pilot health
  intel: { cooldownCut: 0.5 }, // share of every strike's remaining cooldown removed
};
