import { useId, type ReactNode } from 'react';

// ABYSS illustration set: engraved / woodcut style inline SVG. Primary ink is currentColor.

type Pt = [number, number];
type Base = { className?: string; decorative?: boolean };

const GOLD = '#C49A54';
const BLOOD = '#A63D38';
const SEA = '#2F6F8F';
const PARCH = '#E5D2A9';
const CHAR = '#102A3A';
const BONE = '#F1E9D7';

/* ---------- geometry helpers ---------- */

const f = (n: number) => Math.round(n * 10) / 10;
const rnd = (i: number) => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

/** Catmull-Rom spline through points as cubic beziers. */
function curve(p: Pt[], closed = false) {
  const n = p.length;
  const at = (i: number) => (closed ? p[(i + n) % n] : p[Math.max(0, Math.min(n - 1, i))]);
  let d = `M${f(p[0][0])} ${f(p[0][1])}`;
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    d += `C${f(p1[0] + (p2[0] - p0[0]) / 6)} ${f(p1[1] + (p2[1] - p0[1]) / 6)} ${f(p2[0] - (p3[0] - p1[0]) / 6)} ${f(p2[1] - (p3[1] - p1[1]) / 6)} ${f(p2[0])} ${f(p2[1])}`;
  }
  return closed ? d + 'Z' : d;
}

/** Hand-drawn (slightly irregular) closed ellipse. */
function ring(cx: number, cy: number, rx: number, ry = rx, seed = 1, amp = 1, n = 28) {
  return curve(Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2, k = 1 + ((rnd(seed * 31 + i) - 0.5) * 2 * amp) / Math.max(rx, ry);
    return [cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k] as Pt;
  }), true);
}

const circ = (x: number, y: number, r: number) => `M${f(x - r)} ${f(y)}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;

function sample(p: Pt[], per = 10): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i < p.length - 1; i++) {
    const [p0, p1, p2, p3] = [p[Math.max(0, i - 1)], p[i], p[i + 1], p[Math.min(p.length - 1, i + 2)]];
    for (let k = 0; k < per; k++) {
      const t = k / per, t2 = t * t, t3 = t2 * t;
      out.push([0, 1].map((j) => 0.5 * (2 * p1[j] + (-p0[j] + p2[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t2 + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t3)) as Pt);
    }
  }
  out.push(p[p.length - 1]);
  return out;
}

/** Filled tapering stroke along a spline: tentacles, blades, limbs, fronds. */
function taper(p: Pt[], w0: number, w1: number) {
  const s = sample(p), L: Pt[] = [], R: Pt[] = [];
  s.forEach((q, i) => {
    const a = s[Math.max(0, i - 1)], b = s[Math.min(s.length - 1, i + 1)];
    const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1;
    const w = (w0 + ((w1 - w0) * i) / (s.length - 1)) / 2;
    L.push([q[0] - (dy / len) * w, q[1] + (dx / len) * w]);
    R.push([q[0] + (dy / len) * w, q[1] - (dx / len) * w]);
  });
  return 'M' + [...L, ...R.reverse()].map((q) => `${f(q[0])} ${f(q[1])}`).join('L') + 'Z';
}

/** n short parallel strokes (dx,dy) starting along the segment (x1,y1)-(x2,y2), lengths jittered. */
function hatch(x1: number, y1: number, x2: number, y2: number, n: number, dx: number, dy: number, seed = 0) {
  let d = '';
  for (let i = 0; i < n; i++) {
    const t = n === 1 ? 0 : i / (n - 1), k = 0.72 + rnd(seed + i) * 0.4;
    d += `M${f(x1 + (x2 - x1) * t)} ${f(y1 + (y2 - y1) * t)}l${f(dx * k)} ${f(dy * k)}`;
  }
  return d;
}

const ticks = (cx: number, cy: number, r1: number, r2: number, n: number) =>
  Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); return `M${f(cx + c * r1)} ${f(cy + s * r1)}L${f(cx + c * r2)} ${f(cy + s * r2)}`; }).join('');

const star4 = (x: number, y: number, r: number) => `M${x} ${y - r}Q${x} ${y} ${x + r} ${y}Q${x} ${y} ${x} ${y + r}Q${x} ${y} ${x - r} ${y}Q${x} ${y} ${x} ${y - r}Z`;

const waveRow = (x: number, y: number, n: number, w: number, h: number) => `M${x} ${y}` + `q${w / 2} ${-h} ${w} 0`.repeat(n);

const useUid = () => 'ab' + useId().replace(/[^a-zA-Z0-9_-]/g, '');

function Svg({ label, decorative, className, viewBox = '0 0 100 100', children }: Base & { label: string; viewBox?: string; children: ReactNode }) {
  return (
    <svg viewBox={viewBox} className={className} fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round"
      {...(decorative ? { 'aria-hidden': true } : { role: 'img', 'aria-label': label })}>
      {children}
    </svg>
  );
}

/* ---------- shared motifs ---------- */

// Flintlock pistol facing right, local box ~100x50.
const PISTOL = 'M30 10.5L96 10.5L97 18L47 19C45 23 43 25 40 26.5C30 30 22 38 18 46C16 50.5 8 51 5.5 46.5C3.5 40 10 30 18 22C24 16 27 13 30 10.5Z';
function Pistol({ t, sw = 2.4, pad = 1 }: { t?: string; sw?: number; pad?: number }) {
  return (
    <g transform={t}>
      <path d={PISTOL} fill="currentColor" stroke="currentColor" strokeWidth={pad} />
      <path d="M47 19C49 28 41 31 35 27.5M41.5 20L40.5 25.5M32 11C29 6 32 2.5 36.5 3.5L38 10.5M96.5 9V19.5M60 10V19" strokeWidth={sw} />
    </g>
  );
}

function Medallion({ children }: { children: ReactNode }) {
  return (
    <>
      <path d={ring(100, 100, 94, 94, 3, 1.1, 36)} strokeWidth={3.4} />
      <path d={ring(100, 100, 86, 86, 7, 0.8, 36)} strokeWidth={1.4} />
      <path d={ticks(100, 100, 87.8, 92, 72)} strokeWidth={1} />
      {children}
    </>
  );
}

/* ---------- 1. Emblem ---------- */

const SKULL: Pt[] = [[54, 104], [50, 80], [58, 54], [76, 36], [100, 28], [126, 33], [144, 50], [151, 76], [147, 102], [136, 118], [133, 136], [122, 145], [100, 146], [80, 145], [68, 136], [66, 118]];
const JAW: Pt[] = [[74, 151], [100, 153], [128, 151], [127, 162], [116, 171], [100, 172], [86, 171], [75, 162]];
const HARPOON = 'M0 -6L10 16L3 12L3 24L-3 24L-3 12L-10 16Z';

export function Emblem({ className, decorative }: Base) {
  const id = useUid(), skull = curve(SKULL, true), jaw = curve(JAW, true);
  const tent = taper([[90, 97], [76, 104], [62, 112], [46, 112], [34, 100], [35, 86], [46, 80], [53, 88], [46, 94]], 12, 2.6);
  return (
    <Svg viewBox="0 0 200 200" label="ABYSS skull insignia" decorative={decorative} className={className}>
      <mask id={id} maskUnits="userSpaceOnUse" x="0" y="0" width="200" height="200">
        <g stroke="#fff" fill="#fff">
          {/* compass ring and cardinal points behind the skull */}
          <path d={ring(100, 100, 91, 91, 6, 0.6, 36)} strokeWidth={3} fill="none" />
          <path d={ticks(100, 100, 85, 88.5, 32)} strokeWidth={1.4} fill="none" />
          <path d="M100 0L106 20L100 16L94 20ZM100 200L106 180L100 184L94 180ZM200 100L180 94L184 100L180 106ZM0 100L20 94L16 100L20 106Z" strokeWidth={1} />
          <path d="M34 174L164 44M166 174L36 44" strokeWidth={8} fill="none" />
          <path d="M44 164l3 -3M51 157l3 -3M156 164l-3 -3M149 157l-3 -3" strokeWidth={12} />
          <path d={circ(28, 180, 6) + circ(172, 180, 6)} strokeWidth={4} fill="none" />
          <path d={HARPOON} transform="translate(170 38) rotate(45)" />
          <path d={HARPOON} transform="translate(30 38) rotate(-45)" />
        </g>
        <path d={skull + jaw} stroke="#000" fill="#000" strokeWidth={14} />
        <path d={skull} fill="#fff" />
        <path d={jaw} stroke="#000" strokeWidth={6} fill="#fff" />
        <g fill="#000" stroke="none">
          <path d={curve([[65, 91], [71, 79], [84, 77], [95, 84], [96, 97], [88, 106], [75, 107], [66, 100]], true)} />
          <path d={curve([[105, 85], [116, 78], [129, 80], [135, 91], [133, 101], [124, 107], [112, 106], [105, 97]], true)} />
          <path d="M100 108C96 114 91 120 93 125C96 126 99 123 100 121C101 123 104 126 107 125C109 120 104 114 100 108Z" />
          <path d="M51 76l8 3l-6 5Z" />
        </g>
        <g stroke="#000" strokeLinecap="round">
          <path d="M84 132V168M93 133V171M102 133V172M111 133V171M120 132V168" strokeWidth={3.4} />
          <path d="M111 29L115 42L107 51L114 61L109 68" strokeWidth={3.2} />
          <path d={hatch(134, 54, 146, 88, 6, -9, 3, 4)} strokeWidth={1.8} />
          <path d={hatch(118, 112, 130, 108, 3, 2, 6, 9)} strokeWidth={1.6} />
          <path d={tent} strokeWidth={8} fill="#000" />
        </g>
        <path d={tent} fill="#fff" />
        <path d={circ(62, 108, 1.7) + circ(50, 107, 1.5) + circ(41, 99, 1.3) + circ(40, 89, 1.1)} fill="#000" />
      </mask>
      <rect width="200" height="200" fill="currentColor" stroke="none" mask={`url(#${id})`} />
    </Svg>
  );
}

/* ---------- 2. Wordmark ---------- */

export function Wordmark({ className, decorative }: Base) {
  const id = useUid();
  return (
    <Svg viewBox="0 0 600 140" label="ABYSS" decorative={decorative} className={className}>
      <defs>
        <pattern id={id} width="4.5" height="4.5" patternUnits="userSpaceOnUse" patternTransform="rotate(40)">
          <path d="M0 0V4.5" stroke="currentColor" strokeWidth={1.5} />
        </pattern>
      </defs>
      <g fontFamily="'IM Fell English SC', 'IM Fell English', Georgia, serif" fontSize={112} textAnchor="middle" letterSpacing={14} stroke="none">
        <text x={312} y={101} fill={`url(#${id})`}>ABYSS</text>
        <text x={307} y={97} fill="currentColor">ABYSS</text>
      </g>
      <path d={curve([[70, 12], [200, 10.5], [300, 12], [420, 11], [530, 12]])} strokeWidth={1.4} />
      <path d={curve([[46, 121], [150, 119.5], [270, 121]])} strokeWidth={2.6} />
      <path d={curve([[330, 121], [450, 122], [554, 120.5]])} strokeWidth={2.6} />
      <path d="M100 127H262M338 127H500" strokeWidth={1} />
      <path d="M300 112L309 121L300 130L291 121Z" fill="currentColor" />
      <path d={circ(280, 121, 2.4) + circ(320, 121, 2.4)} fill="currentColor" stroke="none" />
      <path d="M46 121C34 121 30 113 36 109C42 106 46 113 40 115M554 120.5C566 121 570 113 564 109C558 106 554 113 560 115" strokeWidth={2} />
    </Svg>
  );
}

/* ---------- 3. Faction sigils ---------- */

export function AnchorSigil({ className, decorative }: Base) {
  return (
    <Svg label="Sailors: anchor" decorative={decorative} className={className}>
      <path d={ring(50, 14, 7, 7, 2, 0.5, 12)} strokeWidth={5} />
      <path d={taper([[50, 21], [50.6, 52], [50, 86]], 7, 9.5)} fill="currentColor" stroke="none" />
      <path d={curve([[29, 30], [50, 28.5], [71, 30]])} strokeWidth={7} />
      <path d={circ(27, 30, 4.5) + circ(73, 30, 4.5)} fill="currentColor" stroke="none" />
      <path d={curve([[17, 60], [26, 80], [50, 89], [74, 80], [83, 60]])} strokeWidth={7} />
      <path d="M10 66L16 47L28 63Z M90 66L84 47L72 63Z M44 88L50 97L56 88Z" fill="currentColor" strokeWidth={2} />
      <path d={curve([[57, 13], [64, 22], [57, 34], [43, 44], [42, 55], [56, 62], [60, 71]])} strokeWidth={2.2} />
    </Svg>
  );
}

export function SkullSigil({ className, decorative }: Base) {
  const id = useUid();
  const skull = ring(50, 42, 21, 19, 4, 0.8, 18) + 'M39 54H61L59 66Q50 70 41 66Z';
  return (
    <Svg label="Pirates: skull and crossed cutlasses" decorative={decorative} className={className}>
      <mask id={id} maskUnits="userSpaceOnUse" x="0" y="0" width="100" height="100">
        <g fill="#fff" stroke="#fff" strokeWidth={4}>
          <path d={taper([[20, 84], [44, 54], [66, 26], [82, 10]], 8, 1.5)} />
          <path d={taper([[80, 84], [56, 54], [34, 26], [18, 10]], 8, 1.5)} />
          <path d="M12 92L20 84M88 92L80 84" strokeWidth={6} />
          <path d="M14 78Q22 74 26 86M86 78Q78 74 74 86" fill="none" strokeWidth={3.4} />
        </g>
        <path d={skull} fill="#000" stroke="#000" strokeWidth={9} />
        <path d={skull} fill="#fff" />
        <g fill="#000">
          <path d={ring(42, 43, 6, 5.5, 2, 0.6, 10) + ring(58, 43, 6, 5.5, 3, 0.6, 10)} />
          <path d="M50 49L47 56H53Z" />
          <path d="M45 58V68M50 58V69M55 58V68" stroke="#000" strokeWidth={2.4} />
        </g>
      </mask>
      <rect width="100" height="100" fill="currentColor" stroke="none" mask={`url(#${id})`} />
    </Svg>
  );
}

const EYE_IRIS = (x: number, y: number, r: number) => circ(x, y, r) + `M${x} ${y - r * 0.85}Q${x + r * 0.42} ${y} ${x} ${y + r * 0.85}Q${x - r * 0.42} ${y} ${x} ${y - r * 0.85}Z`;

export function KrakenSigil({ className, decorative }: Base) {
  const arms = Array.from({ length: 8 }, (_, i) => {
    const a = (i * Math.PI) / 4, p = (r: number, da: number): Pt => [50 + Math.cos(a + da) * r, 50 + Math.sin(a + da) * r];
    return taper([p(24, 0), p(35, 0.1), p(44, 0.36), p(42, 0.62), p(35.5, 0.7), p(34, 0.56)], 7.5, 1.4);
  });
  return (
    <Svg label="Cult: tentacled eye" decorative={decorative} className={className}>
      <path d={arms.join('')} fill="currentColor" stroke="none" />
      <path d={ring(50, 50, 24, 24, 5, 0.6, 20)} strokeWidth={3.6} />
      <path d="M33 50Q50 36 67 50Q50 64 33 50Z" strokeWidth={2.8} />
      <path d={EYE_IRIS(50, 50, 7)} fill="currentColor" fillRule="evenodd" stroke="none" />
    </Svg>
  );
}

export function FactionSigil({ faction, className, decorative }: Base & { faction: 'sailor' | 'pirate' | 'cult' }) {
  const S = faction === 'sailor' ? AnchorSigil : faction === 'pirate' ? SkullSigil : KrakenSigil;
  return <S className={className} decorative={decorative} />;
}

/* ---------- 4. Character art ---------- */

export type CharacterId = 'captain' | 'quartermaster' | 'powder_thief' | 'bosun' | 'pearl_diver' | 'lookout' | 'confessor' | 'surgeon'
  | 'firebrand' | 'chaplain' | 'bilge_rat' | 'helmsman' | 'gravedigger' | 'cabin_boy' | 'stargazer';

const KEY = 'M0 6V40M0 31H7V35H0M0 37.5H5.5';
type Draw = (a: string, uid: string) => ReactNode;

const CHARACTERS: Record<CharacterId, [string, Draw]> = {
  captain: ['Captain: sealed commission', (a) => (
    <>
      <path d="M64 58Q100 54 136 58L135 100Q137 121 135 142Q100 146 65 142Q63 121 65 100Z" strokeWidth={3} />
      <path d="M54 50Q100 44 146 50Q151 57 146 64Q100 58 54 64Q49 57 54 50ZM54 136Q100 130 146 136Q151 143 146 150Q100 144 54 150Q49 143 54 136Z" strokeWidth={3} />
      <path d={circ(54, 57, 4) + circ(146, 57, 4) + circ(54, 143, 4) + circ(146, 143, 4)} strokeWidth={1.6} />
      <path d="M84 70H116" strokeWidth={2.6} />
      <path d={[56, 48, 52, 42, 30].map((l, i) => `M74 ${82 + i * 9}h${l}`).join('')} strokeWidth={1.3} />
      <path d={curve([[74, 128], [80, 122], [84, 130], [90, 122], [96, 128], [104, 126]])} strokeWidth={1.8} />
      <path d={hatch(140, 66, 139, 132, 10, 6, 1, 3)} strokeWidth={1.2} />
      <path d="M122 140L115 166L120 162L124 167L127 144ZM134 140L142 164L137 161L133 166L130 144Z" fill={a} strokeWidth={2} />
      <path d={ring(128, 128, 16, 16, 9, 1.6, 14)} fill={a} strokeWidth={2.6} />
      <path d={ring(128, 128, 10, 10, 4, 0.5, 14)} strokeWidth={1.2} />
      <path d="M128 121V135M123 131Q128 137 133 131M124 123.5H132" strokeWidth={1.8} />
    </>
  )],
  quartermaster: ['Quartermaster: powder keg and keys', (a) => (
    <>
      <path d="M60 72C50 98 50 126 60 154L118 154C128 126 128 98 118 72Z" strokeWidth={3.2} />
      <path d={ring(89, 72, 29, 7, 2, 0.6, 16)} strokeWidth={3} />
      <path d="M55 86Q89 95 123 86M54 140Q89 149 124 140" strokeWidth={4.2} />
      <path d="M74 78Q70 113 74 152M89 80V155M104 78Q108 113 104 152" strokeWidth={1.4} />
      <path d={hatch(112, 96, 113, 134, 7, 9, 0, 2)} strokeWidth={1.2} />
      <path d={circ(89, 72, 4)} fill="currentColor" />
      <path d={curve([[90, 70], [98, 58], [92, 48], [98, 40]])} strokeWidth={2} />
      <path d={star4(99, 37, 7)} fill={a} strokeWidth={1.4} />
      <path d="M66 112l6 6m0 -6l-6 6M78 112l6 6m0 -6l-6 6" strokeWidth={2.4} />
      <path d={ring(144, 72, 12, 12, 6, 0.6, 14)} strokeWidth={3.2} />
      <g transform="translate(137 92) rotate(14)"><path d={circ(0, 0, 6)} fill={a} strokeWidth={2.6} /><path d={KEY} strokeWidth={3.4} /></g>
      <g transform="translate(153 90) rotate(-12)"><path d={circ(0, 0, 6)} fill={a} strokeWidth={2.6} /><path d={KEY} strokeWidth={3.4} /></g>
      <path d="M48 162h22M110 162h26M60 168h50" strokeWidth={1.2} />
    </>
  )],
  powder_thief: ['Powder Thief: hand snatching a pistol', (a, uid) => {
    const hand = curve([[60, 118], [68, 98], [86, 91], [102, 95], [106, 106], [101, 119], [88, 127], [71, 130]], true);
    return (
      <>
        <mask id={uid} maskUnits="userSpaceOnUse" x="0" y="0" width="200" height="200">
          <rect width="200" height="200" fill="#fff" />
          <path d={hand} fill="#000" stroke="#000" strokeWidth={8} />
          <path d="M28 170L58 124L80 136L50 178Z" fill="#000" stroke="#000" strokeWidth={8} />
        </mask>
        <g mask={`url(#${uid})`}><Pistol t="translate(66 60) scale(1)" sw={2.6} /></g>
        <path d={hand} strokeWidth={3} />
        <path d="M86 95Q94 101 92 111M96 98Q102 104 100 114M74 104Q86 98 98 100" strokeWidth={2} />
        <path d="M30 168L58 124M52 176L78 136" strokeWidth={3} />
        <path d="M56 121L62 114L66 123L72 118L74 127L80 124L78 136L58 128Z" fill={a} strokeWidth={2} />
        <path d={hatch(40, 162, 54, 140, 6, 12, 6, 5)} strokeWidth={1.2} />
        <path d="M34 92Q46 86 56 90M30 104Q42 100 52 102M38 80Q48 74 58 78" strokeWidth={1.8} />
        <path d={circ(120, 140, 1.6) + circ(128, 150, 1.3) + circ(116, 156, 1.8) + circ(132, 162, 1.2)} fill="currentColor" stroke="none" />
      </>
    );
  }],
  bosun: ['Bosun: whistle and coiled rope', (a) => {
    const sp = Array.from({ length: 70 }, (_, i) => { const t = i / 69, an = t * Math.PI * 2 * 3.2; return [100 + Math.cos(an) * (8 + t * 50), 130 + Math.sin(an) * (8 + t * 50) * 0.42] as Pt; });
    return (
      <>
        <path d={curve(sp)} strokeWidth={5.2} />
        <path d={sp.filter((_, i) => i % 2 && i > 6).map(([x, y]) => `M${f(x - 1.6)} ${f(y + 1.8)}l3.2 -3.6`).join('')} strokeWidth={1.1} />
        <path d={curve([[sp[69][0], sp[69][1]], [162, 112], [150, 94], [136, 82]])} strokeWidth={5.2} />
        <path d="M66 82L130 64L131 71L68 88Z" fill="currentColor" strokeWidth={2} />
        <path d="M66 80L60 78L62 90L68 88Z" fill="currentColor" strokeWidth={2} />
        <path d={ring(138, 65, 11, 10, 3, 0.4, 14)} fill={a} strokeWidth={2.8} />
        <path d={circ(141, 60, 2.6)} fill="currentColor" stroke="none" />
        <path d="M84 84Q100 100 122 76" strokeWidth={3} />
        <path d={circ(104, 92, 3)} strokeWidth={2} />
        <path d={curve([[104, 95], [98, 106], [104, 116], [112, 120]])} strokeWidth={2.4} strokeDasharray="3 3" />
        <path d={hatch(70, 62, 120, 50, 5, 2, -5, 1)} strokeWidth={1.2} />
      </>
    );
  }],
  pearl_diver: ['Pearl Diver: diver, bubbles and a pearl', (a) => (
    <>
      <path d={waveRow(50, 44, 6, 17, 6)} strokeWidth={1.8} />
      <path d={taper([[132, 64], [120, 82], [108, 98]], 15, 12)} fill="currentColor" stroke="none" />
      <path d={taper([[132, 66], [142, 52], [152, 40]], 9, 4)} fill="currentColor" stroke="none" />
      <path d={taper([[130, 68], [146, 60], [160, 56]], 8, 4)} fill="currentColor" stroke="none" />
      <path d={taper([[112, 96], [100, 112], [90, 126]], 6.5, 3)} fill="currentColor" stroke="none" />
      <path d={taper([[116, 100], [108, 116], [98, 130]], 6, 3)} fill="currentColor" stroke="none" />
      <path d={circ(102, 106, 9)} fill="currentColor" stroke="none" />
      <path d="M108 100Q120 104 126 98M106 98Q116 96 122 90" strokeWidth={1.6} />
      <path d={circ(86, 92, 3) + circ(80, 78, 4.4) + circ(88, 66, 2.6) + circ(76, 58, 5) + circ(92, 52, 2)} strokeWidth={1.8} />
      <path d="M58 146C66 166 134 166 142 146C122 154 78 154 58 146Z" strokeWidth={3} />
      <path d="M58 144C62 126 104 116 130 126C120 132 92 138 58 144Z" strokeWidth={3} />
      <path d="M74 150l4 8M88 153l2 8M112 153l-2 8M126 150l-4 8M72 134l6 4M90 128l4 6M108 124l2 6" strokeWidth={1.3} />
      <path d={circ(100, 148, 8)} fill={a} strokeWidth={2} />
      <path d="M96 144Q98 142 101 142" strokeWidth={1.4} />
      <path d={taper([[48, 164], [44, 144], [52, 128], [46, 112]], 5, 1)} fill="currentColor" stroke="none" />
      <path d={taper([[154, 164], [158, 146], [150, 132]], 4.5, 1)} fill="currentColor" stroke="none" />
      <path d="M40 166Q100 160 160 166" strokeWidth={2} />
    </>
  )],
  lookout: ['Lookout: crow\'s nest and spyglass', (a) => (
    <>
      <path d="M100 30V176" strokeWidth={5} />
      <path d="M100 32L134 37L125 43L136 49L100 48Z" fill={a} strokeWidth={2.2} />
      <path d="M76 128L44 170M124 128L156 170M66 142L134 142M56 156L144 156" strokeWidth={1.6} />
      <path d={circ(88, 82, 8)} fill="currentColor" stroke="none" />
      <path d="M77 80Q88 66 100 79Z" fill="currentColor" strokeWidth={2} />
      <path d="M74 98Q84 86 98 92" strokeWidth={3} />
      <g transform="translate(94 83) rotate(-15)">
        <path d="M0 -3H20V3H0ZM19 -3.8H38V3.8H19ZM37 -4.8H58V4.8H37Z" fill="currentColor" strokeWidth={1.4} />
      </g>
      <path d="M70 96L130 96L124 128L76 128Z" strokeWidth={3} />
      <path d="M66 96H134" strokeWidth={5.4} />
      <path d="M85 100L86 127M100 100V128M115 100L114 127" strokeWidth={1.4} />
      <path d={hatch(120, 102, 117, 124, 6, 5, 0, 8)} strokeWidth={1.1} />
      <path d="M138 108q5 -5 10 0q5 -5 10 0M50 64q4 -4 8 0q4 -4 8 0" strokeWidth={2} />
      <path d={waveRow(36, 170, 4, 14, 4) + waveRow(122, 170, 3, 14, 4)} strokeWidth={1.4} />
    </>
  )],
  confessor: ['Confessor: hooded figure with rosary', (a) => (
    <>
      <path d="M100 42C76 44 64 64 64 86C62 104 56 122 50 168L150 168C144 122 138 104 136 86C136 64 124 44 100 42Z" strokeWidth={3.2} />
      <path d="M100 60C86 62 80 76 82 92C86 103 114 103 118 92C120 76 114 62 100 60Z" fill="currentColor" strokeWidth={2} />
      <path d="M88 84Q92 81 96 84Q92 86 88 84ZM104 84Q108 81 112 84Q108 86 104 84Z" fill={a} stroke="none" />
      <path d="M78 62Q72 80 74 100M122 62Q128 80 126 100" strokeWidth={1.4} />
      <path d="M84 110Q80 140 76 168M116 110Q120 140 124 168M100 124V168" strokeWidth={1.6} />
      <path d={hatch(66, 104, 57, 160, 10, 11, 2, 2)} strokeWidth={1.2} />
      <path d="M86 112Q100 102 114 112Q100 122 86 112Z" strokeWidth={2.6} />
      <path d={sample([[94, 118], [88, 130], [92, 142], [100, 146]], 3).map(([x, y]) => circ(x, y, 1.9)).join('')} fill="currentColor" stroke="none" />
      <path d="M100 146V161M95 151H105" stroke={a} strokeWidth={2.8} />
      <path d="M100 146V161M95 151H105" strokeWidth={0.8} />
    </>
  )],
  surgeon: ['Surgeon: bone saw and needle', (a) => (
    <>
      <g transform="rotate(-16 100 96)">
        <path d="M48 104L152 104L152 112L48 112Z" strokeWidth={2.6} />
        <path d={'M50 112' + 'l3 5l3 -5'.repeat(17)} strokeWidth={1.6} />
        <path d="M150 104L150 76Q100 54 54 76L54 104" strokeWidth={4.4} />
        <path d={hatch(64, 104, 140, 104, 12, 0, 4, 2)} strokeWidth={1} />
        <path d="M46 100C34 104 30 120 36 130L48 126C46 118 48 112 54 108Z" fill={a} strokeWidth={2.6} />
      </g>
      <path d="M86 150A26 26 0 0 1 136 136" strokeWidth={3.4} />
      <path d={circ(85, 150, 2.4)} strokeWidth={1.4} />
      <path d={curve([[84, 152], [72, 142], [66, 158], [54, 150], [48, 136]])} stroke={a} strokeWidth={2.2} />
      <path d={curve([[84, 152], [72, 142], [66, 158], [54, 150], [48, 136]])} strokeWidth={0.7} />
      <path d="M142 150C138 156 138 160 142 161C146 160 146 156 142 150Z" fill="currentColor" strokeWidth={1.4} />
      <path d="M152 162C150 165 150 167 152 167.6C154 167 154 165 152 162Z" fill="currentColor" strokeWidth={1.2} />
    </>
  )],
  firebrand: ['Firebrand: lit torch', (a) => (
    <>
      <path d={taper([[86, 172], [96, 132], [104, 104]], 8, 12)} fill="currentColor" stroke="none" />
      <path d={hatch(88, 128, 96, 106, 5, 14, 0, 6)} strokeWidth={1.6} />
      <path d="M90 106L118 100L116 112L94 116Z" fill="currentColor" strokeWidth={2} />
      <path d="M104 102C82 96 76 72 90 54C90 64 96 66 98 60C96 46 102 36 114 26C110 42 120 48 124 58C126 50 130 46 133 44C136 64 130 92 104 102Z" fill={a} strokeWidth={2.8} />
      <path d="M106 94C96 90 95 76 103 66C105 74 111 74 112 68C118 76 117 90 106 94Z" strokeWidth={1.8} />
      <path d={star4(72, 46, 5) + star4(142, 32, 4) + star4(146, 74, 5) + star4(66, 76, 3.5) + star4(126, 14 + 6, 3)} fill="currentColor" strokeWidth={0.8} />
      <path d="M112 24Q120 14 114 8M84 36Q78 30 82 24" strokeWidth={1.4} />
      <path d="M40 160Q60 150 70 164M130 164Q144 150 160 160" strokeWidth={1.4} />
    </>
  )],
  chaplain: ['Chaplain: ship\'s bell and book', (a) => (
    <>
      <path d="M68 48L132 48" strokeWidth={5.4} />
      <path d="M95 48Q100 38 105 48" strokeWidth={3} />
      <path d="M80 112C82 92 84 64 100 58C116 64 118 92 120 112C124 116 128 118 130 122L70 122C72 118 76 116 80 112Z" fill={a} strokeWidth={3} />
      <path d="M73 116Q100 111 127 116M83 76Q100 72 117 76" strokeWidth={1.8} />
      <path d="M89 72Q85 92 84 108" strokeWidth={1.3} />
      <path d={hatch(110, 80, 116, 112, 7, 6, 0, 3)} strokeWidth={1.3} />
      <path d="M100 122V127" strokeWidth={2} />
      <path d={circ(100, 130, 4)} fill="currentColor" stroke="none" />
      <path d="M100 146C88 138 70 138 56 144L56 168C70 162 88 162 100 170ZM100 146C112 138 130 138 144 144L144 168C130 162 112 162 100 170Z" strokeWidth={2.8} />
      <path d={[0, 1, 2, 3].map((i) => `M62 ${149 + i * 5}Q76 ${145 + i * 5} 94 ${150 + i * 5}M106 ${150 + i * 5}Q124 ${145 + i * 5} 138 ${149 + i * 5}`).join('')} strokeWidth={1.1} />
      <path d="M100 168L102 180L99 176L97 180Z" fill={a} strokeWidth={1.4} />
    </>
  )],
  bilge_rat: ['Bilge Rat: rat on a logbook', (a) => (
    <>
      <path d="M44 128L136 120L158 136L66 146Z" strokeWidth={3} />
      <path d="M44 128L44 142L66 160L158 150L158 136M66 146V160" strokeWidth={3} />
      <path d="M70 151L154 142M70 155L154 146" strokeWidth={1} />
      <path d="M100 124L112 142L112 156" stroke={a} strokeWidth={5} />
      <path d="M107 146h10v8h-10Z" fill={a} strokeWidth={1.6} />
      <path d={hatch(48, 132, 62, 146, 5, 0, 8, 2)} strokeWidth={1.1} />
      <path d="M120 128C126 112 118 92 100 88C90 86 82 90 76 96C70 98 62 100 56 105C62 109 70 111 78 110C80 120 88 128 100 130Z" fill="currentColor" strokeWidth={2} />
      <path d={circ(86, 87, 7.5)} fill="currentColor" stroke="none" />
      <path d={circ(86, 87, 3.6)} strokeWidth={1.2} stroke={a} />
      <path d={circ(71, 99, 2.2)} fill={a} stroke="none" />
      <path d="M58 104L44 100M58 105L44 106M58 106L46 112" strokeWidth={1} />
      <path d={taper([[118, 126], [138, 130], [152, 120], [150, 104], [140, 106]], 4.5, 1)} fill="currentColor" stroke="none" />
      <path d="M88 128l-4 4M106 130l-2 4" strokeWidth={2.4} />
    </>
  )],
  helmsman: ['Helmsman: ship\'s wheel', (a) => (
    <>
      {Array.from({ length: 8 }, (_, i) => {
        const an = (i * Math.PI) / 4 + 0.2, c = Math.cos(an), s = Math.sin(an), p = (r: number): Pt => [100 + c * r, 100 + s * r];
        return (
          <g key={i}>
            <path d={`M${f(p(12)[0])} ${f(p(12)[1])}L${f(p(46)[0])} ${f(p(46)[1])}`} strokeWidth={4.6} />
            <path d={taper([p(46), p(58), p(68)], 5, 7.5)} fill="currentColor" stroke="none" />
            <path d={circ(f(p(70)[0]), f(p(70)[1]), 4.2)} fill="currentColor" stroke="none" />
          </g>
        );
      })}
      <path d={ring(100, 100, 46, 46, 3, 0.8, 30)} strokeWidth={6.5} />
      <path d={ring(100, 100, 38, 38, 8, 0.6, 30)} strokeWidth={2} />
      <path d={ticks(100, 100, 39.5, 42.5, 40)} strokeWidth={1} />
      <path d={ring(100, 100, 13, 13, 2, 0.4, 14)} fill={a} strokeWidth={3} />
      <path d={circ(100, 100, 4)} fill="currentColor" stroke="none" />
    </>
  )],
  gravedigger: ['Gravedigger: shovel and grave marker on a shore', (a) => (
    <>
      <path d="M150 38A16 16 0 1 0 164 62A12 12 0 1 1 150 38Z" fill={a} strokeWidth={1.6} />
      <path d={waveRow(34, 122, 3, 12, 4) + waveRow(40, 112, 2, 12, 4)} strokeWidth={1.6} />
      <path d="M28 146C60 138 80 132 100 130C126 128 150 136 174 140" strokeWidth={3} />
      <path d="M92 136C104 116 138 116 150 136" strokeWidth={3} />
      <path d={hatch(104, 126, 142, 126, 8, -3, 6, 2)} strokeWidth={1.2} />
      <path d={hatch(40, 150, 160, 150, 18, 2, 8, 7)} strokeWidth={1.1} />
      <path d="M122 120L123 64M107 82L139 79" strokeWidth={5.4} />
      <path d="M117 76l10 8m0 -8l-10 8" strokeWidth={1.6} />
      <path d="M58 58L84 124" strokeWidth={4} />
      <path d="M50 56Q56 46 66 54L60 60Z" strokeWidth={3} />
      <path d="M76 116L92 122L90 140L74 136Z" fill="currentColor" strokeWidth={2} />
      <path d="M134 74q3 -6 7 -3l4 -2l-2 4q2 4 -4 5Z" fill="currentColor" strokeWidth={1} />
    </>
  )],
  cabin_boy: ['Cabin Boy: lantern and cap', (a) => (
    <>
      <path d={circ(92, 42, 5)} strokeWidth={2.4} />
      <path d="M78 62L106 62L100 50L84 50Z" fill="currentColor" strokeWidth={2} />
      <path d="M82 70L102 70L103 114L81 114Z" fill={a} stroke="none" />
      <path d="M78 64L106 64L108 120L76 120Z" strokeWidth={3} />
      <path d="M92 106C85 100 87 91 92 82C97 91 99 100 92 106Z" fill="currentColor" stroke="none" />
      <path d="M86 70V114M98 70V114" strokeWidth={1.6} />
      <path d="M73 120L111 120L106 129L78 129Z" fill="currentColor" strokeWidth={2} />
      <path d="M64 80l-8 -3M62 96h-10M64 112l-8 4M120 80l8 -3M122 96h10M120 112l8 4" strokeWidth={1.6} />
      <path d="M110 152C112 134 140 130 152 142C160 144 164 148 162 152Z" strokeWidth={3} />
      <path d="M138 150L168 150C166 158 150 158 138 154Z" fill="currentColor" strokeWidth={2} />
      <path d="M130 134Q134 142 132 152M120 140Q124 146 122 152" strokeWidth={1.2} />
      <path d={circ(130, 134, 2.4)} fill="currentColor" stroke="none" />
      <path d="M36 158H164M44 166H156M70 158V166M118 158V166" strokeWidth={1.4} />
    </>
  )],
  stargazer: ['Stargazer: astrolabe and stars', (a) => (
    <>
      <path d={circ(96, 56, 6)} strokeWidth={2.6} />
      <path d="M96 62V70" strokeWidth={3.4} />
      <path d={ring(96, 110, 40, 40, 2, 0.5, 30)} strokeWidth={5} />
      <path d={ring(96, 110, 32, 32, 6, 0.4, 30)} strokeWidth={1.4} />
      <path d={ticks(96, 110, 33.5, 37, 48)} strokeWidth={1} />
      <path d={ring(96, 104, 17, 17, 4, 0.3, 20)} fill={a} strokeWidth={2} />
      <path d="M96 87L100 104L96 121M80 104L113 104M84 94Q96 100 108 94" strokeWidth={1.6} />
      <path d="M66 140L126 80" strokeWidth={4} />
      <path d="M70 130l6 6M116 84l6 6" strokeWidth={3} />
      <path d={circ(96, 110, 3)} fill="currentColor" stroke="none" />
      <path d={star4(148, 52, 9) + star4(160, 92, 5.5) + star4(54, 58, 7) + star4(146, 150, 5) + star4(46, 108, 4)} fill={a} strokeWidth={1.2} />
      <path d="M54 58L148 52L160 92" strokeWidth={0.9} strokeDasharray="2 4" />
    </>
  )],
};

export function CharacterArt({ id, className, decorative, accent = GOLD }: Base & { id: CharacterId | string; accent?: string }) {
  const uid = useUid();
  const c = CHARACTERS[id as CharacterId];
  return (
    <Svg viewBox="0 0 200 200" label={c ? c[0] : id} decorative={decorative} className={className}>
      <Medallion>{c?.[1](accent, uid)}</Medallion>
    </Svg>
  );
}

/* ---------- 5. Avatars ---------- */

const AVATARS: [string, ReactNode][] = [
  ['compass rose', <><path d={star4(32, 32, 19)} fill="currentColor" strokeWidth={1.2} /><path d={star4(32, 32, 11)} transform="rotate(45 32 32)" strokeWidth={2} /><path d={circ(32, 32, 2.4)} fill={PARCH} stroke="none" /></>],
  ['gull', <path d="M11 35C18 24 26 24 32 32C38 24 46 24 53 35C46 30.5 38 32 32 39C26 32 18 30.5 11 35Z" fill="currentColor" strokeWidth={1.4} />],
  ['lantern', <><path d={circ(32, 13.5, 2.6)} strokeWidth={2} /><path d="M24 22H40L37 16H27Z" fill="currentColor" strokeWidth={1.4} /><path d="M24 23H40L41 44H23Z" strokeWidth={3} /><path d="M32 40C28 37 29 32 32 27C35 32 36 37 32 40Z" fill="currentColor" stroke="none" /><path d="M21 44H43L41 49H23Z" fill="currentColor" strokeWidth={1.4} /></>],
  ['bottle with message', <g transform="rotate(38 32 32)"><path d="M25 52V30C25 26 29 24 29.5 21V15H34.5V21C35 24 39 26 39 30V52Z" strokeWidth={3} /><path d="M29 15V10H35V15Z" fill="currentColor" strokeWidth={1.4} /><path d="M29 34H35V47H29Z" fill="currentColor" strokeWidth={1.2} /></g>],
  ['hook', <><path d="M25 11H39V19H25Z" fill="currentColor" strokeWidth={1.6} /><path d="M32 19V34C32 48 16 50 15 39" strokeWidth={4.2} /><path d="M15 39L13 33L19 36Z" fill="currentColor" strokeWidth={1.6} /></>],
  ['spyglass', <g transform="rotate(-35 32 32)"><path d="M10 29H24V35H10ZM24 28H38V36H24ZM38 26.5H54V37.5H38Z" fill="currentColor" strokeWidth={1.4} /></g>],
  ['barrel', <><path d="M21 15C15 25 15 39 21 49H43C49 39 49 25 43 15Z" strokeWidth={3} /><path d="M17 23H47M17 41H47" strokeWidth={3.4} /><path d="M32 15V49" strokeWidth={1.4} /></>],
  ['key', <g transform="rotate(-40 32 32)"><path d={circ(17, 32, 6)} strokeWidth={4} /><path d="M23 32H52M46 32V39M41 32V37" strokeWidth={4} /></g>],
  ['bell', <><path d="M32 12V16" strokeWidth={3} /><path d="M22 42C23 30 24 18 32 16C40 18 41 30 42 42L46 46H18Z" fill="currentColor" strokeWidth={1.6} /><path d={circ(32, 50, 3)} fill="currentColor" stroke="none" /></>],
  ['shell', <><path d="M32 50L14 30C14 16 50 16 50 30Z" fill="currentColor" strokeWidth={2} /><path d="M32 50L21 21M32 50L32 19M32 50L43 21M32 50L16 30M32 50L48 30" stroke={PARCH} strokeWidth={1.4} /><path d="M27 50H37" strokeWidth={3} /></>],
  ['knot', <path d={curve([[12, 46], [22, 44], [30, 34], [36, 22], [44, 18], [48, 26], [42, 34], [30, 34], [20, 28], [20, 20], [28, 18], [34, 26], [40, 40], [52, 46]])} strokeWidth={4} />],
  ['sextant', <><path d="M32 12L13 42M32 12L51 42" strokeWidth={3.2} /><path d="M12 41Q32 56 52 41" strokeWidth={4.4} /><path d={ticks(32, 12, 31, 36, 40).split('M').filter((_, i) => i >= 8 && i <= 14).map((s) => 'M' + s).join('')} strokeWidth={1.4} /><path d="M32 12L22 48" strokeWidth={2.6} /><path d="M36 22H50V28H36Z" fill="currentColor" strokeWidth={1.2} /><path d="M28 9H36V15H28Z" fill="currentColor" strokeWidth={1} /></>],
];

export function Avatar({ n, className, decorative }: Base & { n: number }) {
  const [label, art] = AVATARS[((n % 12) + 12) % 12];
  return (
    <Svg viewBox="0 0 64 64" label={`Crew token: ${label}`} decorative={decorative} className={className}>
      <path d={ring(32, 32, 29.5, 29.5, n + 2, 0.5, 20)} strokeWidth={2.6} />
      <path d={ring(32, 32, 26, 26, n + 9, 0.3, 20)} strokeWidth={0.9} />
      {art}
    </Svg>
  );
}

/* ---------- 6. Map decorations ---------- */

type Paper = { paper?: string };

export function CompassRose({ className, decorative, paper = PARCH }: Base & Paper) {
  const pts = [2, 1, 0].flatMap((tier) => Array.from({ length: 16 }, (_, i) => i).filter((i) => (tier === 0 ? i % 4 === 0 : tier === 1 ? i % 4 === 2 : i % 2 === 1)).map((i) => {
    const a = (i * Math.PI) / 8 - Math.PI / 2, len = [i === 0 ? 70 : 82, 60, 42][tier], w = [11, 8, 5][tier];
    const P = (r: number, side: number): string => `${f(100 + Math.cos(a) * r - Math.sin(a) * side)} ${f(100 + Math.sin(a) * r + Math.cos(a) * side)}`;
    return (
      <g key={i}>
        <path d={`M100 100L${P(w, w)}L${P(len, 0)}Z`} fill={paper} strokeWidth={1.4} />
        <path d={`M100 100L${P(w, -w)}L${P(len, 0)}Z`} fill="currentColor" strokeWidth={1.4} />
      </g>
    );
  }));
  return (
    <Svg viewBox="0 0 200 200" label="Compass rose" decorative={decorative} className={className}>
      <path d={ring(100, 100, 92, 92, 2, 0.8, 36)} strokeWidth={2.6} />
      <path d={ring(100, 100, 86, 86, 5, 0.5, 36)} strokeWidth={1} />
      <path d={ticks(100, 100, 86.5, 91, 64)} strokeWidth={0.9} />
      <path d={ring(100, 100, 46, 46, 8, 0.5, 30)} strokeWidth={1} strokeDasharray="1 3" />
      {pts}
      <path d={circ(100, 100, 5)} fill={paper} strokeWidth={2} />
      <g fill="currentColor" strokeWidth={1.4}>
        <path d="M100 6C93 13 94 22 100 29C106 22 107 13 100 6Z" />
        <path d="M99 27C92 17 82 17 82 24C82 30 89 31 91 26M101 27C108 17 118 17 118 24C118 30 111 31 109 26" fill="none" strokeWidth={3} />
        <path d="M91 30H109" strokeWidth={3.4} />
      </g>
    </Svg>
  );
}

export function Kraken({ className, decorative, paper = PARCH }: Base & Paper) {
  const id = useUid();
  const arms: [Pt[], number][] = [
    [[[128, 160], [112, 110], [88, 84], [64, 80], [56, 98], [70, 106], [76, 96]], 16],
    [[[164, 160], [150, 112], [136, 70], [116, 44], [96, 46], [96, 62], [108, 60]], 14],
    [[[70, 160], [52, 132], [30, 124], [16, 136], [22, 150], [32, 144]], 11],
    [[[272, 160], [290, 112], [314, 86], [340, 82], [348, 100], [334, 108], [328, 96]], 16],
    [[[236, 160], [252, 110], [266, 68], [288, 44], [308, 48], [306, 64], [294, 60]], 14],
    [[[330, 160], [350, 130], [374, 126], [386, 140], [378, 152], [368, 144]], 11],
  ];
  const mantle: Pt[] = [[160, 164], [154, 120], [162, 76], [182, 42], [204, 30], [228, 44], [244, 80], [250, 122], [244, 164]];
  return (
    <Svg viewBox="0 0 400 200" label="Kraken rising from the deep" decorative={decorative} className={className}>
      <defs>
        {/* flesh fades into black where it meets the water */}
        <linearGradient id={id + 'f'} x1="0" y1="30" x2="0" y2="164" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="currentColor" /><stop offset=".65" stopColor="currentColor" /><stop offset="1" stopColor="#05070C" />
        </linearGradient>
        <radialGradient id={id + 'e'}><stop offset="0" stopColor="#F4E46A" /><stop offset=".45" stopColor="#C9A23A" stopOpacity=".55" /><stop offset="1" stopColor="#C9A23A" stopOpacity="0" /></radialGradient>
        <clipPath id={id}><rect width="400" height="162" /></clipPath>
      </defs>
      {/* the black hole in the sea it rises from */}
      <ellipse cx="204" cy="164" rx="196" ry="20" fill="#03080D" opacity=".75" stroke="none" />
      <g clipPath={`url(#${id})`}>
        {arms.map(([p, w], i) => {
          const s = sample(p, 4);
          const pts = s.slice(3, -6).filter((_, k) => k % 2 === 0);
          return (
            <g key={i}>
              <path d={taper(p, w, 2)} fill={`url(#${id}f)`} stroke="#05070C" strokeOpacity=".7" strokeWidth={1.6} />
              <path d={curve(p)} stroke="#FFFFFF" strokeOpacity=".08" strokeWidth={w * .22} />
              {pts.map(([x, y], k) => { const r = Math.max(0.9, (w / 6) * (1 - k / s.length * 1.6)); return (
                <g key={k} stroke="none"><path d={circ(f(x), f(y), r)} fill={paper} opacity=".55" /><path d={circ(f(x), f(y), r * .45)} fill="#05070C" /></g>); })}
            </g>
          );
        })}
        <path d={curve(mantle, true)} fill={`url(#${id}f)`} stroke="#05070C" strokeWidth={3} />
        {/* ridges and scars on the mantle */}
        <path d={hatch(214, 52, 240, 140, 16, 8, 2, 3)} stroke="#05070C" strokeOpacity=".55" strokeWidth={1.4} />
        <path d="M178 66Q192 58 196 72M226 58Q236 66 232 80" stroke="#05070C" strokeOpacity=".6" strokeWidth={2} />
        <path d={circ(190, 84, 3.4) + circ(216, 70, 2.6) + circ(200, 102, 2.2) + circ(228, 98, 3)} fill={paper} fillOpacity=".25" stroke="none" />
        {/* glowing slit eyes under a heavy brow */}
        <g className="glare">
          <path d={circ(181, 122, 16) + circ(227, 122, 16)} fill={`url(#${id}e)`} stroke="none" />
          <path d="M166 122Q181 109 196 122Q181 134 166 122ZM212 122Q227 109 242 122Q227 134 212 122Z" fill="#F4E46A" stroke="#05070C" strokeWidth={1.6} />
          <path d="M181 113Q184 122 181 131Q178 122 181 113ZM227 113Q230 122 227 131Q224 122 227 113Z" fill="#05070C" stroke="none" />
        </g>
        <path d="M162 112Q178 100 198 114M210 114Q230 100 246 112" stroke="#05070C" strokeWidth={4} />
      </g>
      {/* surf breaking around it */}
      <path d={waveRow(10, 160, 19, 20, 7)} stroke="#0B4A58" strokeWidth={2.6} />
      <path d={waveRow(150, 158, 5, 20, 6)} stroke="#D8E8E4" strokeOpacity=".55" strokeWidth={1.6} />
      <path d={waveRow(30, 172, 17, 20, 5) + waveRow(60, 184, 14, 20, 4)} stroke="#0B4A58" strokeOpacity=".7" strokeWidth={1.8} />
    </Svg>
  );
}

export function Ship({ className, decorative, sail = PARCH }: Base & { sail?: string }) {
  const sails = (x: number, top: number, w: number) =>
    `M${x - w} ${top}Q${x} ${top - 3} ${x + w} ${top}L${x + w + 1} ${top + 12}Q${x} ${top + 17} ${x - w - 1} ${top + 12}Z` +
    `M${x - w - 1} ${top + 16}Q${x} ${top + 13} ${x + w + 1} ${top + 16}L${x + w + 2} ${top + 28}Q${x} ${top + 34} ${x - w - 2} ${top + 28}Z`;
  return (
    <Svg label="Ship" decorative={decorative} className={className}>
      <path d="M30 60V14M50 60V8M70 60V16M86 60L98 48M98 48L86 30" stroke="#5A2E10" strokeWidth={2.4} />
      <path d={sails(30, 20, 11) + sails(50, 13, 13) + sails(70, 22, 10)} fill={sail} stroke="#5A2E10" strokeWidth={2} />
      <path d="M84 56L86 32L96 50Z" fill={sail} stroke="#5A2E10" strokeWidth={1.8} />
      <path d="M50 8L62 10L50 13Z" fill="#7A1E1A" stroke="#2A0A08" strokeWidth={1.4} />
      <path d="M8 58L18 58L18 52L28 52L28 60L80 58L92 54C90 66 82 76 62 78L32 78C20 77 12 70 8 58Z" fill="#5A3018" stroke="#1A0C04" strokeWidth={1.6} />
      <path d="M12 66C30 70 70 70 90 62" stroke="#7A1E1A" strokeWidth={3} />
      <path d="M22 72H76" stroke="#B08A48" strokeWidth={1.4} strokeDasharray="2 3" />
      <path d={waveRow(6, 84, 4, 11, 4) + waveRow(54, 84, 4, 11, 4)} stroke="#3E8A88" strokeWidth={2.4} />
      <path d="M20 92h14M48 92h22" strokeWidth={1.2} />
    </Svg>
  );
}

export function SeaMonster({ className, decorative }: Base) {
  const id = useUid();
  return (
    <Svg label="Sea serpent" decorative={decorative} className={className}>
      <clipPath id={id}><rect width="100" height="64" /></clipPath>
      <g clipPath={`url(#${id})`} fill="currentColor" stroke="none">
        <path d={taper([[22, 70], [18, 48], [24, 32], [36, 28]], 12, 8)} />
        <path d="M32 22C42 17 54 20 60 28L46 31L58 36C50 41 40 38 34 34Z" stroke="currentColor" strokeWidth={1.4} />
        <path d="M14 46L8 42L16 38L10 32L19 31L16 24L26 26" stroke="currentColor" strokeWidth={1.6} fill="none" />
        <path d={taper([[42, 70], [52, 44], [64, 70]], 10, 9)} />
        <path d={taper([[70, 70], [78, 52], [86, 70]], 8, 7)} />
        <path d={taper([[88, 68], [92, 56], [96, 48]], 6, 1.4)} />
      </g>
      {/* fangs, a dorsal fin and one glowing eye */}
      <path d="M46 31l2 4l2 -3.6l2 3.4l2 -3M40 36l2 -3l2 3l2 -3" fill={BONE} stroke="none" />
      <path d="M22 40L14 34L22 32L16 26L25 26L22 20L30 24" fill="currentColor" stroke="currentColor" strokeWidth={1} />
      <path d={circ(42, 26, 3.6)} fill="#F4E46A" opacity=".35" stroke="none" />
      <path d={circ(42, 26, 1.8)} fill="#F4E46A" stroke="none" />
      <path d="M92 50L98 42M92 52L100 50" strokeWidth={1.6} />
      <path d="M48 52l4 -3M54 50l4 -1M74 58l3 -3" strokeWidth={1} stroke="#6E8C88" />
      <path d={waveRow(4, 66, 8, 12, 4)} stroke="#6E8C88" strokeWidth={2} />
      <path d={waveRow(12, 76, 6, 12, 3)} stroke="#6E8C88" strokeWidth={1.2} />
    </Svg>
  );
}

/** A broken hull with a snapped mast, half sunk. */
export function Wreck({ className, decorative }: Base) {
  return (
    <Svg viewBox="0 0 100 80" label="Shipwreck" decorative={decorative} className={className}>
      <path d="M10 56L22 40L70 34L88 44L80 58Z" fill="currentColor" strokeWidth={1.6} stroke="#0A0605" />
      <path d="M26 42L28 54M40 38L42 54M54 36L56 54M68 36L70 52" stroke="#5A3A24" strokeWidth={1.4} />
      <path d="M44 38L30 6M30 6L22 14" stroke="currentColor" strokeWidth={3} />
      <path d="M31 9L48 16L36 22Z" fill="#6E5A48" stroke="#0A0605" strokeWidth={1} opacity=".85" />
      <path d="M62 34L76 18" stroke="currentColor" strokeWidth={2.4} />
      <path d={waveRow(2, 58, 8, 12, 4)} stroke="#6E8C88" strokeWidth={2} />
      <path d={waveRow(10, 68, 6, 13, 3)} stroke="#6E8C88" strokeOpacity=".7" strokeWidth={1.4} />
    </Svg>
  );
}

/** A skull half under the waterline: someone sailed here. */
export function DrownedSkull({ className, decorative }: Base) {
  return (
    <Svg label="Drowned skull" decorative={decorative} className={className}>
      <path d="M26 54C22 30 36 16 50 16C64 16 78 30 74 54C72 62 66 64 64 70H36C34 64 28 62 26 54Z" fill="currentColor" stroke="#0A0605" strokeWidth={2} />
      <path d="M33 44Q40 36 46 46Q40 54 33 44ZM54 46Q60 36 67 44Q60 54 54 46Z" fill="#0A0605" stroke="none" />
      <path d={circ(40, 45, 1.6) + circ(60, 45, 1.6)} fill="#C9A23A" stroke="none" />
      <path d="M47 58L50 52L53 58Z" fill="#0A0605" stroke="none" />
      <path d="M40 66V72M46 66V73M52 66V73M58 66V72" stroke="#0A0605" strokeWidth={1.6} />
      <rect x="0" y="68" width="100" height="32" fill="#1C4A52" opacity=".7" stroke="none" />
      <path d={waveRow(4, 70, 8, 12, 4)} stroke="#9EC4BC" strokeWidth={2} />
      <path d={waveRow(12, 82, 6, 13, 3)} stroke="#6E8C88" strokeWidth={1.3} />
    </Svg>
  );
}

export function Island({ variant = 0, className, decorative }: Base & { variant?: 0 | 1 | 2 }) {
  const palm = (x: number, y: number, h: number, k: number) => {
    const top: Pt = [x + h * 0.12, y - h];
    return (
      <g>
        <path d={curve([[x, y], [x - h * 0.08, y - h * 0.5], top])} stroke="#3A2414" strokeWidth={2.6} />
        <path d={[[12, 2, 18, 10], [-12, -4, -18, 4], [8, -9, 17, -7], [-6, -10, -15, -10], [2, 8, -6, 14]].map(([a, b, c, d]) => taper([top, [top[0] + a * k, top[1] + b * k], [top[0] + c * k, top[1] + d * k]], 4.2 * k, 0.6)).join('')} fill="#2E4A2A" stroke="#14200F" strokeWidth={0.8} />
      </g>
    );
  };
  const shapes = [
    { coast: ring(50, 66, 36, 15, 1, 2, 22), art: <>{palm(42, 64, 32, 1)}{palm(62, 66, 22, 0.75)}<path d="M24 66Q50 56 76 66" strokeWidth={1.6} /><path d={hatch(56, 70, 78, 68, 7, -2, 6, 2)} strokeWidth={1.1} /></> },
    { coast: ring(50, 66, 38, 16, 5, 3, 22), art: <><path d="M20 68L32 46L38 54L50 28L58 44L65 38L80 68" strokeWidth={2.6} /><path d={hatch(52, 34, 72, 62, 8, 6, 3, 5) + hatch(36, 52, 46, 40, 3, 4, 4, 2)} strokeWidth={1.2} /><path d={ring(10, 80, 4, 3, 2, 0.6, 8) + ring(90, 52, 3.4, 2.6, 4, 0.5, 8) + ring(84, 84, 2.4, 2, 6, 0.4, 8)} fill="currentColor" strokeWidth={1.2} /></> },
    { coast: ring(50, 62, 42, 17, 9, 2.4, 24), art: <><path d="M14 62Q28 36 44 56Q58 28 84 60" strokeWidth={2.4} /><path d={hatch(46, 52, 76, 54, 7, 5, 4, 1) + hatch(30, 44, 40, 52, 3, 5, 4, 7)} strokeWidth={1.1} /><path d="M24 70l3 -7l3 7M32 72l3 -7l3 7M60 72l3 -7l3 7M68 70l3 -7l3 7" strokeWidth={1.8} /></> },
  ][variant];
  return (
    <Svg label="Island" decorative={decorative} className={className}>
      <path d={shapes.coast} transform="translate(50 64) scale(1.12 1.24) translate(-50 -64)" fill="#6E8C88" fillOpacity=".25" stroke="#9EC4BC" strokeOpacity=".6" strokeWidth={0.9} strokeDasharray="2 3" />
      <path d={shapes.coast} fill={variant === 1 ? '#4A4A34' : '#9C8458'} strokeWidth={2.8} />
      {shapes.art}
    </Svg>
  );
}

export function Waves({ className, decorative }: Base) {
  return (
    <Svg label="Waves" decorative={decorative} className={className}>
      {[[10, 30], [34, 54], [14, 78]].map(([x, y], i) => (
        <g key={i}>
          <path d={waveRow(x, y, 3, 18, 9)} strokeWidth={2.6} />
          <path d={hatch(x + 4, y + 3, x + 48, y + 3, 8, 2, 5, i)} strokeWidth={1.1} />
        </g>
      ))}
    </Svg>
  );
}

export function Harbour({ className, decorative, accent = GOLD }: Base & { accent?: string }) {
  return (
    <Svg label="Harbour lighthouse" decorative={decorative} className={className}>
      <path d="M30 26L8 18M30 32L8 38M50 26L72 18M50 32L72 38" strokeWidth={1.4} strokeDasharray="3 3" />
      <path d="M33 78L36 36H44L47 78Z" strokeWidth={2.6} />
      <path d="M34.6 50H45.4L46 58H34Z M33.6 66H46.4L47 74H33Z" fill="currentColor" strokeWidth={1} />
      <path d="M34 36H46L45 26H35Z" fill={accent} strokeWidth={2.2} />
      <path d="M33 26L40 17L47 26Z" fill="currentColor" strokeWidth={1.6} />
      <path d={ring(40, 80, 16, 5, 3, 1, 12)} fill="currentColor" strokeWidth={1.4} />
      <path d="M54 76H94M58 76V86M70 76V86M82 76V86M92 76V86" strokeWidth={2.6} />
      <path d={waveRow(4, 90, 4, 12, 4) + waveRow(52, 92, 4, 11, 4)} strokeWidth={1.6} />
    </Svg>
  );
}

export function Cove({ className, decorative, tint = BLOOD }: Base & { tint?: string }) {
  return (
    <Svg label="Pirate cove" decorative={decorative} className={className}>
      <path d={[0, 1, 2, 3].map((i) => waveRow(38, 44 + i * 7, 3, 8, 3)).join('')} stroke={tint} strokeWidth={1.2} />
      <path d="M16 34C30 14 76 14 88 36C96 52 90 74 74 82L66 72C78 64 80 48 72 38C62 26 38 28 32 42C28 52 34 64 44 70L38 82C22 74 10 52 16 34Z" strokeWidth={2.6} />
      <path d={hatch(20, 40, 30, 74, 7, 6, -3, 1) + hatch(80, 44, 76, 70, 6, 6, 2, 4) + hatch(40, 22, 70, 22, 6, 2, 5, 9)} stroke={tint} strokeWidth={1.4} />
      <path d="M50 22V4" strokeWidth={2} />
      <path d="M50 4L68 6L63 10L68 14L50 14Z" fill="currentColor" strokeWidth={1.4} />
      <path d={circ(57, 9, 2)} fill={tint} stroke="none" />
      <path d={waveRow(40, 90, 3, 10, 3)} strokeWidth={1.6} />
    </Svg>
  );
}

export function Bay({ className, decorative, tint = SEA }: Base & { tint?: string }) {
  return (
    <Svg label="Bay with a town" decorative={decorative} className={className}>
      <path d={[0, 1, 2, 3, 4].map((i) => waveRow(18 + (i % 2) * 6, 56 + i * 8, 6 - (i > 2 ? 1 : 0), 11, 3.4)).join('')} stroke={tint} strokeWidth={1.6} />
      <path d={curve([[6, 64], [14, 46], [32, 40], [50, 40], [70, 40], [86, 46], [94, 64]])} strokeWidth={2.8} />
      <path d={hatch(10, 54, 26, 44, 4, -4, -6, 2) + hatch(76, 44, 90, 54, 4, 5, -6, 6)} strokeWidth={1.1} />
      <path d="M20 38V28L25 23L30 28V38ZM32 38V30L36 26L40 30V38ZM66 38V29L71 24L76 29V38Z" strokeWidth={1.8} />
      <path d="M44 38V24H60V38ZM50 24V12L54 6L58 12V24" strokeWidth={2} />
      <path d="M54 6V0M52 2H56" strokeWidth={1.4} />
      <path d="M50 38V31Q52 28 54 31V38" fill="currentColor" strokeWidth={1} />
      <path d={waveRow(30, 96, 3, 12, 3)} stroke={tint} strokeWidth={1.2} />
    </Svg>
  );
}

/* ---------- 7. Action icons ---------- */

const ACTIONS: Record<'cabin' | 'flog' | 'tongue' | 'feed', [string, ReactNode]> = {
  cabin: ['Search the cabin', <><path d="M7 22C7 11 41 11 41 22" strokeWidth={3.4} /><path d="M7 22H41V41H7Z" strokeWidth={3.4} /><path d="M14 13V41M34 13V41" strokeWidth={2.4} /><path d="M20 22H28V33H20Z" fill="currentColor" strokeWidth={1.4} /></>],
  flog: ['Flog', <><path d="M7 43L18 31M41 43L30 31" strokeWidth={5.4} /><path d={taper([[18, 31], [28, 21], [36, 9], [44, 11], [42, 18]], 3.6, 1) + taper([[30, 31], [20, 21], [12, 9], [4, 11], [6, 18]], 3.6, 1)} fill="currentColor" stroke="none" /></>],
  tongue: ['Cut the tongue', <><path d="M10 12C10 10 38 10 38 12C40 30 32 42 24 42C16 42 8 30 10 12Z" strokeWidth={3.2} /><path d="M24 14V30" strokeWidth={2.4} /><path d="M40 4L16 30L20 34Z" fill="currentColor" strokeWidth={1.6} /><path d="M13 31L21 39M17 35L9 43" strokeWidth={3.6} /></>],
  feed: ['Feed to the deep', <><path d={circ(31, 9, 4)} fill="currentColor" stroke="none" /><path d="M31 13V27M24 18L38 16M31 27L26 37M31 27L36 36" strokeWidth={3} /><path d={taper([[6, 46], [10, 30], [22, 22], [34, 20], [38, 28], [28, 30], [26, 24]], 7, 1.6)} fill="currentColor" stroke="none" /></>],
};

export function ActionIcon({ action, className, decorative }: Base & { action: keyof typeof ACTIONS }) {
  const [label, art] = ACTIONS[action];
  return <Svg viewBox="0 0 48 48" label={label} decorative={decorative} className={className}>{art}</Svg>;
}

/* ---------- 8. Navigation card art ---------- */

type CardAction = 'drunk' | 'disarmed' | 'armed' | 'mermaid' | 'telescope' | 'uprising';
const CULTIST = 'M38 20C28 21 23 30 23 40C22 52 18 70 14 92H66C62 70 58 52 57 40C57 30 50 21 38 20Z';

export function CardArt({ action, className, decorative }: Base & { action: CardAction }) {
  const id = useUid();
  const art: Record<CardAction, [string, ReactNode]> = {
    drunk: ['Drunk: tipped rum bottle', <>
      <g transform="translate(44 52) rotate(66)">
        <path d="M-13 30V0C-13 -9 -6 -13 -5 -19V-32H5V-19C6 -13 13 -9 13 0V30C13 35 -13 35 -13 30Z" strokeWidth={3.6} />
        <path d="M-6 -32V-40H6V-32Z" fill="currentColor" strokeWidth={1.6} />
        <path d="M-13 6H13V20H-13Z" fill="currentColor" strokeWidth={1.6} />
      </g>
      <path d="M84 70C80 76 80 80 84 81C88 80 88 76 84 70ZM74 78C71 82 71 85 74 86C77 85 77 82 74 78ZM90 82C88 85 88 87 90 87.6C92 87 92 85 90 82Z" fill="currentColor" strokeWidth={1.4} />
      <path d={curve([[54, 90], [66, 86], [80, 92], [94, 89]])} strokeWidth={2.4} />
      <path d={circ(26, 22, 3) + circ(34, 12, 2) + circ(20, 10, 1.6)} strokeWidth={1.6} />
    </>],
    disarmed: ['Disarmed: broken pistol', <>
      <clipPath id={id + 'l'}><path d="M-10 -10H62L57 12L64 18L58 26L62 70H-10Z" /></clipPath>
      <clipPath id={id + 'r'}><path d="M62 -10H130V70H62L58 26L64 18L57 12Z" /></clipPath>
      <g transform="translate(-2 28)">
        <g clipPath={`url(#${id}l)`}><Pistol sw={3} /></g>
        <g transform="rotate(24 60 14) translate(8 4)"><g clipPath={`url(#${id}r)`}><Pistol sw={3} /></g></g>
        <path d="M64 4l4 -8M70 10l8 -4M58 0l-2 -8" strokeWidth={2} />
      </g>
    </>],
    armed: ['Armed: pistol', <>
      <Pistol t="translate(0 28)" sw={3} />
      <path d={ring(14, 26, 6, 4, 2, 0.6, 10) + ring(6, 16, 4, 3, 5, 0.4, 10)} transform="translate(92 8)" strokeWidth={1.6} />
    </>],
    mermaid: ['Mermaid: tail', <>
      <path d={taper([[34, 84], [42, 62], [44, 42], [56, 24]], 20, 6)} fill="currentColor" stroke="none" />
      <path d="M56 24C58 14 72 6 84 8C76 12 68 18 62 26C70 22 82 24 90 30C78 32 66 30 56 28Z" fill="currentColor" strokeWidth={1.6} />
      <path d={[[38, 72], [42, 62], [43, 52], [46, 42]].map(([x, y]) => `M${x - 5} ${y}q5 4 10 0`).join('')} stroke={PARCH} strokeWidth={1.3} />
      <path d={waveRow(10, 86, 4, 12, 4) + waveRow(50, 88, 3, 12, 4)} strokeWidth={2.4} />
      <path d="M26 78l-6 -6M44 78l6 -6M28 72l-2 -8" strokeWidth={1.6} />
    </>],
    telescope: ['Telescope: spyglass', <>
      <g transform="rotate(-30 50 54)">
        <path d="M6 48H34V60H6ZM33 46H62V62H33ZM61 43H94V65H61Z" fill="currentColor" strokeWidth={1.6} />
        <path d="M33 46V62M61 43V65" stroke={PARCH} strokeWidth={1.4} />
        <path d="M2 50V58" strokeWidth={3} />
      </g>
      <path d={star4(84, 14, 8) + star4(64, 10, 4)} fill="currentColor" strokeWidth={1} />
    </>],
    uprising: ['Uprising: hooded cultist with raised tentacle', <>
      <path d={CULTIST + 'M38 30C31 31 28 38 29 45C32 50 44 50 47 45C48 38 45 31 38 30Z'} fill="currentColor" fillRule="evenodd" strokeWidth={1.6} />
      <path d="M33 40Q35 38 37 40M40 40Q42 38 44 40" strokeWidth={1.6} />
      <path d={taper([[54, 56], [70, 46], [74, 28], [70, 14], [80, 6], [88, 12], [82, 18]], 10, 1.6)} fill="currentColor" stroke="none" />
      <path d={circ(70, 42, 1.4) + circ(72, 32, 1.3) + circ(71, 22, 1.1)} fill={PARCH} stroke="none" />
      <path d="M4 94H96" strokeWidth={2} />
    </>],
  };
  const [label, a] = art[action];
  return <Svg label={label} decorative={decorative} className={className}>{a}</Svg>;
}

/* ---------- 9. Seal ---------- */

export function Seal({ className, decorative, wax = BLOOD }: Base & { wax?: string }) {
  return (
    <Svg label="Wax seal" decorative={decorative} className={className}>
      <path d={ring(50, 50, 44, 44, 11, 4, 16)} fill={wax} stroke="none" />
      <path d="M70 88C72 94 70 98 67 97C64 96 66 92 66 88ZM22 76C18 80 18 84 21 84C24 84 24 80 26 78Z" fill={wax} stroke="none" />
      <path d={ring(50, 50, 30, 30, 3, 0.8, 24)} stroke={CHAR} strokeOpacity={0.5} strokeWidth={2.4} />
      <path d={ring(50, 50, 30.5, 30.5, 3, 0.8, 24)} transform="translate(1 1.4)" stroke={BONE} strokeOpacity={0.28} strokeWidth={1.2} />
      <g stroke={CHAR} strokeOpacity={0.55} strokeWidth={3.4}>
        <path d={circ(50, 31, 4)} strokeWidth={2.6} />
        <path d="M50 35V68M39 41H61M33 56Q36 68 50 70Q64 68 67 56" />
      </g>
      <g stroke={BONE} strokeOpacity={0.3} strokeWidth={1.2} transform="translate(1.4 1.4)">
        <path d="M50 35V68M39 41H61M33 56Q36 68 50 70Q64 68 67 56" />
      </g>
      <path d={ring(50, 50, 42, 42, 11, 2, 16)} stroke={CHAR} strokeOpacity={0.22} strokeWidth={1.4} />
    </Svg>
  );
}

/* ---------- 10. Rituals ---------- */

export function Ritual({ ritual, className, decorative }: Base & { ritual: 'conversion' | 'stash' | 'cultsearch' }) {
  const id = useUid();
  const art = {
    conversion: ['Conversion: tentacle touching a fist', <>
      <path d="M56 98L56 72C56 64 61 60 67 62C69 56 76 56 78 61C80 56 87 56 89 62C92 58 98 60 98 66L98 84C98 92 94 98 92 98Z" strokeWidth={3.2} />
      <path d="M67 62V74M78 61V74M89 62V74M56 76C62 72 70 74 72 80" strokeWidth={2.2} />
      <path d={hatch(86, 80, 92, 94, 4, 6, 0, 3)} strokeWidth={1.2} />
      <path d={taper([[4, 6], [22, 16], [32, 34], [48, 42], [62, 52]], 13, 2)} fill="currentColor" stroke="none" />
      <path d={circ(20, 18, 1.8) + circ(28, 28, 1.6) + circ(37, 38, 1.4) + circ(47, 45, 1.1)} fill={PARCH} stroke="none" />
      <path d="M58 46l-4 -6M66 48l2 -8M52 54l-8 -2" strokeWidth={1.8} />
    </>],
    stash: ['Stash: three pistols bundled', <>
      <mask id={id} maskUnits="userSpaceOnUse" x="0" y="0" width="100" height="100">
        {['translate(4 8) scale(0.84)', 'translate(10 30) scale(0.84)', 'translate(4 52) scale(0.84)'].map((t, i) => (
          <g key={i}>
            {i > 0 && <g color="#000"><Pistol t={t} sw={9} pad={9} /></g>}
            <g color="#fff"><Pistol t={t} sw={2.8} /></g>
          </g>
        ))}
        <path d="M60 6Q66 44 60 84" stroke="#000" strokeWidth={14} />
      </mask>
      <rect width="100" height="100" fill="currentColor" stroke="none" mask={`url(#${id})`} />
      <path d="M57 6Q63 44 57 84M63 6Q69 44 63 84" strokeWidth={2.4} />
      <path d={hatch(57, 10, 57, 80, 12, 6, 4, 2)} strokeWidth={1.4} />
      <path d="M60 84Q54 92 48 94M62 84Q68 92 74 92" strokeWidth={2.2} />
    </>],
    cultsearch: ['Cult search: eye inside a tentacle ring', <>
      <path d={taper(Array.from({ length: 13 }, (_, i) => { const a = -Math.PI / 2 + i * 0.56, r = 42 - Math.max(0, i - 10) * 6; return [50 + Math.cos(a) * r, 50 + Math.sin(a) * r] as Pt; }), 10, 1.6)} fill="currentColor" stroke="none" />
      <path d="M26 50Q50 30 74 50Q50 70 26 50Z" strokeWidth={3} />
      <path d={EYE_IRIS(50, 50, 9)} fill="currentColor" fillRule="evenodd" stroke="none" />
      <path d="M50 30v-5M36 34l-3 -4M64 34l3 -4M50 70v5M36 66l-3 4M64 66l3 4" strokeWidth={2} />
    </>],
  }[ritual] as [string, ReactNode];
  return <Svg label={art[0]} decorative={decorative} className={className}>{art[1]}</Svg>;
}

/* ---------- 11. The deep: hero scene and Kraken tentacles ---------- */

/** One arm with suckers along its inner edge. */
function Arm({ p, w, fill, suckers, className }: { p: Pt[]; w: number; fill: string; suckers: string; className?: string }) {
  const s = sample(p, 5);
  const pts = s.slice(4, -5).filter((_, k) => k % 3 === 0);
  const r = (k: number) => Math.max(1.2, (w / 7) * (1 - k / pts.length));
  return (
    <g className={className}>
      <path d={taper(p, w, 2.4)} fill={fill} stroke="#020509" strokeOpacity=".8" strokeWidth={2.4} />
      {/* wet sheen along the top of the arm */}
      <path d={curve(p)} stroke="#FFFFFF" strokeOpacity=".07" strokeWidth={w * .25} fill="none" />
      <path d={pts.map(([x, y], k) => circ(f(x), f(y), r(k))).join('')} fill={suckers} opacity=".6" stroke="none" />
      <path d={pts.map(([x, y], k) => circ(f(x), f(y), r(k) * .45)).join('')} fill="#020509" stroke="none" />
    </g>
  );
}

const CLOUDS: Pt[][] = [
  [[60, 150], [120, 100], [210, 92], [280, 60], [380, 70], [450, 110], [520, 120], [540, 160], [420, 175], [260, 172], [120, 180]],
  [[620, 120], [700, 70], [800, 60], [880, 30], [990, 44], [1060, 90], [1150, 96], [1180, 140], [1020, 160], [820, 156], [660, 160]],
  [[300, 250], [380, 214], [480, 220], [560, 200], [660, 230], [700, 262], [560, 276], [400, 274]],
];

/** The landing illustration: a ship in a storm, islands on the horizon and the Kraken rising around it. */
export function HeroScene({ className }: { className?: string }) {
  const id = useUid();
  const arms: [Pt[], number][] = [
    [[[150, 760], [170, 640], [130, 540], [180, 450], [260, 430], [270, 480], [230, 490]], 48],
    [[[1040, 780], [1010, 650], [1060, 540], [1010, 440], [930, 420], [920, 470], [960, 480]], 52],
    [[[800, 700], [830, 610], [800, 540], [740, 520], [720, 560], [748, 572]], 30],
    [[[330, 720], [350, 640], [320, 580], [290, 570], [280, 600]], 22],
  ];
  return (
    <svg viewBox="0 0 1200 800" preserveAspectRatio="xMidYMax slice" className={className} aria-hidden fill="none" strokeLinecap="round" strokeLinejoin="round">
      <defs>
        <linearGradient id={id + 's'} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#050E1A" /><stop offset=".55" stopColor="#0E2E48" /><stop offset="1" stopColor="#1C5E74" />
        </linearGradient>
        <linearGradient id={id + 'w'} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#0B4E5A" /><stop offset=".35" stopColor="#08323F" /><stop offset="1" stopColor="#051F2E" />
        </linearGradient>
        <radialGradient id={id + 'm'} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#FFF1C4" stopOpacity=".6" /><stop offset=".3" stopColor="#4FE0D4" stopOpacity=".14" /><stop offset="1" stopColor="#4FE0D4" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="1200" height="800" fill={`url(#${id}s)`} />
      <circle cx="860" cy="210" r="280" fill={`url(#${id}m)`} />
      <path d={circ(860, 210, 46)} fill="#F2E4B8" />
      <path d={circ(846, 200, 46)} fill="#0E2E48" opacity=".25" />
      {/* moonlight on the water */}
      <path d="M860 210L640 800L760 800ZM860 210L900 800L1000 800Z" fill="#BFF5EE" opacity=".05" />
      {CLOUDS.map((c, i) => <g key={i} className={i === 2 ? 'drift' : undefined}><path d={curve(c, true)} fill="#13283A" stroke="#4FE0D4" strokeOpacity=".25" strokeWidth={2} /><path d={hatch(c[0][0] + 40, c[0][1] + 24, c[c.length - 3][0], c[c.length - 3][1] + 10, 16, -10, 70, i * 7)} stroke="#4FE0D4" strokeOpacity=".12" strokeWidth={1.2} /></g>)}
      <path d="M560 164L540 214L556 214L528 276" stroke="#FFF1C4" strokeWidth={3} opacity=".8" style={{ animation: 'flicker 2.2s steps(2) infinite' }} />
      {/* islands on the horizon */}
      <path d={curve([[0, 440], [60, 418], [120, 400], [170, 412], [230, 436], [260, 440]])} fill="#123A30" stroke="#4FE0D4" strokeOpacity=".3" strokeWidth={1.6} />
      <path d={curve([[960, 442], [1010, 410], [1060, 392], [1100, 380], [1150, 404], [1200, 430], [1200, 442]])} fill="#123A30" stroke="#4FE0D4" strokeOpacity=".3" strokeWidth={1.6} />
      <path d="M1088 386V354M1088 354l-14 6M1088 354l14 5M1088 354l-8 -8M1088 354l9 -9" stroke="#176B2C" strokeWidth={2.4} />
      {/* the sea */}
      <rect y="440" width="1200" height="360" fill={`url(#${id}w)`} />
      {[0, 1, 2, 3, 4, 5, 6, 7].map(i => <path key={i} className={i % 2 ? 'drift' : undefined} d={waveRow(-40 + (i % 3) * 22, 458 + i * 42, 30 - i, 44 + i * 6, 8 + i * 2)} stroke="#4FE0D4" strokeOpacity={0.14 + i * 0.04} strokeWidth={1.6 + i * 0.35} />)}
      {/* something vast beneath the hull */}
      <path d={ring(620, 690, 300, 70, 4, 6, 30)} fill="#04263A" opacity=".45" />
      {/* its eyes, watching from under the hull */}
      <g className="glare"><path d={circ(575, 690, 26) + circ(675, 690, 26)} fill="#F4E46A" opacity=".05" /><path d="M556 690Q575 678 594 690Q575 700 556 690ZM656 690Q675 678 694 690Q675 700 656 690Z" fill="#E8D040" opacity=".8" /><path d="M575 682Q578 690 575 698Q572 690 575 682ZM675 682Q678 690 675 698Q672 690 675 682Z" fill="#05070C" /></g>
      {arms.slice(2).map(([p, w], i) => <Arm key={i} p={p} w={w} fill="#3A1424" suckers="#9C6B78" className="writhe" />)}
      {/* the ship */}
      <g className="sway"><svg x="430" y="300" width="340" height="340" viewBox="0 0 100 100" color="#5A2E10" overflow="visible">
        <Ship sail="#B8A882" decorative />
      </svg></g>
      <path d={waveRow(380, 618, 9, 48, 12)} stroke="#DFF7F2" strokeOpacity=".6" strokeWidth={2.6} />
      <path d={hatch(400, 630, 820, 630, 30, 4, 10, 3)} stroke="#DFF7F2" strokeOpacity=".3" strokeWidth={1.2} />
      {arms.slice(0, 2).map(([p, w], i) => <Arm key={i} p={p} w={w} fill="#3A1424" suckers="#9C6B78" className="writhe" />)}
      <path d={waveRow(-30, 760, 14, 96, 20)} stroke="#4FE0D4" strokeOpacity=".5" strokeWidth={3} />
      <rect y="760" width="1200" height="40" fill="#051F2E" />
    </svg>
  );
}

/** Tentacles reaching in from the edges of the screen. Content in the middle stays clear. */
export function Tentacles({ className, color = '#3A1424', suckers = '#9C6B78' }: { className?: string; color?: string; suckers?: string }) {
  const arms: [Pt[], number][] = [
    [[[-20, 900], [60, 760], [40, 600], [120, 520], [200, 540], [190, 600], [150, 590]], 70],
    [[[180, 920], [230, 820], [330, 780], [390, 820], [370, 860]], 38],
    [[[1620, 900], [1540, 760], [1560, 600], [1480, 520], [1400, 540], [1410, 600], [1450, 590]], 70],
    [[[1420, 920], [1370, 820], [1270, 780], [1210, 820], [1230, 860]], 38],
    [[[-40, 260], [80, 240], [150, 170], [130, 110], [90, 120]], 34],
    [[[1640, 280], [1520, 250], [1450, 180], [1470, 120], [1510, 130]], 34],
  ];
  return (
    <svg viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden>
      {arms.map(([p, w], i) => <Arm key={i} p={p} w={w} fill={color} suckers={suckers} className="writhe" />)}
    </svg>
  );
}

