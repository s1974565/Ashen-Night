import { GAME, PLAYER } from '../config/index.ts';
import { aimRay } from '../sim/aim.ts';
import { markOn, spotFrom } from '../sim/combat.ts';
import { heightAt } from '../sim/terrain.ts';
import type { Enemy, GameEvent, Input, World, WorldOptions } from '../sim/types.ts';
import { language } from '../text/index.ts';
import { h } from '../ui/dom.ts';
import type { Settings } from '../ui/screens/settings.ts';

const words = (ko: string, en: string, ja: string) => ({ ko, en, ja })[language];
const flags = ['fire', 'alt', 'dash', 'jump', 'firePressed', 'altPressed', 'throwPressed', 'cancel', 'extract', 'mapHeld'] as const;
const actions = new Set<GameEvent['type']>([
  'dropFree', 'dropLand', 'dash', 'jump', 'land', 'eject', 'embark', 'rocketSalvo', 'reload', 'reloaded',
  'codeKey', 'codeFail', 'codeOk', 'codeCancel', 'throw', 'cache', 'hurt', 'pilotDown', 'waveIncoming', 'wave',
  'convoyGo', 'convoyHalt', 'truckLost', 'truckSafe', 'postJoined', 'baseDown', 'heapDown', 'positionOn',
  'positionLost', 'sideDone', 'sideFail', 'dawn', 'bossArrive', 'signalFound', 'extractCall', 'extracted',
]);

function dialog(title: string, details: string) {
  const box = h('dialog', {
    id: 'play-recorder', class: 'panel',
    style: 'margin:auto;position:fixed;width:min(460px,94vw);color:var(--text);font:inherit;pointer-events:auto;background-color:var(--bg)',
  }, h('h2', {}, title), h('p', { class: 'muted', style: 'line-height:1.6;margin:12px 0 18px;white-space:pre-line' }, details));
  const button = (text: string, value: string, style = '') =>
    box.append(h('button', { class: 'btn ' + style, onclick: () => box.close(value) }, text));
  const show = () => new Promise<string>(resolve => {
    box.onclose = () => { box.remove(); resolve(box.returnValue); };
    document.body.append(box);
    box.showModal();
  });
  return { box, button, show };
}

function film(canvas: HTMLCanvasElement, mimeType: string) {
  const stream = canvas.captureStream(30);
  try {
    const camera = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 5_000_000 });
    const chunks: Blob[] = [];
    let size = 0, partial = false;
    const stopped = new Promise<void>(resolve => {
      camera.onstop = () => { stream.getTracks().forEach(t => t.stop()); resolve(); };
    });
    camera.onerror = () => { partial = true; };
    camera.ondataavailable = ({ data }) => {
      if (data.size) chunks.push(data);
      size += data.size;
      if (size >= 384 * 1024 * 1024 && camera.state !== 'inactive') {
        partial = true;
        camera.stop();
      }
    };
    camera.start(1000);
    return {
      pause(on: boolean) {
        if (on && camera.state === 'recording') camera.pause();
        if (!on && camera.state === 'paused') camera.resume();
      },
      async finish() {
        if (camera.state !== 'inactive') camera.stop();
        await stopped;
        return { blob: new Blob(chunks, { type: 'video/webm' }), partial };
      },
    };
  } catch (error) {
    stream.getTracks().forEach(t => t.stop());
    throw error;
  }
}

const round = (n: number) => Math.round(n * 100) / 100;

function aimSample(world: World, input: Input, sight: { enemy: Enemy | null }) {
  const p = world.player;
  if (p.mode === 'dropping') return [];
  const gun = p.mode === 'mech' ? world.weapon : PLAYER.pilot.gun;
  const ray = aimRay(world, p, input.yaw, input.pitch, gun.range, sight);
  const e = sight.enemy;
  if (!e) return [null, null, round(ray.d)];
  const spot = spotFrom(e, p.x, p.y, true);
  const mark = markOn(e, spot, p.x, p.y);
  const dx = e.x + mark.x - p.x, dy = e.y + mark.y - p.y;
  const dz = heightAt(world.map, e.x, e.y) + mark.up - heightAt(world.map, p.x, p.y) - p.z - PLAYER.eye[p.mode];
  const yaw = input.yaw - Math.atan2(dy, dx);
  return [e.id, e.type, round(ray.d), spot, Math.atan2(Math.sin(yaw), Math.cos(yaw)), input.pitch - Math.atan2(dz, Math.hypot(dx, dy))];
}

export async function offerRecording({ map: _map, ...options }: WorldOptions, settings: Settings) {
  const canvas = document.querySelector<HTMLCanvasElement>('canvas#game');
  const mime = canvas && typeof canvas.captureStream === 'function' && typeof MediaRecorder !== 'undefined'
    && ['video/webm;codecs=vp8', 'video/webm'].find(type => MediaRecorder.isTypeSupported(type));
  const ask = dialog(words('플레이 기록', 'Record this mission?', 'この任務を記録しますか？'), words(
    '조준, 이동, 사격과 지원 호출을 이 기기에서만 기록합니다. 전투 종료 후 파일을 저장하세요.',
    'Record aim, movement, fire and support calls locally. Save the file after the battle.',
    '照準、移動、射撃、支援要請をこの端末だけに記録します。戦闘が終わったらファイルを保存してください。'));
  ask.button(words('기록 시작 · JSON', 'Record · JSON', '記録を開始 · JSON'), 'log', 'primary');
  if (mime) {
    ask.button(words('기록 + 영상 · JSON + WebM', 'Record with video · JSON + WebM', '記録＋映像 · JSON + WebM'), 'film');
    ask.box.append(h('small', { class: 'muted' }, words('영상은 HUD와 소리 없이 3D 화면만 담습니다. 성능에 영향을 줄 수 있어요.',
      'Video captures the 3D view only, without HUD or sound. It can affect performance.',
      '映像に入るのは3D画面だけで、HUDと音は入りません。動作が重くなることがあります。')));
  }
  ask.button(words('기록 없이 플레이', 'Play without recording', '記録せずにプレイ'), 'skip', 'quiet');
  const choice = await ask.show();
  if (choice !== 'log' && choice !== 'film') return;
  const badge = h('div', { style: 'position:fixed;top:1%;right:1%;z-index:100;pointer-events:none;color:var(--amber);background:var(--panel-top);padding:3px 8px;font-size:12px' });
  let video: ReturnType<typeof film> | undefined;
  let startMs = 0, initialYaw = 0, fired = 0, hits = 0, weakContacts = 0, calls = 0;
  const touched = new WeakSet<object>();
  const inputs: unknown[][] = [], samples: unknown[][] = [], battles: unknown[][] = [], contacts: unknown[][] = [];
  const events: unknown[][] = [], changes: unknown[][] = [];
  const sight = { enemy: null as Enemy | null };
  const now = () => Math.round(performance.now() - startMs);
  const preferences = () => {
    const { sensitivity, invertY, fov, quality, reduceShake, swarm } = settings;
    return { sensitivity, invertY, fov, quality, reduceShake, swarm, width: canvas?.width, height: canvas?.height };
  };
  return {
    start(world: World, yaw: number) {
      initialYaw = yaw;
      options.swarm = world.swarm;
      if (choice === 'film' && canvas && mime) {
        try { video = film(canvas, mime); } catch { /* JSON remains available if the encoder fails. */ }
      }
      badge.textContent = video ? '● REC + VIDEO' : '● REC · JSON';
      document.body.append(badge);
      startMs = performance.now();
      changes.push([0, 0, 'start', preferences()]);
      world.onGunContact = (shot, id) => {
        const first = !touched.has(shot);
        if (first) { touched.add(shot); hits++; }
        contacts.push([inputs.length + 1, id, first]);
      };
    },
    pause(on: boolean) {
      badge.hidden = on;
      video?.pause(on);
      changes.push([inputs.length, now(), on ? 'pause' : 'resume', on ? null : preferences()]);
    },
    step(world: World, input: Input, batch: readonly GameEvent[]) {
      let mask = 0;
      for (let i = 0; i < flags.length; i++) if (input[flags[i]]) mask |= 1 << i;
      const tick = inputs.push([now(), input.mx, input.my, input.ax, input.ay, input.tx, input.ty, input.yaw, input.pitch, mask, input.codes.join(''), input.pick]);
      for (const ev of batch) {
        if (ev.type === 'shot') fired++;
        if (ev.type === 'throw') calls++;
        if (ev.type === 'hit' && ev.owner === 'player' && ev.enemy && !ev.rocket) {
          if (ev.crit) weakContacts++;
          events.push([tick, 'hit', { enemy: ev.enemy, crit: !!ev.crit, bounce: !!ev.bounce }]);
        } else if (actions.has(ev.type) || ev.type === 'shot') {
          const fields = Object.fromEntries(Object.entries(ev).filter(([k, v]) => k !== 'type' && typeof v !== 'object'));
          events.push([tick, ev.type, fields]);
        }
      }
      if (tick % 6 === 0) {
        const p = world.player;
        samples.push([tick, round(world.time), round(p.x), round(p.y), round(p.z), round(p.hp), p.mode, ...aimSample(world, input, sight)]);
      }
      if (tick % 60 === 0) {
        const living = world.allies.filter(a => !a.dead);
        battles.push([tick, world.enemies.length, living.length, living.filter(a => a.mode === 'escort').length,
          world.trucks.map(t => [t.n, round(t.x), round(t.y), round(t.hp), t.state])]);
      }
    },
    async finish(world: World, status: string) {
      delete world.onGunContact;
      badge.remove();
      const movie = await video?.finish();
      const seconds = round(world.time);
      const log = {
        format: 'ashen-night-play-v1', version: GAME.version, missionId: world.missionId, options, initialYaw, fixedDt: GAME.fixedDt,
        result: { status, seconds, fired, hits, weakContacts, calls, stats: world.stats },
        columns: {
          inputs: 'ms mx my ax ay tx ty yaw pitch flags codes pick', flags,
          samples: 'tick seconds x y z hp mode targetId targetType rayDistance botSpot yawErrorRad pitchErrorRad',
          battles: 'tick enemies allies escorts trucks', trucks: 'number x y hp state',
          contacts: 'tick enemyId firstContactOfShot', events: 'tick type fields', changes: 'afterTick ms action settings',
        },
        inputs, samples, battles, contacts, events, changes,
      };
      const accuracy = hits + ' / ' + fired + (fired ? ' (' + Math.round(100 * hits / fired) + '%)' : '');
      let details = words(seconds + '초 · 지원 호출 ' + calls + '회\n총탄 적중 ' + accuracy + ' · 장갑 명중 포함',
        seconds + 's · ' + calls + ' support calls\nShots on target ' + accuracy + ' · includes armour',
        seconds + '秒 · 支援要請 ' + calls + '回\n命中 ' + accuracy + ' · 装甲への命中を含む');
      if (choice === 'film' && (!movie?.blob.size || movie.partial)) {
        details += words('\n영상이 중단됐습니다. JSON은 끝까지 기록했습니다.', '\nVideo stopped early. The JSON log is complete.', '\n映像は途中で止まりました。JSON は最後まで記録されています。');
      }
      const save = dialog(words('플레이 기록 저장', 'Save recording', 'プレイ記録を保存'), details);
      const urls: string[] = [];
      const name = 'ashen-night-' + world.missionId + '-' + new Date().toISOString().replace(/[:.]/g, '-');
      const link = (file: Blob, ext: string, label: string, style = '') => {
        const href = URL.createObjectURL(file);
        urls.push(href);
        save.box.append(h('a', { href, download: name + ext, class: 'btn ' + style,
          style: 'text-decoration:none;color:var(' + (style === 'primary' ? '--primary' : '--text') + ')' }, label));
      };
      link(new Blob([JSON.stringify(log)], { type: 'application/json' }), '.json', words('분석 기록 저장 · JSON', 'Save play log · JSON', '分析用の記録を保存 · JSON'), 'primary');
      if (movie?.blob.size) link(movie.blob, '.webm', words('영상 저장 · WebM', 'Save video · WebM', '映像を保存 · WebM'));
      save.box.append(h('small', { class: 'muted' }, words('계속하면 저장하지 않은 기록은 사라집니다.', 'Unsaved recordings are discarded when you continue.', '次へ進むと、保存していない記録は消えます。')));
      save.button(words('계속', 'Continue', '次へ'), 'continue', 'quiet');
      save.box.oncancel = e => e.preventDefault();
      await save.show();
      setTimeout(() => urls.forEach(url => URL.revokeObjectURL(url)), 30_000);
    },
  };
}
