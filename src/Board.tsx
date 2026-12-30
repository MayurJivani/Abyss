import { memo, useId, useMemo, useState, type ReactNode } from 'react';
import { motion } from 'motion/react';
import { MAPS, GOALS, type MapId, type Color, type Space } from '../shared/maps';
import { ActionIcon, CompassRose, Cove, Bay, DrownedSkull, Harbour, Island, Kraken, SeaMonster, Ship, Waves, Wreck } from './art';
import { Arrow, CARD_COLOR, CARD_INK } from './ui';
import { CARD_NAME, DIR, MAP_ACTION } from './text';
import { deckFor } from '../shared/rules';
import { reducedMotion } from './prefs';

const S = 40, H = Math.sqrt(3) / 2 * S;
const STEP: Record<Color, [number, number]> = { red: [-1, 1], blue: [1, 1], yellow: [0, 2] };
const xy = (c: number, r: number): [number, number] => [c * 1.5 * S, -r * H];
const hex = (x: number, y: number, s = S - 2) => Array.from({ length: 6 }, (_, i) => { const a = Math.PI / 3 * i; return `${(x + s * Math.cos(a)).toFixed(1)},${(y + s * Math.sin(a)).toFixed(1)}`; }).join(' ');
/** Places an art component, which draws itself in its own viewBox, at a spot on the chart. */
const At = ({ x, y, w, h, color, children }: { x: number; y: number; w: number; h: number; color?: string; children: ReactNode }) => <svg x={x} y={y} width={w} height={h} color={color} overflow="visible">{children}</svg>;
// the Kraken's goal is a bright violet so the dark water just south of it never reads as a goal
const GOAL_FILL = { crimson: '#7E1E1A', bluewater: '#1C4A78', kraken: '#8E2BD0' } as const;
// ink blots as a cached image: an SVG filter here re-rasterised the whole chart on every frame on phones
const BLOT = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600"><filter id="b"><feTurbulence type="fractalNoise" baseFrequency=".018" numOctaves="3" seed="7"/><feColorMatrix values="0 0 0 0 .06 0 0 0 0 .03 0 0 0 0 .02 0 0 0 -1.6 1.05"/></filter><rect width="600" height="600" filter="url(#b)"/></svg>')}`;
/** Each map action gets its own badge colour. */
export const ACTION_MEDAL = { cabin: 'medal-bronze', flog: 'medal-orange', tongue: 'medal-violet', feed: 'medal-blood' } as const;
const ACTION_FILL = { cabin: '#F5B83D', flog: '#F47B20', tongue: '#9B3FD8', feed: '#E0342B' } as const;
const GOAL_NAME = { crimson: 'Crimson Cove', bluewater: 'Bluewater Bay', kraken: 'The Kraken' } as const;

/** Goal tiles: every hex an arrow can push the ship into that is not open sea. */
function coast(map: MapId) {
  const m = MAPS[map], seen = new Map<string, { c: number; r: number; goal: keyof typeof GOAL_FILL }>();
  for (const s of Object.values(m.spaces))
    for (const [col, to] of Object.entries(s.to) as [Color, string][])
      if ((GOALS as string[]).includes(to)) { const c = s.c + STEP[col][0], r = s.r + STEP[col][1]; seen.set(`${c},${r}`, { c, r, goal: to as keyof typeof GOAL_FILL }); }
  return [...seen.values()];
}

/** Where a sail ended, in board coordinates, including a goal hex. */
export function shipAt(map: MapId, path: string[], lastColor?: Color): [number, number] {
  const id = path.at(-1)!, sp = MAPS[map].spaces[id];
  if (sp) return xy(sp.c, sp.r);
  const from = MAPS[map].spaces[path.at(-2)!];
  if (!from || !lastColor) return [0, 0];
  return xy(from.c + STEP[lastColor][0], from.r + STEP[lastColor][1]);
}

type BoardProps = { map: MapId; path: string[]; used: string[]; lastColor?: Color; className?: string; showArrows?: boolean };
// every server update brings fresh arrays; redraw the chart only when the voyage itself moved
export const Board = memo(Chart, (a, b) => a.map === b.map && a.lastColor === b.lastColor && a.className === b.className && a.showArrows === b.showArrows
  && a.path.join() === b.path.join() && a.used.join() === b.used.join());

function Chart({ map, path, used, lastColor, className = '', showArrows = true }: BoardProps) {
  const m = MAPS[map];
  const spaces = Object.values(m.spaces);
  const tiles = useMemo(() => coast(map), [map]);
  const all = [...spaces.map(s => xy(s.c, s.r)), ...tiles.map(t => xy(t.c, t.r))];
  const minX = Math.min(...all.map(p => p[0])) - S * 4.2, maxX = Math.max(...all.map(p => p[0])) + S * 4.2;
  const minY = Math.min(...all.map(p => p[1])) - S * 3.9, maxY = Math.max(...all.map(p => p[1])) + S * 2.2;
  const [sx, sy] = shipAt(map, path, lastColor);
  const here = m.spaces[path.at(-1)!];
  const trail = path.map((_, i) => shipAt(map, path.slice(0, i + 1), lastColor)).map(p => p.join(',')).join(' ');
  const line = m.supplyLine;
  const midX = (minX + maxX) / 2;
  const krakenY = Math.min(...tiles.filter(t => t.goal === 'kraken').map(t => xy(t.c, t.r)[1]));
  const westX = Math.min(...tiles.filter(t => t.goal === 'crimson').map(t => xy(t.c, t.r)[0]));
  const eastX = Math.max(...tiles.filter(t => t.goal === 'bluewater').map(t => xy(t.c, t.r)[0]));
  const quick = reducedMotion();
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const rows = Math.max(...spaces.map(s => s.r));
  // 0 in port, 1 in the Kraken's reach: the chart darkens as the ship goes north.
  const danger = here ? Math.max(0, (here.r - rows * .45) / (rows * .55)) : lastColor === 'yellow' ? 1 : 0;
  const pts = path.map((_, i) => shipAt(map, path.slice(0, i + 1), lastColor));
  const prev = pts.at(-2);

  return (
    <svg viewBox={`${minX} ${minY} ${maxX - minX} ${maxY - minY}`} className={`board select-none ${className}`} role="img"
      aria-label={`${m.name} chart. The ship is ${here ? `at sea, ${here.r} leagues north of the harbour` : 'at its destination'}.`}>
      <defs>
        <pattern id="hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><line x1="0" y1="0" x2="0" y2="6" stroke="#E6C98A" strokeWidth="1.2" opacity=".7" /></pattern>
        <radialGradient id={uid + 'sea'} cx=".5" cy=".55" r=".65">
          <stop offset="0" stopColor="#3E7E78" stopOpacity=".5" /><stop offset=".6" stopColor="#1C4A52" stopOpacity=".62" /><stop offset="1" stopColor="#0B1E26" stopOpacity=".85" />
        </radialGradient>
        {/* the north is always darker: the Kraken's water stains the chart */}
        <linearGradient id={uid + 'north'} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#120810" stopOpacity=".7" /><stop offset=".35" stopColor="#120810" stopOpacity=".2" /><stop offset=".6" stopColor="#120810" stopOpacity="0" />
        </linearGradient>
        <radialGradient id={uid + 'deep'} cx=".5" cy="0" r=".9">
          <stop offset="0" stopColor="#0A0E1E" stopOpacity=".85" /><stop offset=".55" stopColor="#0A1424" stopOpacity=".5" /><stop offset="1" stopColor="#0A1424" stopOpacity="0" />
        </radialGradient>
        {/* burnt, water-damaged edges */}
        <radialGradient id={uid + 'burn'} cx=".5" cy=".5" r=".72">
          <stop offset=".6" stopColor="#1A0E06" stopOpacity="0" /><stop offset=".9" stopColor="#1A0E06" stopOpacity=".45" /><stop offset="1" stopColor="#0A0503" stopOpacity=".8" />
        </radialGradient>
        <mask id={uid + 'draw'} maskUnits="userSpaceOnUse">
          <polyline points={pts.slice(0, -1).map(p => p.join(',')).join(' ')} stroke="#fff" strokeWidth="12" fill="none" />
          {prev && <motion.line key={path.length} x1={prev[0]} y1={prev[1]} x2={sx} y2={sy} stroke="#fff" strokeWidth="12" initial={{ pathLength: quick ? 1 : 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.6, ease: 'easeInOut' }} />}
        </mask>
      </defs>

      {/* watercolour sea, and the dark of the deep spreading from the north */}
      <rect x={minX} y={minY} width={maxX - minX} height={maxY - minY} fill={`url(#${uid}sea)`} />
      <rect x={minX} y={minY} width={maxX - minX} height={maxY - minY} fill={`url(#${uid}north)`} />
      <motion.rect x={minX} y={minY} width={maxX - minX} height={maxY - minY} fill={`url(#${uid}deep)`} initial={false} animate={{ opacity: Math.min(1, danger) }} transition={{ duration: quick ? 0 : 2 }} />

      {/* goal waters */}
      {tiles.map(t => { const [x, y] = xy(t.c, t.r), k = t.goal === 'kraken'; return <polygon key={`${t.c},${t.r}`} points={hex(x, y)} fill={GOAL_FILL[t.goal]} opacity={k ? .8 : .62} stroke={k ? '#E0B8FF' : '#0A0605'} strokeOpacity={k ? .9 : .5} strokeWidth={k ? 2.5 : 1.6}><title>{`${GOAL_NAME[t.goal]}: the ${t.goal === 'crimson' ? 'Pirates' : t.goal === 'bluewater' ? 'Sailors' : 'Cult'} win if the ship sails in.`}</title></polygon>; })}

      {/* the three destinations, drawn at the edges of the chart */}
      <g color="#1E120C">
        <At x={midX - 170} y={krakenY - S * 3.3} w={340} h={170} color={danger > .5 ? '#2A0A16' : '#3A1220'}><g className={danger > .5 ? 'writhe' : undefined}><Kraken paper="#9A7A70" decorative /></g></At>
        <text x={midX} y={krakenY - S * 3.25} textAnchor="middle" className="display" fontSize="26" fill="#E8D6B0" stroke="#1A0A0E" strokeWidth="5" paintOrder="stroke" letterSpacing="2">The Kraken's Maw</text>
        <text x={midX - 250} y={krakenY - S * 1.3} textAnchor="middle" className="hand" fontSize="18" fill="#C9A0A8" transform={`rotate(8 ${midX - 250} ${krakenY - S * 1.3})`}>turn back</text>
        <At x={westX - S * 3.4} y={-H * 9} w={S * 2.8} h={S * 2.8}><Cove tint="#8E2420" decorative /></At>
        <text x={westX - S * 2} y={-H * 9 + S * 3.3} textAnchor="middle" className="display" fontSize="19" fill="#E8B0A0" stroke="#140806" strokeWidth="4" paintOrder="stroke">Crimson Cove</text>
        <At x={eastX + S * 0.6} y={-H * 9} w={S * 2.8} h={S * 2.8}><Bay tint="#2A5C86" decorative /></At>
        <text x={eastX + S * 2} y={-H * 9 + S * 3.3} textAnchor="middle" className="display" fontSize="19" fill="#B8D4EA" stroke="#060E16" strokeWidth="4" paintOrder="stroke">Bluewater Bay</text>
        <At x={-S * 0.9} y={S * 0.5} w={S * 1.8} h={S * 1.4}><Harbour accent="#E8A83A" decorative /></At>
        <text x={-S * 1.1} y={S * 1.6} textAnchor="end" className="hand" fontSize="19" fill="#E8D6B0">Port Lantern, where we set sail</text>
        <At x={maxX - S * 3.1} y={maxY - S * 3.1} w={S * 2.8} h={S * 2.8} color="#C9A25A"><CompassRose paper="#2A1E14" decorative /></At>
        <At x={westX - S * 3} y={-H * 3} w={S * 2.2} h={S * 1.6} color="#0E2A26"><SeaMonster decorative /></At>
        <At x={eastX + S * 0.8} y={-H * 3.5} w={S * 2.2} h={S * 2.2}><Island variant={0} decorative /></At>
        <At x={westX - S * 3.6} y={-H * 15} w={S * 2} h={S * 2}><Island variant={1} decorative /></At>
        <At x={eastX + S * 0.9} y={-H * 15.4} w={S * 2} h={S * 1.6} color="#120A08"><Wreck decorative /></At>
        <text x={eastX + S * 1.9} y={-H * 15.4 + S * 1.9} textAnchor="middle" className="hand" fontSize="15" fill="#C9A0A8">the Merrow, lost</text>
        <At x={westX - S * 2.8} y={-H * 12.6} w={S * 1.4} h={S * 1.4} color="#E8D6B0"><DrownedSkull decorative /></At>
        <text x={westX - S * 2.1} y={-H * 12.6 + S * 1.8} textAnchor="middle" className="hand" fontSize="15" fill="#C9A0A8">none returned</text>
        <At x={minX + S * 0.6} y={-H * 0.5} w={S * 2} h={S} color="#9EC4BC"><Waves decorative /></At>
        <At x={maxX - S * 2.6} y={-H * 20} w={S * 2} h={S} color="#6E8C88"><Waves decorative /></At>
        <text x={westX - S * 2} y={-H * 9 - S * .35} textAnchor="middle" className="hand" fontSize="16" fill="#E8A090" transform={`rotate(-6 ${westX - S * 2} ${-H * 9})`}>here be pirates</text>
        <text x={eastX + S * 2} y={-H * 9 - S * .35} textAnchor="middle" className="hand" fontSize="16" fill="#A8C8E0" transform={`rotate(6 ${eastX + S * 2} ${-H * 9})`}>home &amp; harbour</text>
      </g>
      {/* ink blots, water stains and burnt edges over everything but the pieces in play */}
      <image href={BLOT} x={minX} y={minY} width={maxX - minX} height={maxY - minY} preserveAspectRatio="none" opacity=".35" pointerEvents="none" />
      <rect x={minX} y={minY} width={maxX - minX} height={maxY - minY} fill={`url(#${uid}burn)`} pointerEvents="none" />

      {/* the supply line of the long voyage */}
      {line !== null && (() => { const y = -(line - .5) * H; return (
        <g>
          <line x1={westX + S * .5} x2={eastX - S * .5} y1={y} y2={y} stroke="#F47B20" strokeWidth="2.5" strokeDasharray="10 6" />
          <text x={westX + S * .6} y={y + 18} className="hand" fontSize="17" fill="#B0451A">supply line</text>
        </g>); })()}

      {/* open water */}
      {spaces.map(s => <Hex key={s.id} s={s} used={used.includes(s.id)} />)}

      {/* where we have been */}
      <polyline points={trail} fill="none" stroke="#E0342B" strokeWidth="4" strokeDasharray="1 9" strokeLinecap="round" mask={`url(#${uid}draw)`} />
      {pts.slice(1, -1).map(([x, y], i) => <path key={i} d={`M${x - 6} ${y - 6}l12 12m0 -12l-12 12`} stroke="#E0342B" strokeWidth="3" strokeLinecap="round" />)}

      {/* where each colour would take us */}
      {showArrows && here && (Object.entries(here.to) as [Color, string][]).map(([col]) => {
        const [tx, ty] = xy(here.c + STEP[col][0], here.r + STEP[col][1]);
        const [ax, ay, bx, by] = [sx + (tx - sx) * .4, sy + (ty - sy) * .4, sx + (tx - sx) * .78, sy + (ty - sy) * .78];
        const a = Math.atan2(by - ay, bx - ax), h = 9;
        return (
          <g key={col} stroke={CARD_COLOR[col]} strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" fill="none">
            <line x1={ax} y1={ay} x2={bx} y2={by} />
            <path d={`M${bx - h * Math.cos(a - .5)} ${by - h * Math.sin(a - .5)}L${bx} ${by}L${bx - h * Math.cos(a + .5)} ${by - h * Math.sin(a + .5)}`} />
          </g>
        );
      })}

      <motion.g initial={false} animate={{ x: sx, y: sy }} transition={{ duration: quick ? 0 : 1.6, ease: 'easeInOut' }}>
        <circle r={S * .7} fill="#FFF7E6" opacity=".85" />
        <circle r={S * .7} fill="none" stroke="#F5B83D" strokeWidth="3" />
        <g className="sway"><At x={-S * .62} y={-S * .7} w={S * 1.24} h={S * 1.24} color="#8A4513"><Ship sail="#EAD6A8" decorative /></At></g>
      </motion.g>
    </svg>
  );
}

function Hex({ s, used }: { s: Space; used: boolean }) {
  const [x, y] = xy(s.c, s.r);
  const fill = s.terrain === 'reach' ? 'rgb(6 22 28 / .3)' : s.terrain === 'harbour' ? 'rgb(234 214 168 / .45)' : s.terrain === 'shallows' ? 'rgb(120 170 160 / .12)' : 'rgb(255 255 255 / .02)';
  const a = s.action;
  return (
    <g>
      <title>{a ? `${MAP_ACTION[a].name}${used ? ' (spent)' : ''}` : s.terrain === 'reach' ? 'Kraken\'s Reach: open sea, not a goal' : 'Open sea'}</title>
      <polygon points={hex(x, y)} fill={fill} stroke="#EAD6A8" strokeOpacity=".45" strokeWidth="1.4" strokeDasharray="4 3" />
      {s.terrain === 'shallows' && <polygon points={hex(x, y, S - 8)} fill="url(#hatch)" />}
      {a && (
        <g>
          <g opacity={used ? .4 : 1}>
            <circle cx={x} cy={y + 2.5} r={S * .58} fill="#000" opacity=".25" />
            <circle cx={x} cy={y} r={S * .58} fill="#FFD978" stroke="#9A5A1A" strokeWidth="2" />
            <circle cx={x} cy={y} r={S * .47} fill={ACTION_FILL[a]} stroke="#FFFFFF" strokeOpacity=".5" strokeWidth="1.2" />
            <At x={x - S * .34} y={y - S * .34} w={S * .68} h={S * .68} color={a === 'cabin' ? '#4A2508' : '#FFF7E6'}><ActionIcon action={a} decorative /></At>
          </g>
          {used && <path d={`M${x - 18} ${y - 16}L${x + 17} ${y + 18}M${x + 18} ${y - 17}L${x - 16} ${y + 17}`} stroke="#C42A22" strokeWidth="4" strokeLinecap="round" />}
        </g>
      )}
    </g>
  );
}

/** What each coloured edge of the chart means. */
export const GoalLegend = () => (
  <ul className="flex flex-col gap-2 text-sm" aria-label="Goal waters">
    {(['kraken', 'crimson', 'bluewater'] as const).map(k => (
      <li key={k} className="flex items-start gap-2">
        <svg viewBox="-20 -18 40 36" className="w-8 h-8 shrink-0" aria-hidden><polygon points={hex(0, 0, 17)} fill={GOAL_FILL[k]} stroke={k === 'kraken' ? '#E0B8FF' : '#EAD6A8'} strokeWidth="2" /></svg>
        <span><b className="display">{GOAL_NAME[k]}.</b> Sail onto a {k === 'kraken' ? 'bright violet' : k === 'crimson' ? 'red' : 'blue'} hex and the {k === 'kraken' ? 'Cult wins' : k === 'crimson' ? 'Pirates win' : 'Sailors win'}.{k === 'kraken' ? ' The dark water just south of it is open sea.' : ''}</span>
      </li>
    ))}
  </ul>
);

/** The whole navigation deck by direction. Its make-up is public; what is left in it is not. */
export function DeckCounts({ map, deck, discard }: { map: MapId; deck: number; discard: number }) {
  const [open, setOpen] = useState(false);
  const cards = deckFor(map);
  return (
    <section className="flex flex-col gap-2">
      <button className={`btn min-h-11 text-sm ${open ? 'btn-solid' : ''}`} aria-expanded={open} onClick={() => setOpen(o => !o)}>{open ? 'Hide' : 'Show'} the deck: {cards.length} cards</button>
      {open && (
        <div className="plate p-3 flex flex-col gap-2 text-sm">
          {(['yellow', 'red', 'blue'] as const).map(c => {
            const of = cards.filter(x => x.color === c), acts = [...new Set(of.map(x => x.action))];
            return (
              <p key={c} className="flex items-start gap-2">
                <span className="w-5 h-7 rounded-[2px] shrink-0 grid place-items-center" style={{ background: CARD_COLOR[c], color: CARD_INK[c] }}><Arrow color={c} className="w-3" /></span>
                <span><b className="display text-base">{of.length} {DIR[c]}</b> <span className="text-mute">to {c === 'yellow' ? 'the Kraken' : c === 'red' ? 'Crimson Cove' : 'Bluewater Bay'}: {acts.map(a => `${of.filter(x => x.action === a).length} ${CARD_NAME[a]}`).join(', ')}</span></span>
              </p>
            );
          })}
          <p className="label">In the deck {deck} · sunk in the Deep Sea {discard}</p>
        </div>
      )}
    </section>
  );
}

export function Legend({ map, compact }: { map: MapId; compact?: boolean }) {
  const acts = [...new Set(Object.values(MAPS[map].actions))];
  return (
    <ul className={compact ? 'grid grid-cols-2 gap-2 text-sm' : 'flex flex-col gap-2 text-sm'} aria-label="Chart legend">
      {acts.map(a => (
        <li key={a} className="flex items-start gap-2">
          <span className={`medal ${ACTION_MEDAL[a]} shrink-0 w-8 h-8`}><ActionIcon action={a} className="w-5" decorative /></span>
          {compact ? <span className="display self-center leading-tight">{MAP_ACTION[a].name}</span> : <span><b className="display">{MAP_ACTION[a].name}.</b> {MAP_ACTION[a].text}</span>}
        </li>
      ))}
    </ul>
  );
}
