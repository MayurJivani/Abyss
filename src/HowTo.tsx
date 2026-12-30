import type { ReactNode } from 'react';
import { MAPS, type MapId } from '../shared/maps';
import { ACTION_TEXT, CREW, MAX_PLAYERS, MIN_PLAYERS, START_GUNS, mutinyThreshold, offDutyPosts } from '../shared/rules';
import { CHARACTERS } from '../shared/characters';
import { CharacterArt, FactionSigil, Ritual as RitualArt } from './art';
import { GoalLegend, Legend } from './Board';
import { Arrow, CARD_COLOR, CARD_INK } from './ui';
import { CARD_NAME, DIR, FACTION, RITUAL } from './text';

/** One fold of the rule book. Closed by default so the page stays short on a phone. */
const Fold = ({ title, open, children }: { title: string; open?: boolean; children: ReactNode }) => (
  <details className="plate group" open={open}>
    <summary className="display text-xl px-3 min-h-12 flex items-center justify-between gap-3 cursor-pointer list-none [&::-webkit-details-marker]:hidden">
      {title}<span className="text-gold text-base transition-transform group-open:rotate-90" aria-hidden>▸</span>
    </summary>
    <div className="px-3 pb-4 pt-1 flex flex-col gap-3 text-[15px] leading-snug">{children}</div>
  </details>
);
const Step = ({ n, title, children }: { n: number; title: string; children: ReactNode }) => (
  <li className="flex gap-3"><span className="display text-2xl text-gold w-6 shrink-0 text-center leading-none mt-0.5">{n}</span><span><b className="display text-base">{title}.</b> <span className="text-mute">{children}</span></span></li>
);

/** Who sails at each table size, drawn as faction medals so it reads at a glance. */
function CrewChart({ crew }: { crew?: number }) {
  const Dot = ({ f, label, faint }: { f: 'sailor' | 'pirate' | 'cult'; label: string; faint?: boolean }) =>
    <span className={`medal w-6 h-6 ${faint ? 'opacity-60' : ''}`} style={{ background: `radial-gradient(circle at 35% 30%, ${FACTION[f].ink}, ${FACTION[f].color} 60%)`, color: '#F1E9D7' }} title={label} aria-hidden><FactionSigil faction={f} className="w-4" decorative /></span>;
  const Unknown = () => <span className="medal medal-bone w-6 h-6 display text-sm" title="Sailor or Pirate, nobody knows" aria-hidden>?</span>;
  return (
    <section>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-mute mb-3">
        <span className="flex items-center gap-1.5"><Dot f="sailor" label="Sailor" /> Sailor</span>
        <span className="flex items-center gap-1.5"><Dot f="pirate" label="Pirate" /> Pirate</span>
        <span className="flex items-center gap-1.5"><Dot f="cult" label="Cult Leader" /> Cult Leader</span>
        <span className="flex items-center gap-1.5"><Dot f="cult" label="Cultist" faint /> Cultist</span>
        <span className="flex items-center gap-1.5"><Unknown /> either</span>
      </div>
      <ol className="flex flex-col gap-2">
        {Array.from({ length: MAX_PLAYERS - MIN_PLAYERS + 1 }, (_, i) => MIN_PLAYERS + i).map(n => {
          const c = n === 5 ? null : CREW[n];
          const maps = (Object.keys(MAPS) as MapId[]).filter(id => n >= MAPS[id].players[0] && n <= MAPS[id].players[1]);
          const said = c ? `${c.sailor} Sailors, ${c.pirate} Pirates, 1 Cult Leader${c.cultist ? ', 1 Cultist' : ''}` : '2 Sailors, 1 Pirate, 1 Sailor or Pirate, 1 Cult Leader';
          return (
            <li key={n} className={`plate ${n === crew ? 'plate-lit' : ''} flex items-center gap-3 px-3 py-2`} aria-label={`${n} players: ${said}. Mutiny needs ${mutinyThreshold(n)} guns.`}>
              <span className="display text-3xl w-8 text-center text-gold tnum leading-none">{n}</span>
              <span className="flex-1 flex flex-col gap-1.5">
                <span className="flex flex-wrap gap-1.5 [&>.medal]:w-[22px] [&>.medal]:h-[22px]">
                  {c ? <>
                    {Array.from({ length: c.sailor }, (_, k) => <Dot key={`s${k}`} f="sailor" label="Sailor" />)}
                    {Array.from({ length: c.pirate }, (_, k) => <Dot key={`p${k}`} f="pirate" label="Pirate" />)}
                    <Dot f="cult" label="Cult Leader" />
                    {c.cultist > 0 && <Dot f="cult" label="Cultist" faint />}
                  </> : <><Dot f="sailor" label="Sailor" /><Dot f="sailor" label="Sailor" /><Dot f="pirate" label="Pirate" /><Unknown /><Dot f="cult" label="Cult Leader" /></>}
                </span>
                <span className="text-xs text-mute">{maps.map(id => MAPS[id].name).join(' or ')} · mutiny needs {mutinyThreshold(n)} guns · off duty: {offDutyPosts(n).join(', ')}</span>
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/** The whole rule book: every piece on the phone, the TV and the chart, in the order a voyage meets them. */
export function Rules({ map, crew }: { map?: MapId; crew?: number }) {
  return (
    <div className="flex flex-col gap-3">
      <Fold title="The aim" open>
        <p>Everyone aboard is secretly in one of three crews. The ship has one course, and each crew wants it to end somewhere else. The game ends the moment the ship reaches a goal.</p>
        {(['sailor', 'pirate', 'cult'] as const).map(f => (
          <div key={f} className="flex gap-3 items-start"><span style={{ color: FACTION[f].ink }}><FactionSigil faction={f} className="w-9 shrink-0" decorative /></span>
            <p><b className="display text-lg" style={{ color: FACTION[f].ink }}>{FACTION[f].name}.</b> {FACTION[f].goal} <span className="text-mute">{FACTION[f].how}</span></p></div>
        ))}
        <p className="text-mute">Pirates know each other from the start. The Cult Leader knows nobody, and nobody knows them. If you leave the ship, you still win with your crew.</p>
      </Fold>

      <Fold title="Your phone and the TV">
        <p>The TV shows the chart, the crew and every public event. It never shows who is who. Your phone holds your secrets.</p>
        <ul className="flex flex-col gap-1.5 text-mute">
          <li><b className="display text-bone">Orders:</b> what you must do now. A gold <i>Your order</i> tag and a buzz mean the table waits on you. Your character card's button appears here when you may play it.</li>
          <li><b className="display text-bone">Secrets:</b> your faction (tap to show), your character card, and everything you have learned, by watch.</li>
          <li><b className="display text-bone">Chart:</b> the map, every sailor's guns and résumé, the ship's log and the make-up of the deck.</li>
          <li><b className="display text-bone">Rules:</b> this book.</li>
        </ul>
        <p className="text-mute">After each step the table pauses for a few seconds (the gold bar), so everyone can see what happened. Orders are refused during the pause.</p>
      </Fold>

      <Fold title="A watch, step by step" open>
        <ol className="flex flex-col gap-3">
          <Step n={1} title="Appoint">The Captain names a Lieutenant and a Navigator. Off-duty sailors, the officers of the last watch, may not serve. Talk, accuse, bargain.</Step>
          <Step n={2} title="A question of loyalty">Everyone but the Captain secretly puts 0 or more guns in their fist. If the total reaches the mutiny number, the Captain falls: the sailor who fired most takes command (ties are struck out by the old Captain) and those guns are spent. Otherwise every gun goes home.</Step>
          <Step n={3} title="Navigation">The Captain and the Lieutenant each draw two cards, sink one into the Deep Sea and file the other face down in the logbook. Officers must stay silent until the course is revealed.</Step>
          <Step n={4} title="The Navigator steers">The Navigator sees both filed cards, cannot tell who filed which, sinks one, and the other sails the ship. A Navigator who will not obey may leap overboard instead.</Step>
          <Step n={5} title="Reveal">The Captain breaks the seal. The ship moves one hex in the card's direction and the card joins the Captain's résumé.</Step>
          <Step n={6} title="Resolve">First the mark on the new hex, if any, then the card's own action. Then a new watch begins with the same Captain, unless a Drunk card or a mutiny moved command.</Step>
        </ol>
      </Fold>

      <Fold title="The chart">
        <p>The ship starts at Port Lantern in the south. Every move goes north, so every voyage ends. Coloured arrows round the ship show where each card colour would take it.</p>
        <GoalLegend />
        <p className="text-mute">Dashed hexes are open sea. Hatched hexes are the shallows near the coasts. A red dotted line and crosses mark where the ship has been.</p>
        <h4 className="label">Marks on the water</h4>
        <Legend map={map ?? 'long'} />
        <p className="text-mute">Each mark works once; a spent mark is crossed out. The Captain chooses the target. {map === 'quick' ? '' : 'On the Long Journey the orange supply line refills every sailor to three guns, from the supply, when the ship first crosses it.'}</p>
      </Fold>

      <Fold title="Navigation cards">
        <ul className="flex flex-col gap-1.5">
          {(['red', 'blue', 'yellow'] as const).map(c => (
            <li key={c} className="flex items-center gap-2"><span className="w-5 h-7 rounded-[2px] grid place-items-center shrink-0" style={{ background: CARD_COLOR[c], color: CARD_INK[c] }}><Arrow color={c} className="w-3" /></span>
              <span><b className="display">{DIR[c]}</b> <span className="text-mute">{c === 'red' ? 'north-west, toward Crimson Cove' : c === 'blue' ? 'north-east, toward Bluewater Bay' : 'straight north, toward the Kraken'}</span></span></li>
          ))}
        </ul>
        <p className="text-mute">Every card also carries an action, which happens after the ship moves:</p>
        <ul className="flex flex-col gap-1.5 text-mute">{(Object.keys(ACTION_TEXT) as (keyof typeof ACTION_TEXT)[]).map(a => <li key={a}><b className="display text-bone">{CARD_NAME[a]}.</b> {ACTION_TEXT[a].split(': ')[1]}</li>)}</ul>
        <p className="text-mute">Sunk cards go to the Deep Sea, face down. When the deck runs low, the Deep Sea is shuffled back in. The Chart tab's <i>Show the deck</i> button lists every card in the deck by direction.</p>
      </Fold>

      <Fold title="Guns and mutiny">
        <p>Everyone starts with {START_GUNS} guns. Guns are spent only in a successful mutiny, or lost to a Disarmed card. Armed cards, the supply line and the Cult's stash bring more. Your count is on the top bar; everyone's is on the Chart tab.</p>
        <CrewChart crew={crew} />
      </Fold>

      <Fold title="The Cult">
        <p>The Cult Leader wins if the ship sails into the Kraken, or if the Leader is fed to it. Every yellow card wakes a Cult Uprising, and the Leader secretly performs one of these rituals. Every phone shows the same ritual screen for the same time, so nobody can spot the Leader by their screen.</p>
        <ul className="flex flex-col gap-2">{(Object.keys(RITUAL) as (keyof typeof RITUAL)[]).map(r => (
          <li key={r} className="flex gap-2 items-center"><RitualArt ritual={r} className="w-8 shrink-0 cultink" decorative /><span><b className="display">{RITUAL[r].name}.</b> <span className="text-mute">{RITUAL[r].text}</span></span></li>
        ))}</ul>
        <p className="text-mute">A converted sailor joins the Cult and learns who the Leader is. With eleven aboard a Cultist sails from the start, not knowing the Leader.</p>
      </Fold>

      <Fold title="Leaving the ship">
        <p className="text-mute">Sailors fed to the Kraken or who leap overboard join the Ferry of the Damned. They may not speak or reveal anything, but they still win if their crew wins. Feeding the Cult Leader to the Kraken wins the game for the Cult. A Leader who leaps overboard wins nothing by it.</p>
      </Fold>

      <Fold title="Characters">
        <p className="text-mute">With character cards dealt, each sailor holds one secret talent. When its timing fits, a <i>Play the …</i> button appears on Orders and on Secrets. Playing it shows the card to everyone. What you learn stays on your Secrets tab. The Commission makes its holder the first Captain.</p>
        <ul className="flex flex-col gap-2">{CHARACTERS.filter(c => c.id !== 'captain').map(c => <li key={c.id} className="flex gap-3 items-center"><CharacterArt id={c.id} className="w-10 shrink-0 text-bone" decorative /><span><b className="display text-base">{c.name}:</b> {c.text} <i className="text-mute">{c.timing}</i></span></li>)}</ul>
      </Fold>
    </div>
  );
}
