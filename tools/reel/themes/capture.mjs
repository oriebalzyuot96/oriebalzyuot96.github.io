// Films each live theme while it scrolls, one exact frame at a time, into <out>/<id>/f0.jpg…
//   PELAGIC=<pelagic-ui folder> PUPPETEER_EXECUTABLE_PATH=<Edge or Chrome> node tools/reel/themes/capture.mjs <out> [fps=30] [id,id]
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
const puppeteer = createRequire(pathToFileURL(join(process.env.PELAGIC, 'tests/e2e/')))('puppeteer');
const [out, fpsArg = '30', only] = process.argv.slice(2);
const FPS = Number(fpsArg);
const clock = readFileSync(join(process.env.PELAGIC, 'tools/film/clock.js'), 'utf8');
const jobs = JSON.parse(readFileSync(new URL('themes.json', import.meta.url), 'utf8')).items.filter((t) => !only || only.split(',').includes(t.id));
const browser = await puppeteer.launch({ executablePath: process.env.PUPPETEER_EXECUTABLE_PATH, headless: true, args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const ease = (p) => (p < 0.5 ? 2 * p * p : 1 - (-2 * p + 2) ** 2 / 2);
await Promise.all(Array.from({ length: 3 }, async () => {
  for (let t; (t = jobs.shift()); ) {
    const page = await (await browser.createBrowserContext()).newPage();
    await page.setViewport({ width: 1280, height: 800 });
    await page.evaluateOnNewDocument(clock);
    await page.goto('https://oriebalzyuot96.github.io/' + t.path, { waitUntil: 'load', timeout: 60000 });
    for (let i = 0; i < 70; i++) { await page.evaluate(() => window.__tick(100)); await new Promise((r) => setTimeout(r, 60)); } // let it load and settle
    const dir = join(out, t.id);
    mkdirSync(dir, { recursive: true });
    const cdp = await page.createCDPSession();
    const frames = Math.round(t.s * FPS);
    const height = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
    // Walk the route once first, so sections that appear on scroll are already there.
    for (let i = 0; i <= 40; i++) await page.evaluate(async (y) => { scrollTo({ top: y, behavior: 'instant' }); for (let k = 0; k < 4; k++) await window.__tick(60); }, height * (t.to + 0.08) * (1 - Math.abs(i / 20 - 1)));
    for (let i = 0; i < 20; i++) await page.evaluate(() => window.__tick(60));
    for (let i = 0; i < frames; i++) {
      const p = ease(Math.max(0, Math.min(1, (i / FPS - 0.9) / (t.s - 1.2))));
      await page.mouse.move(700 + 260 * Math.sin(i / FPS), 380 + 90 * Math.cos(i / FPS * 1.3));
      await page.evaluate(async (y, ms) => { scrollTo({ top: y, behavior: 'instant' }); await window.__tick(ms); await window.__tick(ms); }, height * t.to * p, 1000 / FPS);
      const { data } = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 90, optimizeForSpeed: true });
      writeFileSync(join(dir, `f${i}.jpg`), Buffer.from(data, 'base64'));
    }
    console.log(t.id, frames);
    await page.close();
  }
}));
await browser.close();
