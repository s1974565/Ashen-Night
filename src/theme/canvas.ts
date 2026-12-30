import { channels, hex, hudPigments, rgba } from './color.ts';

export const hudColors = {
  ink: hex(...hudPigments.ink),
  enemy: hex(...hudPigments.enemy),
  big: hex(...hudPigments.big),
  ally: hex(...hudPigments.ally),
  supply: hex(...hudPigments.supply),
  objective: hex(...hudPigments.objective),
  side: hex(...hudPigments.side),
  extract: hex(...hudPigments.extract),
  danger: hex(...hudPigments.danger),
  low: hex(...hudPigments.low),
  warn: hex(...hudPigments.warn),
  base: hex(...hudPigments.base),
  garrison: hex(...hudPigments.garrison),
  screen: hex(...hudPigments.screen),
  sealed: hex(...hudPigments.sealed),
  furnace: hex(...hudPigments.furnace),
  done: rgba(...hudPigments.ink, 0.5),
};

export const screenColors = {
  speaker: hex(...hudPigments.speaker),
  ability: hudColors.ally,
};

const glass = [0.141801, 0.011597, 244.935] as const;
const boundary = [0.919679, 0.077201, 81.265] as const;

// Surface samples are blended as bytes. For varying opacity only the alpha is added at draw time.
export const mapColors = {
  surface: {
    ash: channels(0.396749, 0.008553, 67.578),
    grass: channels(0.388462, 0.04156, 137.299),
    dirt: channels(0.432862, 0.033786, 73.702),
    field: channels(0.486926, 0.056196, 97.758),
    asphalt: channels(0.33582, 0.0097, 260.717),
    concrete: channels(0.495042, 0.004053, 247.907),
    sand: channels(0.562424, 0.043412, 87.509),
    rock: channels(0.477204, 0.008171, 67.63),
    snow: channels(0.841424, 0.014196, 247.996),
    mud: channels(0.362914, 0.024219, 72.019),
    gravel: channels(0.504995, 0.010621, 78.232),
    shallow: channels(0.469958, 0.056122, 235.127),
    water: channels(0.352301, 0.05924, 245.134),
    ice: channels(0.758529, 0.04338, 232.745),
    bridge: channels(0.548867, 0.020687, 78.134),
  },
  water: {
    lake: hex(0.375809, 0.063474, 242.052),
    river: hex(0.413329, 0.067531, 239.227),
    edge: rgba(0.808116, 0.067358, 235.04, 0.35),
  },
  road: {
    highway: hex(0.64931, 0.005023, 258.332),
    street: hex(0.565418, 0.006589, 264.512),
    dirt: hex(0.532916, 0.04091, 77.734),
    rail: hex(0.393366, 0.012832, 48.377),
  },
  railTie: hex(0.270088, 0.010594, 48.308),
  bridge: hex(0.697547, 0.031617, 80.59),
  rubble: rgba(0.544422, 0.019721, 67.394, 0.45),
  shadow: rgba(0, 0, 0, 0.38),
  obstacles: {
    home: hex(0.748812, 0.068144, 71.714),
    block: hex(0.765064, 0.02113, 250.439),
    ruin: hex(0.558606, 0.022694, 69.764),
    industry: hex(0.654929, 0.025081, 252.267),
    tall: hex(0.718827, 0.019923, 243.074),
    tank: hex(0.556026, 0.183123, 29.608),
    tree: hex(0.425476, 0.078573, 146.612),
    stone: hex(0.52758, 0.008831, 61.333),
    vehicle: hex(0.515141, 0.070682, 43.37),
    cover: hex(0.623396, 0.025735, 82.072),
  },
  blockHighlightRgb: channels(0.958184, 0.013104, 251.559).join(','),
  explosive: hex(0.703649, 0.192258, 37.817),
  preview: {
    background: hex(...hudPigments.mapBackground),
    edge: rgba(...boundary, 0.45),
  },
  player: hex(...hudPigments.player),
  structure: hex(...hudPigments.structure),
  nest: hex(0.685602, 0.203955, 30.034),
  boss: hex(0.669192, 0.218263, 28.541),
  fortress: hex(0.779996, 0.140644, 48.718),
  nextLine: hex(0.877418, 0.013749, 240.977),
  lostLine: hex(0.572315, 0.082112, 28.798),
  frontier: rgba(...hudPigments.screen, 0.55),
  roof: rgba(0.726099, 0.17727, 42.475, 0.3),
  falling: hex(0.654046, 0.232368, 29.025),
  labelHalo: rgba(0.1255, 0.010441, 241.768, 0.85),
  blipHalo: rgba(0, 0, 0, 0.7),
  landingShade: rgba(0.137854, 0.01075, 251.66, 0.26),
  landingRoad: hex(0.871817, 0.060321, 86.961),
};

export const tacticalColors = {
  background: rgba(0.131638, 0.009584, 242.743, 0.92),
  edge: rgba(...boundary, 0.4),
  cone: rgba(...hudPigments.ink, 0.14),
  playerOutline: rgba(0, 0, 0, 0.85),
};

export const radarColors = {
  center: rgba(0.196231, 0.020205, 248.893, 0.62),
  edge: rgba(...glass, 0.82),
  shadeCenter: rgba(...glass, 0.18),
  shadeEdge: rgba(...glass, 0.7),
  coneCenter: rgba(...hudPigments.ink, 0.12),
  coneEdge: rgba(...hudPigments.ink, 0.015),
  grid: rgba(...hudPigments.ink, 0.1),
  hazard: rgba(...hudPigments.danger, 0.75),
  rim: rgba(...hudPigments.ink, 0.22),
};

export const compassColors = {
  edge: rgba(...glass, 0),
  center: rgba(...glass, 0.45),
  tickRgb: channels(...hudPigments.ink).join(','),
  cardinalRgb: channels(0.915384, 0.028782, 84.593).join(','),
};

export const strutColors = {
  top: hex(0.16649, 0.007968, 248.305),
  bevel: hex(0.18882, 0.010287, 248.371),
  bottom: hex(0.138108, 0.005923, 245.022),
};
