import { useState } from 'react';
import { motion } from 'motion/react';
import { call, go, saveToken } from './net';
import { Emblem, Wordmark, FactionSigil, HeroScene, Seal, CompassRose } from './art';
import { FACTION, TUTORIAL } from './text';
import { Prefs, Sheet } from './ui';
import { KnockListen, QrScanner } from './join';
import { ClubTicket } from './club';

export function Landing() {
  const [mode, setMode] = useState<'create' | 'join' | null>(null);
  const [name, setName] = useState(localStorage.getItem('abyss:name') ?? '');
  const [code, setCode] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [opts, setOpts] = useState(false);
  const [scan, setScan] = useState(false);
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
        <div className="absolute inset-0 bg-gradient-to-r from-[#062F45]/85 via-transparent to-transparent hidden lg:block" aria-hidden />
        <header className="relative max-w-[1300px] w-full mx-auto px-5 sm:px-10 pt-6 flex items-center justify-between gap-3">
          <span className="flex items-center gap-3"><Emblem className="w-10 text-bone shrink-0" decorative /><span className="label !text-bone">A Futile Studio game</span></span>
          <button className="btn min-h-11 text-sm whitespace-nowrap !bg-[#0B3A52] !border-[#4FE0D4] shadow-lg" onClick={() => setOpts(true)}>Settings</button>
        </header>
        {/* phones get the storm as a band, so the ship never sits under the copy */}
        <HeroScene className="relative w-full aspect-[4/3] -mt-16 lg:hidden" />

        <div className="relative flex-1 max-w-[1300px] w-full mx-auto px-5 sm:px-10 pt-0 lg:pt-10 pb-14 -mt-24 lg:mt-0 grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-10 items-end">
          <div className="flex flex-col gap-5 self-center">
            <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .8 }} className="flex items-center gap-5">
              <Emblem className="w-24 sm:w-32 text-bone shrink-0 drop-shadow-[0_4px_10px_rgb(0_0_0/.6)]" />
              <h1 className="flex-1"><Wordmark className="w-full max-w-[440px] text-bone drop-shadow-[0_4px_10px_rgb(0_0_0/.6)]" /></h1>
            </motion.div>
            <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: .4, duration: 1 }} className="display text-4xl sm:text-5xl leading-[1.05] text-bone drop-shadow-[0_2px_8px_rgb(0_0_0/.8)]">The sea remembers everything.</motion.p>
            <p className="text-lg sm:text-xl text-[#D5E3E6] max-w-[44ch] drop-shadow-[0_1px_4px_rgb(0_0_0/.9)]">Three loyalties. One ship. An ocean full of secrets. Five to eleven players on one TV, every phone a private log.</p>
            <p className="hand text-3xl text-gold -rotate-2 origin-left">Trust the crew. Fear the deep.</p>
            <ClubTicket />
          </div>

          {/* the boarding papers */}
          <motion.div initial={{ opacity: 0, y: 30, rotate: 3 }} animate={{ opacity: 1, y: 0, rotate: -1 }} transition={{ delay: .3, duration: .8, type: 'spring', damping: 16 }}
            className="page relative rounded-[2px] p-6 sm:p-8 pt-10 max-w-md w-full lg:justify-self-end">
            <Seal className="absolute -top-7 right-8 w-16 drop-shadow-md" decorative />
            <span className="label">Ship's articles</span>
            <h2 className="display text-3xl mt-1">Choose your course</h2>
            <div className="grid grid-cols-2 gap-3 mt-5">
              <button className={`btn stamp !text-base !tracking-wider ${mode === 'create' ? '' : 'btn-solid'}`} onClick={() => setMode('create')} aria-pressed={mode === 'create'}>Captain a ship</button>
              <button className={`btn stamp !text-base !tracking-wider ${mode === 'join' ? '' : 'btn-solid'}`} onClick={() => setMode('join')} aria-pressed={mode === 'join'}>Board a ship</button>
            </div>
            <p className="text-sm text-[#7A4E2E] mt-3">{mode === 'create' ? 'You host. The chart opens in a new tab for the TV.' : mode === 'join' ? 'Ask the captain for the four-letter code on the TV.' : 'Captain a new voyage, or board one already in port.'}</p>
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
                {err && <p role="alert" className="text-blood font-bold">{err}</p>}
                <button className="btn stamp w-full" disabled={busy || !name.trim() || (mode === 'join' && code.length !== 4)}>{busy ? 'Hoisting sails' : mode === 'create' ? 'Open the ship (TV opens in a new tab)' : 'Climb aboard'}</button>
              </motion.form>
            )}
            <p className="text-sm text-[#7A4E2E] mt-5 border-t border-dashed border-brown/40 pt-3">On a TV or projector? Open <b className="text-ink">{location.host}/CODE/tv</b> to show the chart.</p>
          </motion.div>
        </div>
      </section>

      {/* the three loyalties, pinned into the journal */}
      <section className="wood py-16 sm:py-20">
        <div className="max-w-[1150px] mx-auto px-5 sm:px-10">
          <p className="hand text-3xl text-gold text-center -rotate-1">no one sails innocent</p>
          <h2 className="display text-4xl sm:text-5xl text-center mt-1">Three loyalties</h2>
          <div className="grid md:grid-cols-3 gap-8 mt-12">
            {(['sailor', 'pirate', 'cult'] as const).map((f, i) => (
              <motion.article key={f} initial={{ opacity: 0, y: 24 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: i * .12 }}
                className="parchment pin rounded-[2px] p-6 flex flex-col gap-3" style={{ rotate: `${[-1.4, .8, -.4][i]}deg` }}>
                <span className="w-20 h-20 rounded-full grid place-items-center self-start" style={{ background: FACTION[f].color, color: '#F1E9D7', boxShadow: 'inset 0 -3px 5px rgb(0 0 0 / .35), 0 3px 6px rgb(0 0 0 / .3)' }}><FactionSigil faction={f} className="w-14" /></span>
                <h3 className="display text-3xl" style={{ color: FACTION[f].color }}>{FACTION[f].name}</h3>
                <p className="text-lg font-bold">{FACTION[f].goal}</p>
                <p className="text-[#5A3418]">{FACTION[f].how}</p>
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
          </div>
          <ol className="flex flex-col gap-5 text-lg">{TUTORIAL.map((t, i) => (
            <li key={i} className="grid grid-cols-[2.5rem_1fr] gap-1">
              <span className="display text-3xl text-blood leading-none">{['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'][i]}</span>
              <span><b className="display">{t.title}.</b> <span className="text-[#5A3418]">{t.body}</span></span>
            </li>))}
          </ol>
        </div>
      </section>

      <footer className="max-w-[1300px] mx-auto px-5 sm:px-10 py-10 flex flex-wrap gap-4 items-center justify-between border-t border-[#2A8FA8]">
        <span className="flex items-center gap-3"><Emblem className="w-7 text-mute" decorative /><span className="label">ABYSS · Futile Studio</span></span>
        <a className="label underline underline-offset-4" href="https://lab.futile.studio">lab.futile.studio</a>
        <p className="label w-full !normal-case !tracking-normal">Inspired by the mechanics of Feed the Kraken by Funtails. Fan adaptation with original art and characters, not affiliated.</p>
      </footer>
      <Sheet open={opts} onClose={() => setOpts(false)} title="Settings"><Prefs /></Sheet>
    </main>
  );
}
