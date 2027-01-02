import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AVATARS, type NoteEntry, type View } from '../shared/engine';
import { MAPS, type MapId } from '../shared/maps';
import { MAX_PLAYERS, MIN_PLAYERS } from '../shared/rules';
import { CHARACTER } from '../shared/characters';
import { act, go, socket, useRoom } from './net';
import { Avatar, CharacterArt, CompassRose, Emblem, FactionSigil, Ritual as RitualArt, Kraken, Seal } from './art';
import { BreatherBar, Card, Divider, FactionTag, Heading, Logbook, Prefs, Sheet, Token, useCountdown, CARD_COLOR } from './ui';
import { Board, DeckCounts } from './Board';
import { Rules } from './HowTo';
import { FACTION, MAP_ACTION, RITUAL, ROLE_NAME, DIR, CARD_NAME, crewText, narrate, nameOf, roleFaction } from './text';
import { sfx } from './sound';
import { ClubTicket } from './club';

type G = NonNullable<View['game']>;
type S = NonNullable<View['secret']>;

// Futile Party: the host's one matching control is Rematch, which the server allows only once the voyage is over
const party = window.FutileParty;
if (party?.isHost) { party.caps(['restart']); party.on('restart', () => void act('rematch')); }
const partyName = party?.active ? party.name?.slice(0, 16) : undefined;
let partyBoarded = false;

export function Seat({ room }: { room: string }) {
  const { view, online, error, token, join } = useRoom(room, 'seat');
  if (!token) return <Boarding room={room} error={error} join={join} />;
  if (!view) return <Shell><div className="flex-1 grid place-items-center"><Emblem className="w-20 text-bone animate-pulse" /></div></Shell>;
  return <Deck v={view} online={online} />;
}

const Shell = ({ children }: { children: ReactNode }) => <main className="tar min-h-dvh flex flex-col max-w-md mx-auto">{children}</main>;

function Boarding({ room, error, join }: { room: string; error: string | null; join: (n: string) => Promise<{ error?: string }> }) {
  const [name, setName] = useState(partyName || (localStorage.getItem('abyss:name') ?? ''));
  const [err, setErr] = useState(error);
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => { const f = () => setAsking(true); socket.on('claiming', f); return () => { socket.off('claiming', f); }; }, []);
  // boarding needs only a name: a party phone signs once on its own
  useEffect(() => { if (partyName && !partyBoarded) { partyBoarded = true; form.current?.requestSubmit(); } }, []);
  return (
    <Shell>
      <form ref={form} className="flex-1 flex flex-col justify-center gap-6 p-5" onSubmit={async e => {
        e.preventDefault(); setBusy(true); localStorage.setItem('abyss:name', name);
        setErr(null); const r = await join(name); setBusy(false); setAsking(false); if (r.error) setErr(r.error);
      }}>
        <Emblem className="w-28 text-bone self-center sway" />
        <div className="panel p-5 flex flex-col gap-5">
          <div><span className="label">Ship's articles</span><h1 className="display text-4xl leading-none mt-1">Board ship {room}</h1><Divider className="w-44 mt-2" /></div>
          <label className="flex flex-col gap-1.5"><span className="label">Your name aboard</span>
            <input className="field" value={name} onChange={e => setName(e.target.value)} maxLength={16} autoComplete="nickname" autoFocus placeholder="sign here" /></label>
          {err && <p role="alert" className="warn">{err}</p>}
          <button className="btn stamp" disabled={busy || !name.trim()}>{asking ? 'Waiting for the host' : busy ? 'Climbing aboard' : 'Climb aboard'}</button>
          <p role="status" className="text-sm text-mute -mt-2">{asking ? 'Your berth is empty. The host must let you back in.' : 'New phone or browser? Sign the exact name you sailed under and the host lets you back into your berth.'}</p>
        </div>
        <ClubTicket join />
        <button type="button" className="btn" onClick={() => go('/')}>Back to the docks</button>
      </form>
    </Shell>
  );
}

/** Sends an order and shows a refusal where the player is looking. */
function useOrder() {
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const send = async (type: string, p: object = {}) => {
    setBusy(true); sfx.tap();
    const r = await act(type, p);
    setBusy(false); setErr(r.error ?? null);
    if (r.error && navigator.vibrate) navigator.vibrate(80);
    return !r.error;
  };
  return { send, err, busy, clear: () => setErr(null) };
}

type Tab = 'orders' | 'secrets' | 'chart' | 'rules';
// a panel that opens below the fold scrolls up clear of the tab bar
const intoView = (el: HTMLElement | null) => { el?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); };

function Deck({ v, online }: { v: View; online: boolean }) {
  const [tab, setTab] = useState<Tab>('orders');
  const [opts, setOpts] = useState(false);
  const me = v.players.find(p => p.id === v.me);
  const g = v.game, s = v.secret;
  useBuzz(v);
  // unread secrets: every note raises the same neutral notice, so a glance at the phone reveals nothing
  const seenKey = `abyss:${v.room}:seen`, notes = s?.notes.length ?? 0;
  const [seen, setSeen] = useState(() => { const k = localStorage.getItem(seenKey); return k === null ? notes : +k; });
  const fresh = Math.max(0, notes - seen);
  const [marked, setMarked] = useState(0); // how many notes to mark new while the Secrets tab is open
  useEffect(() => {
    if (tab === 'secrets') setMarked(m => m + fresh); else setMarked(0);
    if (tab === 'secrets' || notes < seen) { setSeen(notes); localStorage.setItem(seenKey, String(notes)); }
    else if (notes > seen) navigator.vibrate?.([40, 30, 40]);
  }, [tab, notes]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { window.scrollTo({ top: 0 }); }, [v.phase]);
  const over = v.phase === 'over';
  useEffect(() => {
    const r = g?.reveal;
    if (!over || !g || !r || !party?.isHost) return;
    party.results(v.players.map(p => { const x = r.roles[p.id]; return { name: p.name, score: r.winners.includes(p.id) ? 1 : 0, team: FACTION[roleFaction(x.role)].name, role: ROLE_NAME[x.role] }; }),
      { rounds: g.round, highlights: g.result ? [g.result.reason] : [], over: true });
  }, [over]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!me) return <Shell><p className="p-6">You are no longer aboard.</p><button className="btn m-6" onClick={() => go('/')}>Back</button></Shell>;
  return (
    <Shell>
      {!online && <div role="status" className="bg-blood text-center py-1 label !text-bone">Reconnecting</div>}
      <header className="hud flex items-center gap-3 px-4 py-3 sticky top-0 z-10">
        <Token p={me} className="w-11 h-11" />
        <div className="flex-1 min-w-0">
          <div className="display text-xl truncate leading-tight">{me.name}</div>
          <div className="label truncate">{g ? `Watch ${g.round}${g.captain === me.id ? ' · Captain' : g.lieutenant === me.id ? ' · Lieutenant' : g.navigator === me.id ? ' · Navigator' : me.offDuty ? ' · off duty' : ''}` : `Ship ${v.room} · in port`}</div>
        </div>
        {g && <span className="display text-lg tnum text-gold border border-trim/60 rounded-sm px-2.5 py-0.5 bg-black/40" aria-label={`${me.guns} guns`}>{me.guns}<span className="text-mute text-sm"> gun{me.guns === 1 ? '' : 's'}</span></span>}
        <button className="btn min-h-11 w-11 !px-0" onClick={() => setOpts(true)} aria-label="Settings"><svg viewBox="0 0 24 24" className="w-5" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.8"><circle cx="12" cy="12" r="3.2" /><path d="M12 2v4M12 18v4M2 12h4M18 12h4M4.9 4.9l2.8 2.8M16.3 16.3l2.8 2.8M4.9 19.1l2.8-2.8M16.3 7.7l2.8-2.8" /></svg></button>
      </header>
      {/* the page itself scrolls: an inner scroll box here broke every sticky confirm button */}
      <div className="flex-1 p-3 pb-28 sm:p-4 sm:pb-28">
        {g && s?.acked && fresh > 0 && tab !== 'secrets' && (
          <motion.button initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} onClick={() => setTab('secrets')}
            className="plate plate-lit w-full flex items-center gap-3 px-3 py-2.5 mb-4 text-left" aria-live="polite">
            <Seal className="w-9 shrink-0" decorative />
            <span className="flex-1"><span className="display text-xl block leading-tight">Something new in your Secrets</span><span className="text-sm text-mute">Shield the screen, then read it.</span></span>
            <span className="key text-gold text-base">Open</span>
          </motion.button>
        )}
        {v.claims?.map(c => <ClaimPrompt key={c.seat} {...c} />)}
        <AnimatePresence mode="wait">
          <motion.div key={!g || !s ? 'lobby' : tab} initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -12 }} transition={{ duration: .18 }}>
            {!g || !s ? <Lobby v={v} /> : tab === 'orders' ? <Orders v={v} g={g} s={s} /> : tab === 'secrets' ? <Secrets v={v} g={g} s={s} hi={marked} /> : tab === 'chart' ? <Chart v={v} g={g} /> : <Rules map={g.map} crew={v.players.length} />}
          </motion.div>
        </AnimatePresence>
      </div>
      {g && s && s.acked && (
        <nav className="tabbar fixed bottom-0 inset-x-0 max-w-md mx-auto grid grid-cols-4 pb-[env(safe-area-inset-bottom)]" aria-label="Sections">
          {(['orders', 'secrets', 'chart', 'rules'] as Tab[]).map(t => (
            <button key={t} onClick={() => setTab(t)} aria-current={tab === t} className={`relative min-h-15 display text-lg capitalize flex flex-col items-center justify-center ${tab === t ? 'text-gold [text-shadow:0_0_12px_rgb(242_198_109/.6)]' : 'text-mute'}`}>
              {tab === t && <motion.span layoutId="tab" className="absolute inset-x-3 inset-y-2 rounded-sm bg-gradient-to-b from-gold/20 to-transparent border-t-2 border-gold" />}
              {tab === t && <span className="absolute top-[-6px] left-1/2 -ml-[5px] w-2.5 h-2.5 rotate-45 bg-gold border border-outline" aria-hidden />}
              {t}{t === 'orders' && g.awaiting.includes(me.id) && tab !== 'orders' && <span className="absolute top-3 right-4 w-2.5 h-2.5 rounded-full bg-blood ring-2 ring-[#F2A39B]" aria-label="Orders waiting" />}
              {t === 'secrets' && fresh > 0 && tab !== 'secrets' && <span className="absolute top-2.5 right-3 min-w-5 h-5 px-1 rounded-full bg-gold text-outline text-xs font-bold grid place-items-center font-sans" aria-label={`${fresh} new`}>{fresh}</span>}
            </button>
          ))}
        </nav>
      )}
      <Sheet open={opts} onClose={() => setOpts(false)} title="Settings">
        <Prefs />
        {!g && <button className="btn w-full mt-4" onClick={async () => { await act('leave'); localStorage.removeItem(`abyss:${v.room}`); go('/'); }}>Leave this ship</button>}
      </Sheet>
    </Shell>
  );
}

/** The host lets a new device back into a dropped berth, or not. */
function ClaimPrompt({ seat, name }: { seat: string; name: string }) {
  const o = useOrder();
  return (
    <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} role="alertdialog" aria-labelledby={`claim-${seat}`} className="plate plate-lit flex flex-col gap-2 px-3 py-2.5 mb-4">
      <span id={`claim-${seat}`} className="display text-xl leading-tight">{name} wants their seat back</span>
      <span className="text-sm text-mute">A new phone asks for this berth. Allow it only if it is really them.</span>
      <div className="grid grid-cols-2 gap-2">
        <button className="btn btn-gold" disabled={o.busy} onClick={() => void o.send('claim', { seat, allow: true })}>Allow</button>
        <button className="btn" disabled={o.busy} onClick={() => void o.send('claim', { seat, allow: false })}>Deny</button>
      </div>
      {o.err && <p role="alert" className="warn text-sm">{o.err}</p>}
    </motion.div>
  );
}

/** Buzz the phone when the table starts waiting on this sailor. */
function useBuzz(v: View) {
  const waiting = !!v.me && !!v.game?.awaiting.includes(v.me);
  const was = useRef(false);
  useEffect(() => { if (waiting && !was.current) { navigator.vibrate?.([60, 40, 60]); sfx.tick(); } was.current = waiting; }, [waiting]);
}

// ---------- lobby ----------

/** Sends the boarding link to a crewmate who is not in the room with the TV. */
function Invite({ room }: { room: string }) {
  const [said, setSaid] = useState('');
  const url = `${location.origin}/${room}`;
  const share = async () => {
    try {
      if (navigator.share) return void await navigator.share({ title: 'ABYSS', text: `Board ship ${room}`, url });
      await navigator.clipboard.writeText(url); setSaid('Link copied.');
    } catch (e) { if ((e as Error).name !== 'AbortError') setSaid(`Share failed. The code is ${room}.`); }
  };
  return <p className="flex items-center justify-between gap-3 mt-1"><button className="btn min-h-11 text-sm" onClick={() => void share()}>Invite a sailor</button><span role="status" className="text-sm text-mute">{said}</span></p>;
}

function Lobby({ v }: { v: View }) {
  const o = useOrder();
  const me = v.players.find(p => p.id === v.me)!;
  const host = v.host === v.me;
  const set = (s: object) => o.send('settings', { settings: s });
  const n = v.players.length;
  const notReady = v.players.filter(p => !p.ready && p.id !== v.host);
  const [rules, setRules] = useState(false);
  return (
    <div className="flex flex-col gap-6">
      <section>
        <Heading kicker="choose your insignia">Your emblem</Heading>
        <div className="grid grid-cols-6 gap-2 mt-3">
          {Array.from({ length: AVATARS }, (_, a) => {
            const taken = v.players.some(p => p.avatar === a && p.id !== me.id);
            return <motion.button key={a} whileTap={{ scale: .9 }} disabled={taken} onClick={() => o.send('avatar', { avatar: a })} aria-pressed={me.avatar === a} aria-label={`Emblem ${a + 1}${taken ? ', taken' : ''}`}
              className={`aspect-square medal ${me.avatar === a ? 'medal-bronze drop-shadow-[0_0_10px_rgb(242_198_109/.9)]' : 'medal-abyss'} p-1.5 ${taken ? 'opacity-25 grayscale' : ''}`}><Avatar n={a} className="w-full h-full" decorative /></motion.button>;
          })}
        </div>
      </section>
      {!host && <button className={`btn stamp ${me.ready ? 'btn-gold' : ''}`} onClick={() => o.send('ready', { ready: !me.ready })}>{me.ready ? 'Ready to sail ✓' : 'Mark me ready'}</button>}
      <section className="panel p-4 flex flex-col gap-1.5">
        <span className="label">{MAPS[v.settings.map].name} · {n} aboard</span>
        <p className="text-lg">{crewText(n)}</p>
        <p className="text-gold leading-tight">The TV never shows who is who. Your faction arrives on this phone only.</p>
        <Invite room={v.room} />
      </section>
      <button className="btn" onClick={() => setRules(true)}>How to play</button>
      <Sheet open={rules} onClose={() => setRules(false)} title="How to play"><Rules map={v.settings.map} crew={n} /></Sheet>
      {host ? (
        <section className="panel p-4 flex flex-col gap-4">
          <Heading kicker="the expedition briefing">You are the host</Heading>
          <div className="grid grid-cols-2 gap-2">
            {(Object.keys(MAPS) as MapId[]).map(id => (
              <button key={id} className={`btn flex-col !items-start text-left py-2 h-auto ${v.settings.map === id ? 'btn-solid' : ''}`} onClick={() => set({ map: id })} aria-pressed={v.settings.map === id}>
                <span>{MAPS[id].name}</span><span className="font-sans text-xs opacity-80">{MAPS[id].players[0]} to {MAPS[id].players[1]} sailors</span>
              </button>
            ))}
          </div>
          <label className="flex items-center justify-between">Berths
            <span className="flex items-center gap-2">
              <button className="btn min-h-10 w-10 px-0" onClick={() => set({ seats: v.settings.seats - 1 })} disabled={v.settings.seats <= Math.max(MIN_PLAYERS, n)} aria-label="Fewer berths">−</button>
              <span className="display text-2xl tnum w-8 text-center">{v.settings.seats}</span>
              <button className="btn min-h-10 w-10 px-0" onClick={() => set({ seats: v.settings.seats + 1 })} disabled={v.settings.seats >= MAX_PLAYERS} aria-label="More berths">+</button>
            </span>
          </label>
          {([['characters', 'Deal character cards'], ['tutorial', 'Tutorial hints'], ['secretBallot', 'House rule: never show who fired in a mutiny'], ['quickContinue', 'House rule: half the crew can tap Continue to skip a pause']] as const).map(([k, t]) => (
            <label key={k} className="flex items-center justify-between gap-4 min-h-11">{t}<input type="checkbox" className="toggle" checked={!!v.settings[k]} onChange={e => set({ [k]: e.target.checked })} /></label>
          ))}
          <ul className="flex flex-col gap-2">
            {v.players.filter(p => p.id !== me.id).map(p => (
              <li key={p.id} className={`plate ${p.ready ? '' : 'opacity-80'} flex items-center gap-3 pl-2`}><Token p={p} className="w-8 h-8" /><span className="flex-1">{p.name} <span className={`text-sm ${p.ready ? 'text-[#7FE3A6]' : 'text-mute'}`}>{p.ready ? 'ready' : 'not ready'}</span></span>
                <button className="text-sm underline text-mute min-h-11 px-2" onClick={() => o.send('kick', { target: p.id })} aria-label={`Put ${p.name} ashore`}>Put ashore</button></li>
            ))}
          </ul>
          <button className="btn stamp" disabled={o.busy || n < MIN_PLAYERS || notReady.length > 0} onClick={() => o.send('start')}>
            {n < MIN_PLAYERS ? `Need ${MIN_PLAYERS - n} more` : notReady.length ? `Waiting on ${notReady.map(p => p.name).join(', ')}` : 'Raise anchor'}
          </button>
        </section>
      ) : <p className="text-mute text-center">{nameOf(v, v.host)} chooses the voyage and raises anchor.</p>}
      {o.err && <p role="alert" className="warn">{o.err}</p>}
    </div>
  );
}

// ---------- secret reveal ----------

function RoleCard({ s, v }: { s: S; v: View }) {
  const f = roleFaction(s.role);
  return (
    <div className="panel panel-lit p-5 pt-6 flex flex-col items-center text-center gap-3" style={{ backgroundImage: `radial-gradient(ellipse at 50% 0%, ${FACTION[f].color}AA, transparent 70%), linear-gradient(180deg, #10242B, #050E12)` }}>
      <span className="medal w-32 h-32" style={{ background: `radial-gradient(circle at 35% 30%, ${FACTION[f].ink}, ${FACTION[f].color} 60%)`, color: '#F1E9D7' }}><FactionSigil faction={f} className="w-24" /></span>
      <span className="label mt-2">You are</span>
      <h2 className="display text-4xl" style={{ color: FACTION[f].ink }}>{s.role === 'leader' ? 'The Cult Leader' : s.role === 'cultist' ? 'A Cultist' : `A ${ROLE_NAME[s.role]}`}</h2>
      <Divider className="w-48" />
      <p className="text-lg">{FACTION[f].goal}</p>
      <p className="text-mute">{s.role === 'leader' ? 'You alone perform the Cult\'s rituals. Converts will learn who you are. If you are fed to the Kraken, the Cult wins. Leaping overboard wins nothing.' : FACTION[f].how}</p>
      {s.startRole === 'pirate' && <div className="w-full border-t border-trim/30 pt-3"><span className="label">Your fellow Pirates</span><p className="display text-2xl">{s.pirates.length ? s.pirates.map(id => nameOf(v, id)).join(', ') : 'You sail alone.'}</p></div>}
      {s.role === 'cultist' && !s.cult.length && <p className="text-mute border-t border-trim/30 pt-3">You serve the Cult, but you do not know its Leader.</p>}
      {s.cult.length > 0 && <div className="w-full border-t border-trim/30 pt-3"><span className="label">{s.role === 'leader' ? 'Your converts' : 'Your master'}</span><p className="display text-2xl">{s.cult.map(id => nameOf(v, id)).join(', ')}</p></div>}
      {s.startRole !== s.role && <p className="cultink">You began as a {ROLE_NAME[s.startRole]}. The deep has claimed you.</p>}
    </div>
  );
}

function CharacterCard({ id, used }: { id: string; used?: boolean }) {
  const c = CHARACTER[id];
  return (
    <div className="parchment rounded-sm p-4 flex gap-4 items-center">
      <CharacterArt id={id} className="w-24 shrink-0 text-ink" />
      <div>
        <h3 className="display text-2xl leading-tight">{c.name}</h3>
        <p className="hand text-lg text-brown leading-tight">{c.epithet}</p>
        <p className="mt-1">{c.text}</p>
        <p className="text-sm text-brown mt-1">{c.timing}{used ? ' · Revealed' : ''}{c.reusable ? '' : ' · One use'}</p>
      </div>
    </div>
  );
}

/** Hold to look: keeps a faction off the screen when someone glances over. */
function Gathering({ v, s }: { v: View; s: S }) {
  const [open, setOpen] = useState(false);
  const [seen, setSeen] = useState(false);
  const o = useOrder();
  return (
    <div className="flex flex-col gap-5">
      <Heading kicker="for your eyes only" className="text-center [&>svg]:mx-auto">Your secret</Heading>
      <p className="text-center text-mute">Shield the screen, then press and hold the seal.{s.character ? ' Your character card is below it.' : ''}</p>
      {/* kept short so a swipe beside or below it still scrolls to the character card */}
      <button className="relative select-none touch-none rounded-sm min-h-[260px] mx-auto w-full max-w-xs"
        onPointerDown={() => { setOpen(true); setSeen(true); sfx.card(); }} onPointerUp={() => setOpen(false)} onPointerLeave={() => setOpen(false)} onPointerCancel={() => setOpen(false)} onContextMenu={e => e.preventDefault()}
        onKeyDown={e => { if (e.key === ' ' || e.key === 'Enter') { setOpen(o => !o); setSeen(true); } }} aria-label="Hold to reveal your faction">
        <AnimatePresence mode="wait">
          {open ? <motion.div key="in" initial={{ rotateY: 90 }} animate={{ rotateY: 0 }} exit={{ rotateY: 90 }} transition={{ duration: .25 }}><RoleCard s={s} v={v} /></motion.div>
            : <motion.div key="out" initial={{ rotateY: -90 }} animate={{ rotateY: 0 }} exit={{ rotateY: -90 }} transition={{ duration: .25 }}
              className="parchment rounded-sm min-h-[260px] grid place-items-center relative overflow-hidden">
              <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 w-full h-full" aria-hidden><path d="M0 0L50 52L100 0" fill="none" stroke="#7A5C45" strokeOpacity=".5" strokeWidth=".6" /><path d="M0 100L42 48M100 100L58 48" stroke="#7A5C45" strokeOpacity=".3" strokeWidth=".4" /></svg>
              <div className="relative flex flex-col items-center gap-3"><Seal className="w-24 drop-shadow-lg" decorative /><span className="display text-2xl text-ink flex items-center gap-2"><span className="key text-lg">Hold</span> to break the seal</span></div></motion.div>}
        </AnimatePresence>
      </button>
      {s.character && <><h3 className="label">Your character</h3><CharacterCard id={s.character} /></>}
      {s.acked ? <p className="text-center text-mute">Waiting for the rest of the crew.</p>
        : <button className="btn stamp" disabled={!seen || o.busy} onClick={() => o.send('ack')}>{seen ? 'I have seen it' : 'Look first'}</button>}
    </div>
  );
}

// ---------- orders ----------

function Orders({ v, g, s }: { v: View; g: G; s: S }) {
  const me = v.me!;
  const o = useOrder();
  const meP = v.players.find(p => p.id === me)!;
  const n = (id: string | null | undefined) => nameOf(v, id);
  if (v.phase === 'gathering') return <Gathering v={v} s={s} />;
  if (v.phase === 'over') return <Over v={v} g={g} s={s} />;
  if (!meP.alive) return <Drowned meP={meP} s={s} v={v} />;
  const host = v.host === me;
  const stuck = g.awaiting.length > 0 && g.awaiting.every(id => !v.players.find(p => p.id === id)?.connected);
  return (
    <div className="flex flex-col gap-5">
      <section className={`panel p-3 pt-5 sm:p-4 ${g.awaiting.includes(me) ? 'panel-lit' : ''}`}>
        {g.awaiting.includes(me) && <span className="tag absolute -top-6 right-2 bg-gold text-outline">Your order</span>}
        {g.hold ? <Breather v={v} g={g} o={o} /> : <Phase v={v} g={g} s={s} o={o} />}
        {o.err && <p role="alert" className="warn mt-3">{o.err}</p>}
      </section>
      {!g.hold && <Ability v={v} s={s} />}
      {host && stuck && <button className="btn" onClick={() => o.send('nudge')}>Hurry absent sailors ({g.awaiting.map(n).join(', ')})</button>}
      {meP.tongueless && <p className="warn text-center">Your tongue is gone. Sounds and gestures only.</p>}
      {!g.awaiting.includes(me) && <><div className="parchment folds rounded-[2px] p-1"><Board map={g.map} path={g.path} used={g.used} lastColor={lastColor(g)} className="w-full max-h-[48vh]" /></div>
        <DeckCounts map={g.map} deck={g.deck} discard={g.discard} /></>}
    </div>
  );
}

type O = ReturnType<typeof useOrder>;
const lastColor = (g: G) => { const e = [...g.log].reverse().find(e => e.k === 'sail'); return e?.k === 'sail' ? e.card.color : undefined; };

function Phase({ v, g, s, o }: { v: View; g: G; s: S; o: O }) {
  const me = v.me!;
  const n = (id: string | null | undefined) => nameOf(v, id);
  const cap = g.captain === me;
  // the mutiny's deadline lingers after its reveal, so read the clock of the phase we are in
  const secs = useCountdown(v.phase === 'mutiny' ? g.mutiny?.until : g.pending?.until);
  switch (v.phase) {
    case 'appoint': return cap ? <Appoint v={v} s={s} o={o} /> : <Wait title={`${n(g.captain)} is choosing officers`} text="Argue for the crew you trust." />;
    case 'loyalty': return cap ? <Wait title="They are deciding your fate" text="The Captain never votes on their own mutiny." /> : <Guns v={v} g={g} s={s} o={o} />;
    case 'mutiny': return <><Wait title={g.mutiny?.result?.success && !g.mutiny.overturned ? 'Mutiny!' : 'The crew holds'} text={`${g.mutiny?.result?.total} guns of ${g.threshold}.${secs ? ` ${secs}s` : ''}`} /><Ballot v={v} g={g} /></>;
    case 'tiebreak': return g.tie!.chooser === me ? (
      <Pick title="A tie for command" text="These mutineers tied for most guns. Strike one out; the last one standing takes command." ids={g.tie!.tied} v={v} onPick={id => o.send('tie', { target: id })} busy={o.busy} />
    ) : <Wait title="A tie for command" text={`${g.tie!.tied.map(n).join(', ')} tied for most guns. ${n(g.tie!.chooser)} strikes one out.`} />;
    case 'navigate': return s.hand ? <Hand v={v} g={g} s={s} o={o} /> : <Silence v={v} g={g} filed={s.filed} />;
    case 'logbook': return s.logbook ? <Steer s={s} o={o} /> : <Wait title={`${n(g.navigator)} holds the logbook`} text="No words, no signals until the course is revealed." />;
    case 'emergency': return cap ? <Pick title="Man overboard" text="Press a sailor into service as emergency Navigator. Off-duty sailors may serve." ids={s.emergency} v={v} onPick={id => o.send('emergency', { target: id })} busy={o.busy} />
      : <Wait title="Man overboard" text={`${n(g.captain)} names an emergency Navigator.`} />;
    case 'reveal': return cap ? (
      <div className="flex flex-col gap-4">
        <Logbook slots={[{ hidden: true, caption: 'the course' }]} note="sealed" />
        <button className="btn btn-blood" disabled={o.busy} onClick={() => o.send('reveal')}>Break the seal and reveal</button>
      </div>) : <Wait title="The logbook returns" text={`${n(g.captain)} is about to reveal the course.`} />;
    case 'resolve': return <Resolve v={v} g={g} s={s} o={o} secs={secs} />;
    default: return <Wait title="The ship sails on" text="" />;
  }
}

/** Who held how many guns, as on the TV; the secret-ballot house rule leaves only the total. */
function Ballot({ v, g }: { v: View; g: G }) {
  const m = g.mutiny, commits = m?.result?.commits;
  if (!m || !commits) return m?.result ? <p className="text-center text-mute -mt-2">Secret ballot: nobody sees who fired.</p> : null;
  return (
    <ul className="flex flex-col gap-1.5 -mt-2" aria-label="Guns in each fist">
      {v.players.filter(p => m.voted.includes(p.id)).sort((a, b) => (commits[b.id] ?? 0) - (commits[a.id] ?? 0)).map(p => {
        const k = commits[p.id] ?? 0;
        return (
          <li key={p.id} className="plate flex items-center gap-3 px-2 py-1.5">
            <Token p={p} className="w-8 h-8" /><span className="display text-lg flex-1 min-w-0 truncate">{p.name}</span>
            <span className={`min-w-10 h-10 px-1.5 rounded-full grid place-items-center display text-xl tnum medal ${k ? 'medal-blood' : 'medal-bone'}`} aria-label={`${k} gun${k === 1 ? '' : 's'}`}>{k}{m.doubled.includes(p.id) ? '×2' : ''}</span>
          </li>
        );
      })}
    </ul>
  );
}

function Breather({ v, g, o }: { v: View; g: G; o: O }) {
  const hold = g.hold!, last = g.log.at(-1), mine = hold.done.includes(v.me!);
  const need = Math.ceil(v.players.filter(p => p.alive).length / 2);
  return (
    <div className="text-center py-4 flex flex-col items-center gap-3">
      <span className="label">All eyes on the chart</span>
      <motion.h2 key={g.log.length} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="display text-2xl leading-tight">{last ? narrate(v, last) : 'Steady as she goes'}</motion.h2>
      <Divider className="w-40" />
      <BreatherBar hold={hold} need={v.settings.quickContinue ? need : undefined} />
      {v.settings.quickContinue && <button className="btn stamp w-full" disabled={mine || o.busy} onClick={() => o.send('continue')}>{mine ? 'Waiting on the crew' : 'Continue'}</button>}
    </div>
  );
}

const Wait = ({ title, text }: { title: string; text: string }) => (
  <div className="text-center py-6 flex flex-col items-center gap-3"><CompassRose className="w-20 text-gold spin-slow" paper="#0B1D24" decorative /><h2 className="display text-3xl leading-tight">{title}</h2><Divider className="w-40" />{text && <p className="text-mute text-lg">{text}</p>}<span className="label">wait for your orders</span></div>
);

function Pick({ title, text, ids, v, onPick, busy, confirm }: { title: string; text: string; ids: string[]; v: View; onPick: (id: string) => void; busy: boolean; confirm?: string }) {
  const [sel, setSel] = useState<string | null>(null);
  return (
    <div className="flex flex-col gap-3">
      <h2 className="display text-3xl">{title}</h2><p className="text-mute">{text}</p>
      <ul className="flex flex-col gap-2" role="radiogroup" aria-label={title}>
        {ids.map(id => { const p = v.players.find(x => x.id === id)!; return (
          <li key={id}><button role="radio" aria-checked={sel === id} onClick={() => setSel(id)} className={`plate w-full flex items-center gap-3 px-3 min-h-14 ${sel === id ? 'plate-lit' : ''}`}>
            <Token p={p} className="w-10 h-10" /><span className="display text-xl flex-1 min-w-0 truncate text-left">{p.name}</span>{p.offDuty && <span className="text-sm text-mute italic shrink-0">off duty</span>}
            {sel === id && <motion.span initial={{ scale: 2, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}><Seal className="w-9" decorative /></motion.span>}
          </button></li>); })}
      </ul>
      <button className="btn stamp" disabled={!sel || busy} onClick={() => sel && onPick(sel)}>{confirm ?? 'Confirm'}{sel ? `: ${nameOf(v, sel)}` : ''}</button>
    </div>
  );
}

function Appoint({ v, s, o }: { v: View; s: S; o: O }) {
  const [lt, setLt] = useState<string | null>(null);
  const [nav, setNav] = useState<string | null>(null);
  const pool = v.players.filter(p => p.alive && p.id !== v.me);
  const solo = pool.length === 1;
  const ok = (id: string) => s.eligible.includes(id);
  return (
    <div className="flex flex-col gap-3">
      <Heading kicker="captain's orders">Appoint your officers</Heading>
      <p className="text-mute">{solo ? 'Only one sailor is left to take the logbook.' : 'Tap Lieut. on one sailor and Nav. on another. Off-duty sailors may not serve.'}</p>
      {!solo && <div className="grid grid-cols-2 gap-2">
        {([['Lieutenant', lt], ['Navigator', nav]] as const).map(([post, id]) => (
          <div key={post} className={`plate px-2.5 py-1.5 min-w-0 ${id ? 'plate-lit' : ''}`}><span className="label block">{post}</span><span className={`display text-lg block truncate ${id ? '' : 'text-mute'}`}>{id ? nameOf(v, id) : 'not chosen'}</span></div>
        ))}
      </div>}
      <ul className="flex flex-col gap-1.5">
        {pool.map(p => (
          <li key={p.id} className={`plate flex items-center gap-2 pl-2 pr-1.5 py-1.5 min-h-14 ${lt === p.id || nav === p.id ? 'plate-lit' : ''} ${ok(p.id) || solo ? '' : 'opacity-45'}`}>
            <Token p={p} className="w-8 h-8" />
            <span className="flex-1 min-w-0"><span className="display text-lg block truncate leading-tight">{p.name}</span>{!ok(p.id) && !solo && <span className="block text-xs italic text-mute">{p.offDuty ? 'off duty' : 'barred this round'}</span>}</span>
            {!solo && <button disabled={!ok(p.id)} onClick={() => { setLt(lt === p.id ? null : p.id); if (nav === p.id) setNav(null); }} aria-pressed={lt === p.id} aria-label={`${p.name} as Lieutenant`} className={`btn min-h-11 w-16 !px-0 text-sm shrink-0 ${lt === p.id ? 'btn-solid' : ''}`}>Lieut.</button>}
            <button disabled={!ok(p.id) && !solo} onClick={() => { setNav(nav === p.id ? null : p.id); if (lt === p.id) setLt(null); }} aria-pressed={nav === p.id} aria-label={`${p.name} as Navigator`} className={`btn min-h-11 w-16 !px-0 text-sm shrink-0 ${nav === p.id ? 'btn-gold' : ''}`}>Nav.</button>
          </li>
        ))}
      </ul>
      <button className="btn stamp" disabled={o.busy || !nav || (!solo && !lt)} onClick={() => o.send('appoint', { lieutenant: lt, navigator: nav })}>{!nav || (!solo && !lt) ? `Choose ${!solo && !lt ? 'a Lieutenant' : 'a Navigator'}` : 'Announce the team'}</button>
    </div>
  );
}

function Guns({ v, g, s, o }: { v: View; g: G; s: S; o: O }) {
  const me = v.players.find(p => p.id === v.me)!;
  const [n, setN] = useState(0);
  if (s.commit !== null) return <Wait title={s.commit ? `${s.commit} gun${s.commit > 1 ? 's' : ''} in your fist` : 'Empty fist'} text={`${g.mutiny!.voted.length} of ${v.players.filter(p => p.alive && p.id !== g.captain).length} have decided. The reveal comes together.`} />;
  return (
    <div className="flex flex-col gap-4">
      <Heading kicker="the crew is watching">A question of loyalty</Heading>
      <p className="text-mute">Captain {nameOf(v, g.captain)} chose {nameOf(v, g.lieutenant)} and {nameOf(v, g.navigator)}. Mutiny needs {g.threshold} guns. Guns in a successful mutiny are spent; the top gun takes command.</p>
      <p className="label text-center">Guns in your fist</p>
      <div className="flex justify-center gap-3 pb-2" role="radiogroup" aria-label="Guns to commit">
        {Array.from({ length: me.guns + 1 }, (_, k) => (
          <motion.button key={k} role="radio" aria-checked={n === k} whileTap={{ scale: .9 }} animate={{ y: n === k ? -4 : 0 }} onClick={() => { setN(k); sfx.gun(); }}
            className={`w-16 h-16 rounded-full display text-3xl medal ${n === k ? (k ? 'medal-blood' : 'medal-abyss') + ' drop-shadow-[0_0_10px_rgb(242_198_109/.9)]' : 'medal-bone'}`}>{k}</motion.button>
        ))}
      </div>
      <p className="text-center display text-lg text-gold -mt-1">{n ? 'you stand against the captain' : 'you stand with the captain'}</p>
      <button className={`btn stamp ${n ? '' : 'btn-solid'}`} disabled={o.busy} onClick={() => o.send('commit', { guns: n })}>{n ? `Commit ${n} gun${n > 1 ? 's' : ''}` : 'Stay loyal'}</button>
    </div>
  );
}

function Hand({ v, g, s, o }: { v: View; g: G; s: S; o: O }) {
  const [sink, setSink] = useState<number | null>(null);
  if (s.filed) return <Silence v={v} g={g} filed />;
  const hand = s.hand!;
  const sunk = hand.find(c => c.id === sink), kept = hand.find(c => c.id !== sink);
  return (
    <div className="flex flex-col gap-4">
      <h2 className="display text-3xl">{g.captain === v.me ? 'Captain' : 'Lieutenant'}: choose a card to sink</h2>
      <p className="text-mute">Tap the card to <b className="text-[#FF9A8C]">sink</b> into the Deep Sea. The other goes face down <b className="text-gold">into the logbook</b>. Say nothing, signal nothing.</p>
      <Logbook title="Your draw" note={sink === null ? 'tap one to sink' : undefined} slots={hand.map(c => ({ card: c, fate: sink === null ? undefined : sink === c.id ? 'sink' : 'keep', onClick: () => { setSink(c.id); sfx.card(); }, caption: sink === null ? DIR[c.color] : sink === c.id ? 'to the Deep Sea' : 'to the logbook' }))} />
      {sunk && kept && <Fates sunk={sunk} kept={kept} keep="to the logbook" />}
      <button className="btn stamp" disabled={sink === null || o.busy} onClick={() => o.send('keep', { discard: sink })}>{sunk && kept ? `Sink ${DIR[sunk.color]}, file ${DIR[kept.color]}` : 'Tap a card to sink'}</button>
    </div>
  );
}

const TOWARD = { yellow: 'toward the Kraken', red: 'toward Crimson Cove', blue: 'toward Bluewater Bay' } as const;
type NC = NonNullable<S['hand']>[number];
const TINT = { red: '#FF9A8C', blue: '#7FD6D6', yellow: '#E8C27A' } as const;
/** The choice in words and colour, so nobody confirms the wrong card. */
const Fates = ({ sunk, kept, keep }: { sunk: NC; kept: NC; keep: string }) => (
  <div className="grid grid-cols-2 gap-2 text-center" aria-live="polite">
    <p className="plate !border-[#E2655A] px-2 py-2"><span className="label block !text-[#FF9A8C]">sinks</span><span className="display text-xl" style={{ color: TINT[sunk.color] }}>{DIR[sunk.color]}</span><span className="block text-xs text-mute">{CARD_NAME[sunk.action]} · gone to the Deep Sea</span></p>
    <p className="plate plate-lit px-2 py-2"><span className="label block !text-gold">{keep}</span><span className="display text-xl" style={{ color: TINT[kept.color] }}>{DIR[kept.color]}</span><span className="block text-xs text-mute">{CARD_NAME[kept.action]} · {TOWARD[kept.color]}</span></p>
  </div>
);

function Silence({ v, g, filed }: { v: View; g: G; filed?: boolean }) {
  return <Wait title={filed ? 'Your card is filed' : 'Silence on deck'} text={`${nameOf(v, g.captain)}${g.lieutenant ? ` and ${nameOf(v, g.lieutenant)}` : ''} are choosing cards. Officers may not speak or signal until the course is revealed.`} />;
}

function Steer({ s, o }: { s: S; o: O }) {
  const [sink, setSink] = useState<number | null>(null);
  const [jump, setJump] = useState(false);
  const book = s.logbook!, sunk = book.find(c => c.id === sink), kept = book.find(c => c.id !== sink);
  return (
    <div className="flex flex-col gap-4">
      <h2 className="display text-3xl">Navigator: set the course</h2>
      <p className="text-mute">Tap a card to <b className="text-[#FF9A8C]">sink</b> it. The other <b className="text-gold">sails the ship</b>. You cannot tell who filed which.</p>
      <Logbook note={sink === null ? 'tap one to sink' : undefined} slots={book.map(c => ({ card: c, fate: sink === null ? undefined : sink === c.id ? 'sink' : 'keep', onClick: () => { setSink(c.id); sfx.card(); }, caption: sink === null ? DIR[c.color] : sink === c.id ? 'to the Deep Sea' : `sail ${DIR[c.color]}` }))} />
      {sunk && kept && <Fates sunk={sunk} kept={kept} keep="the ship sails" />}
      <button className="btn stamp" disabled={sink === null || o.busy} onClick={() => o.send('steer', { discard: sink })}>{sunk && kept ? `Sink ${DIR[sunk.color]}, sail ${DIR[kept.color]}` : 'Tap a card to sink'}</button>
      {!jump ? <button className="btn !border-[#E2655A] !text-[#FF9A8C]" onClick={() => setJump(true)}>Refuse command…</button> : (
        <div ref={intoView} className="plate !border-[#E2655A] p-4 flex flex-col gap-3 scroll-mb-24">
          <p>Leap overboard: both cards sink, you are out of the game, and you may not speak or reveal anything. You still win if your faction wins.{s.role === 'leader' ? ' The Cult does not win by your leap.' : ''}</p>
          <div className="grid grid-cols-2 gap-2"><button className="btn" onClick={() => setJump(false)}>Stay aboard</button><button className="btn btn-blood" disabled={o.busy} onClick={() => o.send('jump')}>Leap</button></div>
        </div>
      )}
    </div>
  );
}

function Resolve({ v, g, s, o, secs }: { v: View; g: G; s: S; o: O; secs: number | null }) {
  const me = v.me!, p = g.pending;
  const others = v.players.filter(x => x.alive && x.id !== me).map(x => x.id);
  if (!p) return <Wait title="The ship sails on" text="" />;
  if (p.k === 'ritual') return <Rite v={v} s={s} o={o} ritual={p.ritual!} secs={secs} />;
  if (p.by !== me) return <Wait title={p.k in MAP_ACTION ? MAP_ACTION[p.k as keyof typeof MAP_ACTION].name : p.k.startsWith('mermaid') ? 'The Mermaid' : 'The Telescope'} text={`${nameOf(v, p.by)} is deciding.`} />;
  if (p.k === 'mermaid-look' || p.k === 'telescope-look') {
    const last = [...s.notes].reverse().find(x => x.k === (p.k === 'mermaid-look' ? 'mermaid' : 'telescope'));
    const cards = last?.k === 'mermaid' ? last.cards : last?.k === 'telescope' ? [last.card] : [];
    return (
      <div className="flex flex-col gap-4">
        <h2 className="display text-3xl">{p.k === 'mermaid-look' ? 'The Mermaid\'s song' : 'Through the Telescope'}</h2>
        <p className="text-mute">{p.k === 'mermaid-look' ? 'The last cards sunk into the Deep Sea. Tell the crew what you saw, or lie.' : 'The top card of the deck. Leave it, or sink it into the Deep Sea.'}</p>
        <div className="flex gap-3 justify-center">{cards.map(c => <Card key={c.id} card={c} small={cards.length > 1} />)}{!cards.length && <p>The Deep Sea is empty.</p>}</div>
        {p.k === 'mermaid-look' ? <button className="btn btn-solid" onClick={() => o.send('look')}>Close your eyes</button> : (
          <div className="grid grid-cols-2 gap-2"><button className="btn btn-solid" onClick={() => o.send('look', { sink: false })}>Leave it</button><button className="btn btn-blood" onClick={() => o.send('look', { sink: true })}>Sink it</button></div>
        )}
      </div>
    );
  }
  const what = p.k in MAP_ACTION ? MAP_ACTION[p.k as keyof typeof MAP_ACTION] : { name: CARD_NAME[p.k as 'mermaid'], text: p.k === 'mermaid' ? 'Choose who hears the Mermaid: they see the last three sunk cards.' : 'Choose who looks through the Telescope at the top card.' };
  return <Pick title={what.name} text={what.text} ids={others} v={v} busy={o.busy} confirm={p.k === 'feed' ? 'Feed them to the Kraken' : 'Choose'} onPick={id => o.send('target', { target: id })} />;
}

/** Everyone sees a ritual screen for the same time, so the Leader's phone looks like any other. */
function Rite({ v, s, o, ritual, secs }: { v: View; s: S; o: O; ritual: 'conversion' | 'stash' | 'cultsearch'; secs: number | null }) {
  const [gifts, setGifts] = useState<Record<string, number>>({});
  const leading = s.role === 'leader' && v.players.find(p => p.id === v.me)?.alive;
  const total = Object.values(gifts).reduce((a, b) => a + b, 0);
  const head = <div className="flex flex-col items-center text-center gap-2"><RitualArt ritual={ritual} className="w-24 cultink" decorative /><h2 className="display text-3xl">{RITUAL[ritual].name}</h2><p className="text-mute">{RITUAL[ritual].text}</p>{!!secs && <p className="display text-2xl tnum">{secs}s</p>}</div>;
  if (!leading) return <div className="flex flex-col gap-4">{head}<p className="text-center">Keep your phone low and your face still. The Cult works in silence.</p></div>;
  if (ritual === 'conversion') return (
    <div className="flex flex-col gap-4">{head}
      {s.choice ? <p className="text-center cultink">{nameOf(v, s.choice as string)} will be claimed when the ritual ends.</p> : null}
      <Pick title="Claim a soul" text="Searched and flogged sailors cannot be claimed." ids={s.convertible} v={v} busy={o.busy} confirm="Convert" onPick={id => o.send('ritual', { choice: id })} />
    </div>);
  if (ritual === 'stash') return (
    <div className="flex flex-col gap-3">{head}
      <ul className="flex flex-col gap-2">{v.players.filter(p => p.alive).map(p => (
        <li key={p.id} className="flex items-center gap-3"><Token p={p} className="w-8 h-8" /><span className="flex-1">{p.name}</span>
          <button className="btn min-h-10 w-10 px-0" disabled={!gifts[p.id]} aria-label={`One gun fewer for ${p.name}`} onClick={() => setGifts(g => ({ ...g, [p.id]: (g[p.id] ?? 0) - 1 }))}>−</button>
          <span className="display text-xl w-6 text-center tnum">{gifts[p.id] ?? 0}</span>
          <button className="btn min-h-10 w-10 px-0" disabled={total >= 3} aria-label={`One more gun for ${p.name}`} onClick={() => setGifts(g => ({ ...g, [p.id]: (g[p.id] ?? 0) + 1 }))}>+</button></li>
      ))}</ul>
      <button className="btn btn-gold" disabled={o.busy || !total} onClick={() => o.send('ritual', { choice: Object.fromEntries(Object.entries(gifts).filter(([, n]) => n > 0)) })}>Hide {total} gun{total === 1 ? '' : 's'}</button>
      {s.choice ? <p className="text-center cultink">Your gifts are set. They arrive when the ritual ends.</p> : null}
    </div>);
  return <div className="flex flex-col gap-4">{head}<p className="text-center cultink">When the ritual ends, the faces of this navigation team will be shown to you in your secrets.</p></div>;
}

/** The card's play button when its timing fits. With `explain`, says why it cannot be played instead of vanishing. */
function Ability({ v, s, explain }: { v: View; s: S; explain?: boolean }) {
  const o = useOrder();
  const [open, setOpen] = useState(false);
  const [t, setT] = useState<string | null>(null);
  const def = s.character ? CHARACTER[s.character] : null;
  if (!def) return null;
  const targets = v.players.filter(p => p.id !== v.me && (def.target === 'crew' ? p.alive : def.target === 'armed-crew' ? p.alive && p.guns > 0 : def.target === 'silenced' ? p.alive && p.tongueless : def.target === 'drowned' ? !p.alive : false));
  const why = s.charRevealed && !def.reusable ? 'Already played.'
    : !def.phases.includes(v.phase) ? `Not now. ${def.timing}`
    : def.id === 'firebrand' && s.commit === null ? 'Commit your guns first, then play it.'
    : def.target !== 'none' && !targets.length ? `Nobody to play it on yet: it needs ${({ crew: 'a crew member', 'armed-crew': 'a sailor with a gun', silenced: 'a silenced sailor', drowned: 'a sailor who has left the ship' } as Record<string, string>)[def.target]}.`
    : null;
  if (why) return explain ? <p className="text-sm text-mute -mt-2">{why}</p> : null;
  return (
    <section className="panel p-3">
      {!open ? <button className="w-full flex items-center gap-3 text-left" onClick={() => setOpen(true)}><CharacterArt id={def.id} className="w-12 text-gold" decorative /><span className="flex-1"><span className="display text-xl block">Play the {def.name}</span><span className="text-sm text-mute">Reveals your character to everyone.</span></span><span className="key text-gold text-base">Tap</span></button> : (
        <div ref={intoView} className="flex flex-col gap-3 scroll-mb-24">
          <CharacterCard id={def.id} />
          {def.target !== 'none' && <div className="flex flex-wrap gap-2">{targets.map(p => <button key={p.id} className={`btn min-h-10 text-base ${t === p.id ? 'btn-solid' : ''}`} onClick={() => setT(p.id)}>{p.name}</button>)}</div>}
          <p className="text-sm text-mute">Everyone will see that you are the {def.name}. What you learn stays on your Secrets tab.{def.reusable ? '' : ' One use only.'}</p>
          <div className="grid grid-cols-2 gap-2">
            <button className="btn" onClick={() => setOpen(false)}>Not yet</button>
            {def.choices ? def.choices.map(c => <button key={c.id} className="btn btn-gold col-span-2" disabled={o.busy} onClick={async () => { if (await o.send('ability', { choice: c.id })) setOpen(false); }}>{c.label}</button>)
              : <button className="btn btn-gold" disabled={o.busy || (def.target !== 'none' && !t)} onClick={async () => { if (await o.send('ability', { target: t })) setOpen(false); }}>Reveal to all &amp; use</button>}
          </div>
          {o.err && <p role="alert" className="warn">{o.err}</p>}
        </div>
      )}
    </section>
  );
}

function Drowned({ meP, s, v }: { meP: View['players'][number]; s: S; v: View }) {
  return (
    <div className="panel ferry text-center p-5 flex flex-col items-center gap-4">
      <Kraken className="w-56 text-[#7FE3B8] opacity-80 drop-shadow-[0_0_14px_rgb(90_230_170/.5)]" paper="#0A201B" decorative />
      <span className="label !text-[#7FE3B8]">{v.game?.round ? `The Ferry of the Damned · watch ${v.game.round}` : 'The Ferry of the Damned'}</span>
      <h2 className="display text-3xl">{meP.fate === 'fed' ? 'You were fed to the Kraken' : 'You went over the rail'}</h2>
      <Divider className="w-44 !text-[#7FE3B8]" />
      <p className="display text-2xl line-through decoration-[#FF9A8C] decoration-[3px]">{meP.name}</p>
      <p className="text-mute">You may not speak or reveal your faction. If your faction wins, so do you.</p>
    </div>
  );
}

function Over({ v, g, s }: { v: View; g: G; s: S }) {
  const o = useOrder();
  const won = g.reveal!.winners.includes(v.me!);
  useEffect(() => { won ? sfx.victory() : sfx.defeat(); }, [won]);
  return (
    <div className="panel panel-lit flex flex-col items-center text-center gap-4 p-5">
      <span className="medal w-28 h-28" style={{ background: `radial-gradient(circle at 35% 30%, ${FACTION[g.result!.winner].ink}, ${FACTION[g.result!.winner].color} 60%)`, color: '#F1E9D7' }}><FactionSigil faction={g.result!.winner} className="w-20" /></span>
      <span className="label mt-2">The final voyage</span>
      <motion.h2 initial={{ scale: 1.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', damping: 12, delay: .3 }}
        className={`display text-5xl uppercase tracking-[.12em] ${won ? 'text-gold [text-shadow:0_0_20px_rgb(242_198_109/.7)]' : 'text-[#FF9A8C] [text-shadow:0_0_20px_rgb(216_52_44/.7)]'}`}>{won ? 'Victory' : 'Defeat'}</motion.h2>
      <Divider className="w-56" />
      <p className="text-lg">{FACTION[g.result!.winner].name} {g.result!.winner === 'cult' ? 'wins' : 'win'}. {g.result!.reason}</p>
      <p className="text-mute">You were {s.role === 'leader' ? 'the Cult Leader' : `a ${ROLE_NAME[s.role]}`}{s.startRole !== s.role ? `, once a ${ROLE_NAME[s.startRole]}` : ''}. Every allegiance is on the TV.</p>
      {v.host === v.me && <button className="btn stamp w-full" disabled={o.busy} onClick={() => o.send('rematch')}>Rematch: back to port</button>}
    </div>
  );
}

// ---------- secrets / chart / rules ----------

function noteText(v: View, n: NoteEntry): ReactNode {
  const p = (id: string) => nameOf(v, id);
  switch (n.k) {
    case 'cabin': return <>You searched {p(n.target)}: <FactionTag f={roleFaction(n.role)} label={ROLE_NAME[n.role]} /></>;
    case 'mermaid': return <>The Mermaid showed you: {n.cards.map(c => DIR[c.color]).join(', ') || 'nothing'}</>;
    case 'telescope': return <>Through the Telescope: {DIR[n.card.color]} ({CARD_NAME[n.card.action]}){n.sunk ? ', which you sank' : n.sunk === false ? ', which you left' : ''}</>;
    case 'cultsearch': return <>Your vision of the team: {n.seen.map(x => <span key={x.id} className="mr-1">{p(x.id)} <FactionTag f={roleFaction(x.role)} label={ROLE_NAME[x.role]} /></span>)}</>;
    case 'converted': return <>You were claimed by the Cult. Your master is {p(n.leader)}.</>;
    case 'convert': return <>You claimed {p(n.target)} for the Cult.</>;
    case 'gift': return <>{n.n} gun{n.n > 1 ? 's' : ''} appeared in your sea bag. Someone wants you armed.</>;
    case 'stashed': return <>You hid guns: {Object.entries(n.gifts).map(([id, k]) => `${p(id)} ${k}`).join(', ')}</>;
    case 'confess': return <>{p(n.target)} is not {FACTION[n.notA].one === 'Cult' ? 'of the Cult' : `a ${FACTION[n.notA].one}`}.</>;
    case 'dive': return <>On the sea floor: {n.cards.map(c => DIR[c.color]).join(', ') || 'nothing'}</>;
    case 'lookout': return <>Coming up next: {n.cards.map(c => DIR[c.color]).join(', then ')}</>;
    case 'bilge': return <>The Navigator sank: {DIR[n.card.color]} ({CARD_NAME[n.card.action]})</>;
    case 'grave': return <>{p(n.target)} was <FactionTag f={roleFaction(n.role)} label={ROLE_NAME[n.role]} /></>;
    case 'stars': return <>{n.pirates} Pirate{n.pirates === 1 ? '' : 's'} sailed from the harbour.</>;
  }
}

function Secrets({ v, g, s, hi }: { v: View; g: G; s: S; hi: number }) {
  const [show, setShow] = useState(false);
  return (
    <div className="flex flex-col gap-5">
      {show ? <RoleCard s={s} v={v} /> : <button className="btn" onClick={() => setShow(true)}>Show my faction</button>}
      {show && <button className="btn" onClick={() => setShow(false)}>Hide it</button>}
      {s.character && <CharacterCard id={s.character} used={s.charRevealed} />}
      {v.players.find(p => p.id === v.me)?.alive && (g.hold ? s.character && <p className="text-sm text-mute -mt-2">Wait for the pause to end.</p> : <Ability v={v} s={s} explain />)}
      <section className={hi ? 'order-first' : ''}>
        <h2 className="label mb-2">What you have learned</h2>
        {s.notes.length ? <ol className="flex flex-col gap-2">{s.notes.map((n, i) => ({ n, i })).reverse().map(({ n, i }) => { const isNew = i >= s.notes.length - hi; return (
          <li key={i} className={`plate px-3 py-2 ${isNew ? 'plate-lit' : ''}`}><span className="label block">Watch {n.round}{isNew && <span className="tag bg-gold text-outline ml-2 !text-[10px]">new</span>}</span>{noteText(v, n)}</li>); })}</ol>
          : <p className="text-mute">Nothing yet. Secrets you learn are kept here and only here.</p>}
      </section>
    </div>
  );
}

function Chart({ v, g }: { v: View; g: G }) {
  return (
    <div className="flex flex-col gap-4">
      <div className="parchment folds rounded-sm p-1 ring-2 ring-trim ring-offset-2 ring-offset-black"><Board map={g.map} path={g.path} used={g.used} lastColor={lastColor(g)} className="w-full max-h-[60vh]" /></div>
      <DeckCounts map={g.map} deck={g.deck} discard={g.discard} />
      <ul className="flex flex-col gap-1.5">
        {v.players.map(p => (
          <li key={p.id} className="plate flex items-center gap-2 text-sm px-2 py-1.5">
            <Token p={p} className="w-7 h-7" /><span className={`flex-1 ${p.alive ? '' : 'line-through text-mute'}`}>{p.name}</span>
            {p.resume.map((c, i) => <span key={i} className="w-3 h-4 rounded-[2px]" style={{ background: CARD_COLOR[c.color] }} title={DIR[c.color]} />)}
            <span className="text-mute tnum w-14 text-right">{p.guns} guns</span>
          </li>
        ))}
      </ul>
      <ol className="flex flex-col gap-1 text-sm text-mute">{g.log.slice(-12).reverse().map((e, i) => <li key={i}><span className="text-gold mr-2 tnum">{e.round}</span>{narrate(v, e)}</li>)}</ol>
    </div>
  );
}

