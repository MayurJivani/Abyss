// Board geometry: a flat-top hex grid in doubled-height coordinates (col c, half-row r, c + r even).
// Red sails north-west (c-1, r+1), blue north-east (c+1, r+1), yellow due north (c, r+2).
// Every move gains northing, so a voyage always ends.

export type Color = 'red' | 'blue' | 'yellow';
export type Goal = 'crimson' | 'bluewater' | 'kraken';
export type MapAction = 'cabin' | 'flog' | 'tongue' | 'feed';
export type MapId = 'quick' | 'long';
export type Terrain = 'harbour' | 'open' | 'shallows' | 'reach';

export interface Space {
  id: string; c: number; r: number; terrain: Terrain;
  to: Record<Color, string>; // a space id or a Goal
  action: MapAction | null;
}

export interface MapDef {
  id: MapId; name: string; blurb: string; players: [number, number];
  rows: number; // half-rows of open sea; r >= rows is the Kraken
  west: number[]; east: number[]; // per half-row: c <= west[r] is Crimson Cove, c >= east[r] is Bluewater Bay
  actions: Record<string, MapAction>;
  supplyLine: number | null; // crossing into this half-row refills every gun supply to 3
  // shortcut: arrows are derived from the grid rule plus these overrides; author a full arrow table if a map ever needs arbitrary currents.
  currents: Record<string, Partial<Record<Color, string>>>;
  start: string; spaces: Record<string, Space>;
}

export const GOALS: Goal[] = ['crimson', 'bluewater', 'kraken'];
export const sid = (c: number, r: number) => `c${c}r${r}`;
const STEP: Record<Color, [number, number]> = { red: [-1, 1], blue: [1, 1], yellow: [0, 2] };

function build(m: Omit<MapDef, 'spaces' | 'start'>): MapDef {
  const spaces: Record<string, Space> = {};
  const inside = (c: number, r: number) => r < m.rows && c > m.west[r] && c < m.east[r];
  const where = (c: number, r: number): string => r >= m.rows ? 'kraken' : c <= m.west[r] ? 'crimson' : c >= m.east[r] ? 'bluewater' : sid(c, r);
  for (let r = 0; r < m.rows; r++)
    for (let c = m.west[r] + 1; c < m.east[r]; c++) {
      if ((c + r) % 2 || (r === 0 && c !== 0)) continue; // one harbour berth in the south
      const id = sid(c, r);
      const to = Object.fromEntries((Object.keys(STEP) as Color[]).map(k => [k, where(c + STEP[k][0], r + STEP[k][1])])) as Record<Color, string>;
      Object.assign(to, m.currents[id]);
      const terrain: Terrain = r === 0 ? 'harbour' : r >= m.rows - 3 ? 'reach' : (c - 1 <= m.west[r] || c + 1 >= m.east[r]) ? 'shallows' : 'open';
      spaces[id] = { id, c, r, terrain, to, action: m.actions[id] ?? null };
    }
  // keep only what the harbour can reach, so the board never shows dead water
  const seen = new Set<string>(), queue = [sid(0, 0)];
  while (queue.length) { const id = queue.pop()!; if (seen.has(id) || !spaces[id]) continue; seen.add(id); queue.push(...Object.values(spaces[id].to)); }
  for (const id of Object.keys(spaces)) if (!seen.has(id)) delete spaces[id];
  return { ...m, start: sid(0, 0), spaces };
}

export const MAPS: Record<MapId, MapDef> = {
  quick: build({
    id: 'quick', name: 'Quick Journey', blurb: 'A short, sharp crossing. Best for 5 to 7 sailors and first voyages.', players: [5, 7],
    rows: 12,
    west: [-4, -4, -4, -4, -4, -4, -4, -4, -4, -4, -3, -3],
    east: [2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 1, 1],
    actions: { [sid(-1, 3)]: 'cabin', [sid(1, 3)]: 'cabin', [sid(0, 6)]: 'cabin', [sid(-1, 11)]: 'feed', [sid(-2, 10)]: 'feed' },
    supplyLine: null,
    currents: {},
  }),
  long: build({
    id: 'long', name: 'Long Journey', blurb: 'The full voyage past the supply line, with floggings and the silencing rock. For 7 to 11.', players: [7, 11],
    rows: 14,
    west: [-4, -4, -4, -4, -4, -4, -4, -4, -4, -4, -4, -4, -3, -3],
    east: [2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 1, 1],
    actions: {
      [sid(-2, 2)]: 'cabin', [sid(1, 3)]: 'cabin', [sid(0, 6)]: 'cabin', [sid(-3, 9)]: 'cabin',
      [sid(-1, 5)]: 'flog', [sid(1, 7)]: 'flog',
      [sid(1, 9)]: 'tongue',
      [sid(-1, 13)]: 'feed', [sid(0, 12)]: 'feed', [sid(-2, 12)]: 'feed',
    },
    supplyLine: 7,
    currents: {},
  }),
};
