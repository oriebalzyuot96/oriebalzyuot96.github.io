/* The part of cssmend that runs inside a page: it stresses the text and measures what breaks. */
(() => {
/**
 * Runs inside the page. It must stay self-contained: Playwright sends its source text to the browser.
 * It stresses the page, measures what broke, and lists CSS that might fix each problem.
 */
function probe() {
  const T = (window.__cssmend = {});
  const root = document.documentElement;
  const sheet = document.createElement('style');
  sheet.id = '__cssmend';
  document.head.append(sheet);

  const SKIP = /^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE|HEAD|META|LINK|TITLE)$/;
  const all = [...document.body.querySelectorAll('*')].filter((e) => !SKIP.test(e.tagName) && !e.parentElement.closest('svg, button svg, a svg') && !(e.tagName.toLowerCase() === 'svg' && e.closest('a,button')));
  const px = (v) => parseFloat(v) || 0;
  const ownText = (e) => [...e.childNodes].filter((n) => n.nodeType === 3 && n.data.trim());

  /* ---------- names ---------- */
  const paths = new Map();
  const pathOf = (e) => {
    if (e === document.body) return 'body';
    if (!paths.has(e)) {
      const same = e.parentElement ? [...e.parentElement.children].filter((x) => x.tagName === e.tagName) : [e];
      paths.set(e, `${e.parentElement ? pathOf(e.parentElement) : ''}>${e.tagName.toLowerCase()}${same.length > 1 ? `:nth-of-type(${same.indexOf(e) + 1})` : ''}`);
    }
    return paths.get(e);
  };
  const byPath = new Map([[pathOf(document.body), document.body], ...all.map((e) => [pathOf(e), e])]);
  T.label = (p) => {
    const e = byPath.get(p);
    if (!e) return p;
    const c = typeof e.className === 'string' ? e.className.trim().split(/\s+/)[0] : '';
    const t = (e.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 40);
    return `<${e.tagName.toLowerCase()}${c ? ` class="${c}"` : ''}>${t ? ` "${t}"` : ''}`;
  };

  /* ---------- the page as it was, before any stress ---------- */
  const was = new Map(all.map((e) => { const c = getComputedStyle(e); return [e, { size: px(c.fontSize), line: px(c.lineHeight) }]; }));

  /* ---------- stress ---------- */
  T.stress = (kind) => {
    if (kind === 'normal') return;
    if (kind === 'big') {
      for (const e of all) e.style.setProperty('font-size', `${was.get(e).size * 2}px`, 'important');
      return;
    }
    if (kind === 'rtl') { root.dir = getComputedStyle(root).direction === 'rtl' ? 'ltr' : 'rtl'; return; }
    for (const e of all) {
      if (e.closest('pre,code,textarea,select,[contenteditable]')) continue;
      for (const n of ownText(e)) {
        const t = n.data.trim();
        if (!/\p{L}{2}/u.test(t) || t.length <= 3) continue; // initials and signs do not grow
        if (kind === 'long') {
          const grow = t.length <= 10 ? 1 : t.length <= 20 ? 0.8 : 0.5;
          const words = t.split(/\s+/);
          let extra = '';
          for (let i = 0; extra.length < t.length * grow; i++) extra += ` ${words[i % words.length]}`;
          n.data = n.data.replace(t, () => t + extra);
        } else if (kind === 'word' && t.length <= 40) {
          const mail = t.match(/[\w.+-]+(?=@)/)?.[0];
          if (mail && mail.length < 32) { n.data = n.data.replace(mail, () => `${mail}.alexandrina.konstantinopoulou`.slice(0, 34)); continue; }
          const w = t.split(/\s+/).filter((x) => /^\p{L}+$/u.test(x)).sort((a, b) => b.length - a.length)[0];
          // Labels on links and buttons grow when translated. Names and titles can be one very long word.
          const label = e.closest('a,button,label,summary,th,[role=tab]') && t.length <= 14;
          const goal = w && label ? Math.min(20, Math.max(w.length * 2, 9)) : 20;
          if (w && w.length > 2 && w.length < goal) n.data = n.data.replace(w, () => w.repeat(Math.ceil(goal / w.length)).slice(0, goal));
        }
      }
    }
  };

  /* ---------- measuring ---------- */
  const seen = (e) => e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && !e.closest('[inert]');
  const painted = (c) => (c.backgroundColor !== 'rgba(0, 0, 0, 0)' && !/ 0\)$/.test(c.backgroundColor)) || c.backgroundImage !== 'none' || (px(c.borderTopWidth) && px(c.borderBottomWidth));
  const CONTROL = /^(BUTTON|INPUT|SELECT|TEXTAREA|IMG|VIDEO)$/;
  const range = document.createRange();

  /** Text lines of an element, as boxes about as tall as the letters. */
  const linesOf = (e, c) => {
    const size = px(c.fontSize), lines = [];
    for (const n of ownText(e)) {
      range.selectNodeContents(n);
      for (const r of range.getClientRects()) {
        if (r.width < 1) continue;
        const mid = (r.top + r.bottom) / 2;
        const last = lines[lines.length - 1];
        if (last && Math.abs(last.mid - mid) < size * 0.3) { last.left = Math.min(last.left, r.left); last.right = Math.max(last.right, r.right); }
        else lines.push({ left: r.left, right: r.right, mid, top: mid - size * 0.37, bottom: mid + size * 0.37 });
      }
    }
    return lines;
  };

  /** The nearest ancestors that hide or scroll what leaves them, sideways and downwards. */
  const limits = (e) => {
    const lim = { left: 0, right: root.clientWidth, top: -1e9, bottom: 1e9, scrollX: false, scrollY: false, cutBy: null, trim: null };
    let fixed = getComputedStyle(e).position === 'fixed', abs = getComputedStyle(e).position === 'absolute';
    for (let p = e; p && p !== document.body && p !== root; p = p.parentElement) {
      const c = getComputedStyle(p);
      const holds = p === e || (!fixed && (!abs || c.position !== 'static' || c.transform !== 'none'));
      if (holds) {
        const r = p.getBoundingClientRect();
        // Shortened on purpose with dots: then only the box matters, not the text inside it.
        if (/ellipsis/.test(c.textOverflow) || (c.webkitLineClamp && c.webkitLineClamp !== 'none')) lim.trim ??= r;
        if (/auto|scroll/.test(c.overflowX)) lim.scrollX = true;
        else if (/hidden|clip/.test(c.overflowX) && !lim.scrollX) { lim.left = Math.max(lim.left, r.left); lim.right = Math.min(lim.right, r.right); }
        if (/auto|scroll/.test(c.overflowY) && !/hidden|clip/.test(c.overflowX)) lim.scrollY = true;
        else if (/hidden|clip/.test(c.overflowY) && !lim.scrollY) { lim.top = Math.max(lim.top, r.top); lim.bottom = Math.min(lim.bottom, r.bottom); lim.cutBy ??= pathOf(p); }
        abs = c.position === 'absolute';
        fixed = fixed || c.position === 'fixed';
      }
    }
    return lim;
  };

  /** Every problem on the page: `kind|path` -> size in pixels. */
  T.measure = () => {
    const found = {}, texts = [];
    const add = (kind, e, size) => { const k = `${kind}|${pathOf(e)}`; found[k] = Math.max(found[k] || 0, Math.round(size)); };
    // If the page itself cannot scroll sideways, only hidden text and controls matter.
    const rootX = getComputedStyle(root).overflowX, viewX = rootX === 'visible' ? getComputedStyle(document.body).overflowX : rootX;
    const bodyX = getComputedStyle(document.body).overflowX;
    const wide = /hidden/.test(viewX) || (/clip/.test(rootX) && /clip/.test(bodyX)) ? 0 : root.scrollWidth - root.clientWidth;
    const width = root.clientWidth;

    for (const e of all) {
      const r = e.getBoundingClientRect();
      const text = ownText(e).length > 0;
      const poke = wide > 1 && r.width > 0 && Math.max(r.right - width, getComputedStyle(root).direction === 'rtl' ? -r.left : 0);
      const control = CONTROL.test(e.tagName) && r.width > 0;
      if (!text && !control && !(poke > 1)) continue;
      if (!seen(e)) continue;
      const c = getComputedStyle(e);
      if (c.clipPath !== 'none' || (r.width <= 2 && r.height <= 2)) continue;
      const lim = limits(e);
      if (poke > 1 && !lim.scrollX && lim.right >= width) add('wide', e, poke);
      if (control && !lim.scrollX) { const o = Math.max(r.right - lim.right, lim.left - r.left); if (o > 4) add('cut', e, o); }
      if (!text) continue;
      const lines = linesOf(e, c);
      if (lim.trim) for (const l of lines) { l.right = Math.min(l.right, lim.trim.right); l.left = Math.max(l.left, lim.trim.left); }
      if (lim.trim) lines.splice(0, lines.length, ...lines.filter((l) => l.top < lim.trim.bottom - 4 && l.right > l.left));
      if (!lines.length) continue;

      const right = Math.max(...lines.map((l) => l.right)), left = Math.min(...lines.map((l) => l.left));
      const top = lines[0].top, bottom = lines[lines.length - 1].bottom;
      if (!lim.scrollX) { const o = Math.max(right - lim.right, lim.left - left); if (o > 2) add('cut', e, o); }
      if (wide > 1 && !lim.scrollX && right - width > 1) add('wide', e, right - width);
      if (!lim.scrollY) { const o = Math.max(bottom - lim.bottom, lim.top - top); if (o > 2) add('cut', e, o); }

      if (!lim.scrollX && !lim.scrollY && c.position !== 'absolute' && c.position !== 'fixed') {
        for (let p = e; p && p !== document.body; p = p.parentElement) {
          const pc = getComputedStyle(p);
          if (painted(pc) && pc.display !== 'inline' && pc.display !== 'contents') {
            const b = p.getBoundingClientRect();
            const o = Math.max(right - b.right, b.left - left, bottom - b.bottom, b.top - top);
            if (o > 2) add('spill', e, o);
            break;
          }
          if (/absolute|fixed/.test(pc.position)) break;
        }
      }
      const chars = ownText(e).reduce((a, n) => a + n.data.trim().length, 0);
      const longest = Math.max(...ownText(e).map((n) => Math.max(...n.data.trim().split(/\s+/).map((w) => w.length))));
      if (lines.length >= 3 && longest >= 5 && chars / lines.length < 4) add('crushed', e, lines.length * 10);
      for (const l of lines) texts.push({ e, ...l });
    }

    // A row that is wider than its container, even when it still fits on the screen.
    for (const e of all) {
      if (e.scrollWidth <= e.clientWidth + 1 || !e.clientWidth || !e.children.length) continue;
      const c = getComputedStyle(e);
      if (c.overflowX !== 'visible' || /inline$|contents/.test(c.display) || !seen(e)) continue;
      const b = e.getBoundingClientRect();
      const o = Math.max(0, ...[...e.children].filter((k) => (k.textContent.trim() || CONTROL.test(k.tagName)) && !/absolute|fixed/.test(getComputedStyle(k).position)).map((k) => { const r = k.getBoundingClientRect(); return Math.max(r.right - b.right, b.left - r.left); }));
      if (o > 2 && !limits(e)?.scrollX) add('leak', e, o);
    }

    texts.sort((a, b) => a.top - b.top);
    for (let i = 0; i < texts.length; i++) {
      const a = texts[i];
      for (let j = i + 1; j < texts.length && texts[j].top < a.bottom; j++) {
        const b = texts[j];
        const w = Math.min(a.right, b.right) - Math.max(a.left, b.left), h = Math.min(a.bottom, b.bottom) - b.top;
        if (w > 3 && h > 2 && h > 0.12 * Math.min(a.bottom - a.top, b.bottom - b.top)) add('over', b.e, Math.min(w, 200));
      }
    }
    // A box placed freely on top of other text hides it, even when their words do not touch.
    for (const e of all) {
      const c = getComputedStyle(e);
      if (c.position !== 'absolute' || !painted(c) || !(e.textContent.trim() || CONTROL.test(e.tagName)) || !seen(e)) continue;
      const b = e.getBoundingClientRect();
      for (const t of texts) {
        if (e.contains(t.e) || t.e.closest('[style*=absolute]')) continue;
        const w = Math.min(t.right, b.right) - Math.max(t.left, b.left), h = Math.min(t.bottom, b.bottom) - Math.max(t.top, b.top);
        if (w > 3 && h > 2 && !t.e.contains(e)) add('over', t.e, Math.min(w, 200));
      }
    }
    if (wide > 1 && !Object.keys(found).some((k) => k.startsWith('wide|'))) found['wide|body'] = wide;
    return found;
  };

}
probe();
})();
