// The campaign as plain data: what a new one starts with, what it can buy and what a mech goes out with on a given night.
import { ABILITIES, FIRST_LOADOUT, FIRST_WEAPON, LOADOUT_SLOTS, STRIKES, WEAPONS } from '../config/index.js';

/** Every strike that can be picked for a loadout. */
export const LOADOUT_STRIKES = Object.keys(STRIKES).filter((id) => !STRIKES[id].special);

/** What is unlocked from the start. */
export const STARTING_STRIKES = LOADOUT_STRIKES.filter((id) => STRIKES[id].unlocked);

/** What a mech has when nothing is held back: free play, the three-line defence and the breakthrough. */
export const ALL_ABILITIES = Object.keys(ABILITIES);

/** Seed of a playthrough: each gets its own generated nights. */
export const newSeed = () => (Math.random() * 0x7fffffff) | 0;

export function newCampaign(difficulty) {
  return { difficulty, salvage: 0, upgrades: {}, strikeLevels: {}, unlocked: [...STARTING_STRIKES], loadout: [...FIRST_LOADOUT],
    weapons: [FIRST_WEAPON], weapon: FIRST_WEAPON, abilities: [], storyState: null, pendingMission: null, finished: false, seed: newSeed() };
}

const isUnderWay = ({ pendingMission, salvage, upgrades }) => pendingMission > 1 || salvage > 0 || Object.keys(upgrades).length > 0;

/**
 * A stored campaign in today's shape. One from before main guns and abilities were bought, with its first night behind it, had
 * the dash all along and keeps it.
 */
export function restoreCampaign(saved) {
  const campaign = { ...newCampaign('normal'), ...saved };
  if (!saved.abilities && isUnderWay(campaign)) campaign.abilities = ['dash'];
  campaign.unlocked = [...new Set([...STARTING_STRIKES, ...campaign.unlocked])];
  return campaign;
}

/** Unlock a strike and take it along if a slot is free. False when it is unknown or already unlocked. */
export function unlockStrike(campaign, id) {
  if (!STRIKES[id] || campaign.unlocked.includes(id)) return false;
  campaign.unlocked.push(id);
  if (campaign.loadout.length < LOADOUT_SLOTS) campaign.loadout.push(id);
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

/** Does the mech have the ability on that night: bought, or come by itself by then? */
export const hasAbility = (campaign, id, night) => campaign.abilities.includes(id) || ABILITIES[id].night <= night;

/** buildWorld's options for a night of the campaign. */
export const kitFor = (campaign, night) => ({
  seed: campaign.seed, difficulty: campaign.difficulty, loadout: campaign.loadout, upgrades: campaign.upgrades,
  strikeLevels: campaign.strikeLevels, weapon: campaign.weapon,
  abilities: ALL_ABILITIES.filter((id) => hasAbility(campaign, id, night)),
});
