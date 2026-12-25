// Checks a built site in Chrome. Exits 1 if anything fails.
//   node tools/qa/site-check.mjs <part> [baseUrl]      parts: axe | palettes | layout | use | cssmend
// Without baseUrl it serves ./dist itself. Needs Playwright: set PW=<path to the playwright-core package>.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const { chromium } = await import(process.env.PW ? 'file:///' + process.env.PW.split('\\').join('/') + '/index.mjs' : 'playwright-core');
const part = process.argv[2];
let base = process.argv[3], server;
if (!base) {
  const TYPES = { html: 'text/html', css: 'text/css', js: 'text/javascript', mjs: 'text/javascript', json: 'application/json', svg: 'image/svg+xml', jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp', webm: 'video/webm', mp4: 'video/mp4', vtt: 'text/vtt', pdf: 'application/pdf' };
  const root = path.resolve('dist');
  server = http.createServer((q, r) => {
    let f = path.join(root, decodeURIComponent(q.url.split('?')[0]));
    if (!f.startsWith(root)) { r.writeHead(403); return r.end(); }
    if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
    if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); }
    const size = fs.statSync(f).size, type = TYPES[f.split('.').pop()] || 'application/octet-stream', m = /bytes=(\d+)-(\d*)/.exec(q.headers.range || '');
    const from = m ? +m[1] : 0, to = m && m[2] ? Math.min(+m[2], size - 1) : size - 1;
    r.writeHead(m ? 206 : 200, { 'content-type': type.startsWith('text') ? type + '; charset=utf-8' : type, 'accept-ranges': 'bytes', 'content-length': to - from + 1, ...(m && { 'content-range': `bytes ${from}-${to}/${size}` }) });
    const file = fs.createReadStream(f, { start: from, end: to }); file.pipe(r); r.on('close', () => file.destroy());
  }).listen(0, '127.0.0.1');
  await new Promise(ok => server.on('listening', ok));
  base = 'http://127.0.0.1:' + server.address().port;
}
const PAGES = ['/', '/work/', '/about/', '/lab/', '/writing/', '/hire/', '/hire/saudi-arabia/', '/tutoring/', '/cssmend/', '/films/themes/', '/films/orcanix/'];
const BOTH = PAGES.flatMap(p => [p, '/ar' + p]);
const browser = await chromium.launch({ channel: 'chrome' });
let bad = 0, good = 0;
const check = (ok, what) => { if (ok) good++; else { bad++; console.log('FAIL ' + what); } };
async function pool(jobs, n, run) { const q = [...jobs]; await Promise.all(Array.from({ length: n }, async () => { while (q.length) await run(q.shift()); })); }
const outside = new Map();
async function open(url, options = {}, setup) {
  const c = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce', ...options });
  if (setup) await c.addInitScript(setup.fn, setup.arg);
  await c.route(u => !u.href.startsWith(base) && u.protocol.startsWith('http'), async r => {
    const u = r.request().url();
    if (!outside.has(u)) outside.set(u, r.fetch().then(async a => ({ status: a.status(), headers: a.headers(), body: await a.body() })).catch(() => null));
    const a = await outside.get(u); await (a ? r.fulfill(a) : r.abort()).catch(() => {});
  });
  const p = await c.newPage(), errors = [];
  p.on('pageerror', e => errors.push(e.message));
  p.on('response', r => { if (r.status() >= 400 && r.url().startsWith(base)) errors.push(r.status() + ' ' + r.url()); });
  const waiting = new Set(); p.on('request', r => waiting.add(r.url())); for (const e of ['requestfinished', 'requestfailed']) p.on(e, r => waiting.delete(r.url()));
  await p.goto(base + url, { waitUntil: 'domcontentloaded' });
  await p.waitForLoadState('load', { timeout: 9000 }).catch(() => { const mine = [...waiting].filter(u => u.startsWith(base)); console.log(`slow ${url}: ${[...waiting].slice(0, 3).join(', ')}`); if (mine.length) errors.push('never loaded: ' + mine.slice(0, 3).join(', ')); });
  await p.waitForTimeout(700);
  return { p, errors, done: () => c.close() };
}

if (part === 'axe') {
  const axe = createRequire(import.meta.url).resolve('axe-core/axe.min.js');
  await pool(BOTH.flatMap(u => [[u, 'light'], [u, 'dark']]), 2, async ([url, colorScheme]) => {
    const { p, errors, done } = await open(url, { colorScheme });
    // sections fade in when seen: show them all before measuring
    await p.addStyleTag({ content: '.reveal,.pop{opacity:1!important;transform:none!important}*{transition:none!important;animation:none!important}' });
    await p.addScriptTag({ path: axe });
    const found = await p.evaluate(async () => (await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] })).violations.map(v => `${v.id} x${v.nodes.length}: ${v.nodes.slice(0, 3).map(n => n.target.join(' ') + ' ' + (n.any[0]?.message || '').slice(0, 130)).join(' | ')}`));
    check(!found.length, `${url} ${colorScheme}\n   ${found.join('\n   ')}`);
    check(!errors.length, `${url} ${colorScheme} errors: ${errors.join('; ')}`);
    await done();
  });
}

if (part === 'palettes') {
  // the parts this design colours itself: main button, contact band, page heads, project list
  const SKINS = [['light'], ['dark'], ['dark', 'aurora'], ['light', 'sakura'], ['light', 'mochi'], ['light', 'sky'], ['light', 'peach'], ['dark', 'forest'], ['dark', 'ember'], ['dark', 'carbon'], ['dark', 'deepsea']];
  const ACCENTS = [null, 'lilac', 'rose', 'ocean', 'mint', 'amber'];
  const { p, done } = await open('/');
  await p.addStyleTag({ content: '*{transition:none!important;animation:none!important}.reveal{opacity:1!important}' });
  for (const [theme, skin] of SKINS) for (const accent of ACCENTS) {
    const low = await p.evaluate(({ theme, skin, accent }) => {
      const r = document.documentElement;
      r.setAttribute('data-theme', theme);
      skin ? r.setAttribute('data-skin', skin) : r.removeAttribute('data-skin');
      accent ? r.setAttribute('data-accent', accent) : r.removeAttribute('data-accent');
      const cv = document.createElement('canvas'); cv.width = cv.height = 1;
      const g = cv.getContext('2d', { willReadFrequently: true });
      const rgb = (c, under) => { g.fillStyle = under ? `rgb(${under})` : '#fff'; g.fillRect(0, 0, 1, 1); g.fillStyle = c; g.fillRect(0, 0, 1, 1); return [...g.getImageData(0, 0, 1, 1).data].slice(0, 3); };
      const lum = c => { const [a, b, d] = c.map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * a + .7152 * b + .0722 * d; };
      const back = e => { const chain = []; for (let x = e; x; x = x.parentElement) chain.unshift(getComputedStyle(x).backgroundColor); return chain.reduce((u, c) => rgb(c, u), null); };
      const out = [];
      for (const s of ['.hero .btn.primary', '.hero h1 .rot .w', '.hero .lede', '.show-item.on .p-title', '.show-item:not(.on) .p-title', '.show-item.on .p-sum', '.show-item.on .tag', '.names li', '.contact h2', '.contact.card>p', '.contact .c-way a', '.contact .c-way small', '.contact .copy', '.contact .c-links a', '.contact .avail li', '.contact .collab-hint', '.wr-list h3', '.wr-list p', '.wr-when', '.lib-count', '.tcard p']) {
        const e = document.querySelector(s); if (!e) { out.push(s + ' missing'); continue; }
        const b = back(e), f = rgb(getComputedStyle(e).color, b), x = lum(f), y = lum(b), v = (Math.max(x, y) + .05) / (Math.min(x, y) + .05);
        const big = parseFloat(getComputedStyle(e).fontSize) >= 24;
        if (v < (big ? 3 : 4.5)) out.push(`${s} ${v.toFixed(2)}`);
      }
      return out;
    }, { theme, skin, accent });
    check(!low.length, `${skin || theme} + ${accent || 'default'}: ${low.join(', ')}`);
  }
  await done();
}

if (part === 'layout') {
  const jobs = BOTH.flatMap(u => [320, 390, 768, 1024, 1920].map(w => [u, w]));
  await pool(jobs, 3, async ([url, width]) => {
    const { p, errors, done } = await open(url, { viewport: { width, height: 844 } });
    const r = await p.evaluate(() => {
      const wide = document.documentElement.scrollWidth - innerWidth, out = [];
      if (wide > 0) for (const e of document.querySelectorAll('main *, footer *')) { const b = e.getBoundingClientRect(); if ((b.right > innerWidth + 1 || b.left < -1) && b.width && out.length < 3) out.push(e.className || e.tagName); }
      const cut = [...document.querySelectorAll('h1,h2,h3,h4,.btn,.show-h button')].filter(e => e.offsetWidth > 2 && getComputedStyle(e).overflowX !== 'visible' && e.scrollWidth > e.clientWidth + 2).map(e => e.textContent.trim().slice(0, 40));
      return { wide, out, cut };
    });
    check(r.wide <= 0, `${url} at ${width}: ${r.wide}px too wide (${r.out.join(', ')})`);
    check(!r.cut.length, `${url} at ${width}: cut text ${r.cut.join(' | ')}`);
    check(!errors.length, `${url} at ${width}: ${errors.join('; ')}`);
    await done();
  });
}

if (part === 'cssmend') {
  await pool(['', '/ar'], 2, async pre => {
    const { p, errors, done } = await open(pre + '/cssmend/');
    const settle = () => p.waitForFunction(() => [...document.querySelectorAll('[data-verdict]')].every(v => v.dataset.ok), null, { timeout: 8000 });
    const ok = side => p.locator(`[data-side="${side}"] [data-verdict]`).getAttribute('data-ok');
    const names = await p.locator('[data-set="page"] .cm-opt').allTextContents();
    for (let i = 0; i < names.length; i++) {
      await p.locator('[data-set="page"] .cm-opt').nth(i).click();
      const last = i === names.length - 1; let broke = 0, left = 0;
      for (const s of ['normal', 'long', 'word', 'big']) for (const w of ['360', '600', '768']) {
        await p.locator(`[data-set="stress"] [data-value="${s}"]`).click(); await p.locator(`[data-set="width"] [data-value="${w}"]`).click(); await settle();
        if (await ok('before') === 'false') broke++;
        if (await ok('after') === 'false') { left++; if (!last) console.log(`  ${pre} ${names[i]} ${s} ${w}: ${await p.locator('[data-side="after"] [data-verdict]').textContent()}`); }
      }
      check(broke > 0, `${pre} ${names[i]}: breaks somewhere before`);
      check(last ? left > 0 : left === 0, `${pre} ${names[i]}: ${left} broken views left after`);
    }
    await p.locator('[data-set="page"] .cm-opt').first().click(); await settle();
    await p.keyboard.press(pre ? 'ArrowLeft' : 'ArrowRight');
    check(await p.locator('[data-set="page"] .cm-opt').nth(1).getAttribute('aria-checked') === 'true', pre + ' arrow keys choose the next page');
    check((await p.locator('[data-css]').textContent()).includes('.layout'), pre + ' the CSS follows the page');
    check(await p.locator('[data-css-copy]').getAttribute('data-copy') === await p.locator('[data-css]').textContent(), pre + ' copy gives the shown CSS');
    check(!errors.length, pre + ' ' + errors.join('; '));
    await done();
  });
}

if (part === 'use') {
  // The two round buttons keep to their own corners at every size, and the message appears over the page, not inside it
  for (const [url, width] of [['/work/', 1508], ['/ar/work/', 1508], ['/work/', 375], ['/ar/work/', 375]]) {
    const { p, errors, done } = await open(url, { viewport: { width, height: 720 } });
    const at = `${url} ${width}px`, top = p.locator('#toTop');
    check(await top.isHidden(), at + ' back to top waits until you scroll');
    await p.evaluate(() => scrollTo(0, 1500)); await p.waitForTimeout(700);
    const [t, a] = [await top.boundingBox(), await p.locator('.fab.a11y').boundingBox()], rtl = url.startsWith('/ar');
    check(t && t.x >= 0 && t.x + t.width <= width && t.y + t.height <= 720 && (rtl ? t.x < width / 2 : t.x > width / 2), at + ' back to top sits in its corner');
    check(t && (t.x + t.width <= a.x || a.x + a.width <= t.x), at + ' back to top is clear of the accessibility button');
    await top.focus(); await p.keyboard.press('Enter'); await p.waitForTimeout(700);
    check(await p.evaluate(() => scrollY === 0 && !!document.activeElement.closest('#hdr')), at + ' Enter goes to the top and focus moves to the header');
    check(await p.evaluate(() => { const e = document.getElementById('toast'); e.classList.add('show'); return getComputedStyle(e).position; }) === 'fixed', at + ' message floats over the page');
    check(!errors.length, at + ' ' + errors.join()); await done();
  }
  const shown = (p, id) => p.locator(`#${id} .show-media`).evaluate(e => { const s = getComputedStyle(e); return s.visibility === 'visible' && +s.opacity > .9 && e.offsetHeight > 0; });
  for (const pre of ['', '/ar']) {
    const { p, errors, done } = await open(pre + '/');
    check(await p.locator('.show-item').count() === 10, pre + ' ten projects');
    check(await p.locator('.show-item.on').count() === 1 && await shown(p, 'f-wasl'), pre + ' first project open');
    const kh = p.locator('#f-penvia .show-h button');
    await kh.click(); await p.waitForTimeout(500);
    check(await kh.getAttribute('aria-expanded') === 'true' && await shown(p, 'f-penvia') && !(await shown(p, 'f-wasl')), pre + ' choosing a project swaps the picture');
    check(await p.locator('#f-wasl [data-case]').evaluate(e => getComputedStyle(e).visibility) === 'hidden', pre + ' closed projects are out of the tab order');
    await kh.focus(); await p.keyboard.press('ArrowDown');
    check(await p.evaluate(() => document.activeElement.closest('.show-item')?.id) === 'f-cssmend', pre + ' arrow key moves to the next project');
    await p.keyboard.press('Enter'); await p.waitForTimeout(500);
    check(await shown(p, 'f-cssmend'), pre + ' Enter opens it');
    check(await p.locator(`#f-cssmend a[href="https://cssmend.pages.dev${pre}/"]`).first().isVisible(), pre + ' cssmend live link shown');
    await kh.click(); await p.waitForTimeout(400);
    await p.locator('#f-penvia [data-case]').click(); await p.waitForTimeout(500);
    check(await p.locator('#mTitle').isVisible() && await p.locator('#sheet .m-hl li').count() === 4, pre + ' details window opens in full');
    await p.keyboard.press('Escape'); await p.waitForTimeout(400);
    check(!(await p.locator('#mTitle').isVisible()) && await p.evaluate(() => !!document.activeElement.closest('#f-penvia')), pre + ' Escape closes it and returns the focus');
    check(await p.locator('#f-penvia a[href="https://penvia.pages.dev/"]').first().isVisible(), pre + ' live link shown');
    check(!errors.length, pre + ' errors ' + errors.join('; '));
    await done();
  }
  { // phone: opens in place and can be folded away
    const { p, done } = await open('/', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const b = p.locator('#f-penvia .show-h button');
    await b.tap(); await p.waitForTimeout(700); check(await shown(p, 'f-penvia'), 'phone: opens');
    check((await b.boundingBox()).y >= 60, 'phone: title stays in view');
    await b.tap(); await p.waitForTimeout(500); check(await b.getAttribute('aria-expanded') === 'false', 'phone: folds');
    console.log('phone home length', await p.evaluate(() => document.documentElement.scrollHeight));
    await done();
  }
  { // link straight to a project
    const { p, done } = await open('/#f-penvia'); check(await shown(p, 'f-penvia'), 'link opens its project'); await done();
  }
  { // no JavaScript: every project is readable
    const { p, done } = await open('/', { javaScriptEnabled: false });
    check(await p.locator('.show-item .p-sum >> visible=true').count() === 10, 'no JavaScript: all projects open');
    check(await p.locator('h1').isVisible(), 'no JavaScript: headline'); await done();
  }
  { // work page: tabs, filters, all cards
    const { p, errors, done } = await open('/work/');
    check(await p.locator('.proj').count() === 58, 'work: 58 cards');
    await p.locator('.chip[data-f="fin"]').click(); await p.waitForTimeout(400);
    check(await p.locator('.proj >> visible=true').count() === 1, 'work: filter');
    await done(); check(!errors.length, 'work errors ' + errors.join('; '));
    const k = await open('/work/#p-penvia'); check(await k.p.locator('#p-penvia').isVisible(), 'work: link opens the right tab'); await k.done();
  }
  { // motion on: 3D desk starts, pause button reachable
    const { p, errors, done } = await open('/', { reducedMotion: 'no-preference' });
    await p.waitForTimeout(3500);
    check(await p.locator('#hero3d canvas').count() === 1, '3D desk starts');
    check(await p.locator('#fxToggle').isVisible(), 'pause button visible');
    const y = await p.locator('.studio').evaluate(e => e.getBoundingClientRect().top); check(y < 560, 'desk in the first screen: ' + y);
    check(!errors.length, 'motion errors ' + errors.join('; ')); await done();
  }
}

await browser.close(); server?.close();
console.log(`${part}: ${good} passed, ${bad} failed`);
process.exit(bad ? 1 : 0);
