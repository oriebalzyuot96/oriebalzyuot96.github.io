// Films the built Orcanix HTML edition being used, one exact frame at a time, into <out>/<id>/f0.jpg… for SET=orcanix render.mjs.
//   PELAGIC=<pelagic-ui folder> ORCANIX=<orcanix repo, after npm run build:html> PUPPETEER_EXECUTABLE_PATH=<Edge or Chrome>
//   node tools/reel/themes/capture-orcanix.mjs <out> [fps=30] [id,id]
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
const puppeteer = createRequire(pathToFileURL(join(process.env.PELAGIC, 'tests/e2e/')))('puppeteer');
const [out, fpsArg = '30', only] = process.argv.slice(2);
const FPS = Number(fpsArg);
const clock = readFileSync(join(process.env.PELAGIC, 'tools/film/clock.js'), 'utf8');
const root = join(process.env.ORCANIX, 'editions/html/dist');
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.woff2': 'font/woff2', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png' };
const server = createServer((q, r) => {
  const f = join(root, decodeURIComponent(q.url.split('?')[0]));
  if (!existsSync(f) || statSync(f).isDirectory()) return r.writeHead(404).end();
  r.writeHead(200, { 'content-type': TYPES[extname(f)] ?? 'application/octet-stream' }).end(readFileSync(f));
}).listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));

const DONE = '#ox-customizer .ox-btn--primary[data-close]';
const custom = (v, n) => `[data-customizer-form] input[name="${n}"][value="${v}"]`;
// Each shot: page, settings, seconds, clicks as [second, selector], scroll as a share of the page.
const SCENES = {
  theme: [{ page: 'index.html', set: { mode: 'light' }, s: 6.4, clicks: [[0.9, '[aria-controls="menu-theme"]'], [1.6, '[data-set-mode="dark"]'], [2.9, '.ox-header [data-action="customizer"]'], [3.7, custom('glass', 'skin')], [4.4, custom('neo', 'skin')], [5.1, DONE]] }],
  color: [{ page: 'index.html', set: { mode: 'light' }, s: 7.2, clicks: [[0.7, '.ox-header [data-action="customizer"]'], [1.5, custom('custom', 'accent')], [2.3, '[data-cp-swatches] li:nth-child(4) button'], [3, DONE], [4.4, '.ox-header [data-action="customizer"]'], [5.1, '[data-cp-swatches] li:nth-child(5) button'], [5.8, DONE]] }],
  arabic: [{ page: 'apps/calendar.html', set: { mode: 'light', accent: 'kelp' }, s: 5, clicks: [[1.1, '.ox-header [data-action="lang-toggle"]'], [2.9, 'input[data-hijri]']] }],
  access: [{ page: 'dashboards/ecommerce.html', set: { mode: 'light' }, s: 6.2, clicks: [[0.8, '[data-action="a11y"]'], [1.6, '#pop-a11y [data-font-step="1"]'], [2.3, '#pop-a11y [data-font-step="1"]'], [3.3, '#pop-a11y input[value="yellow-black"]'], [4.8, '#pop-a11y input[value="gray"]']] }],
  apps: [
    { page: 'apps/kanban.html', set: { mode: 'dark', accent: 'glacier' }, s: 1.9, scroll: 0.35, clicks: [] },
    { page: 'apps/chat.html', set: { mode: 'dark', accent: 'aurora' }, s: 1.8, clicks: [] },
    { page: 'dashboards/finance.html', set: { mode: 'dark' }, s: 2, scroll: 0.4, clicks: [] },
  ],
  landing: [
    { page: 'pages/landing/journey.html', set: { mode: 'light' }, s: 3.4, scroll: 0.45, clicks: [] },
    { page: 'pages/landing/ai.html', set: { mode: 'dark' }, s: 1.9, clicks: [] },
    { page: 'pages/landing/saas.html', set: { mode: 'light' }, s: 2.1, clicks: [] },
  ],
};
const ease = (p) => (p < 0.5 ? 2 * p * p : 1 - (-2 * p + 2) ** 2 / 2);
const browser = await puppeteer.launch({ executablePath: process.env.PUPPETEER_EXECUTABLE_PATH, headless: true, args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const jobs = Object.entries(SCENES).filter(([id]) => !only || only.split(',').includes(id));

async function find(page, shot, selector) {
  const spot = await page.evaluate((sel) => {
    const el = document.querySelector(sel);
    const target = el?.closest('label') ?? el;
    if (!target?.getBoundingClientRect().width) return null;
    const b = target.getBoundingClientRect();
    if (b.top < 60 || b.bottom > innerHeight - 6) target.scrollIntoView({ block: 'center', behavior: 'instant' });
    const r = target.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  }, selector);
  if (!spot) throw new Error(`${shot.page}: ${selector} is not on screen`);
  return spot;
}
async function shoot(shot, dir, n) {
  const page = await (await browser.createBrowserContext()).newPage();
  page.on('pageerror', (e) => console.error(shot.page, e.message));
  await page.setViewport({ width: 1280, height: 800 });
  await page.evaluateOnNewDocument(clock);
  await page.evaluateOnNewDocument((s) => localStorage.setItem('orcanix:settings', JSON.stringify(s)), { ...shot.set, motion: 'on', pageLoader: 'none' });
  await page.goto(`http://127.0.0.1:${server.address().port}/${shot.page}`, { waitUntil: 'load', timeout: 60000 });
  for (let i = 0; i < 45; i++) { await page.evaluate(() => window.__tick(80)); await new Promise((r) => setTimeout(r, 40)); } // let it load and settle
  await page.evaluate((show) => {
    const c = Object.assign(document.createElement('div'), { id: 'film-cursor', popover: 'manual', hidden: !show });
    c.innerHTML = '<svg width="30" height="30" viewBox="0 0 24 24"><path d="M5 2.5v17l4.6-4.4 3 6.6 3-1.4-3-6.4H19z" fill="#111" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>';
    c.style.cssText = 'position:fixed;inset:0 auto auto 0;margin:0;padding:0;border:0;background:none;overflow:visible;pointer-events:none;transition:none;animation:none;filter:none';
    document.body.append(c);
  }, shot.clicks.length > 0);
  const cdp = await page.createCDPSession();
  const frames = Math.round(shot.s * FPS);
  const height = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
  const clicks = [...shot.clicks];
  let at = { x: 760, y: 520 };
  let from = at;
  let to = null;
  for (let i = 0; i < frames; i++) {
    const t = i / FPS;
    if (clicks.length && !to && t >= clicks[0][0] - 0.5) {
      from = at;
      to = await find(page, shot, clicks[0][1]);
    }

    if (to) {
      const p = ease(Math.min(1, Math.max(0, (t - clicks[0][0] + 0.5) / 0.45)));
      at = { x: from.x + (to.x - from.x) * p, y: from.y + (to.y - from.y) * p };
      if (t >= clicks[0][0]) { to = await find(page, shot, clicks[0][1]); await page.mouse.click(to.x, to.y); at = to; to = null; clicks.shift(); }
    }
    const y = shot.scroll ? height * shot.scroll * ease(Math.max(0, Math.min(1, (t - 0.5) / (shot.s - 0.6)))) : null;
    await page.evaluate(async (ms, y, at) => {
      if (y !== null) scrollTo({ top: y, behavior: 'instant' });
      const c = document.getElementById('film-cursor');
      c.style.transform = `translate(${at.x - 6}px, ${at.y - 3}px)`;
      if (!c.hidden) { if (c.matches(':popover-open')) c.hidePopover(); c.showPopover(); } // always above menus and dialogs
      await window.__tick(ms / 2);
      await window.__tick(ms / 2);
    }, 1000 / FPS, y, at);
    let data;
    for (let tries = 0; !data; tries++) { // the browser can refuse a picture in the middle of a view transition
      try { ({ data } = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 90, optimizeForSpeed: true })); } catch (e) { if (tries > 20) throw e; await new Promise((r) => setTimeout(r, 100)); }
    }
    writeFileSync(join(dir, `f${n++}.jpg`), Buffer.from(data, 'base64'));
  }
  await page.close();
  return n;
}
await Promise.all(Array.from({ length: 3 }, async () => {
  for (let j; (j = jobs.shift()); ) {
    const [id, shots] = j;
    const dir = join(out, id);
    mkdirSync(dir, { recursive: true });
    let n = 0;
    for (const s of shots) n = await shoot(s, dir, n);
    console.log(id, n);
  }
}));
await browser.close();
server.close();
