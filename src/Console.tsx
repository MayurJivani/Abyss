import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import type { Event, View, Faction } from '../shared/engine';
import { MAPS } from '../shared/maps';
import { CREW } from '../shared/rules';
import { CHARACTER } from '../shared/characters';
import { useRoom } from './net';
import { Board, Legend, ACTION_MEDAL } from './Board';
import { Card, Dossier, FactionTag, JoinQR, Logbook, Prefs, Sheet, Token, useCountdown, CARD_COLOR, CARD_INK } from './ui';
import { Emblem, FactionSigil, Ritual as RitualArt, Wordmark, ActionIcon, Seal, Tentacles } from './art';
import { FACTION, MAP_ACTION, RITUAL, ROLE_NAME, TUTORIAL, narrate, nameOf, roleFaction, DIR, CARD_NAME } from './text';
import { sfx, startAmbience } from './sound';
import { KnockAnnounce } from './join';

type G = NonNullable<View['game']>;

export function crewText(n: number) {
  if (n < 5) return 'Five sailors are needed to sail.';
  if (n === 5) return 'With five aboard: one Cult Leader, and either three Sailors and one Pirate or two of each. Nobody knows which crew was drawn.';
  const c = CREW[Math.min(n, 11)];
  return `${c.sailor} Sailors, ${c.pirate} Pirates, 1 Cult Leader${c.cultist ? ' and 1 Cultist' : ''}.`;
}

export function ConsoleScreen({ room }: { room: string }) {
  const { view, error, online } = useRoom(room, 'tv');
  const [opts, setOpts] = useState(false);
  useEffect(() => {
    const go = () => startAmbience();
    addEventListener('pointerdown', go, { once: true }); addEventListener('keydown', go, { once: true });
    return () => { removeEventListener('pointerdown', go); removeEventListener('keydown', go); };
  }, []);
  if (error) return <Centered><p className="display text-3xl">{error}</p><a className="btn mt-6" href="/">Back to the docks</a></Centered>;
  if (!view) return <Centered><Emblem className="w-24 text-bone animate-pulse" /><p className="label mt-4">Unrolling the chart</p></Centered>;
  return (
    <main className="tar min-h-dvh h-dvh overflow-hidden flex flex-col" data-danger={danger(view)}>
      {!online && <div role="status" className="bg-blood text-bone text-center py-1 label !text-bone">Connection lost. Reconnecting</div>}
      {view.game ? <Voyage v={view} g={view.game} onOpts={() => setOpts(true)} /> : <Dock v={view} onOpts={() => setOpts(true)} />}
      <Sheet open={opts} onClose={() => setOpts(false)} title="Settings"><Prefs tv /></Sheet>
    </main>
  );
}

/** Dangerous waters: the ship is in the Kraken's Reach. */
const danger = (v: View) => { const g = v.game; if (!g) return false; const at = g.path.at(-1); return !!at && MAPS[g.map] && at.startsWith('c') && Number(at.split('r')[1]) >= MAPS[g.map].rows - 3; };

const Centered = ({ children }: { children: ReactNode }) => <main className="tar min-h-dvh grid place-items-center text-center p-8"><div className="flex flex-col items-center">{children}</div></main>;

/** The lobby on the big screen: how to board, who is aboard, what voyage is planned. */
function Dock({ v, onOpts }: { v: View; onOpts: () => void }) {
  const url = `${location.origin}/${v.room}`;
  const n = v.players.length, m = MAPS[v.settings.map];
  return (
    <div className="wood flex-1 p-10 overflow-hidden grid place-items-center">
      {/* the captain's journal lies open on the table */}
      <motion.div initial={{ rotateX: 30, opacity: 0, y: 40 }} animate={{ rotateX: 0, opacity: 1, y: 0 }} transition={{ duration: 1, type: 'spring', damping: 18 }}
        className="w-full h-full max-w-[1800px] grid grid-cols-2 shadow-[0_30px_60px_-10px_rgb(0_0_0/.8)] rounded-sm relative" style={{ perspective: 1600 }}>
        <section className="page-r page flex flex-col gap-6 p-12 pr-14 min-h-0 relative">
          <div className="flex items-center gap-5 text-ink"><Emblem className="w-24" /><Wordmark className="w-[400px]" /></div>
          <div>
            <p className="hand text-3xl text-blood -rotate-1">no one sails innocent</p>
            <h1 className="display text-5xl leading-none mt-1">The Expedition</h1>
          </div>
          <div className="flex gap-10 items-center">
            <div className="tape p-3 bg-bone shadow-lg rotate-[-2deg]"><JoinQR url={url} className="w-60 h-60" /></div>
            <div className="flex flex-col gap-2">
              <span className="label">Board at</span>
              <span className="text-3xl font-bold">{location.host}</span>
              <span className="label mt-4">Ship's code</span>
              <span className="display text-[8.5rem] leading-[.9] tracking-[.12em] text-ink" aria-label={`Room code ${v.room.split('').join(' ')}`}>{v.room}</span>
              <KnockAnnounce code={v.room} />
            </div>
          </div>
          <div className="border-2 border-dashed border-brown/50 rounded-sm p-5 flex flex-col gap-2 max-w-2xl mt-auto relative">
            <Seal className="absolute -top-6 -right-6 w-16 drop-shadow" decorative />
            <span className="label">The voyage</span>
            <p className="display text-3xl">{m.name}</p>
            <p className="text-xl">{m.blurb}</p>
            <p className="text-xl"><b>The crew:</b> {crewText(n)}</p>
            <p className="text-base text-[#7A4E2E]">Characters {v.settings.characters ? 'dealt' : 'left ashore'} · Mutiny ballots {v.settings.secretBallot ? 'secret' : 'shown after the reveal'} · Tutorial {v.settings.tutorial ? 'on' : 'off'}</p>
          </div>
        </section>
        <section className="page flex flex-col gap-6 p-12 pl-14 min-h-0">
          <header className="flex items-end justify-between">
            <div>
              <p className="hand text-3xl text-blood -rotate-1">assembling the crew</p>
              <h2 className="display text-5xl leading-none mt-1">The crew <span className="text-[#8A7260] tnum">{n}/{v.settings.seats}</span></h2>
            </div>
            <button className="btn btn-ink" onClick={onOpts}>Sound &amp; access</button>
          </header>
          <ul className="grid grid-cols-2 gap-x-6 gap-y-7 content-start overflow-y-auto pt-3 px-2 pb-2">
            <AnimatePresence>
              {v.players.map((p, i) => (
                <motion.li key={p.id} layout initial={{ opacity: 0, y: -30, scale: 1.1 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0 }} transition={{ type: 'spring', damping: 14 }}>
                  <Dossier p={p} i={i} highlight={p.id === v.host}
                    notes={<span className="hand text-2xl leading-none">{p.id === v.host ? 'host, chooses the voyage' : p.ready ? 'ready to sail' : 'not ready yet'}</span>}
                    tag={(p.ready || p.id === v.host) ? <Seal className="w-11 shrink-0 -rotate-12" /> : undefined} />
                </motion.li>
              ))}
            </AnimatePresence>
            {Array.from({ length: Math.max(0, 5 - n) }, (_, i) => <li key={i} className="border-2 border-dashed border-brown/40 rounded-sm h-[86px] grid place-items-center hand text-2xl text-[#8A7260]">an empty hammock</li>)}
          </ul>
          {v.settings.tutorial && (
            <ol className="grid grid-cols-2 gap-x-8 gap-y-3 mt-auto text-base text-[#5A3418] border-t border-dashed border-brown/40 pt-4">
              {TUTORIAL.slice(0, 4).map((t, i) => <li key={i}><b className="display text-ink text-lg">{t.title}.</b> {t.body}</li>)}
            </ol>
          )}
        </section>
        <div className="absolute inset-y-0 left-1/2 w-10 -ml-5 pointer-events-none bg-gradient-to-r from-transparent via-black/25 to-transparent" aria-hidden />
      </motion.div>
    </div>
  );
}

const POST_MARK = { captain: 'Captain', lieutenant: 'Lieutenant', navigator: 'Navigator' } as const;

function Voyage({ v, g, onOpts }: { v: View; g: G; onOpts: () => void }) {
  useCues(v, g);
  const lastSail = [...g.log].reverse().find(e => e.k === 'sail') as Extract<Event, { k: 'sail' }> | undefined;
  if (g.result && g.reveal) return <Reckoning v={v} g={g} lastColor={lastSail?.card.color} />;
  return (
    <div className="flex-1 grid grid-cols-[330px_minmax(0,1fr)_400px] gap-0 min-h-0">
      <Crew v={v} g={g} />
      <section className="relative min-h-0 p-5 flex flex-col">
        <motion.div initial={{ scaleY: .2, opacity: 0 }} animate={{ scaleY: 1, opacity: 1 }} transition={{ duration: .9, ease: [.2, .8, .2, 1] }}
          className="parchment folds rounded-[2px] flex-1 min-h-0 grid place-items-center overflow-hidden origin-top">
          <Board map={g.map} path={g.path} used={g.used} lastColor={lastSail?.card.color} className="h-full w-full p-3" />
        </motion.div>
        <Overlays v={v} g={g} />
      </section>
      <aside className="page flex flex-col min-h-0 m-5 ml-0 rounded-[2px]">
        <header className="px-5 pt-4 pb-3 flex items-center justify-between border-b border-dashed border-brown/40">
          <div className="flex items-center gap-3"><Emblem className="w-10 text-ink" decorative /><span className="display text-2xl">Ship's log</span></div>
          <div className="text-right"><span className="label block">Ship {v.room}</span><span className="display text-2xl">Watch {g.round}</span></div>
        </header>
        <Now v={v} g={g} />
        <Log v={v} g={g} />
        <footer className="px-5 py-3 border-t border-dashed border-brown/40 flex items-center justify-between text-[15px] text-[#5A3418]">
          <span className="tnum">Deck {g.deck} · Deep Sea {g.discard} · Rituals {g.rituals.left}</span>
          <button className="underline" onClick={onOpts}>Settings</button>
        </footer>
      </aside>
    </div>
  );
}

/** Little flintlocks for a gun count. */
const Guns = ({ n }: { n: number }) => (
  <span className="inline-flex gap-0.5 items-center" aria-label={`${n} guns`}>
    {n === 0 ? <span className="opacity-60">no guns</span> : Array.from({ length: n }, (_, i) => (
      <svg key={i} viewBox="0 0 100 52" className="w-5 h-3" aria-hidden><path d="M30 10.5L96 10.5L97 18L47 19C45 23 43 25 40 26.5C30 30 22 38 18 46C16 50.5 8 51 5.5 46.5C3.5 40 10 30 18 22C24 16 27 13 30 10.5Z" fill="currentColor" /></svg>
    ))}
  </span>
);

function Crew({ v, g }: { v: View; g: G }) {
  const post = (id: string) => id === g.captain ? 'captain' : id === g.lieutenant ? 'lieutenant' : id === g.navigator ? 'navigator' : null;
  return (
    <aside className="flex flex-col min-h-0">
      <h2 className="px-5 pt-5 pb-1"><span className="display text-2xl block">The crew is watching</span><span className="label">Mutiny needs {g.threshold} guns</span></h2>
      <ul className="flex-1 overflow-y-auto px-4 pt-3 flex flex-col gap-2.5 pb-3">
        {v.players.map((p, i) => {
          const k = post(p.id);
          const waiting = g.awaiting.includes(p.id);
          return (
            <motion.li key={p.id} layout className="relative">
              {k && <span className={`absolute -right-1 -top-2 z-10 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider rounded-[2px] rotate-3 shadow ${k === 'captain' ? 'bg-blood text-bone' : 'bg-ink text-parch'}`}>{POST_MARK[k]}</span>}
              <Dossier p={p} i={i} size="sm" highlight={k === 'captain'} notes={
                <span className="flex flex-wrap gap-x-2 gap-y-0 items-center text-[13px] leading-snug">
                  {!p.alive && <span className="hand text-lg text-blood leading-none">{p.fate === 'fed' ? 'fed to the Kraken' : 'over the rail'}</span>}
                  {p.alive && <Guns n={p.guns} />}
                  {p.offDuty && <span className="italic">off duty</span>}
                  {p.tongueless && <span className="italic">silenced</span>}
                  {p.notA && <span>not {FACTION[p.notA].one === 'Cult' ? 'Cult' : FACTION[p.notA].one}</span>}
                  {p.searched && !p.notA && <span>searched</span>}
                  {p.character && <span className="font-bold">{CHARACTER[p.character]?.name}</span>}
                  {p.resume.length > 0 && (
                    <span className="flex gap-0.5 basis-full" aria-label={`Résumé: ${p.resume.map(c => DIR[c.color]).join(', ')}`}>
                      {p.resume.map((c, i) => <span key={i} className="w-3.5 h-5 rounded-[2px] text-[8px] grid place-items-center font-bold" style={{ background: CARD_COLOR[c.color], color: CARD_INK[c.color] }}>{DIR[c.color][0]}</span>)}
                    </span>
                  )}
                </span>
              } tag={waiting ? <span className="w-3 h-3 rounded-full bg-gold animate-pulse shrink-0 ring-2 ring-[#7A5C2C]" aria-label="Deciding" /> : undefined} />
            </motion.li>
          );
        })}
      </ul>
      <div className="px-5 py-4 border-t border-[#2A8FA8]"><Legend map={g.map} compact /></div>
    </aside>
  );
}

/** What the table is doing right now, in one panel. */
function Now({ v, g }: { v: View; g: G }) {
  const n = (id: string | null | undefined) => nameOf(v, id);
  const secs = useCountdown(g.mutiny?.until ?? g.pending?.until);
  const body = (() => {
    switch (v.phase) {
      case 'gathering': return <Step title="Secrets are dealt" text="Look at your phone in private. Pirates, you now know your crew. Tap “I have seen it” when done." />;
      case 'appoint': return <Step title={`${n(g.captain)} commands`} text="The Captain names a Lieutenant and a Navigator. Off-duty sailors may not serve. Make your case." />;
      case 'loyalty': return (
        <div className="flex flex-col gap-3">
          <Step title="A question of loyalty" text={`Lieutenant ${n(g.lieutenant) }, Navigator ${n(g.navigator)}. Everyone but the Captain hides guns in a fist.`} />
          <div className="flex flex-wrap gap-2">{v.players.filter(p => p.alive && p.id !== g.captain).map(p => (
            <span key={p.id} className={`px-2.5 py-1 rounded-sm text-base ${g.mutiny?.voted.includes(p.id) ? 'bg-ink text-parch' : 'border border-dashed border-brown/60 text-[#7A4E2E]'}`}>{p.name}{g.mutiny?.voted.includes(p.id) ? ' · sealed' : ''}</span>
          ))}</div>
        </div>);
      case 'mutiny': case 'tiebreak': return <Step title={g.tie ? 'A tie for command' : 'The fists open'} text={g.tie ? `${g.tie.tied.map(n).join(', ')} tied for most guns. ${n(g.tie.chooser)} strikes one out; the last one standing takes command.` : `${g.mutiny?.result?.total} guns of ${g.threshold}. ${secs !== null ? `${secs}s` : ''}`} />;
      case 'navigate': case 'logbook': case 'reveal': return (
        <div className="flex flex-col gap-3">
          <Step title={g.nav?.emergency ? 'Emergency navigation' : 'Navigation'} text={v.phase === 'navigate' ? 'Captain and Lieutenant each sink one card and file one. Officers: no words, no signals.' : v.phase === 'logbook' ? `${n(g.navigator)} holds the logbook. Steer, or leap overboard.` : `${n(g.captain)}, open the logbook.`} />
          <Logbook className="mt-5" note={v.phase === 'reveal' ? 'sealed' : undefined} slots={v.phase === 'navigate'
            ? (['captain', 'lieutenant'] as const).map(k => ({ hidden: g.nav!.filed.includes(k), caption: k === 'captain' ? 'Captain' : 'Lieutenant' }))
            : v.phase === 'logbook' ? [{ hidden: true }, { hidden: true }] : [{ hidden: true, caption: 'the course' }]} />
        </div>);
      case 'emergency': return <Step title="Man overboard!" text={`${n(g.captain)} must press someone into service as emergency Navigator. Off-duty sailors may be chosen. No mutiny.`} />;
      case 'resolve': {
        const p = g.pending;
        if (!p) return <Step title="The ship sails on" text="" />;
        if (p.k === 'ritual') return (
          <div className="flex flex-col items-center gap-2 text-center">
            <RitualArt ritual={p.ritual!} className="w-24 text-[#8E2BD0]" decorative />
            <Step title={RITUAL[p.ritual!].name} text={`${RITUAL[p.ritual!].text} Everyone, look at your phone.${secs ? ` ${secs}s` : ''}`} />
          </div>);
        if (p.k === 'mermaid-look' || p.k === 'telescope-look') return <Step title={p.k === 'mermaid-look' ? 'The Mermaid sings' : 'Through the Telescope'} text={`${n(p.by)} is looking. They may tell you what they saw. They may lie.`} />;
        if (p.k === 'mermaid' || p.k === 'telescope') return <Step title={CARD_NAME[p.k]} text={`${n(p.by)} chooses who will look.`} />;
        return (
          <div className="flex gap-3 items-start">
            <span className={`medal ${ACTION_MEDAL[p.k]} w-14 h-14`}><ActionIcon action={p.k} className="w-9" decorative /></span>
            <Step title={MAP_ACTION[p.k].name} text={`${n(p.by)} must choose. ${MAP_ACTION[p.k].text}`} />
          </div>);
      }
      default: return null;
    }
  })();
  return <div className="px-5 py-5 border-b border-dashed border-brown/40" aria-live="polite">{body}</div>;
}

const Step = ({ title, text }: { title: string; text: string }) => (
  <motion.div key={title} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }}><h3 className="display text-[2.1rem] leading-tight">{title}</h3>{text && <p className="text-xl text-[#5A3418] mt-1.5 leading-snug">{text}</p>}</motion.div>
);

function Log({ v, g }: { v: View; g: G }) {
  const ref = useRef<HTMLOListElement>(null);
  useEffect(() => { ref.current?.scrollTo({ top: ref.current.scrollHeight, behavior: 'smooth' }); }, [g.log.length]);
  return (
    <ol ref={ref} className="flex-1 overflow-y-auto px-5 py-4 flex flex-col gap-2 text-base" aria-label="Ship's log">
      {g.log.map((e, i) => (
        <motion.li key={i} initial={{ opacity: 0 }} animate={{ opacity: 1 }} className={`flex gap-3 ${i === g.log.length - 1 ? 'text-ink font-bold' : 'text-[#7A4E2E]'}`}>
          <span className="hand text-lg leading-6 w-5 shrink-0 text-brown">{e.round}</span>
          <span className={e.k === 'feed' || e.k === 'jump' || (e.k === 'mutiny' && e.success) ? 'text-blood' : ''}>{narrate(v, e)}</span>
        </motion.li>
      ))}
    </ol>
  );
}

/** Cinematic moments that take over the chart for a few seconds. */
function Overlays({ v, g }: { v: View; g: G }) {
  const last = g.log.at(-1);
  const [shown, setShown] = useState<Event | null>(null);
  useEffect(() => {
    if (!last || !['sail', 'feed', 'jump', 'ritual', 'drunk'].includes(last.k)) return;
    setShown(last);
    const t = setTimeout(() => setShown(null), last.k === 'sail' ? 3200 : 4200);
    return () => clearTimeout(t);
  }, [g.log.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const m = g.mutiny;
  const mutiny = (v.phase === 'mutiny' || v.phase === 'tiebreak') && m?.result;
  const deep = shown && (shown.k === 'feed' || shown.k === 'jump' || shown.k === 'ritual');
  const who = shown && (shown.k === 'feed' ? shown.target : shown.k === 'jump' ? shown.who : null);
  const lost = who ? v.players.find(p => p.id === who) : undefined;
  return (
    <AnimatePresence>
      {mutiny && (
        <motion.div key="mutiny" className="absolute inset-5 bg-[#062F45]/85 grid place-items-center rounded-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <div className="page rounded-[2px] text-center flex flex-col items-center gap-6 px-14 py-10 max-w-5xl rotate-[-.6deg]">
            <span className="hand text-3xl text-blood">the crew decides</span>
            <h3 className="display text-5xl -mt-4">A question of loyalty</h3>
            <div className="flex flex-wrap justify-center gap-5">
              {v.players.filter(p => m.voted.includes(p.id)).map((p, i) => {
                const k = m.result!.commits?.[p.id];
                return (
                  <motion.div key={p.id} initial={{ y: -40, opacity: 0, scale: 1.4 }} animate={{ y: 0, opacity: 1, scale: 1 }} transition={{ delay: .3 + i * .14, type: 'spring', damping: 12 }} className="flex flex-col items-center gap-1 w-24">
                    <span className={`w-20 h-20 rounded-full grid place-items-center display text-4xl tnum ${k ? 'medal medal-blood' : 'medal medal-bone'}`}>{m.result!.commits ? `${k}${m.doubled.includes(p.id) ? '×2' : ''}` : '?'}</span>
                    <span className="display text-lg truncate max-w-full">{p.name}</span>
                  </motion.div>
                );
              })}
            </div>
            <motion.p initial={{ scale: 2.4, opacity: 0, rotate: -12 }} animate={{ scale: 1, opacity: 1, rotate: -4 }} transition={{ delay: 1.6, type: 'spring', damping: 11 }}
              className={`display text-8xl border-[6px] rounded-md px-8 pb-2 ${m.result!.success && !m.overturned ? 'text-blood border-blood' : 'text-ink border-ink'}`}>
              {m.overturned ? 'Overturned' : m.result!.success ? 'Mutiny!' : 'Loyal'}
            </motion.p>
            <p className="text-2xl tnum">{m.result!.total} guns · {m.result!.threshold} needed</p>
          </div>
        </motion.div>
      )}
      {deep && !mutiny && (
        <motion.div key={`deep${g.log.length}`} className="absolute inset-0 pointer-events-none overflow-hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 1 } }}>
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_30%,#04263A_85%)]" />
          <motion.div className="absolute inset-0" initial={{ y: '30%' }} animate={{ y: 0 }} exit={{ y: '35%' }} transition={{ duration: 1.4, ease: [.3, .7, .2, 1] }}>
            <Tentacles className="w-full h-full" color={shown.k === 'ritual' ? '#2A1238' : '#3A1424'} />
          </motion.div>
        </motion.div>
      )}
      {shown && !mutiny && (
        <motion.div key={`${shown.k}${g.log.length}`} className={`absolute inset-x-5 flex justify-center pointer-events-none ${deep ? 'top-1/3' : 'bottom-8'}`} initial={{ opacity: 0, y: 30, rotate: 2 }} animate={{ opacity: 1, y: 0, rotate: -1 }} exit={{ opacity: 0 }}>
          <div className="page pin rounded-[2px] px-8 py-6 flex items-center gap-6 shadow-2xl max-w-3xl">
            {shown.k === 'sail' && <motion.div initial={{ rotateY: 180 }} animate={{ rotateY: 0 }} transition={{ duration: .6 }}><Card card={shown.card} small /></motion.div>}
            {shown.k === 'ritual' && <RitualArt ritual={shown.ritual ?? 'conversion'} className="w-28 text-[#8E2BD0]" decorative />}
            {lost && <span className="relative"><Token p={lost} className="w-24 h-24" /><svg viewBox="0 0 40 40" className="absolute -inset-2 text-blood" aria-hidden><motion.path d="M6 8L34 33M33 7L7 34" stroke="currentColor" strokeWidth={4} strokeLinecap="round" fill="none" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ delay: .5, duration: .6 }} /></svg></span>}
            <div>
              <p className="hand text-2xl text-blood leading-none">{shown.k === 'sail' ? 'the course is set' : shown.k === 'drunk' ? 'a change at the helm' : 'something lurks below'}</p>
              <p className="display text-5xl mt-1">{shown.k === 'sail' ? `Course: ${DIR[shown.card.color]}` : shown.k === 'feed' ? 'Fed to the deep' : shown.k === 'jump' ? 'Over the rail' : shown.k === 'drunk' ? 'Drunk at the helm' : 'Cult Uprising'}</p>
              <p className="text-xl text-[#5A3418] mt-1">{narrate(v, shown)}</p>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** Sound cues from the shared screen, keyed to new log entries and phase changes. */
function useCues(v: View, g: G) {
  const seen = useRef(g.log.length);
  const phase = useRef(v.phase);
  useEffect(() => {
    for (const e of g.log.slice(seen.current)) {
      if (e.k === 'sail') { sfx.reveal(); setTimeout(sfx.sail, 400); }
      if (e.k === 'feed') sfx.kraken();
      if (e.k === 'jump') sfx.splash();
      if (e.k === 'ritual') sfx.ritual();
      if (e.k === 'mutiny') e.success ? sfx.mutiny() : sfx.calm();
      if (e.k === 'end') { e.winner === 'cult' ? sfx.kraken() : sfx.victory(); }
      if (e.k === 'guns') sfx.gun();
    }
    seen.current = g.log.length;
  }, [g.log.length]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (v.phase === 'mutiny' && phase.current !== 'mutiny') { sfx.drum(); setTimeout(sfx.drum, 500); setTimeout(sfx.drum, 1000); }
    phase.current = v.phase;
  }, [v.phase]);
  const voted = g.mutiny?.voted.length ?? 0;
  useEffect(() => { if (voted) sfx.gun(); }, [voted]);
}

/** The end: every secret laid on the table. */
function Reckoning({ v, g, lastColor }: { v: View; g: G; lastColor?: 'red' | 'blue' | 'yellow' }) {
  const r = g.reveal!, win = g.result!.winner as Faction;
  const sails = g.log.filter(e => e.k === 'sail' || e.k === 'mutiny' || e.k === 'feed' || e.k === 'jump' || e.k === 'ritual' || e.k === 'captain' || e.k === 'end');
  return (
    <div className="flex-1 grid grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] min-h-0 relative">
      {win === 'cult' && <motion.div className="absolute inset-0 pointer-events-none z-0" initial={{ y: '40%', opacity: 0 }} animate={{ y: 0, opacity: .9 }} transition={{ duration: 2 }}><Tentacles className="w-full h-full" color="#3A1424" /></motion.div>}
      <section className="p-8 flex flex-col gap-5 min-h-0 relative">
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="flex items-center gap-6">
          <span className="w-32 h-32 rounded-full grid place-items-center shrink-0" style={{ background: FACTION[win].color, color: '#F1E9D7', boxShadow: 'inset 0 -4px 8px rgb(0 0 0 / .4), 0 6px 14px rgb(0 0 0 / .5)' }}><FactionSigil faction={win} className="w-24" /></span>
          <div>
            <span className="hand text-3xl text-gold">the final voyage</span>
            <h1 className="display text-7xl leading-none" style={{ color: FACTION[win].ink }}>{FACTION[win].name} {win === 'cult' ? 'wins' : 'win'}</h1>
            <p className="text-2xl text-[#D5E3E6] mt-2">{g.result!.reason}</p>
          </div>
        </motion.div>
        <div className="parchment folds rounded-[2px] flex-1 min-h-0 grid place-items-center overflow-hidden">
          <Board map={g.map} path={g.path} used={g.used} lastColor={lastColor} showArrows={false} className="h-full w-full p-2" />
        </div>
      </section>
      <section className="page rounded-[2px] m-8 ml-0 p-8 flex flex-col gap-5 min-h-0 overflow-y-auto relative">
        <div className="flex items-end justify-between">
          <div><span className="label">Expedition report · {g.round} watches</span><h2 className="display text-4xl">True colours</h2></div>
          <Seal className="w-16 -rotate-12" />
        </div>
        <ul className="grid grid-cols-2 gap-x-5 gap-y-6 pt-2">
          {v.players.map((p, i) => {
            const x = r.roles[p.id], f = roleFaction(x.role);
            return (
              <motion.li key={p.id} initial={{ opacity: 0, y: -24, scale: 1.08 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ delay: .4 + i * .15, type: 'spring', damping: 14 }}>
                <Dossier p={p} i={i} size="sm" highlight={r.winners.includes(p.id)} tag={<FactionTag f={f} label={ROLE_NAME[x.role]} />}
                  notes={<span className="text-sm block truncate">{r.winners.includes(p.id) ? <b className="text-[#1E8E3E]">won · </b> : 'lost · '}{!p.alive ? (p.fate === 'fed' ? 'fed · ' : 'drowned · ') : ''}{x.character ? CHARACTER[x.character]?.name : ''}{x.convertedRound ? ` · converted watch ${x.convertedRound} (was ${ROLE_NAME[x.startRole]})` : ''}</span>} />
              </motion.li>
            );
          })}
        </ul>
        <h2 className="display text-3xl mt-2">The secret logbook</h2>
        <ol className="flex flex-col gap-2 text-base">
          {r.voyages.map((y, i) => (
            <li key={i} className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-dashed border-brown/40 pb-2">
              <span className="hand text-xl text-brown w-20">Watch {y.round}</span>
              <span>{nameOf(v, y.captain)} kept <Pip c={y.kept.captain} /> of <Pips cs={y.hands.captain} /></span>
              <span>· {y.lieutenant ? nameOf(v, y.lieutenant) : 'the Captain'} kept <Pip c={y.kept.lieutenant} /> of <Pips cs={y.hands.lieutenant} /></span>
              <span>· {y.jumped ? <b className="text-blood">{nameOf(v, y.navigator)} leapt overboard</b> : y.helm ? `${nameOf(v, y.navigator)} trusted the deck: ` : `${nameOf(v, y.navigator)} sank `}{!y.jumped && !y.helm && <Pip c={y.navDiscard} />}{!y.jumped && y.helm && <Pip c={y.final} />}</span>
            </li>
          ))}
        </ol>
        <h2 className="display text-3xl mt-2">Timeline</h2>
        <ol className="flex flex-col gap-1 text-base text-[#5A3418]">{sails.map((e, i) => <li key={i}><span className="hand text-lg text-brown mr-2">{e.round}</span>{narrate(v, e)}</li>)}</ol>
        <p className="hand text-2xl text-blood mt-auto">The host can call a rematch from their phone.</p>
      </section>
    </div>
  );
}
const Pip = ({ c }: { c?: { color: 'red' | 'blue' | 'yellow' } | null }) => c ? <span className="inline-block px-1.5 rounded-sm text-xs font-bold" style={{ background: CARD_COLOR[c.color], color: CARD_INK[c.color] }}>{DIR[c.color]}</span> : <span>?</span>;
const Pips = ({ cs }: { cs?: { color: 'red' | 'blue' | 'yellow' }[] }) => <>{cs?.map((c, i) => <Pip key={i} c={c} />) ?? '?'}</>;
