// Colours for the strike viewer (test/dev-strikes.mjs) to show beside what the config says today: a rule on trial, or how it was before a change.
// Leave the list empty when there is nothing to compare. { id, name, colors: { strike id: '#rrggbb' }, apply(FX): what else differs }; a strike
// without a colour here keeps its own.

/** Before the hue said what a strike does (STRIKE_COLORS). */
const before = {
  id: 'before', name: '바꾸기 전',
  colors: {
    strafe: '#ffe81a', cluster: '#5cff1f', barrage: '#ff9d00', napalm: '#ff7d66', sentry: '#8ff5c0', shield: '#66ccff', airstrike: '#a640ff',
    railgun: '#cff6ff', rocketSentry: '#9db0ff', sunlance: '#ffe9a8', emp: '#2673ff', stasis: '#00e0c6', resonance: '#ff66e0', resupply: '#a6ffb8',
    squad: '#7ab8ff', wing: '#46e6ff', mechdrop: '#ffe066',
  },
  apply(FX) {
    Object.assign(FX.explosion.tint, { flash: 0.75, light: 0.5, spark: 1, ember: 1 });
    Object.assign(FX.strike.fire, { color: '#ffa28e', glowColor: '#ff6250' });
  },
};

export const PALETTES = [before];
