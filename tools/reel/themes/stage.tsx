// Stage for the themes film and its cover: the Orieb.dev LinkedIn card, then each theme inside Pelagic UI's BrowserFrame.
import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { BrowserFrame, KoiPondBackground } from '@pelagic-ui/react';
import skins from 'pelagic-film/skins.json';
import data from 'film-data';

const { cover, items: themes, end } = data;

type Skin = keyof typeof skins;
function wear(name: Skin) {
  const s = skins[name];
  const root = document.documentElement;
  root.dataset.theme = s.mode;
  for (const [k, v] of Object.entries(s)) root.style.setProperty(`--o-${k}`, v);
  const pl = { canvas: s.bg, surface: s.surface, 'surface-raised': s.surface, 'surface-alt': s['surface-2'], 'surface-muted': s['bg-2'], text: s.ink, 'text-muted': s['ink-2'], border: s['line-2'], primary: s.accent, 'primary-ink': s.accent, 'on-primary': s['accent-ink'], focus: s.accent };
  for (const [k, v] of Object.entries(pl)) root.style.setProperty(`--pl-${k}`, v);
}
const SITE = cover.site;
const Logo = () => <div className="logo"><span>OG</span><p dir="ltr">Orieb<b>.dev</b></p></div>;
const Mini = ({ id, className }: { id: string; className: string }) => <div className={`mini ${className}`}><i /><i /><i /><img src={`/clip/${id}/f0.jpg`} alt="" /></div>;

// The LinkedIn card: shown small, so one big picture, a play button and few words.
function Card() {
  return (
    <main className="scene card">
      <div className="dots" /><Logo />
      <div className="card__say">
        <p className="kicker">{cover.kicker}</p>
        <h1>{cover.title}<br /><em>{cover.accent}</em></h1>
        <p className="card__ar" lang="ar" dir="rtl">{cover.arShort}</p>
      </div>
      <div className="card__film"><i /><i /><i /><img src={`/clip/${cover.show}/f${cover.frame}.jpg`} alt="" /><span className="play"><svg viewBox="0 0 24 24"><path d="M8 5.2v13.6a1 1 0 0 0 1.5.86l11-6.8a1 1 0 0 0 0-1.72l-11-6.8A1 1 0 0 0 8 5.2z" fill="currentColor" /></svg></span><b>{cover.length}</b></div>
      <div className="card__me"><img src="/photo.jpg" alt="" /></div>
      <p className="card__url" dir="ltr">{SITE}</p>
    </main>
  );
}
function Cover() {
  return (
    <main className="scene cover cover--themes">
      <div className="dots" /><Logo />
      <div className="cover__say">
        <p className="kicker">{cover.kicker}</p>
        <h1>{cover.title} <em>{cover.accent}</em></h1>
        <p className="cover__ar" lang="ar" dir="rtl">{cover.ar}</p>
        <p className="chips">{cover.chips.map((c, i) => <span className={i ? '' : 'hot'} key={c}>{c}</span>)}</p>
      </div>
      <div className="photo"><img src="/photo.jpg" alt="" /></div>
      <p className="badge"><i />{cover.badge}</p>
      <div className="float float--a"><Mini id={cover.back} className="mini--back" /><Mini id={cover.front} className="mini--front" /></div>
      <p className="url" dir="ltr" data-long={SITE.length > 32 || undefined}>{SITE}</p>
    </main>
  );
}
function Theme({ i }: { i: number }) {
  const t = themes[i];
  return (
    <main className="scene theme" key={t.id}>
      <div className="dots" /><Logo />
      <p className="url" data-long={SITE.length > 32 || undefined}><bdi>{SITE}</bdi></p>
      <header className="say"><p className="kicker">{t.kicker}</p><h1><em>{t.title}</em></h1><p className="say__t">{t.text}</p><p className="count">{i + 1} of {themes.length}</p></header>
      <div className="window"><BrowserFrame url={t.url}><img id="clip" src={`/clip/${t.id}/f0.jpg`} alt="" /></BrowserFrame></div>
    </main>
  );
}
function Film() {
  const [scene, set] = useState(0);
  useEffect(() => { wear('lavender'); Object.assign(window, { film: { skin: wear, go: (n: number) => flushSync(() => set(n)) } }); }, []);
  if (scene === 0) return 'card' in window ? <Card /> : <Cover />;
  if (scene <= themes.length) return <Theme i={scene - 1} key={scene} />;
  return <KoiPondBackground pauseButton={false} className="scene full"><div className="title title--end"><span className="og">OG</span><h1>Orieb<em>.dev</em></h1><p>{end}</p><p className="address">{SITE}</p><p className="by">Orieb Alzyuot, Senior Front-End Engineer</p></div></KoiPondBackground>;
}
createRoot(document.getElementById('root')!).render(<Film />);
