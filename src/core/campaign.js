// The campaign as plain data: what a new one starts with, what it can buy and what a mech goes out with on a given night.
import { ABILITIES, FIRST_LOADOUT, FIRST_WEAPON, FREE_PARTS, LOADOUT_SLOTS, MISSIONS, STRIKES, STRIKE_LEVELS, TRIAL, UPGRADES, WEAPONS } from '../config/index.js';

/** Every strike that can be picked for a loadout. */
export const LOADOUT_STRIKES = Object.keys(STRIKES).filter((id) => !STRIKES[id].special);

/** May a strike be taken along to a mission? On a night whose machines are all down there already no squad is left to call (MISSIONS[id].noAllies). */
export const isAllowed = (missionId, id) => !(MISSIONS[missionId]?.noAllies && STRIKES[id].kind === 'squad');

/** How many strikes a mission lets the player take along. */
export const slotsOn = (missionId) => MISSIONS[missionId]?.slots ?? LOADOUT_SLOTS;

/** The strikes of the loadout that go along to a mission: the first of those it allows, as many as it has slots. */
export const takenTo = (missionId, { loadout }) => loadout.filter((id) => isAllowed(missionId, id)).slice(0, slotsOn(missionId));

/** How many strikes are still to be picked before a drop: every slot is to be filled, as far as the player owns strikes that the mission allows. */
export const picksLeft = (missionId, campaign) => Math.min(slotsOn(missionId), LOADOUT_STRIKES.filter((id) => campaign.unlocked.includes(id) && isAllowed(missionId, id)).length)
  - takenTo(missionId, campaign).length;

/** Take exactly the strikes `ids` along to a mission. What it does not allow stays in the loadout for the others, and what was in it already keeps its place, which decides what goes along where there are fewer slots. */
export function takeAlong(campaign, missionId, ids) {
  const kept = campaign.loadout.filter((id) => ids.includes(id) || !isAllowed(missionId, id));
  campaign.loadout = [...kept, ...ids.filter((id) => !kept.includes(id))];
}

/** On a mission with more slots than usual nothing stays behind for want of a pick: its free ones take what the player owns, first what does a job that nothing taken along does. */
export function fillSlots(campaign, missionId) {
  if (slotsOn(missionId) <= LOADOUT_SLOTS) return;
  const taken = takenTo(missionId, campaign), spare = campaign.unlocked.filter((id) => isAllowed(missionId, id) && !taken.includes(id));
  while (spare.length && taken.length < slotsOn(missionId)) {
    const other = spare.findIndex((id) => !taken.some((had) => STRIKES[had].job === STRIKES[id].job));
    taken.push(...spare.splice(Math.max(0, other), 1));
  }
  takeAlong(campaign, missionId, taken);
}

/** What is unlocked from the start. */
export const STARTING_STRIKES = LOADOUT_STRIKES.filter((id) => STRIKES[id].unlocked);

/** What a mech has when nothing is held back. */
export const ALL_ABILITIES = Object.keys(ABILITIES);

/** Seed of a playthrough: each gets its own generated nights. */
const newSeed = () => (Math.random() * 0x7fffffff) | 0;

export function newCampaign(difficulty) {
  return { difficulty, salvage: 0, upgrades: {}, strikeLevels: {}, unlocked: [...STARTING_STRIKES], loadout: [...FIRST_LOADOUT],
    weapons: [FIRST_WEAPON], weapon: FIRST_WEAPON, abilities: [], storyState: null, pendingMission: null, seed: newSeed(), refunds: {} };
}

/** Unlock a strike and take it along if a slot is free, on the mission that is next where that is known. False when it is unknown or already unlocked. */
export function unlockStrike(campaign, id, missionId) {
  if (!STRIKES[id] || campaign.unlocked.includes(id)) return false;
  campaign.unlocked.push(id);
  const taken = takenTo(missionId, campaign);
  if (taken.length < slotsOn(missionId)) takeAlong(campaign, missionId, [...taken, id]);
  return true;
}

/** Add a main gun to the hangar and take it along. */
export function unlockWeapon(campaign, id) {
  if (!WEAPONS[id] || campaign.weapons.includes(id)) return;
  campaign.weapons.push(id);
  campaign.weapon = id;
}

export function unlockAbility(campaign, id) {
  if (ABILITIES[id] && !campaign.abilities.includes(id)) campaign.abilities.push(id);
}

const priceOf = (defs, ids) => ids.reduce((sum, id) => sum + (defs[id].cost ?? 0), 0);
const levelsPrice = (levels, costsOf) => Object.entries(levels)
  .reduce((sum, [id, level]) => sum + costsOf(id).slice(0, level).reduce((a, b) => a + b, 0), 0);
const strikeLevelsPrice = (levels) => levelsPrice(levels, () => STRIKE_LEVELS.costs);

/** Parts that went into everything the campaign has bought. */
export const partsSpent = ({ upgrades, strikeLevels, unlocked, weapons, abilities }) => levelsPrice(upgrades, (id) => UPGRADES[id].costs)
  + strikeLevelsPrice(strikeLevels) + priceOf(STRIKES, unlocked) + priceOf(WEAPONS, weapons) + priceOf(ABILITIES, abilities);

/** Give everything bought back for its full price and take the first loadout. What the story gave (strikes without a price) stays. */
export function sellAll(campaign) {
  campaign.salvage += partsSpent(campaign);
  Object.assign(campaign, { upgrades: {}, strikeLevels: {}, abilities: [], weapons: [FIRST_WEAPON], weapon: FIRST_WEAPON,
    loadout: [...FIRST_LOADOUT], unlocked: campaign.unlocked.filter((id) => !STRIKES[id].cost) });
}

/** The strikes that a mission does not allow (isAllowed). */
export const closedStrikes = (missionId) => LOADOUT_STRIKES.filter((id) => !isAllowed(missionId, id));

/**
 * What went into the levels of the strikes that a night closes is there to spend on something else. `refunds` says how much came back for which, {id: parts}, also when the
 * night is begun again. They stay in the loadout, where they take no slot that night.
 */
export function refundClosed(campaign, missionId) {
  const { refunds, strikeLevels } = campaign;
  campaign.refunds = {};
  for (const id of closedStrikes(missionId)) {
    const parts = strikeLevelsPrice({ [id]: strikeLevels[id] ?? 0 });
    campaign.salvage += parts;
    if (parts || refunds[id]) campaign.refunds[id] = (refunds[id] ?? 0) + parts;
    delete strikeLevels[id];
  }
}

const toTheTop = (ids) => Object.fromEntries(ids.map((id) => [id, Infinity]));
/** No upgrade of a campaign from the storage stands above the levels there are. */
export function fitLevels(campaign) {
  for (const [id, level] of Object.entries(campaign.upgrades)) campaign.upgrades[id] = Math.min(level, UPGRADES[id].costs.length);
  return campaign;
}

/** Parts to spend outside the story; on the trial page what everything costs. */
const PARTS = TRIAL ? partsSpent({ upgrades: toTheTop(Object.keys(UPGRADES)), strikeLevels: toTheTop(LOADOUT_STRIKES), unlocked: LOADOUT_STRIKES, weapons: Object.keys(WEAPONS), abilities: ALL_ABILITIES }) : FREE_PARTS;

/**
 * Leave the campaign PARTS less what it has bought, whatever it had: outside the story parts are a fixed sum that no battle adds to.
 * More than that pays for is all given back.
 */
export function withFreeParts(campaign) {
  fitLevels(campaign).refunds = {};
  campaign.salvage = PARTS - partsSpent(campaign);
  if (campaign.salvage < 0) sellAll(campaign);
  return campaign;
}

/** The mech of a free mode, with PARTS to spend: that of its last setup `saved`, or without one a new campaign's with the strikes that the story hands out for nothing. */
export const freeCampaign = (saved, difficulty) => withFreeParts(saved ?? { ...newCampaign(difficulty), unlocked: LOADOUT_STRIKES.filter((id) => !STRIKES[id].cost) });

/** buildWorld's options for a mission: a night of the campaign, or a battle of a free mode. */
export const kitFor = (campaign, missionId) => ({
  seed: campaign.seed, difficulty: campaign.difficulty, loadout: takenTo(missionId, campaign), upgrades: campaign.upgrades,
  strikeLevels: campaign.strikeLevels, weapon: campaign.weapon,
  abilities: ALL_ABILITIES.filter((id) => campaign.abilities.includes(id)),
});
