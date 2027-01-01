import { memo, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { animate, motion } from 'motion/react';
import { MAPS, GOALS, type MapId, type Color, type Space } from '../shared/maps';
import { ActionIcon, CompassRose, Cove, Bay, DrownedSkull, FactionSigil, Harbour, Island, Kraken, SeaMonster, Ship, Waves, Wreck } from './art';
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
const GOAL_EDGE = { crimson: '#FF9A8C', bluewater: '#9FD0FF', kraken: '#E0B8FF' } as const;
const GOAL_SIDE = { crimson: 'pirate', bluewater: 'sailor', kraken: 'cult' } as const;
// ink blots as a cached image: an SVG filter here re-rasterised the whole chart on every frame on phones
const BLOT = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600"><filter id="b"><feTurbulence type="fractalNoise" baseFrequency=".018" numOctaves="3" seed="7"/><feColorMatrix values="0 0 0 0 .06 0 0 0 0 .03 0 0 0 0 .02 0 0 0 -1.6 1.05"/></filter><rect width="600" height="600" filter="url(#b)"/></svg>')}`;
/** Each map action gets its own badge colour. */
export const ACTION_MEDAL = { cabin: 'medal-bronze', flog: 'medal-orange', tongue: 'medal-violet', feed: 'medal-blood' } as const;
const ACTION_FILL = { cabin: '#F5B83D', flog: '#F47B20', tongue: '#9B3FD8', feed: '#E0342B' } as const;
const GOAL_NAME = { crimson: 'Crimson Cove', bluewater: 'Bluewater Bay', kraken: 'The Kraken' } as const;
type Tile = { c: number; r: number; goal: keyof typeof GOAL_FILL };

/** Goal tiles: every hex an arrow can push the ship into that is not open sea. */
function coast(map: MapId) {
  const m = MAPS[map], seen = new Map<string, Tile>();
  for (const s of Object.values(m.spaces))
    for (const [col, to] of Object.entries(s.to) as [Color, string][])
      if ((GOALS as string[]).includes(to)) { const c = s.c + STEP[col][0], r = s.r + STEP[col][1]; seen.set(`${c},${r}`, { c, r, goal: to as Tile['goal'] }); }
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

/** The chart's frame in board units; both layers share it so they line up exactly. */
function frame(map: MapId) {
  const m = MAPS[map], spaces = Object.values(m.spaces), tiles = coast(map);
  const all = [...spaces.map(s => xy(s.c, s.r)), ...tiles.map(t => xy(t.c, t.r))];
  const minX = Math.min(...all.map(p => p[0])) - S * 4.2, maxX = Math.max(...all.map(p => p[0])) + S * 4.2;
  const minY = Math.min(...all.map(p => p[1])) - S * 3.9, maxY = Math.max(...all.map(p => p[1])) + S * 2.2;
  return { spaces, tiles, minX, maxX, minY, maxY, w: maxX - minX, h: maxY - minY, rows: Math.max(...spaces.map(s => s.r)) };
}

type BoardProps = { map: MapId; path: string[]; used: string[]; lastColor?: Color; className?: string; showArrows?: boolean };
// every server update brings fresh arrays; redraw the chart only when the voyage itself moved
export const Board = memo(Chart, (a, b) => a.map === b.map && a.lastColor === b.lastColor && a.className === b.className && a.showArrows === b.showArrows
  && a.path.join() === b.path.join() && a.used.join() === b.used.join());

/**
 * Two stacked drawings: the sea, coasts and marks, which change a few times a game, and the pieces in play
 * on their own GPU layer, so a moving ship never makes the phone repaint the whole chart.
 */
function Chart({ map, path, used, lastColor, className = '', showArrows = true }: BoardProps) {
  const f = useMemo(() => frame(map), [map]);
  const here = MAPS[map].spaces[path.at(-1)!];
  // 0 in port, 1 in the Kraken's reach: the chart darkens as the ship goes north
  const danger = here ? Math.max(0, (here.r - f.rows * .45) / (f.rows * .55)) : lastColor === 'yellow' ? 1 : 0;
  const box = `${f.minX} ${f.minY} ${f.w} ${f.h}`;
  return (
    <div className={`board select-none ${className}`} style={{ aspectRatio: `${f.w} / ${f.h}` }} role="img"
      aria-label={`${MAPS[map].name} chart. The ship is ${here ? `at sea, ${here.r} leagues north of the harbour` : 'at its destination'}.`}>
      <div className="relative w-full h-full">
        <SeaLayer map={map} box={box} used={used.join()} danger={Math.round(Math.min(1, danger) * 20) / 20} />
        <svg viewBox={box} className="absolute inset-0 w-full h-full [will-change:transform]" aria-hidden>
          <Pieces map={map} path={path} lastColor={lastColor} showArrows={showArrows} />
        </svg>
      </div>
    </div>
  );
}

const SeaLayer = memo(function SeaLayer({ map, box, used, danger }: { map: MapId; box: string; used: string; danger: number }) {
  const f = frame(map), { minX, minY, w, h, maxX, maxY, tiles, spaces } = f;
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const quick = reducedMotion();
  const spent = used.split(',');
  const midX = (minX + maxX) / 2;
  const krakenY = Math.min(...tiles.filter(t => t.goal === 'kraken').map(t => xy(t.c, t.r)[1]));
  const westX = Math.min(...tiles.filter(t => t.goal === 'crimson').map(t => xy(t.c, t.r)[0]));
  const eastX = Math.max(...tiles.filter(t => t.goal === 'bluewater').map(t => xy(t.c, t.r)[0]));
  const line = MAPS[map].supplyLine;
  return (
    <svg viewBox={box} className="absolute inset-0 w-full h-full" aria-hidden>
      <defs>
        <pattern id={uid + 'hatch'} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><line x1="0" y1="0" x2="0" y2="6" stroke="#E6C98A" strokeWidth="1.2" opacity=".55" /></pattern>
        <radialGradient id={uid + 'sea'} cx=".5" cy=".55" r=".65">
          <stop offset="0" stopColor="#4A8E86" stopOpacity=".55" /><stop offset=".6" stopColor="#1C4A52" stopOpacity=".65" /><stop offset="1" stopColor="#0B1E26" stopOpacity=".88" />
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
      </defs>

      {/* watercolour sea, and the dark of the deep spreading from the north */}
      <rect x={minX} y={minY} width={w} height={h} fill={`url(#${uid}sea)`} />
      <rect x={minX} y={minY} width={w} height={h} fill={`url(#${uid}north)`} />
      <motion.rect x={minX} y={minY} width={w} height={h} fill={`url(#${uid}deep)`} initial={false} animate={{ opacity: danger }} transition={{ duration: quick ? 0 : 2 }} />

      {/* goal waters: colour, a bright rim and the winning crew's sigil, so no shade of dark sea reads as a goal */}
      {tiles.map(t => { const [x, y] = xy(t.c, t.r); return (
        <g key={`${t.c},${t.r}`}>
          <title>{`${GOAL_NAME[t.goal]}: the ${t.goal === 'crimson' ? 'Pirates' : t.goal === 'bluewater' ? 'Sailors' : 'Cult'} take the game if the ship sails in.`}</title>
          <polygon points={hex(x, y)} fill={GOAL_FILL[t.goal]} opacity=".78" />
          <polygon points={hex(x, y, S - 5)} fill="none" stroke={GOAL_EDGE[t.goal]} strokeOpacity=".7" strokeWidth="2" />
          <At x={x - 13} y={y - 13} w={26} h={26} color={GOAL_EDGE[t.goal]}><g opacity=".6"><FactionSigil faction={GOAL_SIDE[t.goal]} decorative /></g></At>
        </g>); })}

      {/* the three destinations, drawn at the edges of the chart */}
      <g color="#1E120C">
        <At x={midX - 170} y={krakenY - S * 3.3} w={340} h={170} color={danger > .5 ? '#2A0A16' : '#3A1220'}><g className={danger > .5 ? 'writhe' : undefined}><Kraken paper="#9A7A70" decorative /></g></At>
        <text x={midX} y={krakenY - S * 3.25} textAnchor="middle" className="display" fontSize="26" fill="#E8D6B0" stroke="#1A0A0E" strokeWidth="5" paintOrder="stroke" letterSpacing="2">The Kraken's Maw</text>
        <text x={midX - 235} y={krakenY - S * 1.2} textAnchor="middle" className="hand" fontSize="20" fill="#E0B8FF" stroke="#12081A" strokeWidth="4" paintOrder="stroke" transform={`rotate(8 ${midX - 235} ${krakenY - S * 1.2})`}>the Cult wins here</text>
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
        <text x={westX - S * 2} y={-H * 9 - S * .35} textAnchor="middle" className="hand" fontSize="17" fill="#FF9A8C" stroke="#140806" strokeWidth="3" paintOrder="stroke" transform={`rotate(-6 ${westX - S * 2} ${-H * 9})`}>Pirates win here</text>
        <text x={eastX + S * 2} y={-H * 9 - S * .35} textAnchor="middle" className="hand" fontSize="17" fill="#9FD0FF" stroke="#060E16" strokeWidth="3" paintOrder="stroke" transform={`rotate(6 ${eastX + S * 2} ${-H * 9})`}>Sailors win here</text>
      </g>
      {/* ink blots, water stains and burnt edges over everything but the pieces in play */}
      <image href={BLOT} x={minX} y={minY} width={w} height={h} preserveAspectRatio="none" opacity=".35" pointerEvents="none" />
      <rect x={minX} y={minY} width={w} height={h} fill={`url(#${uid}burn)`} pointerEvents="none" />

      {/* the supply line of the long voyage */}
      {line !== null && (() => { const y = -(line - .5) * H; return (
        <g>
          <line x1={westX + S * .5} x2={eastX - S * .5} y1={y} y2={y} stroke="#F47B20" strokeWidth="2.5" strokeDasharray="10 6" />
          <text x={westX + S * .6} y={y + 18} className="hand" fontSize="17" fill="#FFB27A" stroke="#1A0E06" strokeWidth="3" paintOrder="stroke">supply line</text>
        </g>); })()}

      {/* open water */}
      {spaces.map(s => <Hex key={s.id} s={s} used={spent.includes(s.id)} hatch={uid + 'hatch'} />)}
    </svg>
  );
});

function Hex({ s, used, hatch }: { s: Space; used: boolean; hatch: string }) {
  const [x, y] = xy(s.c, s.r);
  const fill = s.terrain === 'reach' ? 'rgb(6 22 28 / .3)' : s.terrain === 'harbour' ? 'rgb(234 214 168 / .45)' : s.terrain === 'shallows' ? 'rgb(120 170 160 / .12)' : 'rgb(255 255 255 / .03)';
  const a = s.action;
  return (
    <g>
      <title>{a ? `${MAP_ACTION[a].name}${used ? ' (spent)' : ''}` : s.terrain === 'reach' ? 'Kraken\'s Reach: open sea, not a goal' : 'Open sea'}</title>
      {/* open sea in a fine ink line; the Kraken's reach is ringed in faint red as a warning, never filled like a goal */}
      <polygon points={hex(x, y)} fill={fill} stroke={s.terrain === 'reach' ? '#FF8A7A' : '#EAD6A8'} strokeOpacity={s.terrain === 'reach' ? .4 : .32} strokeWidth="1.3" strokeDasharray={s.terrain === 'reach' ? '5 4' : undefined} />
      {s.terrain === 'shallows' && <polygon points={hex(x, y, S - 8)} fill={`url(#${hatch})`} />}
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

/** The voyage so far, where each colour would go next, and the ship. */
function Pieces({ map, path, lastColor, showArrows }: { map: MapId; path: string[]; lastColor?: Color; showArrows: boolean }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const quick = reducedMotion();
  const f = useMemo(() => frame(map), [map]);
  const here = MAPS[map].spaces[path.at(-1)!];
  const pts = path.map((_, i) => shipAt(map, path.slice(0, i + 1), lastColor));
  const [sx, sy] = pts.at(-1)!, prev = pts.at(-2);
  const trail = pts.map(p => p.join(',')).join(' ');
  const move = quick ? 0 : 1.6;
  // the ship moves by its SVG transform attribute: a CSS transform on an SVG element lagged off its hex on TV browsers
  const ship = useRef<SVGGElement>(null), at = useRef<[number, number]>([sx, sy]);
  useEffect(() => {
    const [fx, fy] = at.current;
    const put = (t: number) => { at.current = [fx + (sx - fx) * t, fy + (sy - fy) * t]; ship.current?.setAttribute('transform', `translate(${at.current[0]} ${at.current[1]})`); };
    if (!move) return put(1);
    const a = animate(0, 1, { duration: move, ease: 'easeInOut', onUpdate: put, onComplete: () => put(1) });
    return () => a.stop();
  }, [sx, sy, move]);
  return (
    <>
      <defs>
        {/* the region must be the whole chart: the default stops at -10% of the width, cutting the course off in the north */}
        <mask id={uid + 'draw'} maskUnits="userSpaceOnUse" x={f.minX} y={f.minY} width={f.w} height={f.h}>
          <polyline points={pts.slice(0, -1).map(p => p.join(',')).join(' ')} stroke="#fff" strokeWidth="16" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          {prev && <motion.line key={path.length} x1={prev[0]} y1={prev[1]} x2={sx} y2={sy} stroke="#fff" strokeWidth="16" strokeLinecap="round" initial={{ pathLength: quick ? 1 : 0 }} animate={{ pathLength: 1 }} transition={{ duration: move, ease: 'easeInOut' }} />}
        </mask>
      </defs>

      {/* waters already crossed, then the wake and the inked course over them */}
      {pts.slice(0, -1).map(([x, y], i) => <polygon key={i} points={hex(x, y, S - 6)} fill="#E0342B" opacity=".1" />)}
      <g mask={`url(#${uid}draw)`} fill="none" strokeLinecap="round" strokeLinejoin="round">
        <polyline points={trail} stroke="#FFF7E6" strokeOpacity=".22" strokeWidth="11" />
        <polyline points={trail} stroke="#B3261E" strokeWidth="3.5" strokeDasharray="2 9" />
      </g>
      {pts.slice(1, -1).map(([x, y], i) => <circle key={i} cx={x} cy={y} r="4.5" fill="#B3261E" stroke="#FFF7E6" strokeWidth="1.5" />)}

      {/* where each colour would take the ship: the target hex is ringed in that colour */}
      {showArrows && here && (Object.entries(here.to) as [Color, string][]).map(([col]) => {
        const [tx, ty] = xy(here.c + STEP[col][0], here.r + STEP[col][1]);
        const [ax, ay, bx, by] = [sx + (tx - sx) * .42, sy + (ty - sy) * .42, sx + (tx - sx) * .8, sy + (ty - sy) * .8];
        const a = Math.atan2(by - ay, bx - ax), k = 10;
        const head = `M${bx - k * Math.cos(a - .55)} ${by - k * Math.sin(a - .55)}L${bx} ${by}L${bx - k * Math.cos(a + .55)} ${by - k * Math.sin(a + .55)}`;
        return (
          <motion.g key={`${path.length}${col}`} initial={{ opacity: quick ? 1 : 0 }} animate={{ opacity: 1 }} transition={{ delay: move, duration: .4 }} fill="none" strokeLinecap="round" strokeLinejoin="round">
            <polygon points={hex(tx, ty, S - 4)} stroke={CARD_COLOR[col]} strokeWidth="3" strokeDasharray="7 5" />
            <line x1={ax} y1={ay} x2={bx} y2={by} stroke="#0A0605" strokeWidth="8" strokeOpacity=".55" />
            <path d={head} stroke="#0A0605" strokeWidth="8" strokeOpacity=".55" />
            <line x1={ax} y1={ay} x2={bx} y2={by} stroke={CARD_COLOR[col]} strokeWidth="4.5" />
            <path d={head} stroke={CARD_COLOR[col]} strokeWidth="4.5" />
          </motion.g>
        );
      })}

      <g ref={ship} transform={`translate(${at.current[0]} ${at.current[1]})`}>
        {/* a ring of water spreads once where the ship lands */}
        {!quick && path.length > 1 && <motion.circle key={path.length} r={S * .7} fill="none" stroke="#FFF7E6" strokeWidth="3" initial={{ scale: 1, opacity: 0 }} animate={{ scale: [1, 2.2], opacity: [.8, 0] }} transition={{ delay: move - .1, duration: 1.1, ease: 'easeOut' }} />}
        {here && <polygon points={hex(0, 0, S - 3)} fill="none" stroke="#F5B83D" strokeWidth="3" strokeOpacity=".9" />}
        <circle r={S * .7} fill="#FFF7E6" opacity=".9" />
        <circle r={S * .7} fill="none" stroke="#F5B83D" strokeWidth="3" />
        <g className="sway"><At x={-S * .62} y={-S * .7} w={S * 1.24} h={S * 1.24} color="#8A4513"><Ship sail="#EAD6A8" decorative /></At></g>
      </g>
    </>
  );
}

/** What each coloured edge of the chart means. */
export const GoalLegend = () => (
  <ul className="flex flex-col gap-2 text-sm" aria-label="Goal waters">
    {(['kraken', 'crimson', 'bluewater'] as const).map(k => (
      <li key={k} className="flex items-start gap-2">
        <svg viewBox="-20 -18 40 36" className="w-8 h-8 shrink-0" aria-hidden><polygon points={hex(0, 0, 17)} fill={GOAL_FILL[k]} stroke={GOAL_EDGE[k]} strokeWidth="2" /></svg>
        <span><b className="display">{GOAL_NAME[k]}.</b> Sail onto a {k === 'kraken' ? 'bright violet' : k === 'crimson' ? 'red' : 'blue'} hex and the {k === 'kraken' ? 'Cult wins' : k === 'crimson' ? 'Pirates win' : 'Sailors win'}.{k === 'kraken' ? ' The dark water just south of it, ringed in faint red, is open sea.' : ''}</span>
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
