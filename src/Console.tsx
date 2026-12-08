import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import type { Event, View, Faction } from '../shared/engine';
import { MAPS } from '../shared/maps';
import { CREW } from '../shared/rules';
import { CHARACTER } from '../shared/characters';
import { useRoom } from './net';
import { Board, Legend } from './Board';
import { Card, FactionTag, JoinQR, Logbook, Prefs, Sheet, Token, useCountdown, CARD_COLOR } from './ui';
import { Emblem, FactionSigil, Kraken, Ritual as RitualArt, Wordmark, ActionIcon } from './art';
import { FACTION, MAP_ACTION, RITUAL, ROLE_NAME, TUTORIAL, narrate, nameOf, roleFaction, DIR, CARD_NAME } from './text';
import { sfx, startAmbience } from './sound';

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
    <main className="tar min-h-dvh h-dvh overflow-hidden flex flex-col">
      {!online && <div role="status" className="bg-blood text-bone text-center py-1 label !text-bone">Connection lost. Reconnecting</div>}
      {view.game ? <Voyage v={view} g={view.game} onOpts={() => setOpts(true)} /> : <Dock v={view} onOpts={() => setOpts(true)} />}
      <Sheet open={opts} onClose={() => setOpts(false)} title="Settings"><Prefs tv /></Sheet>
    </main>
  );
}

const Centered = ({ children }: { children: ReactNode }) => <main className="tar min-h-dvh grid place-items-center text-center p-8"><div className="flex flex-col items-center">{children}</div></main>;

/** The lobby on the big screen: how to board, who is aboard, what voyage is planned. */
function Dock({ v, onOpts }: { v: View; onOpts: () => void }) {
  const url = `${location.origin}/${v.room}`;
  const n = v.players.length, m = MAPS[v.settings.map];
  return (
    <div className="flex-1 grid grid-cols-[minmax(0,5fr)_minmax(0,6fr)] gap-12 p-12 overflow-hidden">
      <section className="flex flex-col gap-7 min-h-0">
        <div className="flex items-center gap-5"><Emblem className="w-24 text-bone" /><Wordmark className="w-[420px] text-bone" /></div>
        <p className="display text-3xl text-mute">No one sails innocent.</p>
        <div className="flex gap-8 items-center">
          <JoinQR url={url} className="w-56 h-56 shrink-0" />
          <div className="flex flex-col gap-3">
            <span className="label">Board at</span>
            <span className="text-2xl">{location.host}</span>
            <span className="label mt-2">Ship's code</span>
            <span className="display text-7xl tracking-[.2em] text-gold" aria-label={`Room code ${v.room.split('').join(' ')}`}>{v.room}</span>
          </div>
        </div>
        <div className="parchment rounded-sm p-5 flex flex-col gap-2 max-w-xl">
          <span className="label !text-brown">The voyage</span>
          <p className="display text-2xl">{m.name}</p>
          <p className="text-lg">{m.blurb}</p>
          <p className="text-lg"><b>The crew:</b> {crewText(n)}</p>
          <p className="text-sm text-brown">Characters {v.settings.characters ? 'dealt' : 'left ashore'} · Mutiny ballots {v.settings.secretBallot ? 'secret' : 'shown after the reveal'} · Tutorial {v.settings.tutorial ? 'on' : 'off'}</p>
        </div>
      </section>
      <section className="flex flex-col gap-5 min-h-0">
        <header className="flex items-end justify-between">
          <h2 className="display text-4xl">The crew <span className="text-mute tnum">{n}/{v.settings.seats}</span></h2>
          <button className="btn" onClick={onOpts}>Sound &amp; access</button>
        </header>
        <ul className="grid grid-cols-2 gap-3 content-start overflow-y-auto">
          <AnimatePresence>
            {v.players.map(p => (
              <motion.li key={p.id} layout initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }}
                className="flex items-center gap-4 border border-brown/40 rounded-sm px-4 py-3">
                <Token p={p} className="w-14 h-14" />
                <span className="flex-1 min-w-0">
                  <span className="display text-2xl block truncate">{p.name}</span>
                  <span className="label">{p.id === v.host ? 'Host · ' : ''}{p.id === v.host ? 'chooses the voyage' : p.ready ? 'Ready to sail' : 'Not ready'}</span>
                </span>
                {(p.ready || p.id === v.host) && <span className="text-gold display text-xl" aria-hidden>✓</span>}
              </motion.li>
            ))}
          </AnimatePresence>
          {Array.from({ length: Math.max(0, 5 - n) }, (_, i) => <li key={i} className="border border-dashed border-brown/30 rounded-sm px-4 py-3 h-[82px] grid place-items-center label">An empty hammock</li>)}
        </ul>
        {v.settings.tutorial && (
          <ol className="grid grid-cols-2 gap-x-8 gap-y-3 mt-auto text-[15px] text-mute">
            {TUTORIAL.slice(0, 4).map((t, i) => <li key={i}><b className="display text-bone text-lg">{t.title}.</b> {t.body}</li>)}
          </ol>
        )}
      </section>
    </div>
  );
}

const POST_MARK = { captain: 'Captain', lieutenant: 'Lieutenant', navigator: 'Navigator' } as const;

function Voyage({ v, g, onOpts }: { v: View; g: G; onOpts: () => void }) {
  useCues(v, g);
  const lastSail = [...g.log].reverse().find(e => e.k === 'sail') as Extract<Event, { k: 'sail' }> | undefined;
  if (g.result && g.reveal) return <Reckoning v={v} g={g} lastColor={lastSail?.card.color} />;
  return (
    <div className="flex-1 grid grid-cols-[300px_minmax(0,1fr)_380px] gap-0 min-h-0">
      <Crew v={v} g={g} />
      <section className="relative min-h-0 p-4 flex flex-col">
        <div className="parchment rounded-sm flex-1 min-h-0 grid place-items-center overflow-hidden">
          <Board map={g.map} path={g.path} used={g.used} lastColor={lastSail?.card.color} className="h-full w-full p-2" />
        </div>
        <Overlays v={v} g={g} />
      </section>
      <aside className="border-l border-brown/40 flex flex-col min-h-0">
        <header className="px-5 pt-4 pb-3 flex items-center justify-between border-b border-brown/40">
          <div className="flex items-center gap-3"><Emblem className="w-9 text-bone" decorative /><span className="display text-2xl">ABYSS</span></div>
          <div className="text-right"><span className="label block">Ship {v.room}</span><span className="display text-lg">Watch {g.round}</span></div>
        </header>
        <Now v={v} g={g} />
        <Log v={v} g={g} />
        <footer className="px-5 py-3 border-t border-brown/40 flex items-center justify-between text-sm text-mute">
          <span>Deck {g.deck} · Deep Sea {g.discard} · Rituals {g.rituals.left}</span>
          <button className="underline" onClick={onOpts}>Settings</button>
        </footer>
      </aside>
    </div>
  );
}

function Crew({ v, g }: { v: View; g: G }) {
  const post = (id: string) => id === g.captain ? 'captain' : id === g.lieutenant ? 'lieutenant' : id === g.navigator ? 'navigator' : null;
  return (
    <aside className="border-r border-brown/40 flex flex-col min-h-0">
      <h2 className="label px-5 pt-5 pb-2">The crew · mutiny needs {g.threshold} guns</h2>
      <ul className="flex-1 overflow-y-auto px-3 flex flex-col gap-1.5 pb-3">
        {v.players.map(p => {
          const k = post(p.id);
          const waiting = g.awaiting.includes(p.id);
          return (
            <li key={p.id} className={`rounded-sm px-2.5 py-2 flex gap-3 items-start ${k === 'captain' ? 'bg-bone/10 ring-1 ring-gold/60' : k ? 'bg-bone/5' : ''}`}>
              <Token p={p} className="w-11 h-11 mt-0.5" />
              <div className="flex-1 min-w-0">
                <div className="flex items-baseline gap-2">
                  <span className={`display text-xl truncate ${p.alive ? '' : 'line-through text-mute'}`}>{p.name}</span>
                  {waiting && <span className="w-2 h-2 rounded-full bg-gold animate-pulse shrink-0" aria-label="Deciding" />}
                </div>
                <div className="flex flex-wrap gap-x-2 gap-y-0.5 items-center text-[13px] text-mute">
                  {k && <span className="text-gold font-bold uppercase tracking-wider text-[11px]">{POST_MARK[k]}</span>}
                  {!p.alive && <span className="text-blood font-bold">{p.fate === 'fed' ? 'Fed to the Kraken' : 'Overboard'}</span>}
                  {p.alive && <span aria-label={`${p.guns} guns`}>{'▮'.repeat(p.guns)}<span className="opacity-30">{p.guns === 0 ? 'no guns' : ''}</span></span>}
                  {p.offDuty && <span className="italic">off duty</span>}
                  {p.tongueless && <span className="italic">silenced</span>}
                  {p.notA && <span>not {FACTION[p.notA].one === 'Cult' ? 'Cult' : FACTION[p.notA].one}</span>}
                  {p.searched && !p.notA && <span>searched</span>}
                  {p.character && <span className="text-bone">{CHARACTER[p.character]?.name}</span>}
                </div>
                {p.resume.length > 0 && (
                  <div className="flex gap-1 mt-1" aria-label={`Résumé: ${p.resume.map(c => DIR[c.color]).join(', ')}`}>
                    {p.resume.map((c, i) => <span key={i} className="w-3.5 h-5 rounded-[2px] text-[8px] grid place-items-center text-bone font-bold" style={{ background: CARD_COLOR[c.color] }}>{DIR[c.color][0]}</span>)}
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      <div className="px-5 py-4 border-t border-brown/40"><Legend map={g.map} compact /></div>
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
            <span key={p.id} className={`px-2 py-1 rounded-sm text-sm ${g.mutiny?.voted.includes(p.id) ? 'bg-bone text-char' : 'border border-brown/50 text-mute'}`}>{p.name}{g.mutiny?.voted.includes(p.id) ? ' ✊' : ''}</span>
          ))}</div>
        </div>);
      case 'mutiny': case 'tiebreak': return <Step title={g.tie ? 'A tie for command' : 'The fists open'} text={g.tie ? `${n(g.tie.chooser)} must drop one of: ${g.tie.tied.map(n).join(', ')}.` : `${g.mutiny?.result?.total} guns of ${g.threshold}. ${secs !== null ? `${secs}s` : ''}`} />;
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
            <RitualArt ritual={p.ritual!} className="w-24 text-gold" decorative />
            <Step title={RITUAL[p.ritual!].name} text={`${RITUAL[p.ritual!].text} Everyone, look at your phone. ${secs ?? ''}s`} />
          </div>);
        if (p.k === 'mermaid-look' || p.k === 'telescope-look') return <Step title={p.k === 'mermaid-look' ? 'The Mermaid sings' : 'Through the Telescope'} text={`${n(p.by)} is looking. They may tell you what they saw. They may lie.`} />;
        if (p.k === 'mermaid' || p.k === 'telescope') return <Step title={CARD_NAME[p.k]} text={`${n(p.by)} chooses who will look.`} />;
        return (
          <div className="flex gap-3 items-start">
            <span className={`shrink-0 w-12 h-12 rounded-full grid place-items-center ${p.k === 'feed' ? 'bg-blood' : 'bg-bone/10'}`}><ActionIcon action={p.k} className="w-8 text-bone" decorative /></span>
            <Step title={MAP_ACTION[p.k].name} text={`${n(p.by)} must choose. ${MAP_ACTION[p.k].text}`} />
          </div>);
      }
      default: return null;
    }
  })();
  return <div className="px-5 py-5 border-b border-brown/40" aria-live="polite">{body}</div>;
}

const Step = ({ title, text }: { title: string; text: string }) => (
  <div><h3 className="display text-3xl leading-tight">{title}</h3>{text && <p className="text-lg text-mute mt-1.5 leading-snug">{text}</p>}</div>
);

function Log({ v, g }: { v: View; g: G }) {
  const ref = useRef<HTMLOListElement>(null);
  useEffect(() => { ref.current?.scrollTo({ top: ref.current.scrollHeight, behavior: 'smooth' }); }, [g.log.length]);
  return (
    <ol ref={ref} className="flex-1 overflow-y-auto px-5 py-4 flex flex-col gap-2 text-[15px]" aria-label="Ship's log">
      {g.log.map((e, i) => (
        <li key={i} className={`flex gap-3 ${i === g.log.length - 1 ? 'text-bone' : 'text-mute'}`}>
          <span className="tnum text-xs pt-1 w-5 shrink-0 text-brown">{e.round}</span>
          <span className={e.k === 'feed' || e.k === 'jump' || (e.k === 'mutiny' && e.success) ? 'text-[#D98A8B]' : ''}>{narrate(v, e)}</span>
        </li>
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
  return (
    <AnimatePresence>
      {mutiny && (
        <motion.div key="mutiny" className="absolute inset-4 bg-char/85 grid place-items-center rounded-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <div className="text-center flex flex-col items-center gap-6">
            <span className="label">A question of loyalty</span>
            <div className="flex flex-wrap justify-center gap-4 max-w-4xl">
              {v.players.filter(p => m.voted.includes(p.id)).map((p, i) => (
                <motion.div key={p.id} initial={{ rotateY: 90 }} animate={{ rotateY: 0 }} transition={{ delay: .3 + i * .12 }} className="flex flex-col items-center gap-1 w-24">
                  <Token p={p} className="w-12 h-12" />
                  <span className="truncate max-w-full">{p.name}</span>
                  <span className="display text-3xl tnum">{m.result!.commits ? `${m.result!.commits[p.id]}${m.doubled.includes(p.id) ? '×2' : ''}` : '?'}</span>
                </motion.div>
              ))}
            </div>
            <motion.p initial={{ scale: .6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: 1.6 }}
              className={`display text-7xl ${m.result!.success && !m.overturned ? 'text-[#D98A8B]' : 'text-bone'}`}>
              {m.overturned ? 'Overturned' : m.result!.success ? 'Mutiny!' : 'Loyal'}
            </motion.p>
            <p className="text-2xl text-mute tnum">{m.result!.total} guns · {m.result!.threshold} needed</p>
          </div>
        </motion.div>
      )}
      {shown && !mutiny && (
        <motion.div key={`${shown.k}${g.log.length}`} className="absolute inset-x-4 bottom-8 flex justify-center pointer-events-none" initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
          <div className="tar border border-brown/60 rounded-sm px-8 py-5 flex items-center gap-6 shadow-2xl max-w-3xl">
            {shown.k === 'sail' && <motion.div initial={{ rotateY: 180 }} animate={{ rotateY: 0 }} transition={{ duration: .6 }}><Card card={shown.card} small /></motion.div>}
            {shown.k === 'ritual' && <Kraken className="w-40 text-gold" decorative />}
            {(shown.k === 'feed' || shown.k === 'jump') && <Kraken className="w-40 text-[#D98A8B]" decorative />}
            <div>
              <p className="display text-4xl">{shown.k === 'sail' ? `Course: ${DIR[shown.card.color]}` : shown.k === 'feed' ? 'Fed to the deep' : shown.k === 'jump' ? 'Over the rail' : shown.k === 'drunk' ? 'Drunk at the helm' : 'Cult Uprising'}</p>
              <p className="text-xl text-mute mt-1">{narrate(v, shown)}</p>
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
    <div className="flex-1 grid grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] min-h-0">
      <section className="p-8 flex flex-col gap-5 min-h-0">
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="flex items-center gap-6">
          <FactionSigil faction={win} className="w-28 shrink-0" />
          <div>
            <span className="label">The voyage is over</span>
            <h1 className="display text-6xl" style={{ color: FACTION[win].ink }}>{FACTION[win].name} win</h1>
            <p className="text-xl text-mute mt-1">{g.result!.reason}</p>
          </div>
        </motion.div>
        <div className="parchment rounded-sm flex-1 min-h-0 grid place-items-center overflow-hidden">
          <Board map={g.map} path={g.path} used={g.used} lastColor={lastColor} showArrows={false} className="h-full w-full p-2" />
        </div>
      </section>
      <section className="p-8 pl-0 flex flex-col gap-5 min-h-0 overflow-y-auto">
        <h2 className="display text-3xl">True colours</h2>
        <ul className="grid grid-cols-2 gap-2">
          {v.players.map((p, i) => {
            const x = r.roles[p.id], f = roleFaction(x.role);
            return (
              <motion.li key={p.id} initial={{ opacity: 0, rotateX: 80 }} animate={{ opacity: 1, rotateX: 0 }} transition={{ delay: .4 + i * .15 }}
                className={`flex items-center gap-3 rounded-sm px-3 py-2 border ${r.winners.includes(p.id) ? 'border-gold' : 'border-brown/40 opacity-75'}`}>
                <Token p={p} className="w-10 h-10" />
                <div className="flex-1 min-w-0">
                  <div className="display text-xl truncate">{p.name}{!p.alive && <span className="text-mute text-base"> · {p.fate === 'fed' ? 'fed' : 'drowned'}</span>}</div>
                  <div className="text-sm text-mute truncate">{x.character ? CHARACTER[x.character]?.name : ''}{x.convertedRound ? ` · converted in watch ${x.convertedRound} (was ${ROLE_NAME[x.startRole]})` : ''}</div>
                </div>
                <FactionTag f={f} label={ROLE_NAME[x.role]} />
              </motion.li>
            );
          })}
        </ul>
        <h2 className="display text-3xl mt-2">The secret logbook</h2>
        <ol className="flex flex-col gap-2 text-[15px]">
          {r.voyages.map((y, i) => (
            <li key={i} className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-brown/30 pb-2">
              <span className="text-brown tnum w-14">Watch {y.round}</span>
              <span>{nameOf(v, y.captain)} kept <Pip c={y.kept.captain} /> of <Pips cs={y.hands.captain} /></span>
              <span>· {y.lieutenant ? nameOf(v, y.lieutenant) : 'the Captain'} kept <Pip c={y.kept.lieutenant} /> of <Pips cs={y.hands.lieutenant} /></span>
              <span>· {y.jumped ? <b className="text-[#D98A8B]">{nameOf(v, y.navigator)} leapt overboard</b> : y.helm ? `${nameOf(v, y.navigator)} trusted the deck: ` : `${nameOf(v, y.navigator)} sank `}{!y.jumped && !y.helm && <Pip c={y.navDiscard} />}{!y.jumped && y.helm && <Pip c={y.final} />}</span>
            </li>
          ))}
        </ol>
        <h2 className="display text-3xl mt-2">Timeline</h2>
        <ol className="flex flex-col gap-1 text-[15px] text-mute">{sails.map((e, i) => <li key={i}><span className="text-brown tnum mr-2">{e.round}</span>{narrate(v, e)}</li>)}</ol>
        <p className="label mt-auto">The host can call a rematch from their phone.</p>
      </section>
    </div>
  );
}
const Pip = ({ c }: { c?: { color: 'red' | 'blue' | 'yellow' } | null }) => c ? <span className="inline-block px-1.5 rounded-sm text-bone text-xs font-bold" style={{ background: CARD_COLOR[c.color] }}>{DIR[c.color]}</span> : <span>?</span>;
const Pips = ({ cs }: { cs?: { color: 'red' | 'blue' | 'yellow' }[] }) => <>{cs?.map((c, i) => <Pip key={i} c={c} />) ?? '?'}</>;
