// Headless Chromium for every script here. env: PLAYWRIGHT = path of playwright's index.mjs, CHROME = browser binary,
// VIEW sets the window size. ASHEN_GL=software selects SwiftShader for CPU rendering.
const graphics = process.env.ASHEN_GL === 'software'
  ? ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
  : ['--enable-gpu', ...(process.platform === 'win32' ? ['--use-angle=d3d11'] : [])];
export const WITH_SOUND = '--autoplay-policy=no-user-gesture-required';
const PATIENCE = 600000; // ms: software rendering is slow

export async function launch(...args) {
  const { chromium } = await import(process.env.PLAYWRIGHT || 'playwright');
  return chromium.launch({ executablePath: process.env.CHROME || undefined, headless: true, args: [...graphics, ...args] });
}

/** { width, height } from VIEW, or the given size. */
export function viewSize(usual = '960x540') {
  const [width, height] = (process.env.VIEW || usual).split('x').map(Number);
  return { width, height };
}

/** A new tab. `errors` collects page errors and console errors, with { warnings: true } console warnings too. */
export async function openTab(browser, { warnings = false, ...viewport } = {}) {
  const page = await browser.newPage({ locale: 'ko-KR', viewport: { ...viewSize(), ...viewport } });
  page.setDefaultTimeout(PATIENCE);
  // a real lock makes headless Chromium re-centre its missing cursor without end, which takes the CPU that draws
  await page.addInitScript(() => { Element.prototype.requestPointerLock = async () => {}; });
  const errors = [], heard = warnings ? ['error', 'warning'] : ['error'];
  page.on('pageerror', (e) => errors.push(String(e.stack || e).slice(0, 500)));
  page.on('console', (m) => { if (heard.includes(m.type())) errors.push(m.text().slice(0, 500)); });
  return { page, errors };
}

/** Prints what went wrong; the script's exit code follows. */
export function finish(errors) {
  console.log(errors.length ? `errors:\n  ${errors.slice(0, 10).join('\n  ')}` : 'no page errors');
  process.exitCode = errors.length ? 1 : 0;
}
