// Seeded bots that play whole voyages through the public engine API. Used by the tests and the balance check.
import * as E from './engine';
import { CHARACTER } from './characters';
import { MAPS, type Color } from './maps';
import { factionOf, GUN_POOL, deckFor } from './rules';

export const seeded = (seed: number): E.Rng => () => {
  seed |= 0; seed = seed + 0x6D2B79F5 | 0;
  let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
  t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
  return ((t ^ t >>> 14) >>> 0) / 4294967296;
};

export function table(n: number, map: E.MapId, rng: E.Rng, characters = true): E.Room {
  const room = E.createRoom('TEST');
  for (let i = 0; i < n; i++) E.join(room, `p${i}`, `t${i}`, `Sailor ${i}`);
  E.configure(room, 'p0', { map, characters });
  room.players.forEach(p => E.setReady(room, p.id, true));
  E.start(room, 'p0', rng);
  return room;
}

const want = (g: E.Game, id: string): Color => ({ sailor: 'blue', pirate: 'red', cult: 'yellow' } as const)[factionOf(g.ps[id].role)];
const keepBest = (cards: E.NavCard[], c: Color) => cards.find(x => x.color !== c) ?? cards[0]; // returns the card to discard

/** One bot decision for whoever the table waits on. Returns false when nothing could move. */
export function step(room: E.Room, rng: E.Rng, now: number): boolean {
  const g = room.game!;
  if (g.phase === 'over') return false;
  if (E.deadline(g) !== null) {
    const lead = g.pending?.k === 'ritual' ? g.pending.by : null;
    if (lead && g.pending!.k === 'ritual' && g.pending!.choice === null) {
      const p = g.pending as Extract<E.Pending, { k: 'ritual' }>;
      if (p.ritual === 'conversion') { const c = E.convertible(g).filter(id => id !== lead); if (c.length) E.ritualChoice(room, lead, c[Math.floor(rng() * c.length)]); }
      if (p.ritual === 'stash' && g.supply >= 1) E.ritualChoice(room, lead, { [lead]: Math.min(3, g.supply) });
    }
    // a Chaplain in the crowd sometimes saves the Captain
    if (g.phase === 'mutiny') tryAbilities(room, rng, 0.3);
    return E.tick(room, E.deadline(g)!, rng);
  }
  tryAbilities(room, rng, 0.08);
  if (room.game!.phase !== g.phase) return true;
  const wait = E.awaiting(g);
  if (!wait.length) return false;
  const id = wait[Math.floor(rng() * wait.length)];
  const others = g.order.filter(x => x !== id && g.ps[x].alive);
  const any = <T>(a: T[]) => a[Math.floor(rng() * a.length)];
  switch (g.phase) {
    case 'gathering': E.ackRole(room, id); break;
    case 'appoint': { const ok = [...E.eligible(g, 'lieutenant')].sort(() => rng() - .5); E.appoint(room, id, ok[0], ok[1] ?? ok[0], rng); break; }
    case 'loyalty': {
      // distrust grows when the Captain's résumé points away from home
      const res = g.ps[g.captain].resume, bad = res.filter(c => c.color !== want(g, id)).length;
      E.commit(room, id, rng() < 0.08 + bad * 0.05 ? g.ps[id].guns : 0, now); break;
    }
    case 'tiebreak': E.dropFromTie(room, id, any(g.tie!.tied)); break;
    case 'navigate': E.keepCard(room, id, keepBest(g.nav!.hands[id], want(g, id)).id, rng); break;
    case 'logbook': {
      const lb = g.nav!.logbook, c = want(g, id);
      if (!lb.some(x => x.color === c) && others.length > 3 && rng() < 0.15 && g.ps[id].role !== 'leader') E.jump(room, id, rng);
      else E.steer(room, id, keepBest(lb, c).id);
      break;
    }
    case 'emergency': E.emergency(room, id, any(E.eligible(g, 'emergency')), rng); break;
    case 'reveal': E.reveal(room, id, rng, now); break;
    case 'resolve':
      if (g.pending!.k === 'mermaid-look' || g.pending!.k === 'telescope-look') E.lookDone(room, id, rng() < 0.5, rng, now);
      else E.target(room, id, any(others), rng, now);
      break;
  }
  return true;
}

function tryAbilities(room: E.Room, rng: E.Rng, p: number) {
  const g = room.game!;
  for (const id of g.order) {
    const h = g.ps[id];
    if (!h.alive || !h.character || (h.charRevealed && !CHARACTER[h.character].reusable) || rng() > p) continue;
    const def = CHARACTER[h.character];
    const t = g.order.filter(x => x !== id)[Math.floor(rng() * (g.order.length - 1))];
    try { E.ability(room, id, t, def.choices?.[Math.floor(rng() * def.choices.length)].id, rng); } catch (e) { if (!(e instanceof E.RuleError)) throw e; }
    if (g.phase !== room.game!.phase) return;
  }
}

/** Conservation checks that must hold after every move. */
export function invariants(g: E.Game) {
  const guns = Object.values(g.ps).reduce((a, p) => a + p.guns, 0) + g.supply;
  if (guns !== GUN_POOL) throw new Error(`guns leaked: ${guns}`);
  if (Object.values(g.ps).some(p => p.guns < 0) || g.supply < 0) throw new Error('negative guns');
  const settled = [...g.deck, ...g.discard, ...Object.values(g.ps).flatMap(p => p.resume)].map(c => c.id);
  if (new Set(settled).size !== settled.length) throw new Error(`card duplicated in ${g.phase}`);
  // cards on the table mid-navigation live in hands, the logbook or the final slot
  const table = [...Object.values(g.nav?.hands ?? {}).flat(), ...Object.values(g.nav?.kept ?? {}), ...(g.nav?.logbook ?? []), ...(g.nav?.final ? [g.nav.final] : [])].map(c => c.id);
  const seen = new Set([...settled, ...(g.phase === 'navigate' || g.phase === 'logbook' || g.phase === 'reveal' ? table : [])]);
  if (seen.size !== deckFor(g.map).length) throw new Error(`cards lost in ${g.phase}: ${seen.size}/${deckFor(g.map).length}`);
  for (const post of ['lieutenant', 'navigator'] as const) { const id = g[post]; if (id && !g.ps[id].alive && g.phase !== 'resolve' && g.phase !== 'over') throw new Error(`dead ${post}`); }
  if (!g.ps[g.captain].alive) throw new Error('dead captain');
  if (g.ps[g.captain].tongueless && g.log.at(-1)?.k === 'captain') throw new Error('silenced captain');
  if (!(g.ship in MAPS[g.map].spaces) && g.phase !== 'over') throw new Error('ship off the chart');
}

export function play(n: number, map: E.MapId, seed: number, check = true) {
  const rng = seeded(seed);
  const room = table(n, map, rng);
  let now = 1_000;
  for (let i = 0; i < 5000; i++) {
    if (!step(room, rng, now)) break;
    now += 500;
    if (check) invariants(room.game!);
  }
  if (room.game!.phase !== 'over') throw new Error(`stuck in ${room.game!.phase} (seed ${seed}, ${n} players, ${map})`);
  return room;
}
