import type { Game, Note, Phase } from './engine';
import { factionOf, type Faction } from './rules';

// Abilities never reach into the state machine. They mutate the game through this context, set
// flags the engine already reads (mutiny.doubled, mutiny.overturned), or return a follow-up the engine performs.
export interface AbilityCtx {
  g: Game; me: string; target: string | null; choice: unknown; rng: () => number;
  note(pid: string, n: Note): void;
  fail(msg: string): never;
}
export type FollowUp = { k: 'helm' } | { k: 'reappoint'; barred: string } | void;
export type TargetRule = 'none' | 'crew' | 'armed-crew' | 'silenced' | 'drowned';

export interface CharacterDef {
  id: string; name: string; epithet: string;
  text: string;        // what the card says
  timing: string;      // when it may be played, in words
  phases: Phase[];     // activation windows
  reusable: boolean;   // false: one use, then it stays face up
  reveals: boolean;    // activation flips the card face up for everyone
  target: TargetRule;
  choices?: { id: string; label: string }[];
  allowed?(c: AbilityCtx): boolean;
  apply(c: AbilityCtx): FollowUp;
}

// Outside navigation: officers may not talk or signal from the deal until the card is revealed.
const OPEN: Phase[] = ['appoint', 'loyalty', 'mutiny', 'tiebreak', 'resolve'];
const pick = <T>(a: T[], rng: () => number) => a[Math.floor(rng() * a.length)];
const notA = (f: Faction, rng: () => number) => pick((['sailor', 'pirate', 'cult'] as Faction[]).filter(x => x !== f), rng);

export const CHARACTERS: CharacterDef[] = [
  {
    id: 'captain', name: 'The Commission', epithet: 'Signed in brine',
    text: 'Whoever is dealt this commission takes the first watch as Captain, shows it to all, and draws a new character.',
    timing: 'Revealed at the start of the voyage.', phases: [], reusable: false, reveals: true, target: 'none',
    apply: c => c.fail('The commission is not an ability.'),
  },
  {
    id: 'quartermaster', name: 'Quartermaster', epithet: 'Keeper of the powder room',
    text: 'Take two guns from the general supply.',
    timing: 'Any time outside navigation.', phases: OPEN, reusable: false, reveals: true, target: 'none',
    apply: ({ g, me }) => { const n = Math.min(2, g.supply); g.supply -= n; g.ps[me].guns += n; },
  },
  {
    id: 'powder_thief', name: 'Powder Thief', epithet: 'Light fingers, heavy pockets',
    text: 'Take one gun from another crew member.',
    timing: 'Outside navigation and mutinies.', phases: ['appoint', 'resolve'], reusable: false, reveals: true, target: 'armed-crew',
    apply: ({ g, me, target }) => { g.ps[target!].guns--; g.ps[me].guns++; },
  },
  {
    id: 'bosun', name: 'Bosun', epithet: 'All hands on deck',
    text: 'Tear up every off-duty sign. Everyone may be appointed this round.',
    timing: 'While the Captain is choosing a navigation team.', phases: ['appoint'], reusable: false, reveals: true, target: 'none',
    apply: ({ g }) => { for (const p of Object.values(g.ps)) p.offDuty = false; },
  },
  {
    id: 'pearl_diver', name: 'Pearl Diver', epithet: 'Holds her breath for minutes',
    text: 'Secretly look at the last three cards sunk in the Deep Sea.',
    timing: 'Any time outside navigation.', phases: OPEN, reusable: false, reveals: true, target: 'none',
    apply: ({ g, me, note }) => note(me, { k: 'dive', cards: g.discard.slice(-3) }),
  },
  {
    id: 'lookout', name: 'Lookout', epithet: 'Sees weather before it comes',
    text: 'Secretly look at the top two navigation cards. Put them back unchanged.',
    timing: 'Any time outside navigation.', phases: OPEN, reusable: false, reveals: true, target: 'none',
    apply: ({ g, me, note }) => note(me, { k: 'lookout', cards: g.deck.slice(-2).reverse() }),
  },
  {
    id: 'confessor', name: 'Confessor', epithet: 'Hears what the sea forgives',
    text: 'Choose a crew member. You secretly learn one faction they do not belong to.',
    timing: 'Any time outside navigation.', phases: OPEN, reusable: false, reveals: true, target: 'crew',
    apply: ({ g, me, target, rng, note }) => note(me, { k: 'confess', target: target!, notA: notA(factionOf(g.ps[target!].role), rng) }),
  },
  {
    id: 'surgeon', name: 'Ship\'s Surgeon', epithet: 'Stitches anything',
    text: 'Restore the tongue of a silenced crew member. This card may be used again.',
    timing: 'Any time outside navigation. Reusable.', phases: OPEN, reusable: true, reveals: true, target: 'silenced',
    apply: ({ g, target }) => { g.ps[target!].tongueless = false; },
  },
  {
    id: 'firebrand', name: 'Firebrand', epithet: 'Loudest voice on deck',
    text: 'After you commit guns to a mutiny, they count double, for the total and for who takes command.',
    timing: 'During a mutiny vote, after you commit.', phases: ['loyalty'], reusable: false, reveals: true, target: 'none',
    allowed: ({ g, me }) => g.mutiny?.commits[me] !== undefined,
    apply: ({ g, me }) => { g.mutiny!.doubled.push(me); },
  },
  {
    id: 'chaplain', name: 'Chaplain', epithet: 'Peace be upon this deck',
    text: 'Overturn a mutiny that has just succeeded. Guns go back to their owners and the Captain keeps command.',
    timing: 'When a successful mutiny is revealed.', phases: ['mutiny'], reusable: false, reveals: true, target: 'none',
    allowed: ({ g }) => !!g.mutiny?.result?.success && !g.mutiny.overturned,
    apply: ({ g }) => { g.mutiny!.overturned = true; },
  },
  {
    id: 'bilge_rat', name: 'Bilge Rat', epithet: 'Lives under the logbook',
    text: 'Secretly learn which card the Navigator sank this round.',
    timing: 'After the course is revealed, until the next team is announced.', phases: ['resolve', 'appoint'], reusable: false, reveals: true, target: 'none',
    // a plain sail skips straight to the next appointment, so that watch counts too
    allowed: ({ g }) => { const y = g.voyages.at(-1); return !!y?.navDiscard && (g.phase === 'resolve' || y.round === g.round - 1); },
    apply: ({ g, me, note }) => note(me, { k: 'bilge', card: g.voyages.at(-1)!.navDiscard! }),
  },
  {
    id: 'helmsman', name: 'Helmsman', epithet: 'Trusts the wheel, not the officers',
    text: 'As Navigator, sink both logbook cards and sail by the top card of the deck instead, unseen.',
    timing: 'As Navigator, while holding the logbook.', phases: ['logbook'], reusable: false, reveals: true, target: 'none',
    allowed: ({ g, me }) => g.navigator === me,
    apply: () => ({ k: 'helm' }),
  },
  {
    id: 'gravedigger', name: 'Gravedigger', epithet: 'Counts the drowned',
    text: 'Choose a crew member who has left the ship. You secretly learn their faction.',
    timing: 'Any time outside navigation.', phases: OPEN, reusable: false, reveals: true, target: 'drowned',
    apply: ({ g, me, target, note }) => note(me, { k: 'grave', target: target!, role: g.ps[target!].role }),
  },
  {
    id: 'cabin_boy', name: 'Cabin Boy', epithet: 'Whispers in the Captain\'s ear',
    text: 'Force the Captain to replace the Lieutenant or the Navigator. The replaced officer cannot be picked again this round.',
    timing: 'During a mutiny vote, before every gun is committed.', phases: ['loyalty'], reusable: false, reveals: true, target: 'none',
    choices: [{ id: 'lieutenant', label: 'Replace the Lieutenant' }, { id: 'navigator', label: 'Replace the Navigator' }],
    apply: ({ g, choice, fail }) => {
      const who = choice === 'lieutenant' ? g.lieutenant : choice === 'navigator' ? g.navigator : fail('Choose an officer to replace.');
      return who ? { k: 'reappoint', barred: who } : fail('That post is empty.');
    },
  },
  {
    id: 'stargazer', name: 'Stargazer', epithet: 'Reads the crew in the stars',
    text: 'Secretly learn how many Pirates sailed from the harbour.',
    timing: 'Any time outside navigation.', phases: OPEN, reusable: false, reveals: true, target: 'none',
    apply: ({ g, me, note }) => note(me, { k: 'stars', pirates: Object.values(g.ps).filter(p => p.startRole === 'pirate').length }),
  },
];

export const CHARACTER = Object.fromEntries(CHARACTERS.map(c => [c.id, c])) as Record<string, CharacterDef>;
