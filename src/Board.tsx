import { useMemo, type ReactNode } from 'react';
import { motion } from 'motion/react';
import { MAPS, GOALS, type MapId, type Color, type Space } from '../shared/maps';
import { ActionIcon, CompassRose, Cove, Bay, Harbour, Island, Kraken, SeaMonster, Ship, Waves } from './art';
import { CARD_COLOR } from './ui';
import { MAP_ACTION } from './text';
import { reducedMotion } from './prefs';

const S = 40, H = Math.sqrt(3) / 2 * S;
const STEP: Record<Color, [number, number]> = { red: [-1, 1], blue: [1, 1], yellow: [0, 2] };
const xy = (c: number, r: number): [number, number] => [c * 1.5 * S, -r * H];
const hex = (x: number, y: number, s = S - 2) => Array.from({ length: 6 }, (_, i) => { const a = Math.PI / 3 * i; return `${(x + s * Math.cos(a)).toFixed(1)},${(y + s * Math.sin(a)).toFixed(1)}`; }).join(' ');
/** Places an art component, which draws itself in its own viewBox, at a spot on the chart. */
const At = ({ x, y, w, h, color, children }: { x: number; y: number; w: number; h: number; color?: string; children: ReactNode }) => <svg x={x} y={y} width={w} height={h} color={color} overflow="visible">{children}</svg>;
const GOAL_FILL = { crimson: '#8F3739', bluewater: '#557B83', kraken: '#B39A50' } as const;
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

export function Board({ map, path, used, lastColor, className = '', showArrows = true }: { map: MapId; path: string[]; used: string[]; lastColor?: Color; className?: string; showArrows?: boolean }) {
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

  return (
    <svg viewBox={`${minX} ${minY} ${maxX - minX} ${maxY - minY}`} className={`select-none ${className}`} role="img"
      aria-label={`${m.name} chart. The ship is ${here ? `at sea, ${here.r} leagues north of the harbour` : 'at its destination'}.`}>
      <defs>
        <pattern id="hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><line x1="0" y1="0" x2="0" y2="6" stroke="#795D43" strokeWidth=".8" opacity=".35" /></pattern>
        <filter id="rough"><feTurbulence baseFrequency=".04" numOctaves="2" seed="3" /><feDisplacementMap in="SourceGraphic" scale="3" /></filter>
      </defs>

      {/* goal waters */}
      {tiles.map(t => { const [x, y] = xy(t.c, t.r); return <polygon key={`${t.c},${t.r}`} points={hex(x, y)} fill={GOAL_FILL[t.goal]} opacity=".28" stroke={GOAL_FILL[t.goal]} strokeWidth="1.2" />; })}

      {/* the three destinations, drawn at the edges of the chart */}
      <g color="#211C1D">
        <At x={midX - 150} y={krakenY - S * 2.9} w={300} h={150}><Kraken decorative /></At>
        <text x={midX} y={krakenY - S * 2.95} textAnchor="middle" className="display" fontSize="22" fill="#211C1D">The Kraken's Maw</text>
        <At x={westX - S * 3.4} y={-H * 9} w={S * 2.8} h={S * 2.8}><Cove decorative /></At>
        <text x={westX - S * 2} y={-H * 9 + S * 3.3} textAnchor="middle" className="display" fontSize="17" fill="#8F3739">Crimson Cove</text>
        <At x={eastX + S * 0.6} y={-H * 9} w={S * 2.8} h={S * 2.8}><Bay decorative /></At>
        <text x={eastX + S * 2} y={-H * 9 + S * 3.3} textAnchor="middle" className="display" fontSize="17" fill="#3E5F66">Bluewater Bay</text>
        <At x={-S * 0.9} y={S * 0.5} w={S * 1.8} h={S * 1.4}><Harbour decorative /></At>
        <text x={-S * 1.1} y={S * 1.6} textAnchor="end" className="hand" fontSize="18" fill="#795D43">Port Lantern, where we set sail</text>
        <At x={maxX - S * 3.1} y={maxY - S * 3.1} w={S * 2.8} h={S * 2.8}><CompassRose decorative /></At>
        <At x={westX - S * 3} y={-H * 3} w={S * 2.2} h={S * 1.6}><SeaMonster decorative /></At>
        <At x={eastX + S * 0.8} y={-H * 3.5} w={S * 2.2} h={S * 2.2}><Island variant={0} decorative /></At>
        <At x={westX - S * 3.6} y={-H * 15} w={S * 2} h={S * 2}><Island variant={1} decorative /></At>
        <At x={eastX + S * 1} y={-H * 15} w={S * 2} h={S * 2}><Island variant={2} decorative /></At>
        <At x={minX + S * 0.6} y={-H * 0.5} w={S * 2} h={S}><Waves decorative /></At>
        <At x={maxX - S * 2.6} y={-H * 20} w={S * 2} h={S}><Waves decorative /></At>
        <text x={westX - S * 2} y={-H * 9 - S * .35} textAnchor="middle" className="hand" fontSize="16" fill="#795D43" transform={`rotate(-6 ${westX - S * 2} ${-H * 9})`}>here be pirates</text>
        <text x={eastX + S * 2} y={-H * 9 - S * .35} textAnchor="middle" className="hand" fontSize="16" fill="#795D43" transform={`rotate(6 ${eastX + S * 2} ${-H * 9})`}>home &amp; harbour</text>
      </g>

      {/* the supply line of the long voyage */}
      {line !== null && (() => { const y = -(line - .5) * H; return (
        <g>
          <line x1={westX + S * .5} x2={eastX - S * .5} y1={y} y2={y} stroke="#795D43" strokeWidth="2" strokeDasharray="10 6" />
          <text x={westX + S * .6} y={y + 18} className="hand" fontSize="17" fill="#795D43">supply line</text>
        </g>); })()}

      {/* open water */}
      {spaces.map(s => <Hex key={s.id} s={s} used={used.includes(s.id)} />)}

      {/* where we have been */}
      <polyline points={trail} fill="none" stroke="#211C1D" strokeWidth="2.2" strokeDasharray="2 6" strokeLinecap="round" opacity=".75" />

      {/* where each colour would take us */}
      {showArrows && here && (Object.entries(here.to) as [Color, string][]).map(([col]) => {
        const [tx, ty] = xy(here.c + STEP[col][0], here.r + STEP[col][1]);
        return <line key={col} x1={sx + (tx - sx) * .38} y1={sy + (ty - sy) * .38} x2={sx + (tx - sx) * .72} y2={sy + (ty - sy) * .72} stroke={CARD_COLOR[col]} strokeWidth="5" strokeLinecap="round" markerEnd="" opacity=".9" />;
      })}

      <motion.g initial={false} animate={{ x: sx, y: sy }} transition={quick ? { duration: 0 } : { type: 'spring', stiffness: 40, damping: 14 }}>
        <circle r={S * .62} fill="#E9E0D0" opacity=".55" />
        <g className="sway"><At x={-S * .62} y={-S * .7} w={S * 1.24} h={S * 1.24}><Ship decorative /></At></g>
      </motion.g>
    </svg>
  );
}

function Hex({ s, used }: { s: Space; used: boolean }) {
  const [x, y] = xy(s.c, s.r);
  const fill = s.terrain === 'reach' ? 'rgb(179 154 80 / .14)' : s.terrain === 'harbour' ? 'rgb(233 224 208 / .35)' : 'transparent';
  return (
    <g>
      <title>{s.action ? `${MAP_ACTION[s.action].name}${used ? ' (spent)' : ''}` : s.terrain === 'reach' ? 'Kraken\'s Reach' : 'Open sea'}</title>
      <polygon points={hex(x, y)} fill={fill} stroke="#795D43" strokeWidth="1.2" strokeDasharray="3 3" />
      {s.terrain === 'shallows' && <polygon points={hex(x, y, S - 8)} fill="url(#hatch)" />}
      {s.action && (
        <g opacity={used ? .3 : 1}>
          <circle cx={x} cy={y} r={S * .55} fill={s.action === 'feed' ? '#8F3739' : '#211C1D'} />
          <At x={x - S * .38} y={y - S * .38} w={S * .76} h={S * .76} color="#E9E0D0"><ActionIcon action={s.action} decorative /></At>
        </g>
      )}
    </g>
  );
}

export function Legend({ map, compact }: { map: MapId; compact?: boolean }) {
  const acts = [...new Set(Object.values(MAPS[map].actions))];
  return (
    <ul className={compact ? 'grid grid-cols-2 gap-2 text-sm' : 'flex flex-col gap-2 text-sm'} aria-label="Chart legend">
      {acts.map(a => (
        <li key={a} className="flex items-start gap-2">
          <span className={`shrink-0 w-7 h-7 rounded-full grid place-items-center ${a === 'feed' ? 'bg-blood' : 'bg-char'}`}><ActionIcon action={a} className="w-5 text-bone" decorative /></span>
          {compact ? <span className="display self-center leading-tight">{MAP_ACTION[a].name}</span> : <span><b className="display">{MAP_ACTION[a].name}.</b> {MAP_ACTION[a].text}</span>}
        </li>
      ))}
    </ul>
  );
}
