// Whole scenes: a night in town, the ambience, the colossus, a squad and the extraction, the real simulation, the score.
import { makeSampleMap } from '../../fixtures/sample-map.js';
import { finalizeMap } from '../../../src/sim/terrain.js';
import { createWorld, stepWorld, emptyInput } from '../../../src/sim/world.js';
import { SR, analyse, sheet, wav } from './analysis.js';
import { landsAt, salvoCount } from '../../../src/sim/salvo.js';
import { STRIKES, WEAPONS } from '../../../src/config/index.js';
import { FRAME, at, fakeWorld, scene, trigger } from './stage.js';

export const sceneReport = async (which, mute) => {
  const map = makeSampleMap();
  try { finalizeMap(map); } catch (e) { console.warn('finalizeMap failed, no occlusion: ' + e.message); }
  const W = map.arena.w, H = map.arena.h;
  const res = {}, specs = [], wavs = {};
  const run = async (name, secs, world, script, { yaw, music, paused } = {}) => {
    if (which && !name.includes(which)) return;
    const t0 = performance.now();
    const r = await scene(secs, world, script, { yaw, music, mute, paused });
    const a = analyse(r.chs, SR, 160);
    const per = [];
    for (let i = 0; i + SR <= r.chs[0].length; i += SR) { let q = 0; for (let k = 0; k < SR; k++) q += r.chs[0][i + k] ** 2 + r.chs[1][i + k] ** 2; per.push(+Math.sqrt(q / (2 * SR)).toFixed(3)); }
    r.log.forEach((l) => { l.rms = per[Math.floor(l.t)]; });
    res[name] = { renderMs: Math.round(performance.now() - t0), maxVoices: r.maxVoices, ...a, cols: undefined, log: r.log, events: world.counts };
    specs.push({ name, cols: a.cols });
    wavs[name] = wav(r.chs, SR);
  };
  // a: rainy night in town: walk across while the swarm closes in, then a firefight with blasts and a collapse
  {
    const world = fakeWorld(map);
    world.player.x = W * 0.3; world.player.y = H * 0.5;
    const rng = (() => { let s = 1; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();
    const held = trigger(WEAPONS.gatling.rate);
    await run('town-fight', 24, world, (t, w, a, l) => {
      w.player.x = Math.min(W * 0.62, W * 0.3 + t * 40); w.player.vx = 40;
      const want = Math.min(260, Math.floor(t * 18));
      while (w.enemies.length < want) {
        const ang = rng() * Math.PI * 2, d = 500 + rng() * 500;
        w.enemies.push({ type: rng() < 0.8 ? 'mite' : rng() < 0.5 ? 'beetle' : 'flyer', x: w.player.x + Math.cos(ang) * d, y: w.player.y + Math.sin(ang) * d, vx: 0, vy: 0, a: ang, d });
      }
      for (const e of w.enemies) { e.d = Math.max(90, e.d - 30 * (FRAME) * 3); e.x = w.player.x + Math.cos(e.a) * e.d; e.y = w.player.y + Math.sin(e.a) * e.d; }
      if (t % 0.9 < FRAME && t > 2) a.play({ type: 'footstep', x: w.player.x, y: w.player.y, mode: 'mech' }, l);
      held(t, t > 8 && t < 20 && t % 3 < 1.6, () => a.play({ type: 'shot', x: w.player.x, y: w.player.y, mode: 'mech', side: 1 }, l));
      if (t > 9 && t < 20 && rng() < 0.08) { const e = w.enemies[Math.floor(rng() * w.enemies.length)]; a.play({ type: 'kill', x: e.x, y: e.y, enemy: e.type, radius: 13 }, l); }
      if (at(t, 12)) a.play({ type: 'explosion', x: w.player.x + 300, y: w.player.y + 100, radius: 160, big: true }, l);
      if (at(t, 14)) a.play({ type: 'collapse', id: 99, kind: 'apartment', x: w.player.x + 250, y: w.player.y - 150, hw: 110, hh: 60, height: 220 }, l);
      if (at(t, 16)) a.play({ type: 'explosion', x: w.player.x + 50, y: w.player.y + 20, radius: 160, big: true }, l);
      if (at(t, 18)) a.play({ type: 'lightning', x: w.player.x + 2000, y: w.player.y, phase: 'strike' }, l);
    }, { yaw: (t) => Math.sin(t * 0.7) * 1.5 });
  }
  // b: quiet: ambience tour across the sample map (lake, field, river) on foot, nothing attacking
  {
    const world = fakeWorld(map);
    world.player.mode = 'pilot'; world.player.maxHp = 130; world.player.hp = 130;
    const path = [[W * 0.78, H * 0.6], [W * 0.75, H * 0.3], [W * 0.2, H * 0.3], [W * 0.5, H * 0.4]];
    await run('ambience-tour', 24, world, (t, w) => {
      const k = Math.min(path.length - 1.001, t / 6), i = Math.floor(k), u = k - i;
      w.player.x = path[i][0] + (path[i + 1][0] - path[i][0]) * u;
      w.player.y = path[i][1] + (path[i + 1][1] - path[i][1]) * u;
    }, { music: false });
  }
  // c: the colossus walks in with a barrage and a jet flyby; 500 enemies; worst case for voices
  {
    const world = fakeWorld(map);
    world.player.x = W * 0.5; world.player.y = H * 0.5;
    const boss = { type: 'colossus', x: W * 0.5 + 1600, y: H * 0.5, vx: 0, vy: 0 };
    world.boss = boss;
    for (let i = 0; i < 500; i++) { const a = (i / 500) * Math.PI * 2, d = 300 + (i % 7) * 120; world.enemies.push({ type: ['mite', 'mite', 'leaper', 'bomber', 'spitter', 'flyer', 'beetle'][i % 7], x: world.player.x + Math.cos(a) * d, y: world.player.y + Math.sin(a) * d }); }
    world.enemies.push(boss);
    const held = trigger(WEAPONS.gatling.rate);
    await run('boss-chaos', 20, world, (t, w, a, l) => {
      boss.x = W * 0.5 + 1600 - t * 46;
      if (at(t, 1)) a.play({ type: 'bossArrive', x: boss.x, y: boss.y }, l);
      if (at(t, 3)) a.play({ type: 'beacon', id: 'barrage', x: w.player.x + 350, y: w.player.y }, l);
      if (t > 5.4 && t < 7.6 && (t - 5.4) % 0.22 < FRAME) a.play({ type: 'explosion', x: w.player.x + 300 + Math.random() * 200, y: w.player.y - 100 + Math.random() * 200, radius: 85 }, l);
      if (at(t, 8)) a.play({ type: 'jet', id: 'airstrike', x0: w.player.x - 1100, y0: w.player.y - 200, x1: w.player.x + 1997, y1: w.player.y - 200, dur: 3.5, lead: 1.25, pass: 0 }, l);
      held(t, t > 4 && t % 2 < 1.2, () => a.play({ type: 'shot', mode: 'mech', side: 1 }, l));
      if (Math.random() < 0.25) a.play({ type: 'hit', x: w.player.x + 200, y: w.player.y, owner: 'player' }, l);
      if (Math.random() < 0.15) a.play({ type: 'kill', x: w.player.x + 200, y: w.player.y + 50, enemy: 'mite', radius: 13 }, l);
      if (Math.random() < 0.04) a.play({ type: 'enemyShot', x: w.player.x + 500, y: w.player.y, enemy: 'reaver' }, l);
      if (at(t, 14)) { w.player.hp = 120; a.play({ type: 'hurt', frac: 0.25, fromX: boss.x, fromY: boss.y }, l); }
      if (at(t, 15)) a.play({ type: 'chainBlast', x: w.player.x + 120, y: w.player.y + 40, radius: 220, kind: 'tank' }, l);
    }, { yaw: (t) => t * 0.3 });
  }
  // e: a squad fighting around the mech on foot-scale, callouts, a side objective, a long burst of fire,
  //    aimed shots into the street, a perk pick, then the extraction: call, dropship inbound, landing, boarding, lift-off
  {
    const world = fakeWorld(map, { allies: [], extract: null });
    world.player.x = W * 0.5; world.player.y = H * 0.5;
    const rng = (() => { let s = 7; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();
    for (let i = 0; i < 8; i++) world.allies.push({ id: i + 1, type: i === 7 ? 'walker' : i % 3 ? 'trooper' : 'launcher', x: world.player.x + 120, y: world.player.y, vx: 0, vy: 0, a: i * 0.8, r: 90 + i * 25, pose: 'run', speed: 0 });
    for (let i = 0; i < 80; i++) { const a = (i / 80) * Math.PI * 2; world.enemies.push({ type: 'mite', x: world.player.x + Math.cos(a) * 700, y: world.player.y + Math.sin(a) * 700 }); }
    const held = trigger(WEAPONS.gatling.rate);
    await run('squad-extract', 36, world, (t, w, a, l) => {
      const p = w.player, once = (s) => at(t, s);
      for (const al of w.allies) { // jog in loops around the mech, sometimes stop to shoot
        const stop = Math.sin(t * 0.7 + al.id) > 0.6;
        al.speed = stop ? 0 : al.type === 'walker' ? 110 : 150; al.pose = stop ? 'shoot' : 'run';
        al.a += (al.speed / al.r) * (FRAME) * 0.4;
        al.x = p.x + Math.cos(al.a) * al.r; al.y = p.y + Math.sin(al.a) * al.r;
        if (t < 26 && rng() < (stop ? 0.15 : 0.02)) a.play({ type: 'allyShot', x: al.x, y: al.y, ally: al.id, allyType: al.type }, l);
      }
      if (rng() < 0.015) { const al = w.allies[Math.floor(rng() * w.allies.length)]; a.play({ type: 'allyCallout', id: al.id, kind: ['contact', 'moving', 'reloading', 'cover', 'thanks', 'big one'][Math.floor(rng() * 6)], x: al.x, y: al.y }, l); }
      if (once(3)) a.play({ type: 'sideStart', id: 's1', kind: 'rescue', name: '구조', x: p.x + 800, y: p.y - 300, r: 120 }, l);
      held(t, t > 4 && t < 9.5, () => {
        a.play({ type: 'shot', mode: 'mech', side: 1 }, l);
        a.play({ type: 'hit', x: p.x + 300 + rng() * 80, y: p.y + rng() * 60, ground: true }, l);
        if (rng() < 0.4) a.play({ type: 'hit', x: p.x + 350, y: p.y, owner: 'player', crit: rng() < 0.3, armor: rng() < 0.2 }, l);
        if (rng() < 0.2) a.play({ type: 'kill', x: p.x + 350, y: p.y, enemy: 'mite', radius: 13, crit: rng() < 0.4 }, l);
      });
      if (once(10)) a.play({ type: 'allyCallout', id: 2, kind: 'man down', x: p.x - 100, y: p.y }, l);
      if (once(13)) a.play({ type: 'sideDone', id: 's1', kind: 'rescue', reward: 1 }, l);
      if (once(14)) { w.picks = { options: [], t: 6 }; a.play({ type: 'picksOffer', options: [] }, l); }
      if (once(15.5)) { w.picks = null; a.play({ type: 'picked', id: 'x' }, l); }
      if (once(16)) { w.extract = { x: p.x + 250, y: p.y + 150, r: 120, t: 12, total: 12, state: 'inbound' }; a.play({ type: 'extractCall', x: w.extract.x, y: w.extract.y, t: 12 }, l); }
      const ex = w.extract;
      if (ex && ex.state === 'inbound') { ex.t = Math.max(0, 28 - t); if (ex.t === 0) { ex.state = 'boarding'; ex.t = 5; ex.total = 5; a.play({ type: 'extractArrive', x: ex.x, y: ex.y }, l); } }
      if (ex && ex.state === 'boarding') { ex.holding = t > 30.5; if (ex.holding) ex.board = Math.min(1, (ex.board || 0) + (FRAME) / 2.5); }
      if (ex && ex.state === 'boarding' && ex.board >= 1) { ex.state = 'done'; a.play({ type: 'extracted', score: 500 }, l); a.play({ type: 'missionWon', extracted: true }, l); }
    }, { yaw: (t) => Math.sin(t * 0.25) * 0.8 });
  }
  // f: the real simulation (free play, a small town) feeds its own events: aimed fire sweeping ground and swarm,
  //    the squad, a perk offer, an extraction called early; checks the real payloads end to end
  {
    let world;
    try {
      world = createWorld('skirmish', { skirmish: { biome: 'township', settlement: 'random', size: 'small', weather: 'clear', time: 'night' }, seed: 11 });
    } catch (e) { console.warn('real-sim skipped: ' + e.message); }
    if (world) {
      world.counts = {};
      const input = emptyInput(), SUB = 1 / 60;
      let acc = 0;
      await run('real-sim', 30, world, (t, w, a, l) => {
        const p = w.player;
        input.yaw = t * 0.35; input.pitch = Math.sin(t * 1.3) * 0.18 - 0.12;
        input.ax = p.x + Math.cos(input.yaw) * 500; input.ay = p.y + Math.sin(input.yaw) * 500;
        input.fire = (t % 8) < 6;
        input.extract = t > 12 && !w.extract;
        if (w.endless && t > 12) w.endless.wave = Math.max(w.endless.wave, 9);
        input.pick = w.picks && t % 3 < 0.05 ? 1 : -1;
        for (acc += FRAME; acc >= SUB; acc -= SUB) {
          if (w.status === 'running') stepWorld(w, input, SUB);
          for (const ev of w.events.drain()) { w.counts[ev.type] = (w.counts[ev.type] || 0) + 1; a.play(ev, l); }
        }
      }, { yaw: () => input.yaw });
    }
  }
  // d: the score alone through a whole night: calm, a wave, the colossus, victory
  {
    const world = fakeWorld({ arena: map.arena });
    world.map = null;
    await run('music-arc', 40, world, (t, w, a, l) => {
      const want = t < 6 ? 0 : t < 30 ? Math.floor((t - 6) * 8) : 0;
      while (w.enemies.length < want) { const ang = Math.random() * 6.28; w.enemies.push({ type: 'beetle', x: w.player.x + Math.cos(ang) * 500, y: w.player.y + Math.sin(ang) * 500 }); }
      if (t >= 30) w.enemies.length = 0;
      if (at(t, 10)) a.play({ type: 'wave' }, l);
      if (at(t, 20)) { w.boss = { type: 'colossus', x: 0, y: 0 }; a.play({ type: 'bossArrive' }, l); }
      if (at(t, 30)) { w.boss = null; a.play({ type: 'missionWon' }, l); }
    });
  }
  // g: a pause from 4 to 9 s in the middle of a swarm at a nest, armour low, a giant on its way: silence, then all of it again
  {
    const world = fakeWorld(map);
    world.player.hp = 90;
    for (let i = 0; i < 80; i++) world.enemies.push({ type: i ? ['mite', 'flyer', 'beetle'][i % 3] : 'nest', x: world.player.x + 200 + i * 4, y: world.player.y + (i % 9) * 40 });
    await run('pause', 13, world, (t, w, a, l) => {
      if (at(t, 1)) a.play({ type: 'titanWarn', x: w.player.x + 2600, y: w.player.y, a: 0, t: 11 }, l);
    }, { music: false, paused: (t) => t > 4 && t < 9 });
  }
  // h: the shells or bombs of a salvo alone, all as far away, to hold one strike against another
  for (const id of ['cluster', 'barrage', 'airstrike']) {
    const def = STRIKES[id];
    let n = 0;
    await run(`salvo-${id}`, 3.5, fakeWorld({ arena: map.arena }), (t, w, a, l) => {
      for (; n < salvoCount(def) && landsAt(def, n) < Math.min(t - 0.5, 2.3); n++) {
        a.play({ type: 'explosion', x: w.player.x + 500, y: w.player.y + ((n * 97) % 400) - 200, radius: def.splash, big: def.splash > 100, source: id, owner: 'strike' }, l);
      }
    }, { music: false });
  }
  return { res, png: specs.length ? sheet(specs) : null, wavs };
};

