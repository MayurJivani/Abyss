import type { Event, Faction, Role, View, Ritual, CardAction } from '../shared/engine';
import { CHARACTER } from '../shared/characters';
import type { MapAction } from '../shared/maps';
import { CREW } from '../shared/rules';

export const FACTION: Record<Faction, { name: string; one: string; goal: string; color: string; ink: string; how: string }> = {
  sailor: { name: 'The Sailors', one: 'Sailor', goal: 'Bring the ship east to Bluewater Bay.', color: '#1E6FD0', ink: '#9FD0FF',
    how: 'Tell the truth, find who else does, and keep the blue cards flowing. You win together when the ship reaches Bluewater Bay.' },
  pirate: { name: 'The Pirates', one: 'Pirate', goal: 'Steer the ship west into Crimson Cove.', color: '#E0342B', ink: '#FF9A8C',
    how: 'You know your fellow Pirates. Pass for a Sailor, work the Cult when it suits you, and turn the bow west when it counts.' },
  cult: { name: 'The Cult', one: 'Cult', goal: 'Sail north into the Kraken, or get the Cult Leader fed to it.', color: '#8E2BD0', ink: '#E0B8FF',
    how: 'Keep the ship in the middle waters. Reach the Kraken in the north, or be thrown to it from a Feed the Kraken space: either way the deep claims its own.' },
};
export const ROLE_NAME: Record<Role, string> = { sailor: 'Sailor', pirate: 'Pirate', leader: 'Cult Leader', cultist: 'Cultist' };
export const roleFaction = (r: Role): Faction => r === 'leader' || r === 'cultist' ? 'cult' : r;

export const MAP_ACTION: Record<MapAction, { name: string; text: string }> = {
  cabin: { name: 'Cabin Search', text: 'The Captain secretly inspects another sailor\'s sea bag and learns their faction. Searched sailors can never join the Cult.' },
  flog: { name: 'Flogging', text: 'The Captain picks a sailor. Everyone learns one faction that sailor is NOT. Flogged sailors can never join the Cult.' },
  tongue: { name: 'Off with the Tongue', text: 'The Captain silences a sailor: no more words, only sounds and gestures. They can never be Captain, and their guns never win them command.' },
  feed: { name: 'Feed the Kraken', text: 'The Captain throws another sailor to the Kraken. They are gone and silent. If it is the Cult Leader, the Cult wins at once.' },
};
export const CARD_NAME: Record<CardAction, string> = { drunk: 'Drunk', disarmed: 'Disarmed', armed: 'Armed', mermaid: 'Mermaid', telescope: 'Telescope', uprising: 'Cult Uprising' };
export const RITUAL: Record<Ritual, { name: string; text: string }> = {
  conversion: { name: 'Conversion to Cult', text: 'The Cult Leader secretly claims a sailor who has never been searched or flogged.' },
  stash: { name: 'The Cult\'s Guns Stash', text: 'The Cult Leader secretly hands out three guns to anyone aboard.' },
  cultsearch: { name: 'Cult Cabin Search', text: 'The Cult Leader secretly learns the factions of this navigation team.' },
};
export const DIR = { red: 'West', blue: 'East', yellow: 'North' } as const;

export function crewText(n: number) {
  if (n < 5) return 'Five sailors are needed to sail.';
  if (n === 5) return 'With five aboard: one Cult Leader, and either three Sailors and one Pirate or two of each. Nobody knows which crew was drawn.';
  const c = CREW[Math.min(n, 11)];
  return `${c.sailor} Sailors, ${c.pirate} Pirates, 1 Cult Leader${c.cultist ? ' and 1 Cultist' : ''}.`;
}

export const nameOf = (v: View, id: string | null | undefined) => v.players.find(p => p.id === id)?.name ?? 'someone';

/** One line of the ship's log, as the table may hear it. */
export function narrate(v: View, e: Event): string {
  const n = (id: string | null | undefined) => nameOf(v, id);
  switch (e.k) {
    case 'captain': return e.why === 'commission' ? `${n(e.who)} holds the commission and takes the first watch.` : e.why === 'mutiny' ? `${n(e.who)} seizes command.` : `${n(e.who)} takes command.`;
    case 'appoint': return e.lieutenant ? `Lieutenant ${n(e.lieutenant)}, Navigator ${n(e.navigator)}.` : `${n(e.navigator) } alone takes the logbook.`;
    case 'mutiny': return e.success ? `Mutiny! ${e.total} guns against ${e.threshold} needed.` : e.overturned ? `The Chaplain calms the deck. The mutiny is overturned.` : `${e.total} of ${e.threshold} guns. The crew stays loyal.`;
    case 'jump': return `${n(e.who)} refuses command and leaps overboard.`;
    case 'emergency': return e.navigator ? `${n(e.navigator)} is pressed into service as emergency Navigator.` : 'No one is left to steer. The logbook decides.';
    case 'sail': return `The ship sails ${DIR[e.card.color].toLowerCase()} (${CARD_NAME[e.card.action]}).`;
    case 'supply': return 'The ship crosses the supply line. Every gun supply is refilled to three.';
    case 'reshuffle': return 'The Deep Sea is shuffled back into the deck.';
    case 'cabin': return `${n(e.captain)} searches the cabin of ${n(e.target)}.`;
    case 'flog': return `${n(e.target)} is flogged. They are not ${FACTION[e.notA].one === 'Cult' ? 'of the Cult' : `a ${FACTION[e.notA].one}`}.`;
    case 'tongue': return `${n(e.target)} loses their tongue.`;
    case 'feed': return `${n(e.target)} is fed to the Kraken.`;
    case 'drunk': return `${n(e.from)} is too drunk to command. ${n(e.to)} takes the helm.`;
    case 'guns': return e.why === 'armed' ? `${n(e.who)} is armed with a fresh gun.` : `${n(e.who)} is disarmed.`;
    case 'peek': return e.kind === 'mermaid' ? `${n(e.who)} listens to the Mermaid's song.` : `${n(e.who)} looks through the Telescope.`;
    case 'sink': return 'A card is sunk into the Deep Sea from the top of the deck.';
    case 'ritual': return e.ritual ? `Cult Uprising: ${RITUAL[e.ritual].name}.` : 'The Cult stirs, but no rituals remain.';
    case 'character': return `${n(e.who)} reveals the ${CHARACTER[e.character]?.name ?? e.character}${e.target ? ` on ${n(e.target)}` : ''}.`;
    case 'end': return e.reason;
  }
}

export const TUTORIAL: { title: string; body: string }[] = [
  { title: 'One ship, three crews', body: 'Everyone aboard is secretly a Sailor (east, Bluewater Bay), a Pirate (west, Crimson Cove) or of the Cult (north, the Kraken). Pirates know each other. The Cult does not.' },
  { title: 'Captain, Lieutenant, Navigator', body: 'Each round the Captain appoints a Lieutenant and a Navigator. Off-duty sailors cannot be appointed. Argue about it. Loudly.' },
  { title: 'A question of loyalty', body: 'Everyone but the Captain secretly puts 0 or more guns in their fist. Enough guns and the Captain is deposed: whoever fired most takes command, and those guns are spent.' },
  { title: 'Navigation', body: 'Captain and Lieutenant each draw two cards, sink one and file one in the logbook. The Navigator sees both, sinks one, and the last card sails the ship. Stay silent until it is revealed.' },
  { title: 'Overboard', body: 'A Navigator who will not obey may leap overboard. They are out, both cards sink, and the Captain names an emergency Navigator, even an off-duty one.' },
  { title: 'Marks on the chart', body: 'Some waters bring a Cabin Search, a Flogging, a silenced tongue or a sacrifice to the Kraken. Yellow cards wake the Cult, whose Leader may secretly convert a sailor.' },
  { title: 'Winning', body: 'The game ends the moment the ship reaches a goal, or the Cult Leader is fed to the Kraken. The drowned still win with their crew.' },
];
