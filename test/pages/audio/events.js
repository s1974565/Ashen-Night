// The sound bank and single events, rendered one by one.
import { ALLIES } from '../../../src/config/index.js';
import { SAMPLES } from '../../../src/audio/samples.js';
import { createBank } from '../../../src/audio/synth.js';
import { SR, analyse, channels, sheet, wav } from './analysis.js';
import { renderEvents, surfaceWorld } from './stage.js';

/** Every sample: render time, length, level, NaN and how well a loop closes. */
export const bankReport = () => {
  const ctx = new OfflineAudioContext(2, SR, SR);
  const bank = createBank(ctx, SAMPLES);
  const out = [];
  let total = 0;
  for (const name of Object.keys(SAMPLES)) {
    const t0 = performance.now();
    const v = bank.get(name);
    const ms = performance.now() - t0;
    total += ms;
    const a = analyse(channels(v[0]), SR);
    let seam = null;
    if (SAMPLES[name].loop) {
      const d = v[0].getChannelData(0), n = d.length;
      const steps = new Float32Array(n - 1);
      for (let i = 1; i < n; i++) steps[i - 1] = Math.abs(d[i] - d[i - 1]);
      steps.sort();
      seam = +(Math.abs(d[0] - d[n - 1]) / (steps[Math.floor(n * 0.999)] || 1)).toFixed(2); // seam jump vs the 99.9th percentile step
    }
    out.push({ name, ms: +ms.toFixed(1), variants: v.length, len: +v[0].duration.toFixed(2), peak: a.peak, rms: a.rms, nan: a.nan, seam });
  }
  return { total: +total.toFixed(0), count: out.length, samples: out };
};

const EVENTS = [
  { type: 'shot', mode: 'mech', side: 1 }, { type: 'shot', mode: 'pilot', side: 0 }, { type: 'rocketSalvo' },
  { type: 'hit', x: 60, y: 0, owner: 'player' }, { type: 'hit', x: 60, y: 0, wall: true },
  { type: 'explosion', x: 150, y: 0, radius: 64 }, { type: 'explosion', x: 250, y: 100, radius: 160, big: true },
  { type: 'explosion', x: 2400, y: 0, radius: 160, big: true }, { type: 'explosion', x: 60, y: 0, radius: 160, big: true },
  { type: 'impact', x: 200, y: 0, r: 275, source: 'slam' }, { type: 'impact', x: 100, y: 0, r: 78, source: 'leap' },
  { type: 'impact', x: 80, y: 0, r: 12, source: 'bolt' }, { type: 'impact', x: 120, y: 0, r: 78, source: 'spit' },
  { type: 'kill', x: 80, y: 0, enemy: 'mite', radius: 13 }, { type: 'kill', x: 120, y: 0, enemy: 'charger', radius: 34 },
  { type: 'kill', x: 300, y: 0, enemy: 'nest', radius: 90 }, { type: 'kill', x: 600, y: 0, enemy: 'colossus', radius: 110 },
  { type: 'kill', x: 900, y: 0, enemy: 'massif', radius: 220 }, { type: 'bossArrive', x: 1600, y: 0, enemy: 'massif' }, { type: 'titanWarn', x: 2600, y: 0 },
  { type: 'baseDown', x: 500, y: 0, r: 260 }, { type: 'telegraph', x: 700, y: 0, source: 'slam', t: 1.9, enemy: 'massif' },
  { type: 'enemyShot', x: 400, y: 0, enemy: 'reaver' }, { type: 'enemyShot', x: 400, y: 0, enemy: 'spitter', lob: true },
  { type: 'enemyShot', x: 900, y: 0, enemy: 'mortar', lob: true }, { type: 'leap', x: 250, y: 0 },
  { type: 'fuse', x: 100, y: 0, t: 1 }, { type: 'charge', x: 300, y: 0, phase: 'windup' }, { type: 'charge', x: 300, y: 0, phase: 'dash' },
  { type: 'spawn', x: 300, y: 0 }, { type: 'summon', x: 400, y: 0, enemy: 'brood' }, { type: 'nestStirs', x: 500, y: 0, enemy: 'nest', t: 1 }, { type: 'nestPours', x: 500, y: 0, enemy: 'nest', n: 70 }, { type: 'telegraph', x: 200, y: 0, source: 'shell', t: 1.8 },
  { type: 'telegraph', x: 400, y: 0, source: 'slam', t: 1.5 }, { type: 'telegraph', x: 400, y: 0, source: 'beam', t: 1.3 },
  { type: 'sentryShot', x: 150, y: 0, id: 1, kind: 'rocket' },
  { type: 'beacon', id: 'barrage', x: 400, y: 0 }, { type: 'beacon', id: 'railgun', x: 400, y: 0 }, { type: 'beacon', id: 'squad', x: 300, y: 0 },
  { type: 'jet', id: 'strafe', top: 900, x0: -1300, y0: 200, x1: 1940, y1: 200, dur: 2.4, lead: 1.1, pass: 0 }, { type: 'jet', id: 'airstrike', top: 2300, x0: -1100, y0: -300, x1: 1997, y1: -300, dur: 3.5, lead: 1.25, pass: 0 },
  { type: 'strafe', x: 300, y: 0 }, { type: 'rail', x: 400, y: 0 }, { type: 'emp', x: 300, y: 0 }, { type: 'domeUp', x: 200, y: 0 },
  { type: 'domeHit', x: 150, y: 0, amount: 60, left: 0.7 }, { type: 'domeDown', x: 150, y: 0 }, { type: 'field', id: 'napalm', x: 300, y: 0 },
  { type: 'pod', x: 300, y: 0, big: true }, { type: 'reinforce', x: 0, y: 0 },
  { type: 'footstep', mode: 'mech', surface: 'concrete' }, { type: 'footstep', mode: 'mech', surface: 'water' },
  { type: 'footstep', mode: 'mech', surface: 'snow' }, { type: 'footstep', mode: 'mech', surface: 'bridge' },
  { type: 'footstep', mode: 'pilot', surface: 'gravel' }, { type: 'dash', mode: 'mech' }, { type: 'jump', mode: 'mech' },
  { type: 'land', mode: 'mech', impact: 1, surface: 'dirt' }, { type: 'land', mode: 'pilot', impact: 1, height: 16 }, { type: 'eject' }, { type: 'embark' },
  { type: 'hurt', frac: 0.15, fromX: 0, fromY: 300 }, { type: 'obstacleHit', id: 1, kind: 'house', x: 150, y: 0, amount: 30 },
  { type: 'obstacleHit', id: 2, kind: 'car', x: 150, y: 0, amount: 30 }, { type: 'obstacleHit', id: 3, kind: 'tree', x: 150, y: 0, amount: 30 },
  { type: 'collapse', id: 4, kind: 'apartment', style: 'panel', x: 400, y: 0, hw: 110, hh: 60, height: 220, explosive: false },
  { type: 'collapse', id: 5, kind: 'house', style: 'cottage', x: 250, y: 0, hw: 60, hh: 45, height: 70 },
  { type: 'collapse', id: 6, kind: 'tree', x: 200, y: 0, r: 14, height: 180, topple: { dir: 0.5, len: 180 } },
  { type: 'collapse', id: 7, kind: 'watertower', x: 300, y: 0, r: 36, height: 220, topple: { dir: 2, len: 220 } },
  { type: 'tankWarn', id: 8, x: 250, y: 0, kind: 'tank', t: 1.2 }, { type: 'chainBlast', x: 300, y: 0, radius: 200, kind: 'tank' },
  { type: 'cache', kind: 'salvage', x: 0, y: 0 }, { type: 'cache', kind: 'medkit', x: 0, y: 0 },
  { type: 'structureDown', x: 400, y: 0, kind: 'clinic' }, { type: 'bossArrive', x: 1500, y: 0, enemy: 'colossus' },
  { type: 'codeKey', dir: 'U', step: 1 }, { type: 'codeOk' }, { type: 'codeFail' }, { type: 'ui' }, { type: 'hover' }, { type: 'choice' },
  { type: 'allyDown', x: 150, y: 0, allyType: 'trooper' }, { type: 'missionWon' },
  // squads, side objectives and free play
  { type: 'hit', x: 60, y: 0, owner: 'player', crit: true }, { type: 'hit', x: 60, y: 0, owner: 'player', armor: true }, { type: 'kill', x: 80, y: 0, enemy: 'mite', radius: 13, crit: true },
  { type: 'hit', x: 150, y: 0, ground: true }, ...['dirt', 'asphalt', 'water', 'snow', 'gravel', 'bridge'].map((surface) => ({ type: 'hit', x: 150, y: 0, ground: true, surface })),
  { type: 'sideStart', x: 0, y: 600, kind: 'rescue' }, { type: 'sideDone', kind: 'rescue' },
  { type: 'sideFail', kind: 'rescue' }, { type: 'picksOffer', options: [] }, { type: 'picked', id: 'x' },
  ...['contact', 'man down', 'thanks', 'big one'].map((kind) => ({ type: 'allyCallout', id: 1, kind, x: 100, y: 100 })),
  ...Object.keys(ALLIES).flatMap((allyType) => [{ type: 'allyShot', x: 150, y: 0, allyType, kind: allyType }, { type: 'allyReload', x: 80, y: 0, allyType, kind: allyType }]),
  { type: 'allyShot', x: 1500, y: 0, allyType: 'trooper', kind: 'far' }, { type: 'allyHit', x: 80, y: 0 },
  // supplies, assaults and the extraction
  { type: 'pod', id: 'resupply', x: 200, y: 0 }, { type: 'resupplied', x: 100, y: 0 }, { type: 'supplyEnd', x: 100, y: 0 }, { type: 'sentryEnd', x: 100, y: 0 },
  { type: 'explosion', x: 350, y: 0, radius: 125, big: true, source: 'rocket', owner: 'player' }, ...[['cluster', 125], ['turretRocket', 80], ['barrage', 125], ['railgun', 70], ['airstrike', 190]].map(([source, radius]) => ({ type: 'explosion', x: 350, y: 0, radius, big: radius > 100, source, owner: 'strike' })),
  { type: 'beacon', id: 'cluster', x: 400, y: 0 },
  { type: 'assault', phase: 'warn', x: 850, y: 0, a: 0, n: 150, t: 5, pour: 6 }, { type: 'assault', phase: 'pour', x: 850, y: 0, a: 0, n: 150, t: 6, pour: 6 },
  { type: 'assault', phase: 'warn', x: 1250, y: 0, a: 0, n: 1600, t: 15, pour: 9, horde: true },
  { type: 'extractCall', x: 0, y: 0, t: 20 }, { type: 'extractArrive', x: 0, y: 0 }, { type: 'extractFail' },
  // the three-line defence
  { type: 'gateWarn', name: '중앙 관문', share: 0.5, x: 900, y: 0 }, { type: 'gateWarn', name: '중앙 관문', share: 0.25, x: 910, y: 0 },
  { type: 'structureHit', x: 200, y: 0, kind: 'gate', name: '중앙 관문' }, { type: 'structureHit', x: 200, y: 0, kind: 'relay' }, { type: 'structureDown', x: 400, y: 0, kind: 'gate' },
  { type: 'lineFall', x: 0, y: 1500, t: 22 }, { type: 'lineReady' },
  // the breakthrough and the bases
  { type: 'furnaceDown', x: 500, y: 0, left: 1 }, { type: 'furnaceDown', x: 510, y: 0, left: 0 }, { type: 'coreBared', x: 600, y: 0 }, { type: 'shieldWear', x: 300, y: 0, owner: 'player', amount: 12, left: 0.6 }, { type: 'shieldWear', x: 300, y: 0, owner: 'strike', amount: 2600, left: 0.3 }, { type: 'shieldTouch', x: 30, y: 0 }, { type: 'shieldDown', x: 600, y: 0 }, { type: 'lineBreak', x: 500, y: 0 }, { type: 'lineBreak', x: 510, y: 0, last: true }, { type: 'barrierTouch', x: 30, y: 0 }, { type: 'kill', x: 500, y: 0, enemy: 'furnace', radius: 36 }, ...['baseAlert', 'raid', 'baseDown'].flatMap((type) => ['small', 'large'].map((size) => ({ type, size, kind: size, x: 700, y: 0 }))),
  { type: 'shove', x: 60, y: 0, enemy: 'mite', blocked: false }, { type: 'shove', x: 60, y: 0, enemy: 'charger', blocked: true, kind: 'blocked' }, { type: 'surge', n: 3 },
];

const label = (ev) => [ev.type, ev.mode, ev.id, ev.enemy, ev.source, ev.surface, ev.kind, ev.phase, ev.x !== undefined ? '@' + ev.x : ''].filter(Boolean).join(':');

export const eventReport = async (filter, specNames = []) => {
  const out = [], specs = [], wavs = {};
  for (const ev of EVENTS) {
    const name = label(ev);
    if (filter && !new RegExp(filter).test(name)) continue;
    const secs = ['collapse', 'jet', 'bossArrive', 'chainBlast', 'beacon', 'explosion', 'kill', 'missionWon', 'reinforce', 'field', 'pod', 'extractArrive', 'lineFall'].includes(ev.type) ? 8 : 4;
    const t0 = performance.now();
    const { chs } = await renderEvents([ev], secs, ev.surface && ev.ground ? { world: surfaceWorld(ev.surface) } : {});
    const a = analyse(chs, SR, specNames.some((s) => name.includes(s)) ? 120 : 0);
    out.push({ name, renderMs: Math.round(performance.now() - t0), ...a, cols: undefined });
    if (a.cols.length) { specs.push({ name, cols: a.cols }); wavs[name] = wav(chs, SR); }
  }
  return { out, png: specs.length ? sheet(specs) : null, wavs };
};

