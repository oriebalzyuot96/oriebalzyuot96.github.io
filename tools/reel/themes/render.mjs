// Renders the themes film or its covers from the clips of capture.mjs, and encodes MP4 in the browser. No ffmpeg.
//   PELAGIC=<pelagic-ui folder> MEDIABUNNY=<mediabunny.min.mjs> PUPPETEER_EXECUTABLE_PATH=<Edge or Chrome>
//   node tools/reel/themes/render.mjs <wide|tall|cover> <clips folder> <out.mp4 or covers folder> <frames folder>     (WEB_OUT adds a 1280 x 720 copy, SET=orcanix makes the Orcanix film)
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const here = fileURLToPath(new URL('.', import.meta.url));
const PELAGIC = process.env.PELAGIC;
const FILM = join(PELAGIC, 'tools/film');
const { build } = createRequire(pathToFileURL(join(PELAGIC, 'package.json')))('esbuild');
const puppeteer = createRequire(pathToFileURL(join(PELAGIC, 'tests/e2e/')))('puppeteer');
const { makeMusic } = await import(pathToFileURL(join(FILM, 'music.mjs')));
const [shape, clips, out, work, fpsArg = '30'] = process.argv.slice(2);
const FPS = Number(fpsArg);
const SET = process.env.SET ?? 'themes'; // which film: themes.json or orcanix.json
const step = 30 / FPS; // the clips are filmed at 30 frames a second
const view = { cover: { width: 1200, height: 627 }, tall: { width: 720, height: 900 }, wide: { width: 1280, height: 720 } }[shape];
const themes = JSON.parse(readFileSync(join(here, `${SET}.json`), 'utf8')).items;
mkdirSync(work, { recursive: true });
await build({ entryPoints: [join(here, 'stage.tsx')], bundle: true, outfile: join(work, 'stage.js'), jsx: 'automatic', define: { 'process.env.NODE_ENV': '"production"' }, logLevel: 'error', nodePaths: [join(PELAGIC, 'node_modules')], alias: { 'film-data': join(here, `${SET}.json`), 'pelagic-film': FILM, react: join(PELAGIC, 'node_modules/react'), 'react-dom': join(PELAGIC, 'node_modules/react-dom') } });
const fonts = readFileSync(join(PELAGIC, 'apps/docs/src/styles/site.css'), 'utf8').match(/@font-face \{[^}]+\}/g).join('\n');
const web = '@import url("https://cdn.jsdelivr.net/npm/pretendard@1.3.9/dist/web/static/pretendard.css");@import url("https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@700&display=block");';
const css = [web, fonts, ...[join(PELAGIC, 'packages/core/pelagic.css'), join(FILM, 'stage.css'), join(here, 'stage.css')].map((f) => readFileSync(f, 'utf8'))].join('\n');
const files = {
  '/': ['text/html', () => `<!doctype html><html lang="en" data-theme="light" data-accent="violet"><meta charset="utf-8"><style>${css}</style><div id="root"></div><script src="/stage.js"></script>`],
  '/encode': ['text/html', () => '<!doctype html>'],
  '/stage.js': ['text/javascript', () => readFileSync(join(work, 'stage.js'))],
  '/photo.jpg': ['image/jpeg', () => readFileSync(join(here, '../../../public/assets/orieb.jpg'))],
  '/mb.mjs': ['text/javascript', () => readFileSync(process.env.MEDIABUNNY)],
  '/music.wav': ['audio/wav', () => readFileSync(join(work, 'music.wav'))],
};
const server = createServer((req, res) => {
  const clip = /^\/clip\/([a-z0-9]+\/f\d+\.jpg)$/.exec(req.url);
  const own = /^\/(f\d+\.jpg)$/.exec(req.url);
  const f = files[req.url] ?? (clip ? ['image/jpeg', () => readFileSync(join(clips, clip[1]))] : own ? ['image/jpeg', () => readFileSync(join(work, own[1]))] : null);
  res.writeHead(f ? 200 : 404, { 'content-type': f?.[0] ?? 'text/plain' }).end(f?.[1]());
}).listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
const origin = `http://127.0.0.1:${server.address().port}`;
const browser = await puppeteer.launch({ executablePath: process.env.PUPPETEER_EXECUTABLE_PATH, headless: true, args: ['--disable-gpu'] });
const page = await browser.newPage();
await page.setViewport({ ...view, deviceScaleFactor: shape === 'cover' ? 1 : 1.5 });
page.on('pageerror', (e) => console.error('page error:', e.message));
await page.evaluateOnNewDocument(readFileSync(join(FILM, 'clock.js'), 'utf8'));
if (shape === 'cover') await page.evaluateOnNewDocument(() => { window.card = true; });
await page.goto(origin, { waitUntil: 'networkidle0' });
await page.evaluate(async () => { await Promise.all([...document.fonts].map((f) => f.load().catch(() => {}))); await window.__tick(1); });

if (shape === 'cover') {
  mkdirSync(out, { recursive: true });
  for (const skin of Object.keys(JSON.parse(readFileSync(join(FILM, 'skins.json'), 'utf8')))) {
    await page.evaluate(async (s) => { window.film.skin(s); for (let i = 0; i < 20; i++) await window.__tick(100); }, skin);
    await page.screenshot({ path: join(out, `${SET}-featured-${skin}.jpg`), type: 'jpeg', quality: 94 });
  }
} else {
  const cdp = await page.createCDPSession();
  const marks = [];
  let n = 0;
  const frame = async (src) => {
    await page.evaluate(async (ms, s) => { const c = document.getElementById('clip'); if (s && c) { c.src = s; await c.decode(); } await window.__tick(ms); }, 1000 / FPS, src);
    const { data } = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 93, optimizeForSpeed: true });
    writeFileSync(join(work, `f${n++}.jpg`), Buffer.from(data, 'base64'));
  };
  const go = async (i, skin) => { marks.push(n / FPS); await page.evaluate((a, s) => { window.film.skin(s); window.film.go(a); }, i, skin); };
  for (let i = 0; i < 3 * FPS; i++) await frame();
  for (const [i, t] of themes.entries()) {
    await go(i + 1, t.skin);
    for (let k = 0; ; k += step) { const f = `${t.id}/f${Math.round(k)}.jpg`; if (!existsSync(join(clips, f))) break; await frame('/clip/' + f); }
  }
  await go(themes.length + 1, 'lavender');
  for (let i = 0; i < 3.4 * FPS; i++) await frame();
  console.log(shape, n, 'frames', (n / FPS).toFixed(1), 's');
  if (out !== '-') {
    writeFileSync(join(work, 'music.wav'), makeMusic(n / FPS, marks));
    const enc = await browser.newPage();
    enc.on('pageerror', (e) => console.error('encoder:', e.message));
    await enc.goto(origin + '/encode');
    const encode = async (file, scale, bitrate) => {
      const b64 = await enc.evaluate(async ({ count, fps, w, h, bitrate }) => {
        const mb = await import('/mb.mjs');
        const output = new mb.Output({ format: new mb.Mp4OutputFormat({ fastStart: 'in-memory' }), target: new mb.BufferTarget() });
        const canvas = new OffscreenCanvas(w, h);
        const g = canvas.getContext('2d', { alpha: false });
        g.imageSmoothingQuality = 'high';
        const video = new mb.CanvasSource(canvas, { codec: 'avc', bitrate, keyFrameInterval: 2 });
        output.addVideoTrack(video, { frameRate: fps });
        const sound = new mb.AudioBufferSource({ codec: 'aac', bitrate: 128_000 });
        output.addAudioTrack(sound);
        await output.start();
        const audio = sound.add(await new OfflineAudioContext(2, 44100, 44100).decodeAudioData(await (await fetch('/music.wav')).arrayBuffer()));
        for (let i = 0; i < count; i++) {
          const bmp = await createImageBitmap(await (await fetch(`/f${i}.jpg`)).blob());
          g.drawImage(bmp, 0, 0, w, h);
          bmp.close();
          await video.add(i / fps, 1 / fps);
        }
        await audio;
        await output.finalize();
        const u8 = new Uint8Array(output.target.buffer);
        let s = '';
        for (let i = 0; i < u8.length; i += 32768) s += String.fromCharCode(...u8.subarray(i, i + 32768));
        return btoa(s);
      }, { count: n, fps: FPS, w: view.width * scale, h: view.height * scale, bitrate });
      writeFileSync(file, Buffer.from(b64, 'base64'));
      console.log('wrote', file);
    };
    await encode(out, 1.5, 7_000_000);
    if (process.env.WEB_OUT) await encode(process.env.WEB_OUT, 1, 1_600_000);
  }
}
await browser.close();
server.close();
