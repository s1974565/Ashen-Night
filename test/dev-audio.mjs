// The generated sound measured offline: peak, RMS, crest, decay, band balance, NaN, clipping, voices.
// usage: node test/dev-audio.mjs [bank|events|scenes|guns|live|api|all] [filter] → out/audio/: report.json, events.png, scenes.png and guns.png; filter: part of an event's name, for events a pattern (massif|titan)
// (spectrograms). env: WAV=1 saves the rendered sounds too, SPEC=shot:mech,… picks the events drawn, MUTE=music,… silences buses.
import fs from 'node:fs';
import path from 'node:path';
import { openPage } from './lib/stage.mjs';
import { finish } from './lib/browser.mjs';

const MAX_VOICES = 48;
const DRAWN = ['shot:mech', 'explosion:@250', 'explosion:@2400', 'collapse:apartment', 'collapse:tree', 'jet:strafe', 'lightning:strike:@600', 'rail',
  'footstep:mech:concrete', 'kill:charger', 'chainBlast', 'hurt'];
const [what = 'all', filter = ''] = process.argv.slice(2);
const { browser, page, errors, out: OUT } = await openPage('test/pages/audio.js');
const chosen = (part) => what === 'all' || what === part;

const report = {};
const problems = [];
const png = (name, data) => data && fs.writeFileSync(path.join(OUT, name), Buffer.from(data.split(',')[1], 'base64'));
const wavs = (w) => { if (process.env.WAV) for (const [k, b64] of Object.entries(w || {})) fs.writeFileSync(path.join(OUT, k.replace(/[^\w@.-]+/g, '_') + '.wav'), Buffer.from(b64, 'base64')); };
const dbfs = (v) => (20 * Math.log10(v || 1e-6)).toFixed(1).padStart(5);
const check = (name, a, { maxPeak = 0.97, minPeak = 0.003 } = {}) => {
  if (a.nan) problems.push(`${name}: ${a.nan} NaN samples`);
  if (a.over) problems.push(`${name}: ${a.over} clipped samples`);
  if (a.peak > maxPeak) problems.push(`${name}: peak ${a.peak}`);
  if (a.peak < minPeak) problems.push(`${name}: silent (peak ${a.peak})`);
};

if (chosen('bank')) {
  const b = await page.evaluate(() => window.bankReport());
  report.bank = b;
  console.log(`bank: ${b.count} samples rendered in ${b.total} ms`);
  for (const s of b.samples) {
    if (s.nan) problems.push(`sample ${s.name}: NaN`);
    if (s.peak < 0.01) problems.push(`sample ${s.name}: silent`);
    if (s.seam !== null && s.seam > 1.5) problems.push(`sample ${s.name}: loop seam jump ${s.seam}`);
  }
  console.log(b.samples.filter((s) => s.ms > 40).map((s) => `  slow ${s.name} ${s.ms} ms`).join('\n'));
}
if (chosen('events')) {
  const specs = process.env.SPEC?.split(',') ?? DRAWN;
  const e = await page.evaluate(([f, s]) => window.eventReport(f, s), [filter, specs]);
  report.events = e.out;
  png('events.png', e.png);
  wavs(e.wavs);
  console.log('event                                    peak   rms    crest  dur   energy% sub low mid high air | A-weighted% sub low mid high air  ms');
  for (const r of e.out) {
    check(r.name, r);
    const b = r.bands, w = r.abands, row = (x) => [x.sub, x.low, x.mid, x.high, x.air].map((v) => String(v).padStart(3)).join(' ');
    console.log(`${r.name.padEnd(40)} ${r.peak.toFixed(3)} ${r.rms.toFixed(4)} ${String(r.crest).padStart(5)} ${String(r.dur).padStart(5)}  ${row(b)} | ${row(w)}  ${r.renderMs}`);
  }
}
if (chosen('scenes')) {
  const mute = process.env.MUTE ? Object.fromEntries(process.env.MUTE.split(',').map((k) => [k, 0])) : null;
  const s = await page.evaluate(([f, m]) => window.sceneReport(f, m), [filter, mute]);
  report.scenes = s.res;
  png('scenes.png', s.png);
  wavs(s.wavs);
  for (const [name, r] of Object.entries(s.res)) {
    check(name, r);
    if (r.maxVoices > MAX_VOICES) problems.push(`${name}: ${r.maxVoices} voices`);
    console.log(`scene ${name}: peak ${r.peak} rms ${r.rms} crest ${r.crest} max50ms ${r.win50} voices<=${r.maxVoices} bands ${JSON.stringify(r.bands)} A ${JSON.stringify(r.abands)} (${r.renderMs} ms)`);
    if (r.events) console.log('   events ' + JSON.stringify(r.events));
    for (const l of r.log) console.log(`   t=${l.t} rms=${l.rms} env=${l.env} open=${l.open} zone=${l.zone} surface=${l.surface} music=${l.music} voices=${l.voices}`);
  }
}
if (chosen('guns')) {
  const g = await page.evaluate((f) => window.gunReport(f), filter);
  report.guns = { shots: g.shots, fights: g.fights };
  png('guns.png', g.png);
  wavs(g.wavs);
  const row = (name, r) => `${name.padEnd(24)} ${r.peak.toFixed(3)} ${dbfs(r.peak)} ${String(r.rms).padStart(6)} ${String(r.crest).padStart(5)} ${String(r.loud).padStart(8)}    ${r.bands.map((b) => String(b).padStart(5)).join(' ')}`;
  const head = 'peak   dBFS  rms dB crest loud dB(A)  energy% <200 200-800 800-3k >3k';
  if (Object.keys(g.shots).length) console.log(`${'single sounds'.padEnd(24)} ${head}  length`);
  for (const [name, r] of Object.entries(g.shots)) console.log(`${row(name, r)}  ${r.len40}`);
  console.log(`${'fights'.padEnd(24)} ${head}  pulse dB  beat Hz/dB  pitch Hz/dB  voices  sources/s`);
  for (const [name, r] of Object.entries(g.fights)) {
    console.log(`${row(name, r)}  ${String(r.pulse).padStart(5)}  ${r.beat.join('/').padStart(9)}  ${r.pitch.join('/').padStart(9)}  ${String(r.voices).padStart(4)}  ${String(r.sources).padStart(5)}`);
    check(name, r);
    if (r.voices > MAX_VOICES) problems.push(`${name}: ${r.voices} voices`);
  }
}
if (chosen('live')) {
  report.live = await page.evaluate(() => window.liveCheck());
  console.log('live', JSON.stringify(report.live));
  if (report.live.maxVoices > MAX_VOICES) problems.push(`live: ${report.live.maxVoices} voices`);
}
if (chosen('api')) {
  report.api = await page.evaluate(() => window.apiCheck());
  console.log('api', JSON.stringify(report.api));
}
fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 1));
await browser.close();
finish([...errors, ...problems]);
