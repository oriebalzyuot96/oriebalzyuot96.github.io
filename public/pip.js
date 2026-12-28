/* Orieb Alzyuot · pip.js — Pip the whale and friends (a starfish, an octopus), who live on the home headline.
   Rests on words that have clear space above them (measured, so it works for any wrap, English or Arabic),
   hops between them, follows the cursor with its eyes, and can be clicked, dragged, tossed and fed.
   Reduced motion or the pause button: Pip sits still and only its face reacts. */
document.addEventListener('DOMContentLoaded', () => {
  'use strict';
  const OA = window.OA, pip = document.getElementById('pip'); if (!OA || !pip) return;
  const root = document.documentElement, stage = pip.closest('.start'), h1 = stage.querySelector('h1');
  const body = pip.querySelector('.pip-body'), pupils = pip.querySelector('.pupils'), bubble = document.getElementById('pipSay');
  const rot = document.getElementById('rot'), rotW = rot?.querySelector('.w');
  const calm = () => OA.reducedMotion() || root.classList.contains('fx-paused');
  const pick = list => list[Math.floor(Math.random() * list.length)];
  const words = k => pip.dataset[k].split('|');

  let W = 100, H = 93, SW = 0, SH = 0, perches = [], at = 0, step = 1;
  let mode = 'rest', x = 0, y = 0, vx = 0, vy = 0, face = 1, squash = 0, sv = 0, spin = 0, size = 1, fed = 0;
  let hop = null, restUntil = 0, flyUntil = 0, seen = true, raf = 0, last = 0;

  /* ───────── where Pip can stand ───────── */
  const ctx = document.createElement('canvas').getContext('2d');
  function wordBoxes(o) {
    const out = [], tw = document.createTreeWalker(h1, NodeFilter.SHOW_TEXT), r = document.createRange();
    for (let n; (n = tw.nextNode());) for (const m of n.textContent.matchAll(/\S+/g)) {
      r.setStart(n, m.index); r.setEnd(n, m.index + m[0].length);
      const b = r.getBoundingClientRect(); if (!b.width) continue;
      const base = b.top - o.top + ctx.measureText('x').fontBoundingBoxAscent, ink = ctx.measureText(m[0]);
      out.push({ l: b.left - o.left, r: b.right - o.left, top: base - ink.actualBoundingBoxAscent, base, line: n.parentElement.closest('.line'), still: !n.parentElement.closest('.line')?.contains(rot) });
    }
    return out;
  }
  function measure() {
    const o = stage.getBoundingClientRect(), cs = getComputedStyle(h1);
    W = pip.offsetWidth; H = pip.offsetHeight; SW = o.width; SH = o.height;
    ctx.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    if ('letterSpacing' in ctx && cs.letterSpacing !== 'normal') ctx.letterSpacing = cs.letterSpacing;
    // the rotating word changes width: keep clear of all of its values
    const all = rot ? rot.dataset.words.split('|') : [''], shown = rotW?.textContent;
    let boxes = [];
    for (const w of all) { if (rotW) rotW.textContent = w; boxes = boxes.concat(wordBoxes(o)); }
    if (rotW) rotW.textContent = shown;
    const spots = boxes.slice(-Math.round(boxes.length / all.length)).filter(b => b.still).map(b => ({ x: (b.l + b.r) / 2, y: b.top + 3, own: b }));
    const lastLine = boxes[boxes.length - 1]?.line, tail = boxes.filter(b => b.line === lastLine);
    if (tail.length) {
      const rtl = root.dir === 'rtl', edge = rtl ? Math.min(...tail.map(b => b.l)) - W * .6 : Math.max(...tail.map(b => b.r)) + W * .6;
      spots.push({ x: edge, y: tail[0].base, own: null });
    }
    const pad = W * .1;
    perches = spots.filter(p => p.x > W / 2 && p.x < SW - W / 2 && !boxes.some(b => (!p.own || b.line !== p.own.line) && b.l < p.x + W / 2 - pad && b.r > p.x - W / 2 + pad && b.top < p.y - 4 && b.base > p.y - H + pad));
    if (!perches.length && spots.length) perches = [spots[0]];
    at = Math.min(at, Math.max(0, perches.length - 1));
  }

  /* ───────── drawing ───────── */
  function draw() {
    pip.style.transform = `translate3d(${(x - W / 2).toFixed(1)}px,${(y - H).toFixed(1)}px,0)`;
    body.style.transform = `rotate(${spin.toFixed(1)}deg) scale(${(face * size * (1 + squash * .5)).toFixed(3)},${(size * (1 - squash)).toFixed(3)})`;
  }
  let sayT, joyT;
  function say(text) { bubble.textContent = text; bubble.classList.add('on'); clearTimeout(sayT); sayT = setTimeout(() => bubble.classList.remove('on'), 1100); }
  function joy(ms = 1100) { pip.classList.add('joy'); clearTimeout(joyT); joyT = setTimeout(() => pip.classList.remove('joy'), ms); }

  /* ───────── moving ───────── */
  function settle() { const p = perches[at]; if (!p) return; mode = 'rest'; x = p.x; y = p.y; spin = 0; draw(); }
  function hopTo(i) {
    const p = perches[i]; if (!p) return;
    at = i; if (Math.abs(p.x - x) > 4) face = p.x > x ? 1 : -1;
    const dist = Math.hypot(p.x - x, p.y - y);
    hop = { x0: x, y0: y, s0: spin % 360, t: 0, d: Math.min(1.1, .5 + dist / 1400), up: Math.max(12, Math.min(90, 34 + dist * .14, Math.min(y, p.y) - H * size - 4)) }; mode = 'hop'; sv = -3;
  }
  function next() {
    measure(); // the layout may have moved since the last hop
    if (perches.length < 2) { sv = 3; restUntil = last + 2200; return; }
    if (at + step >= perches.length || at + step < 0) step = -step;
    hopTo(at + step); hop.talk = Math.random() < .4;
  }
  const nearest = () => perches.reduce((b, p, i) => Math.hypot(p.x - x, p.y - y) < Math.hypot(perches[b].x - x, perches[b].y - y) ? i : b, 0);
  const mood = () => +(pip.dataset.mood || 0);

  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(.033, (now - last) / 1000 || .016); last = now;
    if (calm()) { if (mode === 'hop' || mode === 'fly') { squash = 0; settle(); } return; }
    // body spring: squash on landing, stretch in the air
    sv += (-squash * 260 - sv * 15) * dt; squash = Math.max(-.22, Math.min(.32, squash + sv * dt));
    if (mode === 'hop') {
      const p = perches[at]; hop.t = Math.min(1, hop.t + dt / hop.d); const k = hop.t;
      x = hop.x0 + (p.x - hop.x0) * k; y = hop.y0 + (p.y - hop.y0) * k - hop.up * 4 * k * (1 - k); spin = hop.s0 * (1 - k);
      if (k === 1) { mode = 'rest'; spin = 0; sv = 4.5; if (hop.talk) say(pick(words('say'))); restUntil = now + (mood() === 2 ? 5200 : 1500 + Math.random() * 1300); }
    } else if (mode === 'fly') {
      vy += 1900 * dt; x += vx * dt; y += vy * dt; spin += vx * .35 * dt;
      if (x < W / 2 || x > SW - W / 2) { x = Math.max(W / 2, Math.min(SW - W / 2, x)); vx *= -.7; OA.sfx('tick'); }
      if (y < H) { y = H; vy = Math.abs(vy) * .5; }
      if (y > SH - 6) { y = SH - 6; if (Math.abs(vy) > 160) { sv = 5; OA.sfx('pop'); } vy *= -.62; vx *= .8; }
      if (now > flyUntil || (y > SH - 8 && Math.abs(vy) < 90)) hopTo(nearest());
    } else if (mode === 'rest' && now > restUntil && perches.length && !pip.matches(':focus-visible') && !pip.matches(':hover')) next();
    draw();
  }
  function run() { cancelAnimationFrame(raf); if (seen && !document.hidden) { last = performance.now(); raf = requestAnimationFrame(frame); } }
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; run(); }).observe(stage);
  document.addEventListener('visibilitychange', run);

  /* ───────── cursor: eyes, click, drag, toss ───────── */
  addEventListener('pointermove', e => {
    if (!seen || calm()) return;
    const r = pip.getBoundingClientRect(), dx = e.clientX - r.left - r.width / 2, dy = e.clientY - r.top - r.height / 2, d = Math.hypot(dx, dy) || 1, k = Math.min(1, d / 160) * 2.6;
    pupils.setAttribute('transform', `translate(${(dx / d * k * face).toFixed(2)} ${(dy / d * k).toFixed(2)})`);
  }, { passive: true });

  let grab = null, dragged = false;
  pip.addEventListener('pointerdown', e => {
    dragged = false; if (e.button || calm()) return;
    const o = stage.getBoundingClientRect();
    grab = { id: e.pointerId, dx: e.clientX - o.left - x, dy: e.clientY - o.top - y, sx: e.clientX, sy: e.clientY, trail: [] };
    pip.setPointerCapture(e.pointerId);
  });
  pip.addEventListener('pointermove', e => {
    if (!grab || e.pointerId !== grab.id) return;
    if (!dragged && Math.hypot(e.clientX - grab.sx, e.clientY - grab.sy) < 6) return;
    if (!dragged) { dragged = true; mode = 'drag'; pip.classList.add('held'); squash = -.12; }
    const o = stage.getBoundingClientRect();
    x = Math.max(W / 2, Math.min(SW - W / 2, e.clientX - o.left - grab.dx)); y = Math.max(H, Math.min(SH - 6, e.clientY - o.top - grab.dy));
    grab.trail.push({ x, y, t: e.timeStamp }); if (grab.trail.length > 6) grab.trail.shift();
  });
  const drop = e => {
    if (!grab || e.pointerId !== grab.id) return;
    const tr = grab.trail, a = tr[0], b = tr[tr.length - 1]; grab = null; pip.classList.remove('held');
    if (!dragged) return;
    setTimeout(() => { dragged = false; }, 0); // the click that ends a drag has fired by then
    const dt = a && b ? Math.max(16, b.t - a.t) / 1000 : 1, cap = v => Math.max(-1700, Math.min(1700, v)), fresh = b && e.timeStamp - b.t < 90;
    vx = fresh ? cap((b.x - a.x) / dt) : 0; vy = fresh ? cap((b.y - a.y) / dt) : 0;
    mode = 'fly'; flyUntil = performance.now() + 3800;
    if (Math.hypot(vx, vy) > 500) { say(pip.dataset.toss); joy(1600); OA.sfx('whoosh'); }
  };
  pip.addEventListener('pointerup', drop); pip.addEventListener('pointercancel', drop);
  pip.addEventListener('click', () => {
    if (dragged) { dragged = false; return; }
    say(pick(words('say'))); joy(); OA.sfx('pop'); if (!calm()) { sv = 6; restUntil = performance.now() + 1500; }
  });

  /* ───────── tray ───────── */
  const feed = document.getElementById('pipFeed');
  feed?.addEventListener('click', () => {
    const eat = () => {
      size = 1 + Math.min(++fed, 5) * .05; pip.classList.remove('yum'); say(pick(words('nom'))); joy(); OA.sfx('pop'); if (!calm()) sv = 5; draw();
    };
    if (calm()) { eat(); return; }
    const o = stage.getBoundingClientRect(), f = feed.getBoundingClientRect(), s = feed.querySelector('svg').cloneNode(true);
    s.setAttribute('class', 'snack'); stage.appendChild(s); pip.classList.add('yum');
    if (mode === 'rest') restUntil = performance.now() + 2200;
    const x0 = f.left - o.left + f.width / 2 - 15, y0 = f.top - o.top, t0 = performance.now();
    // aims at Pip's mouth every frame, so a hop on the way does not make it miss
    const fly = now => {
      const k = Math.min(1, (now - t0) / 750), x1 = x + face * W * .25 - 15, y1 = y - H * .42 - 15;
      s.style.transform = `translate(${x0 + (x1 - x0) * k}px,${y0 + (y1 - y0) * k - 380 * k * (1 - k)}px) rotate(${-k * 300}deg) scale(${1 - k * .4})`;
      if (k < 1) requestAnimationFrame(fly); else { s.remove(); eat(); }
    };
    requestAnimationFrame(fly);
  });
  const moodBtn = document.getElementById('pipMood');
  moodBtn?.addEventListener('click', () => {
    const names = moodBtn.dataset.moods.split('|'), m = (mood() + 1) % names.length;
    pip.dataset.mood = String(m); pip.classList.remove('joy'); document.getElementById('pipMoodNow').textContent = ` · ${names[m]}`; say(names[m]); OA.sfx('switch');
  });
  /* whale → star → octopus; the choice is remembered */
  const palBtn = document.getElementById('pipPal'), pals = words('pals');
  function setPal(i) { pip.dataset.pal = String(i); pip.setAttribute('aria-label', pip.dataset.aria.replace('{}', pals[i])); }
  try { const p = +localStorage.getItem('oa-pal'); if (p > 0 && p < pals.length) setPal(p); } catch (e) {}
  palBtn?.addEventListener('click', () => {
    const i = (+pip.dataset.pal + 1) % pals.length; setPal(i);
    document.getElementById('pipPalNow').textContent = ` · ${pals[i]}`; say(pals[i]); joy(); OA.sfx('pop'); if (!calm()) sv = 6;
    try { localStorage.setItem('oa-pal', String(i)); } catch (e) {}
  });
  // after this click has finished bubbling, so the picker's own outside-click handler does not close it again
  document.getElementById('pipLook')?.addEventListener('click', () => setTimeout(() => OA.openLookPicker(), 0));

  /* ───────── start once the headline has risen into place ───────── */
  const relay = () => { measure(); if (mode === 'rest' || mode === 'hop') settle(); };
  function arrive() {
    measure(); if (!perches.length) return;
    pip.classList.add('on');
    if (calm()) { settle(); return; }
    x = Math.max(W / 2, perches[0].x - 60); y = H; at = 0; hopTo(0); hop.up = 0; run();
  }
  const go = () => (document.fonts?.ready || Promise.resolve()).then(() => setTimeout(arrive, OA.reducedMotion() ? 0 : 1500));
  if (root.dataset.boot === 'splash' && !window.__oaBootLeft) document.addEventListener('oa:boot-leave', go, { once: true }); else go();
  let rz; const ro = new ResizeObserver(() => { clearTimeout(rz); rz = setTimeout(() => pip.classList.contains('on') && relay(), 120); });
  [h1, stage, stage.querySelector('.wrap')].forEach(el => ro.observe(el));
  addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => pip.classList.contains('on') && relay(), 120); }, { passive: true });
  document.addEventListener('oa:prefs', () => setTimeout(() => pip.classList.contains('on') && relay(), 200));
});
