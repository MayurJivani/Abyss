import { lazy, Suspense, useState } from 'react';
import { motion } from 'motion/react';
import { call, go, lastShip, saveToken } from './net';
import { Emblem, Wordmark, FactionSigil, HeroScene, CompassRose } from './art';
import { FACTION, TUTORIAL } from './text';
import { Divider, Heading, Prefs, Sheet } from './ui';
import { KnockListen, QrScanner } from './join';
import { ClubTicket } from './club';

const Rules = lazy(() => import('./HowTo').then(m => ({ default: m.Rules })));

export function Landing() {
  const [mode, setMode] = useState<'create' | 'join' | null>(null);
  const [name, setName] = useState(localStorage.getItem('abyss:name') ?? '');
  const [code, setCode] = useState('');
  const [tv, setTv] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [opts, setOpts] = useState(false);
  const [rules, setRules] = useState(false);
  const [scan, setScan] = useState(false);
  const [last] = useState(lastShip);
  const board = (room: string) => { localStorage.setItem('abyss:name', name); go(`/${room}`); };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setErr(null);
    localStorage.setItem('abyss:name', name);
    const r = mode === 'create' ? await call('create', { name }) : await call('join', { room: code, name });
    setBusy(false);
    if (r.error) return setErr(r.error);
    saveToken(r.room!, r.token!);
    if (mode === 'create') window.open(`/${r.room}/tv`, '_blank');
    go(`/${r.room}`);
  };

  return (
    <main className="tar min-h-dvh overflow-x-clip">
      {/* the storm */}
      <section className="relative min-h-[min(100dvh,980px)] flex flex-col">
        <HeroScene className="absolute inset-0 w-full h-full hidden lg:block" />
        <div className="absolute inset-0 bg-gradient-to-r from-[#041016]/90 via-[#041016]/30 to-transparent hidden lg:block" aria-hidden />
        <header className="relative z-10 max-w-[1300px] w-full mx-auto px-5 sm:px-10 pt-6 flex items-center justify-between gap-3">
          <span className="flex items-center gap-3"><Emblem className="w-10 text-bone shrink-0" decorative /><span className="label !text-bone">A Futile Studio game</span></span>
          <button className="btn min-h-11 text-sm whitespace-nowrap" onClick={() => setOpts(true)}>Settings</button>
        </header>
        {/* phones get the scene as a band that fades into the menu, so the ship never sits under the copy */}
        <div className="relative -mt-16 lg:hidden">
          <HeroScene className="w-full aspect-[4/3]" />
          <div className="absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-b from-transparent to-[#061A21]" aria-hidden />
        </div>

        <div className="relative flex-1 max-w-[1300px] w-full mx-auto px-5 sm:px-10 pt-0 lg:pt-10 pb-14 -mt-6 lg:mt-0 grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-10 items-end">
          <div className="flex flex-col gap-5 self-center">
            <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .8 }} className="flex items-center gap-5">
              <Emblem className="w-24 sm:w-32 text-bone shrink-0 drop-shadow-[0_4px_10px_rgb(0_0_0/.6)]" />
              <h1 className="flex-1"><Wordmark className="w-full max-w-[440px] text-bone drop-shadow-[0_4px_10px_rgb(0_0_0/.6)]" /></h1>
            </motion.div>
            <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: .4, duration: 1 }} className="display text-4xl sm:text-5xl leading-[1.05] text-bone drop-shadow-[0_2px_8px_rgb(0_0_0/.8)]">The sea remembers everything.</motion.p>
            <p className="text-lg sm:text-xl text-bone/90 max-w-[44ch] drop-shadow-[0_1px_4px_rgb(0_0_0/.9)]">Three loyalties. One ship. An ocean full of secrets. Five to eleven players on one TV, every phone a private log.</p>
            <p className="display text-2xl text-gold tracking-[.12em] uppercase">Trust the crew. Fear the deep.</p>
            <ClubTicket />
          </div>

          {/* the main menu */}
          <motion.div initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: .3, duration: .7, type: 'spring', damping: 18 }}
            className="panel p-5 sm:p-7 max-w-md w-full lg:justify-self-end">
            <Heading kicker="Ship's articles">Choose your course</Heading>
            <div className="flex flex-col gap-2.5 mt-5">
              {last && <button className="btn btn-gold" onClick={() => go(`/${last}`)}>Return to ship {last}</button>}
              <button className={`btn stamp ${mode === 'create' ? '' : 'btn-solid'}`} onClick={() => setMode('create')} aria-pressed={mode === 'create'}>Captain a ship</button>
              <button className={`btn stamp ${mode === 'join' ? '' : 'btn-solid'}`} onClick={() => setMode('join')} aria-pressed={mode === 'join'}>Board a ship</button>
            </div>
            <p className="text-sm text-mute mt-3">{mode === 'create' ? 'You host. The chart opens in a new tab for the TV.' : mode === 'join' ? 'Ask the captain for the four-letter code on the TV.' : 'Captain a new voyage, or board one already in port.'}</p>
            {mode && (
              <motion.form onSubmit={submit} className="flex flex-col gap-4 mt-4" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }}>
                {mode === 'join' && <label className="flex flex-col gap-1"><span className="label">Ship's code</span>
                  <input className="field tracking-[.4em] uppercase" style={{ fontFamily: 'var(--font-display)', fontSize: '1.9rem' }} value={code} onChange={e => setCode(e.target.value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4))} placeholder="KRKN" autoCapitalize="characters" autoComplete="off" /></label>}
                {mode === 'join' && (scan ? <QrScanner onScan={board} onClose={() => setScan(false)} /> : (
                  <div className="grid grid-cols-2 gap-3 items-start">
                    <button type="button" className="btn" onClick={() => setScan(true)}>Scan QR</button>
                    <KnockListen onCode={board} />
                  </div>))}
                <label className="flex flex-col gap-1"><span className="label">Your name aboard</span>
                  <input className="field" value={name} maxLength={16} onChange={e => setName(e.target.value)} autoComplete="nickname" placeholder="sign here" /></label>
                {err && <p role="alert" className="warn font-bold">{err}</p>}
                <button className="btn stamp w-full" disabled={busy || !name.trim() || (mode === 'join' && code.length !== 4)}>{busy ? 'Hoisting sails' : mode === 'create' ? 'Open the ship' : 'Climb aboard'}</button>
              </motion.form>
            )}
            <form className="mt-5 border-t border-trim/30 pt-3 flex flex-col gap-2" onSubmit={e => { e.preventDefault(); if (tv.length === 4) go(`/${tv}/tv`); }}>
              <label htmlFor="tv-code" className="text-sm text-mute">On a TV or laptop? Enter the ship's code to show the chart.</label>
              <div className="flex gap-2">
                <input id="tv-code" className="field tracking-[.3em] uppercase w-0 min-w-0 flex-1" style={{ fontFamily: 'var(--font-display)' }} value={tv} onChange={e => setTv(e.target.value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4))} placeholder="KRKN" autoCapitalize="characters" autoComplete="off" />
                <button className="btn whitespace-nowrap" disabled={tv.length !== 4}>Show the chart</button>
              </div>
            </form>
          </motion.div>
        </div>
      </section>

      {/* the three loyalties, as trading company emblems on the deck */}
      <section className="wood py-16 sm:py-20">
        <div className="max-w-[1150px] mx-auto px-5 sm:px-10">
          <p className="label text-center !text-gold">no one sails innocent</p>
          <h2 className="display text-4xl sm:text-5xl text-center mt-1">Three loyalties</h2>
          <Divider className="w-56 mx-auto mt-2 block" />
          <div className="grid md:grid-cols-3 gap-8 mt-12">
            {(['sailor', 'pirate', 'cult'] as const).map((f, i) => (
              <motion.article key={f} initial={{ opacity: 0, y: 24 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: i * .12 }}
                className="panel p-6 pt-14 mt-10 flex flex-col items-center text-center gap-3">
                <span className="medal w-24 h-24 absolute -top-12 left-1/2 -translate-x-1/2" style={{ background: `radial-gradient(circle at 35% 30%, ${FACTION[f].ink}, ${FACTION[f].color} 60%)`, color: '#F1E9D7' }}><FactionSigil faction={f} className="w-16" /></span>
                <h3 className="display text-3xl" style={{ color: FACTION[f].ink }}>{FACTION[f].name}</h3>
                <Divider className="w-32" />
                <p className="text-lg font-bold">{FACTION[f].goal}</p>
                <p className="text-mute">{FACTION[f].how}</p>
              </motion.article>
            ))}
          </div>
        </div>
      </section>

      {/* how a watch goes, as a page of the captain's journal */}
      <section className="max-w-[1150px] mx-auto px-5 sm:px-10 py-16 sm:py-20" id="how">
        <div className="page rounded-[2px] p-6 sm:p-12 grid md:grid-cols-[1fr_1.5fr] gap-10 relative">
          <div className="flex flex-col gap-4">
            <span className="label">From the captain's journal</span>
            <h2 className="display text-4xl">How a watch goes</h2>
            <CompassRose className="w-full max-w-60 text-ink spin-slow mt-4 opacity-80" decorative />
            <p className="hand text-2xl text-blood -rotate-2">something lurks below</p>
            <button className="btn btn-blood self-start" onClick={() => setRules(true)}>How to play: the full rules</button>
          </div>
          <ol className="flex flex-col gap-5 text-lg">{TUTORIAL.map((t, i) => (
            <li key={i} className="grid grid-cols-[2.5rem_1fr] gap-1">
              <span className="display text-3xl text-blood leading-none">{['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'][i]}</span>
              <span><b className="display">{t.title}.</b> <span className="text-[#5A3418]">{t.body}</span></span>
            </li>))}
          </ol>
        </div>
      </section>

      <footer className="max-w-[1300px] mx-auto px-5 sm:px-10 py-10 flex flex-wrap gap-4 items-center justify-between border-t border-trim/30">
        <span className="flex items-center gap-3"><Emblem className="w-7 text-mute" decorative /><span className="label">ABYSS · Futile Studio</span></span>
        <a className="label underline underline-offset-4" href="https://lab.futile.studio">lab.futile.studio</a>
        <p className="label w-full !normal-case !tracking-normal">Inspired by the mechanics of Feed the Kraken by Funtails. Fan adaptation with original art and characters, not affiliated.</p>
      </footer>
      <Sheet open={opts} onClose={() => setOpts(false)} title="Settings"><Prefs /></Sheet>
      <Sheet open={rules} onClose={() => setRules(false)} title="How to play"><Suspense fallback={<p className="text-mute">Unrolling the rules</p>}><Rules /></Suspense></Sheet>
    </main>
  );
}
