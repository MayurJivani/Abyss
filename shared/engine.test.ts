import { describe, it, expect } from 'vitest';
import * as E from './engine';
import { MAPS, GOALS } from './maps';
import { composition, CREW, mutinyThreshold, offDutyPosts, deckFor, factionOf } from './rules';
import { CHARACTERS } from './characters';
import { play, seeded, table, step } from './sim';

const rng = seeded(7);
const NOW = 1_000;

/** A started table past the gathering, with roles forced for the test. */
function ready(n: number, roles?: E.Role[], map: E.MapId = 'quick') {
  const room = table(n, map, seeded(n * 31));
  const g = room.game!;
  if (roles) g.order.forEach((id, i) => { g.ps[id].role = g.ps[id].startRole = roles[i]; });
  g.order.forEach(id => E.ackRole(room, id));
  return { room, g };
}
const crew = (g: E.Game) => g.order.filter(id => id !== g.captain && g.ps[id].alive);
/** Appoint, let nobody mutiny, and run a navigation to the reveal with chosen colours. */
function sail(room: E.Room, keep: E.Color = 'blue') {
  const g = room.game!;
  const [lt, nav] = E.eligible(g, 'lieutenant');
  E.appoint(room, g.captain, lt, nav, rng);
  for (const id of E.voters(g)) E.commit(room, id, 0, NOW);
  E.tick(room, NOW + E.MUTINY_REVEAL_MS, rng);
  for (const id of [g.captain, g.lieutenant!]) { const h = g.nav!.hands[id]; E.keepCard(room, id, (h.find(c => c.color !== keep) ?? h[0]).id, rng); }
  const lb = g.nav!.logbook;
  E.steer(room, g.navigator!, (lb.find(c => c.color !== keep) ?? lb[0]).id);
}
const stack = (g: E.Game, cards: E.NavCard[]) => { g.deck.push(...cards); };
const card = (color: E.Color, action: E.CardAction, id: number): E.NavCard => ({ id: 900 + id, color, action });

describe('setup', () => {
  it('deals the official crew for every player count', () => {
    for (let n = 6; n <= 11; n++) {
      const roles = composition(n, rng);
      expect(roles.filter(r => r === 'sailor')).toHaveLength(CREW[n].sailor);
      expect(roles.filter(r => r === 'pirate')).toHaveLength(CREW[n].pirate);
      expect(roles.filter(r => r === 'leader')).toHaveLength(1);
      expect(roles.filter(r => r === 'cultist')).toHaveLength(n === 11 ? 1 : 0);
    }
  });

  it('draws one of the two five-player crews', () => {
    const seen = new Set<string>();
    for (let s = 0; s < 60; s++) { const r = composition(5, seeded(s)); seen.add(`${r.filter(x => x === 'sailor').length}/${r.filter(x => x === 'pirate').length}`); expect(r).toContain('leader'); }
    expect([...seen].sort()).toEqual(['2/2', '3/1']);
  });

  it('uses the official thresholds, off-duty posts and decks', () => {
    expect([5, 7, 8, 9, 10, 11].map(mutinyThreshold)).toEqual([3, 3, 4, 4, 5, 5]);
    expect(offDutyPosts(6)).toEqual(['navigator']);
    expect(offDutyPosts(8)).toEqual(['lieutenant', 'navigator']);
    expect(offDutyPosts(9)).toEqual(['captain', 'lieutenant', 'navigator']);
    const count = (m: E.MapId) => { const d = deckFor(m); return ['red', 'blue', 'yellow'].map(c => d.filter(x => x.color === c).length); };
    expect(count('quick')).toEqual([9, 5, 5]);
    expect(count('long')).toEqual([11, 6, 6]);
    expect(deckFor('quick').some(c => c.action === 'armed')).toBe(false);
  });

  it('gives the commission holder the first watch and a replacement character', () => {
    for (let s = 0; s < 20; s++) {
      const room = table(8, 'quick', seeded(s)), g = room.game!;
      expect(g.log[0]).toMatchObject({ k: 'captain', who: g.captain, why: 'commission' });
      const chars = g.order.map(id => g.ps[id].character);
      expect(chars).not.toContain('captain');
      expect(new Set(chars).size).toBe(8);
      expect(Object.values(g.ps).every(p => p.guns === 3)).toBe(true);
      expect(g.supply).toBe(40 - 24);
    }
  });

  it('every character defines its card data', () => {
    for (const c of CHARACTERS) {
      expect(c.id && c.name && c.text && c.timing).toBeTruthy();
      expect(typeof c.reusable).toBe('boolean');
    }
    expect(CHARACTERS.length - 1).toBeGreaterThanOrEqual(11);
  });

  it('maps: every arrow lands on water or a goal, and every goal is reachable', () => {
    for (const m of Object.values(MAPS)) {
      const reach = new Set<string>();
      for (const s of Object.values(m.spaces)) for (const to of Object.values(s.to)) { expect(to in m.spaces || (GOALS as string[]).includes(to)).toBe(true); reach.add(to); }
      for (const goal of GOALS) expect(reach.has(goal)).toBe(true);
      for (const id of Object.keys(m.actions)) expect(m.spaces[id], `${m.id} ${id}`).toBeTruthy();
      expect(m.spaces[m.start].terrain).toBe('harbour');
    }
  });

  it('only the host starts, with 5 to 11 ready sailors, and nobody boards afterwards', () => {
    const room = E.createRoom('ABCD');
    for (let i = 0; i < 4; i++) E.join(room, `p${i}`, `t${i}`, `S${i}`);
    expect(() => E.start(room, 'p0', rng)).toThrow(/at least 5/);
    E.join(room, 'p4', 't4', 'S4');
    expect(() => E.start(room, 'p1', rng)).toThrow(/host/);
    expect(() => E.start(room, 'p0', rng)).toThrow(/ready/);
    room.players.forEach(p => E.setReady(room, p.id, true));
    E.start(room, 'p0', rng);
    expect(() => E.join(room, 'p5', 't5', 'Late')).toThrow(/sailed/);
    expect(() => E.configure(room, 'p0', { map: 'long' })).toThrow(/sailed/);
  });

  it('a name alone never takes a dark berth; reseating it locks the old token out', () => {
    const room = E.createRoom('ABCD');
    for (let i = 0; i < 5; i++) E.join(room, `p${i}`, `t${i}`, `S${i}`);
    room.players.forEach(p => E.setReady(room, p.id, true));
    E.start(room, 'p0', rng);
    expect(E.claimable(room, 's2')).toBeNull();
    E.disconnect(room, 'p2');
    expect(() => E.join(room, 'x', 'new', 's2')).toThrow(/already goes by/);
    expect(room.players.find(p => p.id === 'p2')!.connected).toBe(false);
    expect(E.claimable(room, ' s2 ')!.id).toBe('p2');
    E.reseat(room, 'p2', 'new');
    expect(room.players).toHaveLength(5);
    expect(() => E.reconnect(room, 't2')).toThrow(/not recognised/);
    expect(E.reconnect(room, 'new').id).toBe('p2');
  });

  it('refuses a chart named after an Object built-in', () => {
    const room = E.createRoom('ABCD');
    E.join(room, 'p0', 't0', 'S0');
    for (const map of ['toString', '__proto__', 'constructor']) expect(() => E.configure(room, 'p0', { map: map as E.MapId })).toThrow(/Unknown chart/);
    expect(room.settings.map).toBe('quick');
  });
});

describe('secrets', () => {
  it('pirates see each other; the cult does not', () => {
    const { room, g } = ready(11);
    const pirates = g.order.filter(id => g.ps[id].role === 'pirate');
    for (const id of g.order) {
      const s = E.view(room, id).secret!;
      if (g.ps[id].role === 'pirate') expect(s.pirates.sort()).toEqual(pirates.filter(p => p !== id).sort());
      else expect(s.pirates).toEqual([]);
      expect(s.cult).toEqual([]);
    }
  });

  it('no view carries another sailor\'s role, hand or logbook', () => {
    for (let s = 0; s < 12; s++) {
      const room = table(9, 'long', seeded(s)), r = seeded(s + 1);
      for (let i = 0; i < 400 && room.game!.phase !== 'over'; i++) {
        step(room, r, 1000 + i * 500);
        const g = room.game!;
        if (g.phase === 'over') break;
        const tv = JSON.stringify(E.view(room, null));
        expect(tv).not.toMatch(/"(role|startRole)"/);
        expect(E.view(room, null).secret).toBeNull();
        for (const id of g.order) {
          const v = E.view(room, id);
          const others = JSON.stringify({ ...v, secret: { ...v.secret, notes: [], role: null, startRole: null } });
          expect(others).not.toMatch(/"(role|startRole)":"/);
          if (v.secret!.hand) expect(g.phase === 'navigate' && (id === g.captain || id === g.lieutenant)).toBe(true);
          if (v.secret!.logbook) expect(id).toBe(g.navigator);
          if (g.phase === 'loyalty') expect(v.game!.mutiny!.result).toBeNull();
          if (g.pending?.k === 'ritual') expect(v.game!.pending!.by).toBeNull();
        }
      }
    }
  });

  it('reveals every allegiance, conversion and secret voyage once the game ends', () => {
    const room = play(8, 'quick', 3);
    const v = E.view(room, null).game!;
    expect(Object.keys(v.reveal!.roles)).toHaveLength(8);
    expect(v.reveal!.voyages.length).toBeGreaterThan(0);
    expect(v.reveal!.winners.length).toBeGreaterThan(0);
  });
});

describe('appointing', () => {
  it('enforces captain, duplicates and off-duty', () => {
    const { room, g } = ready(7);
    const [a, b] = crew(g);
    expect(() => E.appoint(room, a, b, g.captain, rng)).toThrow(/Captain/);
    expect(() => E.appoint(room, g.captain, g.captain, a, rng)).toThrow(/cannot be appointed/);
    expect(() => E.appoint(room, g.captain, a, a, rng)).toThrow(/different/);
    g.ps[a].offDuty = true;
    expect(() => E.appoint(room, g.captain, a, b, rng)).toThrow(/cannot be appointed/);
    expect(E.eligible(g, 'lieutenant')).not.toContain(a);
  });

  it('ignores off-duty signs when too few sailors are left', () => {
    const { g } = ready(5);
    const [a, b, c, d] = crew(g);
    g.ps[a].offDuty = g.ps[b].offDuty = g.ps[c].offDuty = true;
    expect(E.eligible(g, 'lieutenant').sort()).toEqual([a, b, c, d].sort());
  });

  it('hands off-duty signs to the right posts after navigation, not after a mutiny', () => {
    for (const n of [6, 8, 10]) {
      const { room, g } = ready(n);
      stack(g, [card('blue', 'disarmed', 1), card('blue', 'disarmed', 2), card('blue', 'disarmed', 3), card('blue', 'disarmed', 4)]);
      const cap = g.captain;
      sail(room);
      E.reveal(room, cap, rng, NOW);
      const off = g.order.filter(id => g.ps[id].offDuty);
      expect(off).toHaveLength(offDutyPosts(n).length);
      if (n >= 9) expect(off).toContain(cap);
    }
  });
});

describe('mutiny', () => {
  it('fails below the threshold and returns guns', () => {
    const { room, g } = ready(8);
    const [a, b] = E.eligible(g, 'lieutenant');
    E.appoint(room, g.captain, a, b, rng);
    const vs = E.voters(g);
    expect(vs).not.toContain(g.captain);
    E.commit(room, vs[0], 3, NOW);
    expect(() => E.commit(room, vs[0], 1, NOW)).toThrow(/already/);
    expect(() => E.commit(room, vs[1], 4, NOW)).toThrow(/many/);
    expect(() => E.commit(room, g.captain, 1, NOW)).toThrow(/Captain/);
    for (const id of vs.slice(1)) E.commit(room, id, 0, NOW);
    expect(g.phase).toBe('mutiny');
    expect(E.view(room, null).game!.mutiny!.result).toMatchObject({ total: 3, threshold: 4, success: false });
    E.tick(room, NOW + E.MUTINY_REVEAL_MS, rng);
    expect(g.phase).toBe('navigate');
    expect(g.ps[vs[0]].guns).toBe(3);
  });

  it('succeeds at the threshold, discards guns and crowns the top gun', () => {
    const { room, g } = ready(10);
    const old = g.captain, [a, b] = E.eligible(g, 'lieutenant');
    E.appoint(room, old, a, b, rng);
    const vs = E.voters(g);
    E.commit(room, vs[0], 3, NOW); E.commit(room, vs[1], 2, NOW);
    for (const id of vs.slice(2)) E.commit(room, id, 0, NOW);
    E.tick(room, NOW + E.MUTINY_REVEAL_MS, rng);
    expect(g.captain).toBe(vs[0]);
    expect(g.phase).toBe('appoint');
    expect([g.ps[vs[0]].guns, g.ps[vs[1]].guns]).toEqual([0, 1]);
    expect(g.supply).toBe(40 - 30 + 5);
    expect(g.order.some(id => g.ps[id].offDuty)).toBe(false);
  });

  it('breaks ties: the Captain drops one, the dropped drops the next', () => {
    const { room, g } = ready(7);
    const old = g.captain, [a, b] = E.eligible(g, 'lieutenant');
    E.appoint(room, old, a, b, rng);
    const vs = E.voters(g);
    vs.slice(0, 3).forEach(id => E.commit(room, id, 2, NOW));
    vs.slice(3).forEach(id => E.commit(room, id, 0, NOW));
    E.tick(room, NOW + E.MUTINY_REVEAL_MS, rng);
    expect(g.phase).toBe('tiebreak');
    expect(() => E.dropFromTie(room, vs[0], vs[1])).toThrow(/not your call/);
    E.dropFromTie(room, old, vs[0]);
    expect(g.tie!.chooser).toBe(vs[0]);
    E.dropFromTie(room, vs[0], vs[1]);
    expect(g.captain).toBe(vs[2]);
  });

  it('counts a silenced sailor for the total but never for command', () => {
    const { room, g } = ready(7);
    const [a, b] = E.eligible(g, 'lieutenant');
    E.appoint(room, g.captain, a, b, rng);
    const vs = E.voters(g);
    g.ps[vs[0]].tongueless = true;
    E.commit(room, vs[0], 3, NOW); E.commit(room, vs[1], 1, NOW);
    vs.slice(2).forEach(id => E.commit(room, id, 0, NOW));
    E.tick(room, NOW + E.MUTINY_REVEAL_MS, rng);
    expect(g.captain).toBe(vs[1]);
  });
});

describe('navigation', () => {
  it('captain and lieutenant each draw two, the logbook holds both kept cards, the navigator picks', () => {
    const { room, g } = ready(7);
    const cards = [card('red', 'drunk', 1), card('blue', 'drunk', 2), card('yellow', 'uprising', 3), card('blue', 'disarmed', 4)];
    stack(g, cards);
    const [lt, nav] = E.eligible(g, 'lieutenant');
    E.appoint(room, g.captain, lt, nav, rng);
    E.voters(g).forEach(id => E.commit(room, id, 0, NOW));
    E.tick(room, NOW + E.MUTINY_REVEAL_MS, rng);
    expect(g.nav!.hands[g.captain].map(c => c.id).sort()).toEqual([903, 904]);
    expect(g.nav!.hands[lt].map(c => c.id).sort()).toEqual([901, 902]);
    expect(() => E.keepCard(room, nav, 901, rng)).toThrow(/no navigation cards/);
    expect(() => E.keepCard(room, g.captain, 901, rng)).toThrow(/not in your hand/);
    E.keepCard(room, g.captain, 903, rng);
    expect(() => E.keepCard(room, g.captain, 904, rng)).toThrow(/already/);
    E.keepCard(room, lt, 901, rng);
    expect(g.phase).toBe('logbook');
    expect(g.nav!.logbook.map(c => c.id).sort()).toEqual([902, 904]);
    expect(E.view(room, g.captain).secret!.logbook).toBeNull();
    expect(E.view(room, nav).secret!.logbook!.map(c => c.id).sort()).toEqual([902, 904]);
    E.steer(room, nav, 904);
    E.reveal(room, g.captain, rng, NOW);
    expect(g.discard.map(c => c.id)).toEqual(expect.arrayContaining([903, 901, 904]));
    expect(g.log.find(e => e.k === 'sail')).toMatchObject({ card: { id: 902, color: 'blue' } });
  });

  it('shuffles the logbook so order does not betray its owners', () => {
    const firsts = new Set<number>();
    for (let s = 0; s < 30; s++) {
      const { room, g } = ready(6);
      stack(g, [card('red', 'drunk', 1), card('red', 'drunk', 2), card('blue', 'drunk', 3), card('blue', 'drunk', 4)]);
      const [lt, nav] = E.eligible(g, 'lieutenant');
      E.appoint(room, g.captain, lt, nav, seeded(s));
      E.voters(g).forEach(id => E.commit(room, id, 0, NOW));
      E.tick(room, NOW + E.MUTINY_REVEAL_MS, seeded(s));
      E.keepCard(room, g.captain, 904, seeded(s)); E.keepCard(room, lt, 902, seeded(s));
      firsts.add(g.nav!.logbook[0].id);
    }
    expect(firsts.size).toBe(2);
  });

  it('reshuffles the deep sea when fewer than four cards remain, never the résumés', () => {
    const { room, g } = ready(6);
    g.ps[g.captain].resume.push(...g.deck.splice(0, 5));
    g.discard.push(...g.deck.splice(0, g.deck.length - 3));
    sail(room);
    expect(g.log.some(e => e.k === 'reshuffle')).toBe(true);
    expect(g.deck.length + 4).toBe(19 - 5);
  });

  it('moves the ship by the arrow of the revealed colour', () => {
    const { room, g } = ready(6);
    stack(g, [card('red', 'drunk', 1), card('red', 'drunk', 2), card('red', 'drunk', 3), card('red', 'drunk', 4)]);
    const cap = g.captain;
    sail(room, 'red');
    E.reveal(room, cap, rng, NOW);
    expect(g.ship).toBe(MAPS.quick.spaces[MAPS.quick.start].to.red);
    expect(g.ps[cap].resume).toHaveLength(1);
  });
});

describe('denial of command', () => {
  it('drowns the navigator, sinks both cards and calls an emergency navigator, off-duty allowed', () => {
    const { room, g } = ready(8);
    const [lt, nav] = E.eligible(g, 'lieutenant');
    const lazy = crew(g).find(id => id !== lt && id !== nav)!;
    g.ps[lazy].offDuty = true;
    E.appoint(room, g.captain, lt, nav, rng);
    E.voters(g).forEach(id => E.commit(room, id, 0, NOW));
    E.tick(room, NOW + E.MUTINY_REVEAL_MS, rng);
    E.keepCard(room, g.captain, g.nav!.hands[g.captain][0].id, rng);
    E.keepCard(room, lt, g.nav!.hands[lt][0].id, rng);
    const before = g.discard.length;
    expect(() => E.jump(room, lt, rng)).toThrow(/Navigator/);
    E.jump(room, nav, rng);
    expect(g.ps[nav]).toMatchObject({ alive: false, fate: 'overboard' });
    expect(g.discard.length).toBe(before + 2);
    expect(g.phase).toBe('emergency');
    expect(E.eligible(g, 'emergency')).toContain(lazy);
    expect(E.eligible(g, 'emergency')).not.toContain(lt);
    E.emergency(room, g.captain, lazy, rng);
    expect(g.phase).toBe('navigate');
    expect(g.lieutenant).toBe(lt);
    expect(g.mutiny).toBeNull();
    expect(g.nav!.emergency).toBe(true);
  });

  it('the Cult Leader cannot win by leaping, even beside the Kraken', () => {
    const { room, g } = ready(6, ['leader', 'sailor', 'sailor', 'sailor', 'pirate', 'pirate']);
    const leader = g.order[0];
    if (g.captain === leader) g.captain = g.order[1];
    E.appoint(room, g.captain, crew(g).find(id => id !== leader)!, leader, rng);
    E.voters(g).forEach(id => E.commit(room, id, 0, NOW));
    E.tick(room, NOW + E.MUTINY_REVEAL_MS, rng);
    E.keepCard(room, g.captain, g.nav!.hands[g.captain][0].id, rng);
    E.keepCard(room, g.lieutenant!, g.nav!.hands[g.lieutenant!][0].id, rng);
    E.jump(room, leader, rng);
    expect(g.result).toBeNull();
  });

  it('resolves missing posts at random when fewer than three remain', () => {
    const { room, g } = ready(5);
    for (const id of crew(g).slice(1)) Object.assign(g.ps[id], { alive: false, fate: 'fed' });
    const last = crew(g)[0];
    expect(() => E.appoint(room, g.captain, null, g.captain, rng)).toThrow(/last sailor/);
    E.appoint(room, g.captain, null, last, rng);
    E.commit(room, last, 0, NOW);
    E.tick(room, NOW + E.MUTINY_REVEAL_MS, rng);
    expect(g.nav!.kept.lieutenant).toBeTruthy();
    E.keepCard(room, g.captain, g.nav!.hands[g.captain][0].id, rng);
    expect(g.phase).toBe('logbook');
    E.jump(room, last, rng);
    expect(g.phase).toBe('navigate'); // nobody left to name: the logbook fills itself
    E.keepCard(room, g.captain, g.nav!.hands[g.captain][0].id, rng);
    expect(g.phase).toBe('reveal');
  });
});

/** Puts the ship one step from a space and returns the colour that reaches it. */
function before(g: E.Game, target: string): E.Color {
  for (const s of Object.values(MAPS[g.map].spaces)) for (const [c, to] of Object.entries(s.to)) if (to === target) { g.ship = s.id; return c as E.Color; }
  throw new Error('unreachable');
}
function arrive(room: E.Room, target: string, action: E.CardAction = 'drunk') {
  const g = room.game!;
  const color = before(g, target);
  stack(g, [0, 1, 2, 3].map(i => card(color, action, 10 + i)));
  const cap = g.captain;
  sail(room, color);
  E.reveal(room, cap, rng, NOW);
  return cap;
}
const spaceWith = (m: E.MapId, a: string) => Object.values(MAPS[m].spaces).find(s => s.action === a)!.id;

describe('map actions', () => {
  it('cabin search: private to the Captain, and blocks conversion', () => {
    const { room, g } = ready(7);
    const cap = arrive(room, spaceWith('quick', 'cabin'));
    expect(g.pending).toMatchObject({ k: 'cabin', by: cap });
    expect(() => E.target(room, cap, cap, rng, NOW)).toThrow(/another/);
    const t = crew(g)[0];
    E.target(room, cap, t, rng, NOW);
    expect(E.view(room, cap).secret!.notes.at(-1)).toMatchObject({ k: 'cabin', target: t, role: g.ps[t].role });
    for (const id of g.order.filter(id => id !== cap)) expect(E.view(room, id).secret!.notes.some(n => n.k === 'cabin')).toBe(false);
    expect(E.convertible(g)).not.toContain(t);
    expect(g.used).toContain(spaceWith('quick', 'cabin'));
  });

  it('flogging: publicly names a faction the sailor is not', () => {
    for (let s = 0; s < 10; s++) {
      const { room, g } = ready(8, undefined, 'long');
      const cap = arrive(room, spaceWith('long', 'flog'));
      const t = crew(g)[0];
      E.target(room, cap, t, seeded(s), NOW);
      expect(g.ps[t].notA).not.toBe(factionOf(g.ps[t].role));
      expect(E.view(room, null).players.find(p => p.id === t)!.notA).toBe(g.ps[t].notA);
      expect(g.ps[t].unconvertible).toBe(true);
    }
  });

  it('off with the tongue: silenced sailors are skipped by Drunk', () => {
    const { room, g } = ready(8, undefined, 'long');
    const cap = arrive(room, spaceWith('long', 'tongue'), 'drunk');
    const i = g.order.indexOf(cap), next = g.order[(i + 1) % 8];
    E.target(room, cap, next, rng, NOW);
    expect(g.ps[next].tongueless).toBe(true);
    expect(g.captain).not.toBe(next);
    expect(g.captain).not.toBe(cap);
  });

  it('feed the Kraken: drowns the chosen, and feeding the Cult Leader hands the Cult victory', () => {
    const { room, g } = ready(6, ['sailor', 'sailor', 'sailor', 'pirate', 'pirate', 'leader']);
    if (g.captain === g.order[5]) g.captain = g.order[0];
    const cap = arrive(room, spaceWith('quick', 'feed'));
    E.target(room, cap, g.order[5], rng, NOW);
    expect(g.ps[g.order[5]].fate).toBe('fed');
    expect(g.result!.winner).toBe('cult');
    expect(E.winners(g)).toEqual([g.order[5]]);
  });
});

describe('card actions', () => {
  it('drunk passes command clockwise to the fewest résumés', () => {
    const { room, g } = ready(6);
    const i = g.order.indexOf(g.captain), n1 = g.order[(i + 1) % 6], n2 = g.order[(i + 2) % 6];
    g.ps[n1].resume.push(card('red', 'drunk', 50));
    stack(g, [0, 1, 2, 3].map(k => card('blue', 'drunk', 20 + k)));
    const cap = g.captain;
    sail(room);
    E.reveal(room, cap, rng, NOW);
    expect(g.captain).toBe(n2);
  });

  it('disarmed and armed change the navigator\'s guns from the supply', () => {
    const { room, g } = ready(8, undefined, 'long');
    stack(g, [0, 1, 2, 3].map(k => card('red', 'armed', 30 + k)));
    sail(room, 'red');
    const nav = g.navigator!;
    E.reveal(room, g.captain, rng, NOW);
    expect(g.ps[nav].guns).toBe(4);
    stack(g, [0, 1, 2, 3].map(k => card('blue', 'disarmed', 40 + k)));
    sail(room);
    const nav2 = g.navigator!, had = g.ps[nav2].guns;
    E.reveal(room, g.captain, rng, NOW);
    expect(g.ps[nav2].guns).toBe(had - 1);
  });

  it('mermaid shows the last three sunk cards to the chosen sailor only', () => {
    const { room, g } = ready(6);
    stack(g, [0, 1, 2, 3].map(k => card('red', 'mermaid', 60 + k)));
    sail(room, 'red');
    const cap = g.captain;
    E.reveal(room, cap, rng, NOW);
    expect(g.pending).toMatchObject({ k: 'mermaid', by: cap });
    const t = crew(g)[0];
    E.target(room, cap, t, rng, NOW);
    expect(g.pending).toMatchObject({ k: 'mermaid-look', by: t });
    expect(E.view(room, t).secret!.notes.at(-1)).toMatchObject({ k: 'mermaid', cards: g.discard.slice(-3) });
    E.lookDone(room, t, false, rng, NOW);
    expect(g.phase).toBe('appoint');
  });

  it('telescope lets the chosen sailor sink the top card', () => {
    const { room, g } = ready(6);
    stack(g, [0, 1, 2, 3].map(k => card('red', 'telescope', 70 + k)));
    sail(room, 'red');
    const cap = g.captain;
    E.reveal(room, cap, rng, NOW);
    const t = crew(g)[0], top = g.deck.at(-1)!;
    E.target(room, cap, t, rng, NOW);
    E.lookDone(room, t, true, rng, NOW);
    expect(g.discard.at(-1)).toBe(top);
    expect(E.view(room, t).secret!.notes.at(-1)).toMatchObject({ k: 'telescope', card: top, sunk: true });
  });
});

describe('cult rituals', () => {
  function uprising(ritual: E.Ritual, roles: E.Role[]) {
    const { room, g } = ready(roles.length, roles);
    g.rituals = [ritual];
    const leader = g.order[roles.indexOf('leader')];
    stack(g, [0, 1, 2, 3].map(k => card('yellow', 'uprising', 80 + k)));
    const cap = g.captain;
    sail(room, 'yellow');
    E.reveal(room, cap, rng, NOW);
    return { room, g, leader };
  }
  const roles8: E.Role[] = ['leader', 'sailor', 'sailor', 'sailor', 'sailor', 'pirate', 'pirate', 'pirate'];

  it('conversion: secret, convertible only, and the convert learns their master', () => {
    const { room, g, leader } = uprising('conversion', roles8);
    expect(g.pending).toMatchObject({ k: 'ritual', ritual: 'conversion', by: leader });
    const victim = g.order[1];
    g.ps[g.order[2]].unconvertible = true;
    expect(() => E.ritualChoice(room, g.order[1], g.order[3])).toThrow(/not yours/);
    expect(() => E.ritualChoice(room, leader, g.order[2])).toThrow(/cannot be claimed/);
    expect(() => E.ritualChoice(room, leader, leader)).toThrow(/cannot be claimed/);
    E.ritualChoice(room, leader, victim);
    expect(g.ps[victim].role).toBe('sailor'); // lands only when the ritual ends
    expect(E.tick(room, NOW + E.RITUAL_MS - 1, rng)).toBe(false);
    E.tick(room, NOW + E.RITUAL_MS, rng);
    expect(g.ps[victim].role).toBe('cultist');
    expect(E.view(room, victim).secret!.cult).toEqual([leader]);
    expect(E.view(room, leader).secret!.cult).toEqual([victim]);
    for (const id of g.order.filter(id => id !== victim && id !== leader)) expect(E.view(room, id).secret!.cult).toEqual([]);
  });

  it('a dead Cult Leader still gets the full, silent ritual time', () => {
    const { room, g, leader } = uprising('conversion', roles8);
    void leader;
    expect(E.view(room, null).game!.pending).toMatchObject({ k: 'ritual', by: null });
    E.tick(room, NOW + E.RITUAL_MS, rng);
    expect(g.phase).toBe('appoint');
  });

  it('cult cabin search shows the Leader the navigation team', () => {
    const { room, g, leader } = uprising('cultsearch', roles8);
    const team = [g.crew!.captain, g.crew!.lieutenant, g.crew!.navigator].filter(id => id !== leader);
    E.tick(room, NOW + E.RITUAL_MS, rng);
    const n = E.view(room, leader).secret!.notes.at(-1) as Extract<E.NoteEntry, { k: 'cultsearch' }>;
    expect(n.seen.map(s => s.id).sort()).toEqual(team.sort());
  });

  it('guns stash: up to three guns from the supply, any split', () => {
    const { room, g, leader } = uprising('stash', roles8);
    const [a, b] = g.order.slice(1);
    expect(() => E.ritualChoice(room, leader, { [a]: 2, [b]: 2 })).toThrow(/three/);
    E.ritualChoice(room, leader, { [a]: 2, [leader]: 1 });
    const ga = g.ps[a].guns, gl = g.ps[leader].guns;
    E.tick(room, NOW + E.RITUAL_MS, rng);
    expect([g.ps[a].guns, g.ps[leader].guns]).toEqual([ga + 2, gl + 1]);
    expect(E.view(room, a).secret!.notes.at(-1)).toMatchObject({ k: 'gift', n: 2 });
  });

  it('the starting Cultist of an 11-player crew does not know the Leader', () => {
    const { room, g } = ready(11);
    const cultist = g.order.find(id => g.ps[id].role === 'cultist')!;
    expect(E.view(room, cultist).secret!.cult).toEqual([]);
  });
});

describe('characters', () => {
  it('abilities respect timing, single use and targets', () => {
    const { room, g } = ready(8);
    const id = crew(g)[0];
    g.ps[id].character = 'quartermaster';
    E.ability(room, id, null, null, rng);
    expect(g.ps[id].guns).toBe(5);
    expect(E.view(room, null).players.find(p => p.id === id)!.character).toBe('quartermaster');
    expect(() => E.ability(room, id, null, null, rng)).toThrow(/already/);
    const h = crew(g)[1];
    g.ps[h].character = 'helmsman';
    expect(() => E.ability(room, h, null, null, rng)).toThrow(/Navigator/);
    const thief = crew(g)[2];
    g.ps[thief].character = 'powder_thief';
    expect(() => E.ability(room, thief, thief, null, rng)).toThrow(/valid target/);
    E.ability(room, thief, id, null, rng);
    expect([g.ps[id].guns, g.ps[thief].guns]).toEqual([4, 4]);
  });

  it('a target named after an Object built-in is no drowned sailor', () => {
    const { room, g } = ready(8);
    const id = crew(g)[0];
    g.ps[id].character = 'gravedigger';
    for (const t of ['constructor', '__proto__', 'toString']) expect(() => E.ability(room, id, t, null, rng)).toThrow(/valid target/);
    expect(g.ps[id].charRevealed).toBe(false);
    expect(g.notes[id]).toEqual([]);
  });

  it('firebrand doubles, chaplain overturns', () => {
    const { room, g } = ready(8);
    const [lt, nav] = E.eligible(g, 'lieutenant');
    E.appoint(room, g.captain, lt, nav, rng);
    const vs = E.voters(g);
    g.ps[vs[0]].character = 'firebrand'; g.ps[vs[1]].character = 'chaplain';
    expect(() => E.ability(room, vs[0], null, null, rng)).toThrow();
    E.commit(room, vs[0], 2, NOW);
    E.ability(room, vs[0], null, null, rng);
    vs.slice(1).forEach(id => E.commit(room, id, 0, NOW));
    expect(g.mutiny!.result).toMatchObject({ total: 4, success: true });
    E.ability(room, vs[1], null, null, rng);
    const cap = g.captain;
    E.tick(room, NOW + E.MUTINY_REVEAL_MS, rng);
    expect(g.captain).toBe(cap);
    expect(g.phase).toBe('navigate');
    expect(g.ps[vs[0]].guns).toBe(3);
  });

  it('cabin boy sends the Captain back to appoint, barring the replaced officer', () => {
    const { room, g } = ready(8);
    const [lt, nav] = E.eligible(g, 'lieutenant');
    E.appoint(room, g.captain, lt, nav, rng);
    const boy = E.voters(g).find(id => id !== lt && id !== nav)!;
    g.ps[boy].character = 'cabin_boy';
    E.ability(room, boy, null, 'navigator', rng);
    expect(g.phase).toBe('appoint');
    expect(E.eligible(g, 'lieutenant')).not.toContain(nav);
  });

  it('helmsman sails by the unseen top card; bilge rat learns the navigator\'s discard', () => {
    const { room, g } = ready(7);
    stack(g, [card('yellow', 'uprising', 99), ...[0, 1, 2, 3].map(k => card('blue', 'drunk', 90 + k))]);
    const [lt, nav] = E.eligible(g, 'lieutenant');
    E.appoint(room, g.captain, lt, nav, rng);
    E.voters(g).forEach(id => E.commit(room, id, 0, NOW));
    E.tick(room, NOW + E.MUTINY_REVEAL_MS, rng);
    E.keepCard(room, g.captain, g.nav!.hands[g.captain][0].id, rng);
    E.keepCard(room, lt, g.nav!.hands[lt][0].id, rng);
    g.ps[nav].character = 'helmsman';
    E.ability(room, nav, null, null, rng);
    expect(g.phase).toBe('reveal');
    expect(g.nav!.final!.id).toBe(999);
  });

  it('bilge rat still learns the sunk card once a plain sail has moved on to the next appointment', () => {
    const { room, g } = ready(7);
    stack(g, [0, 1, 2, 3, 4, 5].map(k => card('blue', 'disarmed', 80 + k)));
    sail(room);
    const sunk = g.nav!.navDiscard!;
    E.reveal(room, g.captain, rng, NOW);
    expect(g.phase).toBe('appoint');
    const rat = crew(g)[0];
    g.ps[rat].character = 'bilge_rat';
    E.ability(room, rat, null, null, rng);
    expect(g.notes[rat].at(-1)).toEqual({ round: g.round, k: 'bilge', card: sunk });
  });
});

describe('breathers', () => {
  it('pause the table after a step, longer for big moments, never inside a timed phase', () => {
    const { room, g } = ready(6);
    const at = () => ({ log: g.log.length, phase: g.phase });
    let before = at();
    const [lt, nav] = E.eligible(g, 'lieutenant');
    E.appoint(room, g.captain, lt, nav, rng);
    E.breathe(room, before, 6000, NOW);
    expect(g.hold).toEqual({ until: NOW + 6000, done: [] });
    expect(E.held(g, NOW + 5999)).toBe(true);
    expect(E.view(room, null).game!.awaiting).toEqual([]);
    expect(E.tick(room, NOW + 5999, rng)).toBe(false);
    expect(E.tick(room, NOW + 6000, rng)).toBe(true);
    expect(g.hold).toBeNull();
    // the mutiny reveal is already timed: no breather stacks on it
    const voters = E.voters(g);
    for (const id of voters.slice(0, -1)) E.commit(room, id, 0, NOW);
    before = at();
    E.commit(room, voters.at(-1)!, 0, NOW);
    E.breathe(room, before, 6000, NOW);
    expect(g.hold ?? null).toBeNull();
    E.tick(room, NOW + E.MUTINY_REVEAL_MS, rng);
    // a lone vote that changes nothing visible gets no breather
    expect(g.phase).toBe('navigate');
    before = at();
    E.keepCard(room, g.captain, g.nav!.hands[g.captain][0].id, rng);
    E.breathe(room, before, 6000, NOW);
    expect(g.hold ?? null).toBeNull();
    E.keepCard(room, g.lieutenant!, g.nav!.hands[g.lieutenant!][0].id, rng);
    before = at();
    E.steer(room, g.navigator!, g.nav!.logbook[0].id);
    E.breathe(room, before, 6000, NOW);
    expect(g.hold!.until).toBe(NOW + 6000);
    g.hold = null;
    before = at();
    E.reveal(room, g.captain, rng, NOW);
    E.breathe(room, before, 6000, NOW);
    expect(g.hold!.until).toBe(NOW + 9000); // the ship sailed
  });

  it('half the living crew tapping Continue ends it, only with the house rule on', () => {
    const { room, g } = ready(6);
    g.hold = { until: NOW + 6000, done: [] };
    expect(() => E.carryOn(room, g.order[0])).toThrow(/course/);
    room.settings.quickContinue = true;
    g.ps[g.order[5]].alive = false;
    expect(() => E.carryOn(room, g.order[5])).toThrow(/drowned/);
    E.carryOn(room, g.order[0]); E.carryOn(room, g.order[0]); E.carryOn(room, g.order[1]);
    expect(g.hold!.done).toEqual([g.order[0], g.order[1]]);
    E.carryOn(room, g.order[2]); // 3 of 5 alive
    expect(g.hold).toBeNull();
  });
});

describe('full voyages', () => {
  it('plays to a finish at every crew size on both charts, with all three factions winning', () => {
    const wins: Record<string, number> = { sailor: 0, pirate: 0, cult: 0 };
    for (let n = 5; n <= 11; n++)
      for (const map of ['quick', 'long'] as const)
        for (let s = 0; s < 25; s++) wins[play(n, map, n * 1000 + s).game!.result!.winner]++;
    expect(wins.sailor).toBeGreaterThan(0);
    expect(wins.pirate).toBeGreaterThan(0);
    expect(wins.cult).toBeGreaterThan(0);
  });

  it('winners include the drowned of the winning faction', () => {
    for (let s = 0; s < 200; s++) {
      const g = play(9, 'long', s, false).game!;
      const drowned = g.order.filter(id => !g.ps[id].alive && factionOf(g.ps[id].role) === g.result!.winner);
      if (drowned.length) { expect(E.winners(g)).toEqual(expect.arrayContaining(drowned)); return; }
    }
    throw new Error('no drowned winner found');
  });
});
