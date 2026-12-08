import type { Color, MapId } from './maps';

export type Role = 'sailor' | 'pirate' | 'leader' | 'cultist';
export type Faction = 'sailor' | 'pirate' | 'cult';
export type CardAction = 'drunk' | 'disarmed' | 'armed' | 'mermaid' | 'telescope' | 'uprising';
export type Ritual = 'conversion' | 'stash' | 'cultsearch';
export interface NavCard { id: number; color: Color; action: CardAction }

export const MIN_PLAYERS = 5, MAX_PLAYERS = 11, START_GUNS = 3, GUN_POOL = 40;
export const factionOf = (r: Role): Faction => r === 'leader' || r === 'cultist' ? 'cult' : r;

/** Faction chips by player count. Five players draw one of two crews; see composition(). */
export const CREW: Record<number, { sailor: number; pirate: number; cultist: number }> = {
  6: { sailor: 3, pirate: 2, cultist: 0 }, 7: { sailor: 4, pirate: 2, cultist: 0 }, 8: { sailor: 4, pirate: 3, cultist: 0 },
  9: { sailor: 5, pirate: 3, cultist: 0 }, 10: { sailor: 5, pirate: 4, cultist: 0 }, 11: { sailor: 5, pirate: 4, cultist: 1 },
};

export function composition(n: number, rng: () => number): Role[] {
  if (n < MIN_PLAYERS || n > MAX_PLAYERS) throw new Error(`No crew for ${n}`);
  // five players: bag 3 sailors + 2 pirates, remove one bag unseen, add the Cult Leader
  if (n === 5) { const bags: Role[] = ['sailor', 'sailor', 'sailor', 'pirate', 'pirate']; bags.splice(Math.floor(rng() * 5), 1); return [...bags, 'leader']; }
  const c = CREW[n];
  return [...Array(c.sailor).fill('sailor'), ...Array(c.pirate).fill('pirate'), 'leader', ...Array(c.cultist).fill('cultist')];
}

export const mutinyThreshold = (n: number) => n <= 7 ? 3 : n <= 9 ? 4 : 5;
export type Post = 'captain' | 'lieutenant' | 'navigator';
export const offDutyPosts = (n: number): Post[] => n <= 6 ? ['navigator'] : n <= 8 ? ['lieutenant', 'navigator'] : ['captain', 'lieutenant', 'navigator'];

const DECKS: Record<MapId, [Color, CardAction, number][]> = {
  quick: [['yellow', 'uprising', 5], ['blue', 'drunk', 3], ['blue', 'disarmed', 2], ['red', 'drunk', 5], ['red', 'mermaid', 2], ['red', 'telescope', 2]],
  long: [['yellow', 'uprising', 6], ['blue', 'drunk', 4], ['blue', 'disarmed', 2], ['red', 'drunk', 5], ['red', 'mermaid', 2], ['red', 'telescope', 2], ['red', 'armed', 2]],
};
export const deckFor = (m: MapId): NavCard[] => DECKS[m].flatMap(([color, action, k]) => Array.from({ length: k }, () => ({ color, action }))).map((c, id) => ({ id, ...c }));
export const RITUALS: Ritual[] = ['conversion', 'conversion', 'conversion', 'stash', 'cultsearch'];

export const shuffle = <T>(arr: T[], rng: () => number): T[] => {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
};

export const COLOR_GOAL = { red: 'Crimson Cove (west)', blue: 'Bluewater Bay (east)', yellow: 'the Kraken (north)' } as const;
export const ACTION_TEXT: Record<CardAction, string> = {
  drunk: 'Drunk: the Captain loses command. It passes clockwise to the next crew member with the fewest résumé cards.',
  disarmed: 'Disarmed: the Navigator loses one gun.',
  armed: 'Armed: the Navigator takes one gun from the supply.',
  mermaid: 'Mermaid: the Captain picks a crew member to secretly see the last three cards in the Deep Sea.',
  telescope: 'Telescope: the Captain picks a crew member to peek at the top card, then keep it or sink it.',
  uprising: 'Cult Uprising: a Cult Ritual is revealed and carried out.',
};
