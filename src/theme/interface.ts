import { hudPigments, oklch } from './color.ts';
import { typographyCss } from './typography.ts';

// Pigments shared by several surfaces at different opacities.
const steel = [0.761144, 0.036326, 248.304] as const;
const white = [1, 0, 0] as const;
const sky = [0.215492, 0.018243, 255.719] as const;
const night = [0.12713, 0.008827, 253.655] as const;
const panel = [0.171151, 0.01228, 254.158] as const;
const black = [0, 0, 0] as const;
const fire = [0.788005, 0.147114, 58.192] as const;
const actions = [0.189858, 0.013761, 258.363] as const;
const scrim = [0.137282, 0.008988, 244.059] as const;
const marker = [0.141801, 0.011597, 244.935] as const;
const glass = [0.1518, 0.010963, 247.71] as const;
const reflection = [0.899452, 0.02971, 240.206] as const;
const glint = [0.763588, 0.013307, 228.986] as const;
const far = [0.832794, 0, 0] as const;
const strong = [0.224875, 0.03489, 237.442] as const;
const breach = [0.779996, 0.140644, 48.718] as const;
const urgent = [0.18755, 0.058382, 28.83] as const;

/** Injected into the page by the build. */
export const themeCss = `:root {${typographyCss}
  /* Menu text and surfaces */
  --bg: ${oklch(0.162355, 0.009793, 255.662)};
  --line: ${oklch(...steel, 0.18)};
  --text: ${oklch(0.908302, 0.014622, 244.729)};
  --muted: ${oklch(0.673553, 0.024369, 248.189)};
  --amber: ${oklch(...hudPigments.speaker)};
  --cyan: ${oklch(...hudPigments.player)};
  --red: ${oklch(0.715077, 0.178475, 27.969)};
  --teal: ${oklch(0.904293, 0.097839, 185.16)};
  --primary: ${oklch(0.928308, 0.063719, 78.426)};
  --secondary: ${oklch(0.877418, 0.013749, 240.977)};
  --white: ${oklch(...white)};
  --black: ${oklch(...black)};
  --key-bg: ${oklch(...white, 0.05)};
  --overlay-center: ${oklch(...sky, 0.55)};
  --overlay-edge: ${oklch(...night, 0.92)};
  --panel-top: ${oklch(0.202768, 0.016028, 256.824, 0.94)};
  --panel-bottom: ${oklch(...panel, 0.94)};
  --panel-rim: ${oklch(...white, 0.04)};
  --button-bg: ${oklch(...panel, 0.6)};
  --button-hover: ${oklch(...hudPigments.speaker, 0.12)};
  --button-edge: ${oklch(...hudPigments.speaker, 0.6)};
  --primary-start: ${oklch(...hudPigments.speaker, 0.16)};
  --primary-end: ${oklch(...hudPigments.speaker, 0.05)};
  --link-line: ${oklch(...hudPigments.speaker, 0.35)};
  --focus-ring: ${oklch(...hudPigments.speaker, 0.8)};
  --lock-overlay: ${oklch(...night, 0.55)};
  --lock-rule: ${oklch(...hudPigments.speaker, 0.5)};
  --lock-bg: ${oklch(0.180836, 0.013931, 258.359, 0.92)};

  /* Title and start screen */
  --title-shade: ${oklch(...night, 0.35)};
  --title-clear: ${oklch(...night, 0.15)};
  --title-edge: ${oklch(...night, 0.6)};
  --title-text: ${oklch(0.921893, 0.018281, 78.238)};
  --title-glow: ${oklch(...fire, 0.3)};
  --start-top: ${oklch(...hudPigments.speaker, 0.24)};
  --start-bottom: ${oklch(0.290117, 0.051003, 67.679, 0.55)};
  --start-glow: ${oklch(...fire, 0.16)};
  --start-hover-top: ${oklch(...hudPigments.speaker, 0.36)};
  --start-hover-bottom: ${oklch(0.346412, 0.064226, 65.812, 0.6)};

  /* Preparation and briefing */
  --card-bg: ${oklch(...white, 0.03)};
  --selected: ${oklch(...hudPigments.speaker, 0.1)};
  --closed-bg: ${oklch(...hudPigments.speaker, 0.14)};
  --cost: ${oklch(0.759149, 0.095438, 30.739)};
  --job: ${oklch(0.814858, 0.018587, 245.435)};
  --job-bg: ${oklch(...steel, 0.16)};
  --gauge-tick: ${oklch(...steel, 0.2)};
  --code-bg: ${oklch(...white, 0.08)};
  --code-on: ${oklch(0.203212, 0.031734, 69.724)};
  --briefing: ${oklch(0.89787, 0.025309, 81.12)};
  --stock: ${oklch(0.211538, 0.01586, 256.82)};
  --actions-top: ${oklch(...actions, 0.6)};
  --actions-bottom: ${oklch(...actions, 0.98)};
  --foe: ${oklch(0.714931, 0.118708, 45.302)};
  --note-bg: ${oklch(...hudPigments.speaker, 0.07)};
  --note: ${oklch(0.842593, 0.033081, 76.408)};

  /* Story, maps and results */
  --story-top: ${oklch(...night, 0.2)};
  --story-middle: ${oklch(...night, 0.75)};
  --story-bottom: ${oklch(...night, 0.95)};
  --narration: ${oklch(0.816929, 0.015891, 77.052)};
  --you: ${oklch(...hudPigments.you)};
  --skip-bg: ${oklch(...panel, 0.75)};
  --chapter: ${oklch(0.908089, 0.024594, 77.45)};
  --chapter-glow: ${oklch(0.806515, 0.138313, 61.918, 0.3)};
  --toast-bg: ${oklch(0.200677, 0.027087, 70.609, 0.9)};
  --map-bg: ${oklch(...hudPigments.mapBackground)};
  --map-busy: ${oklch(...scrim, 0.62)};
  --base-guide: ${oklch(0.844182, 0.064306, 47.939)};
  --map-title: ${oklch(0.917342, 0.032514, 80.99)};
  --seed-focus: ${oklch(...hudPigments.speaker, 0.7)};
  --result-heading: ${oklch(0.929219, 0.033586, 81.984)};
  --result-rule: ${oklch(...steel, 0.1)};
  --result-row: ${oklch(0.801572, 0.019399, 243.028)};

  /* Loading and performance */
  --loading-center: ${oklch(...sky)};
  --loading-edge: ${oklch(...night)};
  --loading-track: ${oklch(...steel, 0.14)};
  --loading-start: ${oklch(0.570693, 0.112861, 58.53)};
  --loading-sheen: ${oklch(0.948439, 0.044934, 78.06, 0.5)};
  --ash: ${oklch(0.805578, 0.023564, 78.188, 0.35)};
  --perf-bg: ${oklch(...marker, 0.78)};

  /* Shadows by opacity */
  --shadow-35: ${oklch(...black, 0.35)};
  --shadow-40: ${oklch(...black, 0.4)};
  --shadow-45: ${oklch(...black, 0.45)};
  --shadow-50: ${oklch(...black, 0.5)};
  --shadow-55: ${oklch(...black, 0.55)};
  --shadow-60: ${oklch(...black, 0.6)};
  --shadow-65: ${oklch(...black, 0.65)};
  --shadow-70: ${oklch(...black, 0.7)};
  --shadow-75: ${oklch(...black, 0.75)};
  --shadow-80: ${oklch(...black, 0.8)};
  --shadow-85: ${oklch(...black, 0.85)};
  --shadow-90: ${oklch(...black, 0.9)};
  --shadow-95: ${oklch(...black, 0.95)};

  /* HUD text, markers and team colours */
  --ink: ${oklch(...hudPigments.ink)};
  --ink2: ${oklch(...hudPigments.ink, 0.66)};
  --ink3: ${oklch(...hudPigments.ink, 0.38)};
  --rule: ${oklch(...hudPigments.ink, 0.16)};
  --ally: ${oklch(...hudPigments.ally)};
  --obj: ${oklch(...hudPigments.objective)};
  --side: ${oklch(...hudPigments.side)};
  --supply: ${oklch(...hudPigments.supply)};
  --lz: ${oklch(...hudPigments.extract)};
  --warn: ${oklch(...hudPigments.warn)};
  --low: ${oklch(...hudPigments.low)};
  --danger: ${oklch(...hudPigments.danger)};
  --enemy: ${oklch(...hudPigments.enemy)};
  --base: ${oklch(...hudPigments.base)};
  --dawn: ${oklch(0.904279, 0.084223, 77.467)};
  --glass: ${oklch(...glass, 0.52)};
  --glass-light: ${oklch(...glass, 0.5)};

  /* Cockpit and damage vignette */
  --canopy-edge: ${oklch(0.873598, 0.014554, 238.036, 0.13)};
  --canopy-tick: ${oklch(...hudPigments.ink, 0.3)};
  --reflection-top: ${oklch(...reflection, 0.022)};
  --reflection-bottom: ${oklch(...reflection, 0.012)};
  --reflection-side: ${oklch(...reflection, 0.016)};
  --canopy-glint: ${oklch(...glint, 0.035)};
  --canopy-glint-soft: ${oklch(...glint, 0.025)};
  --canopy-tint: ${oklch(0.28603, 0.029166, 244.934, 0.12)};
  --canopy-shade: ${oklch(0.11871, 0.011589, 240.751, 0.42)};
  --damage-edge: ${oklch(0.561301, 0.214506, 27.067, 0.62)};
  --damage-edge-low: ${oklch(0.573188, 0.224245, 27.378, 0.5)};
  --damage-low-haze: ${oklch(0.536726, 0.211639, 27.238, 0.2)};
  --damage-low-ring: ${oklch(0.519197, 0.207099, 27.336, 0.6)};
  --damage-edge-critical: ${oklch(0.597738, 0.237294, 27.624, 0.78)};
  --damage-critical-haze: ${oklch(0.51866, 0.207621, 27.219, 0.3)};
  --damage-critical-ring: ${oklch(0.465491, 0.187915, 27.251, 0.82)};
  --hurt: ${oklch(0.692742, 0.198084, 31.154, 0.3)};
  --immunity-edge: ${oklch(0.74, 0.14, 245, 0.58)};
  --immunity-haze: ${oklch(0.66, 0.17, 252, 0.32)};

  /* Aiming, incoming fire and reload */
  --reticle: ${oklch(...hudPigments.ink, 0.22)};
  --range-ring: ${oklch(...far, 0.5)};
  --partial-hit: ${oklch(...hudPigments.ink, 0.62)};
  --ricochet: ${oklch(0.67646, 0.013696, 229.027)};
  --out-of-range: ${oklch(...far)};
  --hostile-hit: ${oklch(0.637443, 0.190348, 28.768, 0.9)};
  --hostile-halo: ${oklch(0.534238, 0.203544, 29.368, 0.6)};
  --friendly-hit: ${oklch(0.805881, 0.121461, 86.373, 0.9)};
  --friendly-halo: ${oklch(0.724383, 0.124627, 86.586, 0.5)};
  --ready: ${oklch(0.834404, 0.175073, 150.701)};
  --reloading: ${oklch(0.858158, 0.138039, 80.545)};
  --magazine-case: ${oklch(...scrim, 0.35)};
  --magazine-track: ${oklch(...hudPigments.ink, 0.25)};
  --magazine-outline: ${oklch(...scrim, 0.45)};

  /* World markers and objectives */
  --marker-bg: ${oklch(...marker, 0.55)};
  --marker-core: ${oklch(...marker, 0.45)};
  --marker-edge: ${oklch(...marker, 0.15)};
  --marker-bar: ${oklch(0.14041, 0.017826, 243.229, 0.75)};
  --marker-strong-core: ${oklch(...strong, 0.72)};
  --marker-strong-edge: ${oklch(...strong, 0.35)};
  --hold-bg: ${oklch(...scrim, 0.66)};
  --hold-track: ${oklch(...hudPigments.ink, 0.14)};
  --hold-divider: ${oklch(...scrim, 0.8)};
  --hold-sheen: ${oklch(...white, 0.5)};
  --abandoned: ${oklch(0.715058, 0.015259, 231.303)};
  --goal-bg: ${oklch(...scrim, 0.78)};
  --goal-fade: ${oklch(...scrim, 0.6)};
  --progress-tick: ${oklch(0.161829, 0.008023, 248.322)};
  --task-rule: ${oklch(...hudPigments.side, 0.45)};
  --task-fade: ${oklch(...scrim, 0.36)};
  --loss: ${oklch(0.760515, 0.142819, 27.581)};
  --breach-bg: ${oklch(...breach, 0.2)};
  --breach: ${oklch(...breach)};
  --extract-track: ${oklch(...hudPigments.ink, 0.1)};
  --zone-name: ${oklch(0.933773, 0.023419, 82.12)};
  --denied: ${oklch(0.763808, 0.140449, 28.123)};
  --denied-halo: ${oklch(...hudPigments.danger, 0.65)};
  --denied-detail: ${oklch(0.911056, 0.027774, 40.191)};
  --urgent-halo: ${oklch(...hudPigments.danger, 0.75)};
  --urgent-core: ${oklch(...urgent, 0.6)};
  --urgent-edge: ${oklch(...urgent, 0.2)};

  /* Boss and radar */
  --boss-name: ${oklch(0.875971, 0.040661, 56.283)};
  --boss-left: ${oklch(0.834927, 0.091971, 31.506)};
  --boss-outline: ${oklch(...hudPigments.big, 0.35)};
  --boss-trail: ${oklch(0.95061, 0.044383, 79.309, 0.85)};
  --boss-hp-start: ${oklch(0.525243, 0.169487, 28.945)};
  --boss-hp-end: ${oklch(0.623105, 0.167684, 33.183)};
  --shield-outline: ${oklch(0.817444, 0.135933, 65.475, 0.4)};
  --shield-hp-start: ${oklch(0.610895, 0.137382, 56.072)};
  --shield-hp-end: ${oklch(0.82468, 0.135577, 68.255)};
  --shield-left: ${oklch(0.883368, 0.090808, 71.021)};
  --threat-track: ${oklch(...hudPigments.ink, 0.12)};
  --safe: ${oklch(0.79418, 0.068432, 151.359)};
  --caution: ${oklch(0.81047, 0.107884, 93.857)};
  --tactical-bg: ${oklch(...scrim, 0.86)};
  --tactical-title: ${oklch(0.922268, 0.029172, 82.595)};

  /* Notifications and radio */
  --notice-danger: ${oklch(0.88336, 0.041568, 29.075)};
  --notice-side: ${oklch(0.922874, 0.033398, 135.534)};
  --notice-supply: ${oklch(0.943246, 0.027359, 153.872)};
  --notice-warn: ${oklch(0.912311, 0.040999, 81.704)};
  --notice-base: ${oklch(0.915023, 0.031518, 45.273)};
  --notice-cache: ${oklch(0.923805, 0.043216, 94.085)};
  --cache-parts: ${oklch(0.81, 0.14, 60)};
  --cache-rocket: ${oklch(0.94, 0.17, 103)};
  --cache-health: ${oklch(0.93, 0.115, 163)};
  --radio-bg: ${oklch(0.1255, 0.010441, 241.768, 0.62)};
  --radio-history: ${oklch(0.839751, 0.012104, 231.685)};
  --glass-shaded: ${oklch(...glass, 0.6)};
  --banner-danger: ${oklch(0.739923, 0.126471, 27.61)};
  --banner-ally: ${oklch(0.870408, 0.046124, 221.112)};
  --banner-win: ${oklch(0.915255, 0.052405, 89.042)};
  --tip-rule: ${oklch(...hudPigments.warn, 0.4)};
  --tip: ${oklch(0.930904, 0.009362, 242.843)};

  /* Upgrades and strike codes */
  --pick-bg: ${oklch(0.165569, 0.013237, 248.647, 0.72)};
  --pick-rule: ${oklch(...hudPigments.ally, 0.45)};
  --pick-hover: ${oklch(...hudPigments.ally, 0.6)};
  --pick-chosen-top: ${oklch(0.377831, 0.045121, 233.026, 0.6)};
  --pick-chosen-bottom: ${oklch(0.169822, 0.015745, 248.785, 0.55)};
  --cancel-edge: ${oklch(...hudPigments.ink, 0.6)};
  --glass-dense: ${oklch(...glass, 0.7)};
  --strike-bg: ${oklch(...glass, 0.68)};
  --cooldown: ${oklch(0.12053, 0.00972, 252.888, 0.72)};
  --strike-code-bg: ${oklch(...hudPigments.ink, 0.13)};
  --strike-code: ${oklch(0.964689, 0.005051, 228.818)};
  --strike-code-on: ${oklch(0.162421, 0.022638, 70.199)};
  --special-bg: ${oklch(...glass, 0.8)};
  --unavailable: ${oklch(0.719408, 0.174987, 28.315)};
  --mech-code-bg: ${oklch(...glass, 0.72)};

  /* Health and status */
  --health-track: ${oklch(...hudPigments.ink, 0.09)};
  --health: ${oklch(...hudPigments.ink, 0.88)};
  --pilot-health: ${oklch(0.839969, 0.060726, 184.248)};
  --critical-track: ${oklch(0.300934, 0.11317, 26.558, 0.7)};
  --critical-outline: ${oklch(0.685844, 0.203601, 29.493, 0.7)};
  --critical-health: ${oklch(0.667829, 0.219654, 29.257)};
  --chip-bg: ${oklch(...glass, 0.25)};
  --chip-ok: ${oklch(...hudPigments.ally, 0.35)};
}`;
