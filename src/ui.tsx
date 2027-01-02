import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { motion } from 'motion/react';
import qrcode from 'qrcode-generator';
import type { Faction, NavCard, View } from '../shared/engine';
import { Avatar, CardArt, FactionSigil, Seal } from './art';
import { FACTION, CARD_NAME, DIR } from './text';
import { usePrefs, setPrefs } from './prefs';
import { startAmbience, stopAmbience } from './sound';

export const CARD_COLOR = { red: '#A63D38', blue: '#1F7F80', yellow: '#C49A54' } as const;
/** Ink that stays legible on each card colour. */
export const CARD_INK = { red: '#F1E9D7', blue: '#F1E9D7', yellow: '#1E1A14' } as const;

/** Faction badge: sigil shape + name + colour, so colour is never the only cue. */
export const FactionTag = ({ f, label, className = '' }: { f: Faction; label?: string; className?: string }) => (
  <span className={`tag ${className}`} style={{ background: FACTION[f].color, color: '#F1E9D7' }}>
    <FactionSigil faction={f} className="w-4 h-4" decorative />{label ?? FACTION[f].one}
  </span>
);

/** Where a tapped card goes: red and stamped to the Deep Sea, or lit gold and kept. */
export type Fate = 'sink' | 'keep';
const FATE_STYLE = {
  sink: 'ring-4 ring-[#E0342B] shadow-[0_0_22px_#E0342B] translate-y-2 rotate-[3deg] grayscale-[.5] brightness-75',
  keep: 'ring-4 ring-gold shadow-[0_0_22px_#F2C66D] -translate-y-1.5 rotate-[-1.5deg]',
} as const;

/** A navigation card. Direction is written and drawn, not just coloured. */
export function Card({ card, hidden, small, fate, onClick, label }: { card?: NavCard | null; hidden?: boolean; small?: boolean; fate?: Fate; onClick?: () => void; label?: string }) {
  const w = small ? 'w-16 h-24' : 'w-[30vw] max-w-40 aspect-[2/3]';
  const body = !card || hidden ? (
    <div className={`${w} card-back rounded-md grid place-items-center`} aria-label={label ?? 'Face-down card'}>
      <div className="w-[70%] h-[80%] rotate-45 scale-75 border border-trim/50 grid place-items-center"><FactionSigil faction="cult" className="w-1/2 -rotate-45 opacity-70" decorative /></div>
    </div>
  ) : (
    <div className={`${w} parchment relative rounded-md flex flex-col overflow-hidden ${fate ? FATE_STYLE[fate] : ''} transition-all`} aria-label={`${DIR[card.color]}, ${CARD_NAME[card.action]}${fate === 'sink' ? ', to sink' : fate === 'keep' ? ', to keep' : ''}`}>
      {fate === 'sink' && <span className="absolute inset-x-0 top-1/2 -translate-y-1/2 -rotate-[20deg] z-10 text-center display text-2xl tracking-[.2em] text-[#FFE3DE] bg-[#B3261E]/90 border-y-2 border-[#FFE3DE]/70 py-0.5 pointer-events-none">SINK</span>}
      <div className="flex items-center justify-between px-2 py-1" style={{ background: CARD_COLOR[card.color], color: CARD_INK[card.color] }}>
        <span className={`display ${small ? 'text-[11px]' : 'text-base'}`}>{DIR[card.color].toUpperCase()}</span>
        <Arrow color={card.color} className={small ? 'w-3' : 'w-5'} />
      </div>
      <div className="flex-1 grid place-items-center p-2"><CardArt action={card.action} className={small ? 'w-9' : 'w-[70%]'} decorative /></div>
      <div className={`display text-center pb-1.5 ${small ? 'text-[10px]' : 'text-sm'}`}>{CARD_NAME[card.action]}</div>
    </div>
  );
  if (!onClick) return body;
  return <motion.button type="button" whileTap={{ scale: .96 }} onClick={onClick} aria-pressed={fate === 'sink'} className="rounded-md">{body}</motion.button>;
}

export const Arrow = ({ color, className = '' }: { color: 'red' | 'blue' | 'yellow'; className?: string }) => (
  <svg viewBox="0 0 20 20" className={className} aria-hidden style={{ rotate: color === 'red' ? '-60deg' : color === 'blue' ? '60deg' : '0deg' }}>
    <path d="M10 2 L16 10 H12 V18 H8 V10 H4 Z" fill="currentColor" />
  </svg>
);

/**
 * The Captain's Logbook. Two slots under a wax seal; each slot is empty, face down or face up.
 * Every screen uses it, and each passes only what that screen is allowed to see.
 */
export function Logbook({ slots, title, note, children, className = '' }: {
  slots: { card?: NavCard | null; hidden?: boolean; caption?: string; fate?: Fate; onClick?: () => void }[];
  title?: string; note?: string; children?: ReactNode; className?: string;
}) {
  return (
    <section className={`parchment relative rounded-sm px-5 pt-7 pb-5 border-l-[10px] border-[#5D4329] ${className}`} aria-label="The Captain's Logbook">
      <div className="absolute inset-y-3 left-1/2 w-px bg-brown/40" aria-hidden />
      <Seal className="absolute -top-5 left-1/2 -translate-x-1/2 w-12 drop-shadow" decorative />
      <header className="flex items-baseline justify-between gap-3">
        <h3 className="display text-lg">{title ?? 'Captain\'s Logbook'}</h3>
        {note && <span className="hand text-xl text-blood leading-none -rotate-3">{note}</span>}
      </header>
      <div className="mt-3 flex justify-around gap-4">
        {slots.map((s, i) => (
          <div key={i} className="flex flex-col items-center gap-1.5">
            {s.card || s.hidden ? <Card card={s.card} hidden={s.hidden} fate={s.fate} onClick={s.onClick} small={!s.onClick} />
              : <div className="w-16 h-24 rounded-md border-2 border-dashed border-brown/50 grid place-items-center hand text-brown text-lg">empty</div>}
            {s.caption && <span className={`hand text-xl leading-none mt-1 ${s.fate === 'sink' ? 'text-[#B3261E] font-bold' : s.fate === 'keep' ? 'text-[#2F6B2A] font-bold' : 'text-brown'}`}>{s.caption}</span>}
          </div>
        ))}
      </div>
      {children}
    </section>
  );
}

export function JoinQR({ url, room, className = '' }: { url: string; room: string; className?: string }) {
  const qr = useMemo(() => { const q = qrcode(0, 'M'); q.addData(url); q.make(); return q; }, [url]);
  const n = qr.getModuleCount();
  const d = useMemo(() => { let p = ''; for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) p += `M${c} ${r}h1v1h-1z`; return p; }, [qr, n]);
  return (
    <svg viewBox={`-2 -2 ${n + 4} ${n + 4}`} className={`bg-bone rounded-sm ring-2 ring-trim ring-offset-4 ring-offset-char ${className}`} role="img" aria-label={`QR code to join room ${room}`} shapeRendering="crispEdges">
      <path d={d} fill="#1E1A14" />
    </svg>
  );
}

/** A crew member's insignia struck on a dark medallion. */
export const Token = ({ p, className = 'w-10 h-10' }: { p: View['players'][number]; className?: string }) => (
  <span className={`relative inline-grid shrink-0 medal medal-abyss ${className} ${p.alive ? '' : 'grayscale opacity-60'}`}>
    <Avatar n={p.avatar} className="w-[86%] h-[86%] text-bone" decorative />
    {!p.connected && <span className="absolute -right-0.5 -bottom-0.5 w-3 h-3 rounded-full bg-blood border-2 border-char" title="Disconnected" />}
  </span>
);

/**
 * A crew member on the roster: medal portrait, name, notes.
 * Lost sailors are crossed out in red but stay readable.
 */
export function Dossier({ p, notes, tag, highlight, size = 'md', className = '' }: {
  p: View['players'][number]; i?: number; notes?: ReactNode; tag?: ReactNode; highlight?: boolean; size?: 'sm' | 'md' | 'lg'; className?: string;
}) {
  const port = size === 'lg' ? 'w-20 h-20' : size === 'md' ? 'w-14 h-14' : 'w-11 h-11';
  return (
    <div className={`plate ${highlight ? 'plate-lit' : ''} flex items-center gap-3 ${size === 'sm' ? 'px-3 py-2' : 'px-4 py-3'} ${className}`}>
      <span className="relative shrink-0">
        <Token p={p} className={port} />
        {!p.alive && <svg viewBox="0 0 40 40" className="absolute -inset-1 text-blood" aria-hidden><path d="M6 8L34 33M33 7L7 34" stroke="currentColor" strokeWidth={4} strokeLinecap="round" /></svg>}
      </span>
      <span className="flex-1 min-w-0">
        <span className={`display block truncate leading-tight ${size === 'lg' ? 'text-3xl' : size === 'md' ? 'text-2xl' : 'text-xl'} ${p.alive ? '' : 'line-through decoration-blood decoration-2'}`}>{p.name}</span>
        {notes && <span className="block text-mute">{notes}</span>}
      </span>
      {tag}
    </div>
  );
}

/** The breather after each step: a draining gold bar, plus the Continue tally when that house rule is on. */
export function BreatherBar({ hold, need }: { hold: { until: number; done: string[] }; need?: number }) {
  return (
    <div className="w-full flex flex-col items-center gap-1.5">
      <div className="w-full h-2 rounded-full bg-black/50 border border-trim/50 overflow-hidden" role="progressbar" aria-label="Breather">
        <motion.div key={hold.until} className="h-full bg-gradient-to-r from-[#C9922F] to-gold origin-left" initial={{ scaleX: 1 }} animate={{ scaleX: 0 }} transition={{ duration: Math.max(0, hold.until - Date.now()) / 1000, ease: 'linear' }} />
      </div>
      {need ? <span className="label">{hold.done.length} of {need} ready to carry on</span> : null}
    </div>
  );
}

/** Seconds left until a server deadline, ticking locally. */
export function useCountdown(until: number | null | undefined) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { if (!until) return; const t = setInterval(() => setNow(Date.now()), 250); return () => clearInterval(t); }, [until]);
  return until ? Math.max(0, Math.ceil((until - now) / 1000)) : null;
}

export function Prefs({ ink = false, tv = false }: { ink?: boolean; tv?: boolean }) {
  const p = usePrefs();
  const row = 'flex items-center justify-between gap-4 min-h-13 border-b border-trim/20 last:border-0 display text-lg';
  return (
    <div className={`flex flex-col ${ink ? 'text-ink' : ''}`}>
      <label className={row}><span>Sound</span><input type="checkbox" className="toggle" checked={!p.mute} onChange={e => { setPrefs({ mute: !e.target.checked }); if (!e.target.checked) stopAmbience(); else if (tv) startAmbience(); }} /></label>
      {tv && <label className={row}><span>Sea ambience</span><input type="checkbox" className="toggle" checked={p.ambient} onChange={e => { setPrefs({ ambient: e.target.checked }); e.target.checked ? startAmbience() : stopAmbience(); }} /></label>}
      <label className={row}><span>Effects volume</span><input type="range" min={0} max={1} step={0.1} value={p.fx} onChange={e => setPrefs({ fx: +e.target.value })} className="w-36" aria-label="Effects volume" /></label>
      <label className={row}><span>Reduced motion</span><input type="checkbox" className="toggle" checked={p.motion === 'reduce'} onChange={e => setPrefs({ motion: e.target.checked ? 'reduce' : 'auto' })} /></label>
      <label className={row}><span>High contrast</span><input type="checkbox" className="toggle" checked={p.contrast === 'high'} onChange={e => setPrefs({ contrast: e.target.checked ? 'high' : 'normal' })} /></label>
    </div>
  );
}

export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  useEffect(() => { if (!open) return; const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose(); addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-[2px] flex items-end sm:items-center justify-center" onClick={onClose}>
      <motion.div role="dialog" aria-modal aria-label={title} initial={{ y: 40, opacity: 0, scale: .97 }} animate={{ y: 0, opacity: 1, scale: 1 }}
        className="panel w-full sm:max-w-lg max-h-[88dvh] overflow-y-auto p-5" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-2">
          <Heading>{title}</Heading>
          <button className="btn min-h-10 px-3" onClick={onClose} autoFocus>Close</button>
        </div>
        {children}
      </motion.div>
    </div>
  );
}

/** A menu heading: small caps title over a gold rule with a diamond, as in the Sea of Thieves menus. */
export const Heading = ({ children, kicker, className = '' }: { children: ReactNode; kicker?: string; className?: string }) => (
  <div className={className}>
    {kicker && <span className="label block">{kicker}</span>}
    <h2 className="display text-3xl leading-tight">{children}</h2>
    <Divider className="w-44 mt-1.5" />
  </div>
);

export const Divider = ({ className = '' }: { className?: string }) => (
  <svg viewBox="0 0 200 10" className={`h-2.5 text-trim ${className}`} aria-hidden preserveAspectRatio="none"><path d="M0 5H88M112 5H200" stroke="currentColor" strokeWidth={1.2} /><path d="M100 .5L104.5 5L100 9.5L95.5 5Z" fill="currentColor" /><path d="M91 5L93 3L95 5L93 7Z M105 5L107 3L109 5L107 7Z" fill="currentColor" opacity=".6" /></svg>
);
