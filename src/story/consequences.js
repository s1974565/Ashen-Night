// The bridge between story and combat: story variables shape missions, mission results feed the story.
import { MISSIONS, STORY_EFFECTS as E } from '../config/index.js';

const heldBuilding = (st, id) => st.get('defended') === id && st.get('n2_held');

/** Machines the people of 아랫마을 got running again: nobody you saved fights. */
const salvaged = (st) => Math.max(0, st.get('saved') | 0) * E.salvagedPerTruck;

/** What helps on every night after the convoy. */
const lateHelp = (st) => ({
  ...(heldBuilding(st, 'clinic') && E.clinicHeld),
  ...(st.get('saved') >= E.mechanics.saved && { cooldownMult: E.mechanics.cooldownMult }),
});

/** World mods by night, from the story state. Nights that nothing before them changes are left out. */
const MODS = {
  2: (st) => ({ defendTarget: st.get('defended') || 'clinic' }),
  5: (st) => ({
    ...(st.get('bridge') === 'early' ? E.earlyBridge : { trucks: MISSIONS[5].trucks }),
    ...(st.get('gates_held') >= E.frontGate.held && { frontGate: true, spawnMult: E.frontGate.spawnMult }),
  }),
  6: (st) => ({ ...lateHelp(st), escort: st.get('escort') === 'taken' ? salvaged(st) : 0 }),
  7: (st) => ({
    ...lateHelp(st),
    ...(heldBuilding(st, 'generator') && { townSentries: true, walkers: 1 }),
    ...{ lullaby: E.lullaby, refuse: E.refuse }[st.get('final')],
    salvaged: Math.round(salvaged(st) * (st.get('escort') === 'taken' ? E.escortLeft : 1)),
    ...(st.get('dara') >= E.proxyFrom && { proxy: true }), // 다라 runs one by remote
  }),
};

/** Mission modifiers for night `id` from the current story state. */
export const missionModsFromStory = (id, st) => MODS[id]?.(st) ?? {};

/** What a night's result leaves in the story, besides whether it was won. */
const RESULTS = {
  2: (r) => ({ n2_held: !!r.structureAlive }),
  4: (r) => ({ gates_held: r.linesHeld | 0 }),
  5: (r) => ({ saved: r.trucksSaved | 0, trucks_total: r.trucksTotal | 0 }),
};

/** Write a mission's outcome into story variables. */
export function applyMissionResult(id, st, result) {
  st.set('won', !!result.won);
  for (const [name, value] of Object.entries(RESULTS[id]?.(result) ?? {})) st.set(name, value);
}

/** Short Korean lines describing what the story changed for this mission (shown on the prep screen). */
export function describeMods(mods) {
  const out = [];
  if (mods.defendTarget) out.push(mods.defendTarget === 'clinic' ? '지킬 곳: 진료소' : '지킬 곳: 발전소');
  if (mods.trucks) out.push(`피난 차량 ${mods.trucks}대`);
  if (mods.townSentries) out.push('마을 방어포 둘 합류');
  if (mods.pilotMult) out.push('진통 패치: 조종사 체력과 회복 증가');
  if (mods.cooldownMult) out.push('고친 중계탑: 폭격 대기 감소');
  if (mods.bossHpMult) out.push('자장가: 거상 약화');
  if (mods.spawnMult) out.push(mods.frontGate ? '버텨 낸 앞 관문: 무리 감소' : '피난로 개방: 무리 감소');
  if (mods.escort) out.push(`앞장서는 경기갑 ${mods.escort}대`);
  if (mods.salvaged) out.push(`고친 경기갑 ${mods.salvaged}대 합류`);
  if (mods.walkers) out.push('파수꾼 1대 합류');
  if (mods.proxy) out.push('다라의 원격 기갑 합류');
  return out;
}
