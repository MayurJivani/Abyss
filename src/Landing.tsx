import { useState } from 'react';
import { motion } from 'motion/react';
import { call, go, saveToken } from './net';
import { Emblem, Wordmark, FactionSigil, Kraken } from './art';
import { Board } from './Board';
import { FACTION, TUTORIAL } from './text';
import { Prefs, Sheet } from './ui';

export function Landing() {
  const [mode, setMode] = useState<'create' | 'join' | null>(null);
  const [name, setName] = useState(localStorage.getItem('abyss:name') ?? '');
  const [code, setCode] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [opts, setOpts] = useState(false);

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
      <header className="max-w-[1300px] mx-auto px-5 sm:px-10 pt-6 flex items-center justify-between">
        <span className="flex items-center gap-3"><Emblem className="w-9 text-bone" decorative /><span className="label !text-bone">A Futile Studio game</span></span>
        <button className="btn min-h-10 text-sm" onClick={() => setOpts(true)}>Sound &amp; access</button>
      </header>

      <section className="max-w-[1300px] mx-auto px-5 sm:px-10 pt-10 pb-16 grid lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] gap-12 items-center">
        <div className="flex flex-col gap-6">
          <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .6 }}>
            <Emblem className="w-28 sm:w-36 text-bone mb-2" />
            <h1><Wordmark className="w-full max-w-[460px] text-bone" /></h1>
          </motion.div>
          <p className="display text-3xl sm:text-4xl leading-tight">No one sails innocent.</p>
          <p className="text-lg text-mute max-w-[46ch]">One ship, five to eleven liars. Sailors want home, Pirates want plunder, and the Cult wants the Kraken fed. Play on one TV with everyone's phone in hand.</p>

          <div className="flex flex-col gap-3 max-w-md">
            <div className="grid grid-cols-2 gap-2">
              <button className={`btn ${mode === 'create' ? 'btn-solid' : ''}`} onClick={() => setMode('create')}>Captain a ship</button>
              <button className={`btn ${mode === 'join' ? 'btn-solid' : ''}`} onClick={() => setMode('join')}>Board a ship</button>
            </div>
            {mode && (
              <motion.form onSubmit={submit} className="flex flex-col gap-3" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }}>
                {mode === 'join' && <label className="flex flex-col gap-1.5"><span className="label">Ship's code</span>
                  <input className="field tracking-[.4em] uppercase display text-2xl" value={code} onChange={e => setCode(e.target.value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4))} placeholder="KRKN" autoCapitalize="characters" autoComplete="off" /></label>}
                <label className="flex flex-col gap-1.5"><span className="label">Your name aboard</span>
                  <input className="field" value={name} maxLength={16} onChange={e => setName(e.target.value)} autoComplete="nickname" /></label>
                {err && <p role="alert" className="text-[#D98A8B]">{err}</p>}
                <button className="btn btn-blood" disabled={busy || !name.trim() || (mode === 'join' && code.length !== 4)}>{busy ? 'Hoisting sails' : mode === 'create' ? 'Open the ship (TV opens in a new tab)' : 'Climb aboard'}</button>
              </motion.form>
            )}
            <p className="text-sm text-mute">On a TV or projector? Open <b className="text-bone">{location.host}/CODE/tv</b> to show the chart.</p>
          </div>
        </div>
        <motion.div className="parchment rounded-sm p-3 rotate-[.6deg] shadow-2xl" initial={{ opacity: 0, rotate: -2 }} animate={{ opacity: 1, rotate: .6 }} transition={{ duration: .8 }} inert>
          <Board map="long" path={['c0r0', 'c-1r1', 'c-1r3', 'c0r4', 'c0r6']} used={['c0r6']} className="w-full max-h-[70vh]" />
        </motion.div>
      </section>

      <section className="parchment">
        <div className="max-w-[1100px] mx-auto px-5 sm:px-10 py-16 grid md:grid-cols-3 gap-8">
          {(['sailor', 'pirate', 'cult'] as const).map(f => (
            <div key={f} className="flex flex-col gap-3">
              <span style={{ color: FACTION[f].color }}><FactionSigil faction={f} className="w-16" /></span>
              <h2 className="display text-3xl">{FACTION[f].name}</h2>
              <p className="text-lg">{FACTION[f].goal}</p>
              <p className="text-brown">{FACTION[f].how}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="max-w-[1100px] mx-auto px-5 sm:px-10 py-16 grid md:grid-cols-[1fr_1.4fr] gap-12" id="how">
        <div className="flex flex-col gap-4">
          <h2 className="display text-4xl">How a watch goes</h2>
          <Kraken className="w-full max-w-sm text-gold" decorative />
        </div>
        <ol className="flex flex-col gap-4 text-lg">{TUTORIAL.map((t, i) => <li key={i} className="grid grid-cols-[2.5rem_1fr]"><span className="display text-3xl text-gold">{i + 1}</span><span><b className="display">{t.title}.</b> <span className="text-mute">{t.body}</span></span></li>)}</ol>
      </section>

      <footer className="max-w-[1300px] mx-auto px-5 sm:px-10 py-10 flex flex-wrap gap-4 items-center justify-between border-t border-brown/40">
        <span className="label">ABYSS · Futile Studio</span>
        <a className="label underline underline-offset-4" href="https://lab.futile.studio">lab.futile.studio</a>
        <p className="label w-full !normal-case !tracking-normal">Inspired by the mechanics of Feed the Kraken by Funtails. Fan adaptation with original art and characters, not affiliated.</p>
      </footer>
      <Sheet open={opts} onClose={() => setOpts(false)} title="Settings"><Prefs /></Sheet>
    </main>
  );
}
