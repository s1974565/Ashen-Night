// The defence of the dam: its gates whole, worn, waiting and falling, its turrets and the tower behind the last line.
import { ASSAULT, DEFENCE } from '../../../src/config/index.ts';
import { besideGate } from '../../../src/core/world/gate.ts';
import { query, number, list } from '../../lib/scene.js';
import { SOUTH } from './director.js';

const HORDE = ['mite', 'mite', 'mite', 'leaper', 'beetle', 'spitter', 'charger'];

/** Machines pressing toward a gate, from right at it to `deep` in front of it. */
function press({ enemy }, gate, count, deep) {
  for (let i = 0; i < count; i++) {
    const far = 40 + Math.random() ** 1.5 * deep;
    enemy(HORDE[i % HORDE.length], besideGate(gate, (Math.random() * 2 - 1) * (gate.half + far * 0.3), -far), { facing: SOUTH });
  }
}

/** The point beside gate g, `high` up: [x, y up, z]. */
const at = (g, u, v, high) => { const [x, y] = besideGate(g, u, v); return [x, high, y]; };

/** Where the camera stands, seen from gate g. */
const VIEWS = {
  post: (S, g) => { [S.p.x, S.p.y] = besideGate(g, number('side', 0), number('back', 330)); },
  eye: (S, g) => S.look(at(g, number('side', 0), number('back', 330), 58), at(g, 0, -400, 58)),
  north: (S, g) => S.look(at(g, number('side', 120), -number('back', 420), number('high', 90)), at(g, 0, 0, 60)),
  high: (S, g) => S.look(at(g, number('side', 380), number('back', 520), number('high', 330)), at(g, 0, -60, 30)),
  core: (S) => S.look([DEFENCE.core.x + number('side', 160), number('high', 60), DEFENCE.core.y - number('back', 420)], [DEFENCE.core.x, number('aim', 110), DEFENCE.core.y]),
};

/** ?shots=hp:view,... (hp `s`: sealed) of one load, a second each, for a contact sheet: &strip=3&from=1 and t= and frames= their number. */
function tour(S, sites, gate) {
  const pose = { pos: [0, 0, 0], look: [0, 0, 0] };
  const show = ([hp, view]) => {
    for (const s of sites) Object.assign(s, { sealed: hp === 's', hp: s.maxHp * (+hp || 1) });
    VIEWS[view](S, gate);
    for (const key of ['pos', 'look']) S.camera[key].forEach((v, k) => { pose[key][k] = v; });
  };
  list('shots').map((shot) => shot.split(':')).forEach((shot, i) => S.at(i + 0.01, () => show(shot)));
  S.camera = pose;
}

export const DEFENDED = {
  /** ?view=post|north|high|core, ?line=0..2, ?gate=, ?back=, ?side=, ?high=: the place. ?hp=0.4, ?hit=1, ?broken=0.5 (s since it fell), ?sealed=1, ?enemies=60, ?live=1: the real fight, ?heads=1: the dust of an assault, ?shots=: several in one go. */
  defence: {
    mission: 'defence', seconds: 2,
    run(S) {
      const { world } = S, { sites, sentries } = world.defence.stands[number('line', 0)];
      const gate = sites[number('gate', sites.length >> 1)];
      if (query.get('view') !== 'core') for (const s of sites) Object.assign(s, { sealed: query.has('sealed'), hp: s.maxHp * number('hp', 1) });
      if (query.has('hit')) S.each(() => { gate.flash = Math.random() < 0.2 ? 0.12 : 0; });
      if (query.has('broken')) S.at(S.duration - number('broken', 0.5), () => {
        for (const s of sites) s.hp = 0;
        for (const s of sentries) S.send('sentryEnd', s.x, s.y, { kind: s.kind, kills: 0 });
        world.sentries = world.sentries.filter((s) => !sentries.includes(s));
        S.send('structureDown', gate.x, gate.y, { kind: 'gate', name: gate.name });
      });
      if (query.has('heads')) world.assault = { form: ASSAULT, a: -Math.PI / 2, x: gate.x, y: gate.y, n: 100, phase: 'pour', t: 5, total: 10 };
      press(S, gate, number('enemies', 60), 700);
      S.view.pitch = number('pitch', 0);
      S.live = S.fire = query.has('live');
      if (query.has('shots')) tour(S, sites, gate);
      else VIEWS[query.get('view') || 'post'](S, gate);
    },
  },
};
