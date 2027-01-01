import { MAPS, GOALS, type Color, type Goal, type MapAction, type MapId } from './maps';
import { CHARACTER, CHARACTERS, type AbilityCtx } from './characters';
import {
  composition, deckFor, factionOf, mutinyThreshold, offDutyPosts, shuffle, RITUALS,
  GUN_POOL, MAX_PLAYERS, MIN_PLAYERS, START_GUNS,
  type CardAction, type Faction, type NavCard, type Post, type Ritual, type Role,
} from './rules';

export type Rng = () => number;
export type Phase = 'lobby' | 'gathering' | 'appoint' | 'loyalty' | 'mutiny' | 'tiebreak' | 'navigate' | 'logbook' | 'emergency' | 'reveal' | 'resolve' | 'over';
export const MUTINY_REVEAL_MS = 7_000, RITUAL_MS = 40_000;
export const AVATARS = 12;

export interface Player { id: string; token: string; name: string; avatar: number; ready: boolean; connected: boolean; club?: string }
export interface Settings { map: MapId; seats: number; tutorial: boolean; characters: boolean; secretBallot: boolean; quickContinue: boolean }

export interface Hand { // one player's game state
  role: Role; startRole: Role; convertedRound: number | null;
  character: string | null; charRevealed: boolean; charUses: number;
  guns: number; alive: boolean; fate: 'fed' | 'overboard' | null;
  offDuty: boolean; tongueless: boolean; resume: NavCard[];
  unconvertible: boolean; notA: Faction | null; acked: boolean;
}

export type Note =
  | { k: 'cabin'; target: string; role: Role }
  | { k: 'mermaid'; cards: NavCard[] }
  | { k: 'telescope'; card: NavCard; sunk: boolean | null }
  | { k: 'cultsearch'; seen: { id: string; role: Role }[] }
  | { k: 'converted'; leader: string }
  | { k: 'convert'; target: string }
  | { k: 'gift'; n: number }
  | { k: 'stashed'; gifts: Record<string, number> }
  | { k: 'confess'; target: string; notA: Faction }
  | { k: 'dive'; cards: NavCard[] }
  | { k: 'lookout'; cards: NavCard[] }
  | { k: 'bilge'; card: NavCard }
  | { k: 'grave'; target: string; role: Role }
  | { k: 'stars'; pirates: number };
export type NoteEntry = Note & { round: number };

export type Event = { round: number } & EventBody;
type EventBody = (
  | { k: 'captain'; who: string; why: 'commission' | 'mutiny' | 'drunk' | 'random' }
  | { k: 'appoint'; lieutenant: string | null; navigator: string | null }
  | { k: 'mutiny'; total: number; threshold: number; success: boolean; overturned: boolean; commits: Record<string, number> | null }
  | { k: 'jump'; who: string }
  | { k: 'emergency'; navigator: string | null }
  | { k: 'sail'; card: NavCard; captain: string; from: string; to: string }
  | { k: 'supply' }
  | { k: 'reshuffle' }
  | { k: 'cabin' | 'tongue' | 'feed'; captain: string; target: string }
  | { k: 'flog'; captain: string; target: string; notA: Faction }
  | { k: 'drunk'; from: string; to: string }
  | { k: 'guns'; who: string; delta: number; why: 'disarmed' | 'armed' }
  | { k: 'peek'; kind: 'mermaid' | 'telescope'; who: string }
  | { k: 'sink'; who: string }
  | { k: 'ritual'; ritual: Ritual | null }
  | { k: 'character'; who: string; character: string; target: string | null }
  | { k: 'end'; winner: Faction; reason: string });

type Step = { k: 'map'; a: MapAction } | { k: 'card'; a: CardAction } | { k: 'end' };
export type Pending =
  | { k: MapAction | 'mermaid' | 'telescope'; by: string }
  | { k: 'mermaid-look' | 'telescope-look'; by: string }
  | { k: 'ritual'; ritual: Ritual; by: string | null; until: number; choice: unknown };

export interface Voyage { // the secret record of one navigation, shown only when the game ends
  round: number; captain: string; lieutenant: string | null; navigator: string | null;
  hands: Partial<Record<'captain' | 'lieutenant', NavCard[]>>; kept: Partial<Record<'captain' | 'lieutenant', NavCard>>;
  navDiscard: NavCard | null; final: NavCard | null; jumped: boolean; helm: boolean;
}

export interface Game {
  map: MapId; n: number; round: number; phase: Phase;
  order: string[]; ps: Record<string, Hand>;
  captain: string; lieutenant: string | null; navigator: string | null; barred: string[];
  crew: Record<Post, string | null> | null; // who navigated this round, for off-duty signs
  ship: string; path: string[]; used: string[];
  deck: NavCard[]; discard: NavCard[]; rituals: Ritual[]; ritualsShown: Ritual[]; supply: number; charDeck: string[];
  mutiny: { commits: Record<string, number>; doubled: string[]; overturned: boolean; until: number | null; result: { total: number; threshold: number; success: boolean; effective: Record<string, number> } | null } | null;
  tie: { tied: string[]; chooser: string } | null;
  nav: { hands: Record<string, NavCard[]>; kept: Partial<Record<'captain' | 'lieutenant', NavCard>>; logbook: NavCard[]; final: NavCard | null; navDiscard: NavCard | null; emergency: boolean } | null;
  queue: Step[]; pending: Pending | null;
  notes: Record<string, NoteEntry[]>;
  log: Event[]; voyages: Voyage[];
  result: { winner: Faction; reason: string } | null;
  hold?: { until: number; done: string[] } | null; // a breather after each step, so the table can follow
}

export interface Room { code: string; host: string | null; players: Player[]; settings: Settings; game: Game | null; seq: number }

export class RuleError extends Error {}
function fail(msg: string): never { throw new RuleError(msg); }
const pickOne = <T>(a: T[], rng: Rng): T => a[Math.floor(rng() * a.length)];

const ROOM_ALPHABET = 'BCDFGHJKLMNPQRSTVWXZ';
export const roomCode = (rng: Rng) => Array.from({ length: 4 }, () => ROOM_ALPHABET[Math.floor(rng() * ROOM_ALPHABET.length)]).join('');

export function createRoom(code: string): Room {
  return { code, host: null, players: [], game: null, seq: 0, settings: { map: 'quick', seats: MAX_PLAYERS, tutorial: true, characters: true, secretBallot: false, quickContinue: false } };
}

// ---------- lobby ----------

const player = (room: Room, id: string) => room.players.find(p => p.id === id) ?? fail('Unknown sailor.');
const game = (room: Room) => room.game ?? fail('The voyage has not begun.');
const isHost = (room: Room, pid: string) => room.host === pid || fail('Only the host can do that.');
const lobby = (room: Room) => (!room.game || fail('The ship has already sailed.'));

const cleanName = (raw: unknown) => String(raw ?? '').replace(/\s+/g, ' ').trim().slice(0, 16);
const named = (room: Room, name: string) => room.players.find(p => p.name.toLowerCase() === name.toLowerCase());

/** A dropped berth under this name, which a new device may ask the host for. Never taken on the name alone. */
export const claimable = (room: Room, rawName: unknown) => { const p = named(room, cleanName(rawName)); return p && !p.connected ? p : null; };

/** Hands a berth to a new device; the new token locks the old one out. */
export function reseat(room: Room, pid: string, token: string): Player {
  const p = player(room, pid);
  p.token = token; p.connected = true;
  return p;
}

export function join(room: Room, id: string, token: string, rawName: unknown): Player {
  const name = cleanName(rawName);
  if (!name) fail('Give yourself a name, sailor.');
  if (named(room, name)) fail('Someone aboard already goes by that name.');
  if (room.game) fail('This ship has sailed. To rejoin, board with the exact name you sailed under.');
  if (room.players.length >= room.settings.seats) fail('Every berth is taken.');
  const taken = new Set(room.players.map(p => p.avatar));
  const p: Player = { id, token, name, avatar: [...Array(AVATARS).keys()].find(a => !taken.has(a)) ?? 0, ready: false, connected: true };
  room.players.push(p);
  room.host ??= id;
  return p;
}

export function reconnect(room: Room, token: string): Player {
  const p = room.players.find(p => p.token === token) ?? fail('That berth is not recognised.');
  p.connected = true;
  return p;
}
export const disconnect = (room: Room, pid: string) => { const p = room.players.find(p => p.id === pid); if (p) p.connected = false; };

/** Removes a player from the lobby (after the grace period or a kick). Mid-voyage seats are never dropped. */
export function drop(room: Room, pid: string) {
  if (room.game) return;
  room.players = room.players.filter(q => q.id !== pid);
  if (room.host === pid) room.host = room.players.find(q => q.connected)?.id ?? room.players[0]?.id ?? null;
}

/** Hands the host role to a connected player when the host has gone. */
export function rehost(room: Room) {
  const h = room.players.find(p => p.id === room.host);
  if (h?.connected) return;
  const next = room.players.find(p => p.connected);
  if (next) room.host = next.id;
}

export function setAvatar(room: Room, pid: string, a: unknown) {
  lobby(room);
  const n = Number(a);
  if (!Number.isInteger(n) || n < 0 || n >= AVATARS) fail('Unknown emblem.');
  if (room.players.some(p => p.avatar === n && p.id !== pid)) fail('Another sailor flies that emblem.');
  player(room, pid).avatar = n;
}
export function setReady(room: Room, pid: string, ready: unknown) { lobby(room); player(room, pid).ready = !!ready; }

export function configure(room: Room, pid: string, s: Partial<Settings>) {
  isHost(room, pid); lobby(room);
  const next = { ...room.settings };
  if (s.map !== undefined) next.map = Object.hasOwn(MAPS, s.map) ? s.map : fail('Unknown chart.');
  if (s.seats !== undefined) {
    const n = Number(s.seats);
    if (!Number.isInteger(n) || n < MIN_PLAYERS || n > MAX_PLAYERS) fail(`Berths run from ${MIN_PLAYERS} to ${MAX_PLAYERS}.`);
    if (n < room.players.length) fail('More sailors are aboard than that.');
    next.seats = n;
  }
  for (const k of ['tutorial', 'characters', 'secretBallot', 'quickContinue'] as const) if (s[k] !== undefined) next[k] = !!s[k];
  room.settings = next;
}

export function kick(room: Room, pid: string, target: unknown) {
  isHost(room, pid); lobby(room);
  if (target === pid) fail('The host cannot throw themselves overboard.');
  const t = player(room, String(target));
  room.players = room.players.filter(p => p !== t);
}

export function start(room: Room, pid: string, rng: Rng) {
  isHost(room, pid); lobby(room);
  const n = room.players.length;
  if (n < MIN_PLAYERS) fail(`ABYSS needs at least ${MIN_PLAYERS} sailors.`);
  if (n > MAX_PLAYERS) fail(`At most ${MAX_PLAYERS} sailors fit aboard.`);
  if (room.players.some(p => !p.ready && p.id !== pid)) fail('Not everyone is ready.');
  const order = room.players.map(p => p.id);
  const roles = shuffle(composition(n, rng), rng);
  const ps: Record<string, Hand> = {};
  order.forEach((id, i) => ps[id] = {
    role: roles[i], startRole: roles[i], convertedRound: null, character: null, charRevealed: false, charUses: 0,
    guns: START_GUNS, alive: true, fate: null, offDuty: false, tongueless: false, resume: [], unconvertible: false, notA: null, acked: false,
  });
  let captain: string, charDeck: string[] = [];
  if (room.settings.characters) {
    // set aside n-1 characters plus the commission, deal one each; the commission holder draws a replacement
    const pool = shuffle(CHARACTERS.filter(c => c.id !== 'captain').map(c => c.id), rng);
    const dealt = shuffle([...pool.slice(0, n - 1), 'captain'], rng);
    charDeck = pool.slice(n - 1);
    order.forEach((id, i) => ps[id].character = dealt[i]);
    captain = order[dealt.indexOf('captain')];
    ps[captain].character = charDeck.pop() ?? null;
  } else captain = pickOne(order, rng);
  room.game = {
    map: room.settings.map, n, round: 1, phase: 'gathering', order, ps,
    captain, lieutenant: null, navigator: null, barred: [], crew: null,
    ship: MAPS[room.settings.map].start, path: [MAPS[room.settings.map].start], used: [],
    deck: shuffle(deckFor(room.settings.map), rng), discard: [], rituals: shuffle(RITUALS, rng), ritualsShown: [],
    supply: GUN_POOL - START_GUNS * n, charDeck,
    mutiny: null, tie: null, nav: null, queue: [], pending: null,
    notes: Object.fromEntries(order.map(id => [id, []])), log: [], voyages: [], result: null,
  };
  room.game.log.push({ round: 1, k: 'captain', who: captain, why: room.settings.characters ? 'commission' : 'random' });
}

export function rematch(room: Room, pid: string) {
  isHost(room, pid);
  if (room.game?.phase !== 'over') fail('The voyage is not over.');
  room.game = null;
  room.players.forEach(p => p.ready = false);
}

// ---------- helpers ----------

const alive = (g: Game) => g.order.filter(id => g.ps[id].alive);
const isAlive = (g: Game, id: unknown): id is string => typeof id === 'string' && !!g.ps[id]?.alive;
const need = (g: Game, phase: Phase | Phase[]) => ([] as Phase[]).concat(phase).includes(g.phase) || fail('Not now.');
const note = (g: Game, pid: string, n: Note) => g.notes[pid].push({ ...n, round: g.round } as NoteEntry);
const log = (g: Game, e: EventBody) => g.log.push({ ...e, round: g.round } as Event);
export const space = (g: Game) => MAPS[g.map].spaces[g.ship];

function draw(g: Game, rng: Rng): NavCard {
  if (!g.deck.length) { g.deck = shuffle(g.discard, rng); g.discard = []; log(g, { k: 'reshuffle' }); }
  return g.deck.pop() ?? fail('The navigation deck is empty.');
}

function finish(g: Game, winner: Faction, reason: string) {
  g.phase = 'over'; g.result = { winner, reason }; g.pending = null; g.queue = [];
  log(g, { k: 'end', winner, reason });
}

export const winners = (g: Game) => g.result ? g.order.filter(id => factionOf(g.ps[id].role) === g.result!.winner) : [];

/** Officers the Captain may appoint. Off-duty signs (and Cabin Boy bars) give way when too few remain. */
export function eligible(g: Game, post: 'lieutenant' | 'navigator' | 'emergency'): string[] {
  const pool = alive(g).filter(id => id !== g.captain && (post !== 'emergency' || id !== g.lieutenant));
  if (post === 'emergency') return pool;
  const want = Math.min(2, pool.length);
  const unbarred = pool.filter(id => !g.barred.includes(id));
  const base = unbarred.length >= want ? unbarred : pool;
  const on = base.filter(id => !g.ps[id].offDuty);
  return on.length >= want ? on : base;
}

// ---------- round flow ----------

function newRound(g: Game, captain: string, why: 'mutiny' | null) {
  g.round++;
  g.captain = captain;
  if (why) log(g, { k: 'captain', who: captain, why });
  Object.assign(g, { phase: 'appoint', lieutenant: null, navigator: null, barred: [], crew: null, mutiny: null, tie: null, nav: null, queue: [], pending: null });
}

export function ackRole(room: Room, pid: string) {
  const g = game(room); need(g, 'gathering');
  g.ps[pid].acked = true;
  if (g.order.every(id => g.ps[id].acked)) g.phase = 'appoint';
}

export function appoint(room: Room, pid: string, lt: unknown, nav: unknown, rng: Rng) {
  const g = game(room); need(g, 'appoint');
  if (pid !== g.captain) fail('Only the Captain appoints officers.');
  const pool = alive(g).filter(id => id !== g.captain);
  const lieutenant = pool.length >= 2 ? (lt as string) : null;
  const navigator = pool.length >= 1 ? (nav as string) : null;
  if (pool.length >= 2) {
    const ok = eligible(g, 'lieutenant');
    if (!ok.includes(lieutenant!) || !ok.includes(navigator!)) fail('That sailor cannot be appointed right now.');
    if (lieutenant === navigator) fail('The Lieutenant and the Navigator must be different sailors.');
  } else if (pool.length === 1 && navigator !== pool[0]) fail('Appoint the last sailor as Navigator.');
  g.lieutenant = lieutenant; g.navigator = navigator;
  log(g, { k: 'appoint', lieutenant, navigator });
  if (!pool.length) return beginNavigation(g, rng, false);
  g.phase = 'loyalty';
  g.mutiny = { commits: {}, doubled: [], overturned: false, until: null, result: null };
}

export const voters = (g: Game) => alive(g).filter(id => id !== g.captain);

export function commit(room: Room, pid: string, guns: unknown, now: number) {
  const g = game(room); need(g, 'loyalty');
  if (!voters(g).includes(pid)) fail(pid === g.captain ? 'The Captain does not vote on their own mutiny.' : 'You are not aboard.');
  if (g.mutiny!.commits[pid] !== undefined) fail('Your guns are already in your fist.');
  const n = Number(guns);
  if (!Number.isInteger(n) || n < 0 || n > g.ps[pid].guns) fail('You do not have that many guns.');
  g.mutiny!.commits[pid] = n;
  if (voters(g).every(id => g.mutiny!.commits[id] !== undefined)) revealMutiny(g, now);
}

function revealMutiny(g: Game, now: number) {
  const m = g.mutiny!;
  const effective = Object.fromEntries(Object.entries(m.commits).map(([id, n]) => [id, n * (m.doubled.includes(id) ? 2 : 1)]));
  const total = Object.values(effective).reduce((a, b) => a + b, 0), threshold = mutinyThreshold(g.n);
  m.result = { total, threshold, success: total >= threshold, effective };
  m.until = now + MUTINY_REVEAL_MS;
  g.phase = 'mutiny';
}

/** Ends the mutiny reveal: depose the Captain or carry on to navigation. */
function settleMutiny(g: Game, rng: Rng, room: Room) {
  const m = g.mutiny!, r = m.result!;
  const success = r.success && !m.overturned;
  log(g, { k: 'mutiny', total: r.total, threshold: r.threshold, success, overturned: m.overturned, commits: room.settings.secretBallot ? null : { ...m.commits } });
  if (!success) return beginNavigation(g, rng, false);
  for (const [id, n] of Object.entries(m.commits)) { g.ps[id].guns -= n; g.supply += n; }
  // a silenced sailor's guns count for the total but as zero for command
  const claim = (id: string) => g.ps[id].tongueless ? 0 : r.effective[id];
  const top = Math.max(...Object.keys(r.effective).map(claim));
  const tied = Object.keys(r.effective).filter(id => claim(id) === top && top > 0);
  if (!tied.length) return newRound(g, g.captain, null); // shortcut: only silenced sailors fired, nobody can take command, so the Captain holds
  if (tied.length === 1) return newRound(g, tied[0], 'mutiny');
  g.phase = 'tiebreak';
  g.tie = { tied, chooser: g.captain };
}

export function dropFromTie(room: Room, pid: string, target: unknown) {
  const g = game(room); need(g, 'tiebreak');
  const t = g.tie!;
  if (pid !== t.chooser) fail('It is not your call.');
  if (typeof target !== 'string' || !t.tied.includes(target)) fail('Choose one of the tied mutineers.');
  t.tied = t.tied.filter(id => id !== target);
  t.chooser = target;
  if (t.tied.length === 1) newRound(g, t.tied[0], 'mutiny');
}

function beginNavigation(g: Game, rng: Rng, emergency: boolean) {
  if (g.deck.length < 4) { g.deck = shuffle([...g.deck, ...g.discard], rng); g.discard = []; log(g, { k: 'reshuffle' }); }
  g.phase = 'navigate';
  g.crew = { captain: g.captain, lieutenant: g.lieutenant, navigator: g.navigator };
  g.nav = { hands: {}, kept: {}, logbook: [], final: null, navDiscard: null, emergency };
  g.nav.hands[g.captain] = [draw(g, rng), draw(g, rng)];
  g.voyages.push({ round: g.round, captain: g.captain, lieutenant: g.lieutenant, navigator: g.navigator, hands: { captain: g.nav.hands[g.captain] }, kept: {}, navDiscard: null, final: null, jumped: false, helm: false });
  if (g.lieutenant) g.voyages.at(-1)!.hands.lieutenant = g.nav.hands[g.lieutenant] = [draw(g, rng), draw(g, rng)];
  else { // no lieutenant aboard: the Captain files a random card for that post
    const two = [draw(g, rng), draw(g, rng)], i = Math.floor(rng() * 2);
    g.nav.kept.lieutenant = two[i]; g.discard.push(two[1 - i]);
    g.voyages.at(-1)!.hands.lieutenant = two; g.voyages.at(-1)!.kept.lieutenant = two[i];
  }
}

export function keepCard(room: Room, pid: string, discardId: unknown, rng: Rng) {
  const g = game(room); need(g, 'navigate');
  const nav = g.nav!, post = pid === g.captain ? 'captain' : pid === g.lieutenant ? 'lieutenant' : fail('You hold no navigation cards.');
  if (nav.kept[post]) fail('Your card is already in the logbook.');
  const hand = nav.hands[pid], i = hand.findIndex(c => c.id === discardId);
  if (i < 0) fail('That card is not in your hand.');
  g.discard.push(hand[i]);
  nav.kept[post] = hand[1 - i];
  g.voyages.at(-1)!.kept[post] = hand[1 - i];
  if (nav.kept.captain && nav.kept.lieutenant) {
    nav.logbook = shuffle([nav.kept.captain, nav.kept.lieutenant], rng);
    g.phase = 'logbook';
    if (!g.navigator) steerWith(g, Math.floor(rng() * 2)); // no navigator aboard: chance decides
  }
}

function steerWith(g: Game, discardIndex: number) {
  const nav = g.nav!;
  nav.navDiscard = nav.logbook[discardIndex];
  nav.final = nav.logbook[1 - discardIndex];
  g.discard.push(nav.navDiscard);
  Object.assign(g.voyages.at(-1)!, { navDiscard: nav.navDiscard, final: nav.final });
  g.phase = 'reveal';
}

export function steer(room: Room, pid: string, discardId: unknown) {
  const g = game(room); need(g, 'logbook');
  if (pid !== g.navigator) fail('Only the Navigator holds the logbook.');
  const i = g.nav!.logbook.findIndex(c => c.id === discardId);
  if (i < 0) fail('That card is not in the logbook.');
  steerWith(g, i);
}

/** Denial of command: the Navigator sinks both cards and leaps. */
export function jump(room: Room, pid: string, rng: Rng) {
  const g = game(room); need(g, 'logbook');
  if (pid !== g.navigator) fail('Only the Navigator can refuse command.');
  g.discard.push(...g.nav!.logbook);
  g.voyages.at(-1)!.jumped = true;
  Object.assign(g.ps[pid], { alive: false, fate: 'overboard', offDuty: false });
  log(g, { k: 'jump', who: pid });
  g.navigator = null; g.nav = null; g.mutiny = null;
  if (eligible(g, 'emergency').length) { g.phase = 'emergency'; return; }
  log(g, { k: 'emergency', navigator: null });
  beginNavigation(g, rng, true);
}

export function emergency(room: Room, pid: string, target: unknown, rng: Rng) {
  const g = game(room); need(g, 'emergency');
  if (pid !== g.captain) fail('Only the Captain names an emergency Navigator.');
  if (!eligible(g, 'emergency').includes(target as string)) fail('That sailor cannot take the logbook.');
  g.navigator = target as string;
  log(g, { k: 'emergency', navigator: g.navigator });
  beginNavigation(g, rng, true);
}

export function reveal(room: Room, pid: string, rng: Rng, now: number) {
  const g = game(room); need(g, 'reveal');
  if (pid !== g.captain) fail('Only the Captain opens the logbook.');
  const card = g.nav!.final!, from = g.ship;
  g.ps[g.captain].resume.push(card);
  const to = MAPS[g.map].spaces[from].to[card.color];
  log(g, { k: 'sail', card, captain: g.captain, from, to });
  g.phase = 'resolve';
  if ((GOALS as string[]).includes(to)) {
    g.path.push(to); g.ship = to;
    const goal = to as Goal;
    return finish(g, goal === 'crimson' ? 'pirate' : goal === 'bluewater' ? 'sailor' : 'cult',
      goal === 'crimson' ? 'The ship dropped anchor in Crimson Cove.' : goal === 'bluewater' ? 'The ship came home to Bluewater Bay.' : 'The ship sailed into the jaws of the Kraken.');
  }
  g.ship = to; g.path.push(to);
  const line = MAPS[g.map].supplyLine, sp = space(g);
  if (line !== null && MAPS[g.map].spaces[from].r < line && sp.r >= line) {
    for (const id of alive(g)) { const add = Math.min(Math.max(0, START_GUNS - g.ps[id].guns), g.supply); g.ps[id].guns += add; g.supply -= add; }
    log(g, { k: 'supply' });
  }
  g.queue = [];
  if (sp.action && !g.used.includes(sp.id)) { g.used.push(sp.id); g.queue.push({ k: 'map', a: sp.action }); }
  g.queue.push({ k: 'card', a: card.action }, { k: 'end' });
  run(g, rng, now);
}

/** Works through the resolution queue until a step needs a player. */
function run(g: Game, rng: Rng, now: number) {
  while (g.phase === 'resolve' && !g.pending) {
    const s = g.queue.shift();
    if (!s) return;
    const crew = alive(g).filter(id => id !== g.captain);
    if (s.k === 'map' || (s.k === 'card' && (s.a === 'mermaid' || s.a === 'telescope'))) {
      if (crew.length) g.pending = { k: s.a as MapAction | 'mermaid' | 'telescope', by: g.captain };
      continue;
    }
    if (s.k === 'end') {
      for (const p of Object.values(g.ps)) p.offDuty = false;
      for (const post of offDutyPosts(g.n)) { const id = g.crew?.[post]; if (id && g.ps[id].alive) g.ps[id].offDuty = true; }
      newRound(g, g.captain, null);
      return;
    }
    const navId = g.crew?.navigator, navP = navId && g.ps[navId].alive ? g.ps[navId] : null;
    switch (s.a) {
      case 'drunk': {
        const i = g.order.indexOf(g.captain);
        const ring = [...g.order.slice(i + 1), ...g.order.slice(0, i)].filter(id => g.ps[id].alive && !g.ps[id].tongueless);
        if (!ring.length) break;
        const least = Math.min(...ring.map(id => g.ps[id].resume.length));
        const to = ring.find(id => g.ps[id].resume.length === least)!;
        log(g, { k: 'drunk', from: g.captain, to });
        g.captain = to;
        break;
      }
      case 'disarmed': if (navP && navP.guns > 0) { navP.guns--; g.supply++; log(g, { k: 'guns', who: navId!, delta: -1, why: 'disarmed' }); } break;
      case 'armed': if (navP && g.supply > 0) { navP.guns++; g.supply--; log(g, { k: 'guns', who: navId!, delta: 1, why: 'armed' }); } break;
      case 'uprising': {
        const ritual = g.rituals.pop() ?? null;
        log(g, { k: 'ritual', ritual });
        if (!ritual) break;
        g.ritualsShown.push(ritual);
        // the ritual always runs its full time, so nobody learns whether the Leader still lives or acted
        const leader = g.order.find(id => g.ps[id].role === 'leader')!;
        g.pending = { k: 'ritual', ritual, by: g.ps[leader].alive ? leader : null, until: now + RITUAL_MS, choice: null };
        break;
      }
    }
  }
}

const mustPend = (g: Game, pid: string, kinds: string[]) => {
  need(g, 'resolve');
  const p = g.pending;
  if (!p || !kinds.includes(p.k)) fail('Not now.');
  if (p!.by !== pid) fail('That decision is not yours.');
  return p!;
};

/** The Captain names the target of a map action, Mermaid or Telescope. */
export function target(room: Room, pid: string, t: unknown, rng: Rng, now: number) {
  const g = game(room);
  const p = mustPend(g, pid, ['cabin', 'flog', 'tongue', 'feed', 'mermaid', 'telescope']);
  if (t === pid || !isAlive(g, t)) fail('Choose another sailor still aboard.');
  const tp = g.ps[t];
  g.pending = null;
  switch (p.k) {
    case 'cabin':
      note(g, pid, { k: 'cabin', target: t, role: tp.role });
      tp.unconvertible = true;
      log(g, { k: 'cabin', captain: pid, target: t });
      break;
    case 'flog': {
      const f = factionOf(tp.role);
      tp.notA = pickOne((['sailor', 'pirate', 'cult'] as Faction[]).filter(x => x !== f), rng);
      tp.unconvertible = true;
      log(g, { k: 'flog', captain: pid, target: t, notA: tp.notA });
      break;
    }
    case 'tongue': tp.tongueless = true; log(g, { k: 'tongue', captain: pid, target: t }); break;
    case 'feed':
      Object.assign(tp, { alive: false, fate: 'fed', offDuty: false });
      log(g, { k: 'feed', captain: pid, target: t });
      if (tp.role === 'leader') return finish(g, 'cult', 'The Cult Leader was fed to the Kraken, and the deep answered.');
      break;
    case 'mermaid':
      note(g, t, { k: 'mermaid', cards: g.discard.slice(-3) });
      log(g, { k: 'peek', kind: 'mermaid', who: t });
      g.pending = { k: 'mermaid-look', by: t };
      break;
    case 'telescope': {
      if (!g.deck.length) { g.deck = shuffle(g.discard, rng); g.discard = []; log(g, { k: 'reshuffle' }); }
      if (!g.deck.length) break;
      note(g, t, { k: 'telescope', card: g.deck.at(-1)!, sunk: null });
      log(g, { k: 'peek', kind: 'telescope', who: t });
      g.pending = { k: 'telescope-look', by: t };
      break;
    }
  }
  run(g, rng, now);
}

/** Mermaid viewer closes their eyes again; Telescope viewer keeps or sinks the top card. */
export function lookDone(room: Room, pid: string, sink: unknown, rng: Rng, now: number) {
  const g = game(room);
  const p = mustPend(g, pid, ['mermaid-look', 'telescope-look']);
  if (p.k === 'telescope-look') {
    const n = [...g.notes[pid]].reverse().find(n => n.k === 'telescope') as Extract<NoteEntry, { k: 'telescope' }>;
    n.sunk = !!sink;
    if (sink) { g.discard.push(g.deck.pop()!); log(g, { k: 'sink', who: pid }); }
  }
  g.pending = null;
  run(g, rng, now);
}

export const convertible = (g: Game) => alive(g).filter(id => (g.ps[id].role === 'sailor' || g.ps[id].role === 'pirate') && !g.ps[id].unconvertible);

/** The Cult Leader's secret choice. Stored only; it lands when the ritual's time runs out. */
export function ritualChoice(room: Room, pid: string, choice: unknown) {
  const g = game(room);
  const p = mustPend(g, pid, ['ritual']) as Extract<Pending, { k: 'ritual' }>;
  if (p.ritual === 'conversion') {
    if (!convertible(g).includes(choice as string)) fail('That soul cannot be claimed.');
  } else if (p.ritual === 'stash') {
    const gifts = choice as Record<string, number>;
    if (!gifts || typeof gifts !== 'object') fail('Hand out the guns.');
    const vals = Object.entries(gifts);
    if (vals.length > 3 || vals.some(([id, n]) => !isAlive(g, id) || !Number.isInteger(n) || n < 1)) fail('Up to three guns, to sailors still aboard.');
    if (vals.reduce((a, [, n]) => a + n, 0) > Math.min(3, g.supply)) fail('The stash holds only three guns.');
    p.choice = Object.fromEntries(vals);
    return;
  } else fail('This ritual needs no choice.');
  p.choice = choice;
}

function settleRitual(g: Game, rng: Rng, now: number) {
  const p = g.pending as Extract<Pending, { k: 'ritual' }>;
  const leader = p.by;
  g.pending = null;
  if (leader && g.ps[leader].alive) {
    if (p.ritual === 'conversion' && typeof p.choice === 'string' && convertible(g).includes(p.choice)) {
      Object.assign(g.ps[p.choice], { role: 'cultist', convertedRound: g.round });
      note(g, p.choice, { k: 'converted', leader });
      note(g, leader, { k: 'convert', target: p.choice });
    }
    if (p.ritual === 'stash' && p.choice) {
      const gifts = p.choice as Record<string, number>;
      for (const [id, n] of Object.entries(gifts)) {
        const k = Math.min(n, g.supply);
        if (!isAlive(g, id) || !k) continue;
        g.ps[id].guns += k; g.supply -= k;
        if (id !== leader) note(g, id, { k: 'gift', n: k });
      }
      note(g, leader, { k: 'stashed', gifts });
    }
    if (p.ritual === 'cultsearch') {
      const seen = (['captain', 'lieutenant', 'navigator'] as const).map(post => g.crew?.[post]).filter((id): id is string => !!id && id !== leader);
      note(g, leader, { k: 'cultsearch', seen: [...new Set(seen)].map(id => ({ id, role: g.ps[id].role })) });
    }
  }
  run(g, rng, now);
}

/** Server clock: closes timed reveals and rituals. Returns true when the state moved. */
export function tick(room: Room, now: number, rng: Rng): boolean {
  const g = room.game;
  if (!g) return false;
  if (g.hold) { if (g.hold.until > now) return false; g.hold = null; return true; }
  if (g.phase === 'mutiny' && g.mutiny!.until! <= now) { settleMutiny(g, rng, room); return true; }
  if (g.phase === 'resolve' && g.pending?.k === 'ritual' && g.pending.until <= now) { settleRitual(g, rng, now); return true; }
  return false;
}
export const deadline = (g: Game | null): number | null =>
  g?.hold ? g.hold.until : g?.phase === 'mutiny' ? g.mutiny!.until : g?.phase === 'resolve' && g.pending?.k === 'ritual' ? g.pending.until : null;

// ---------- breathers ----------

const BIG_MOMENTS: Event['k'][] = ['sail', 'mutiny', 'feed', 'jump', 'ritual', 'drunk', 'captain'];

/** After an order moves the table, pause so everyone can see what happened. Timed phases already pause on their own. */
export function breathe(room: Room, before: { log: number; phase: Phase }, ms: number, now: number) {
  const g = room.game;
  if (!g || ms <= 0 || g.phase === 'over' || g.phase === 'gathering' || deadline(g) !== null) return;
  const fresh = g.log.slice(before.log);
  if (!fresh.length && g.phase === before.phase) return;
  g.hold = { until: now + (fresh.some(e => BIG_MOMENTS.includes(e.k)) ? ms * 1.5 : ms), done: [] };
}

export const held = (g: Game | null, now: number) => !!g?.hold && g.hold.until > now;

/** With the house rule on, half the living crew tapping Continue ends the breather early. */
export function carryOn(room: Room, pid: string) {
  const g = game(room);
  if (!room.settings.quickContinue) fail('The breather runs its course on this ship.');
  const me = g.ps[pid] ?? fail('You are not aboard.');
  if (!me.alive) fail('The drowned keep their silence.');
  if (!g.hold) return;
  if (!g.hold.done.includes(pid)) g.hold.done.push(pid);
  if (g.hold.done.length * 2 >= alive(g).length) g.hold = null;
}

// ---------- characters ----------

export function ability(room: Room, pid: string, t: unknown, choice: unknown, rng: Rng) {
  const g = game(room);
  const me = g.ps[pid] ?? fail('You are not aboard.');
  if (!me.alive) fail('The drowned keep their secrets.');
  const def = (me.character && CHARACTER[me.character]) || fail('You have no character card.');
  if (me.charRevealed && !def.reusable) fail('Your character has already acted.');
  if (!def.phases.includes(g.phase)) fail(`${def.name}: ${def.timing}`);
  const tgt = def.target === 'none' ? null : String(t ?? '');
  if (tgt !== null) {
    const tp = Object.hasOwn(g.ps, tgt) ? g.ps[tgt] : null; // not 'constructor' or '__proto__'
    const ok = tgt !== pid && !!tp && (
      def.target === 'crew' ? tp.alive : def.target === 'armed-crew' ? tp.alive && tp.guns > 0 :
      def.target === 'silenced' ? tp.alive && tp.tongueless : !tp.alive);
    if (!ok) fail('Not a valid target.');
  }
  const ctx: AbilityCtx = { g, me: pid, target: tgt, choice, rng, note: (id, n) => note(g, id, n), fail };
  if (def.allowed && !def.allowed(ctx)) fail(`${def.name}: ${def.timing}`);
  const follow = def.apply(ctx);
  me.charRevealed = true; me.charUses++;
  log(g, { k: 'character', who: pid, character: def.id, target: tgt });
  if (follow?.k === 'helm') {
    g.discard.push(...g.nav!.logbook);
    const card = draw(g, rng);
    g.nav!.logbook = [card]; g.nav!.navDiscard = null; g.nav!.final = card;
    Object.assign(g.voyages.at(-1)!, { helm: true, final: card });
    g.phase = 'reveal';
  }
  if (follow?.k === 'reappoint') {
    g.barred.push(follow.barred);
    Object.assign(g, { phase: 'appoint', lieutenant: null, navigator: null, mutiny: null });
  }
}

// ---------- stuck tables ----------

/** Sailors whose input the table is waiting on. */
export function awaiting(g: Game): string[] {
  switch (g.phase) {
    case 'gathering': return g.order.filter(id => !g.ps[id].acked);
    case 'appoint': case 'emergency': case 'reveal': return [g.captain];
    case 'loyalty': return voters(g).filter(id => g.mutiny!.commits[id] === undefined);
    case 'tiebreak': return [g.tie!.chooser];
    case 'navigate': return [g.captain, g.lieutenant].filter((id, i): id is string => !!id && !g.nav!.kept[i ? 'lieutenant' : 'captain']);
    case 'logbook': return g.navigator ? [g.navigator] : [];
    case 'resolve': return g.pending && g.pending.k !== 'ritual' ? [g.pending.by] : [];
    default: return [];
  }
}

/** The host moves the game on for sailors who have lost their connection, choosing at random for them. */
export function nudge(room: Room, pid: string, rng: Rng, now: number) {
  const g = game(room); isHost(room, pid);
  const wait = awaiting(g);
  if (!wait.length || wait.some(id => room.players.find(p => p.id === id)?.connected)) fail('Only absent sailors can be hurried along.');
  for (const id of wait) {
    switch (g.phase) {
      case 'gathering': ackRole(room, id); break;
      case 'appoint': {
        const ok = shuffle(eligible(g, 'lieutenant'), rng);
        appoint(room, id, ok[0], ok.length > 1 ? ok[1] : ok[0], rng); break;
      }
      case 'loyalty': commit(room, id, 0, now); break;
      case 'tiebreak': dropFromTie(room, id, pickOne(g.tie!.tied, rng)); break;
      case 'navigate': keepCard(room, id, pickOne(g.nav!.hands[id], rng).id, rng); break;
      case 'logbook': steer(room, id, pickOne(g.nav!.logbook, rng).id); break;
      case 'emergency': emergency(room, id, pickOne(eligible(g, 'emergency'), rng), rng); break;
      case 'reveal': reveal(room, id, rng, now); break;
      case 'resolve':
        if (g.pending?.k.endsWith('-look')) lookDone(room, id, false, rng, now);
        else target(room, id, pickOne(alive(g).filter(x => x !== id), rng), rng, now);
        break;
    }
  }
}

// ---------- per-device view ----------

export interface PublicSailor {
  id: string; name: string; avatar: number; connected: boolean; ready: boolean;
  alive: boolean; fate: Hand['fate']; guns: number; offDuty: boolean; tongueless: boolean;
  resume: NavCard[]; notA: Faction | null; character: string | null; searched: boolean;
}

export interface View {
  room: string; seq: number; host: string | null; settings: Settings; me: string | null; phase: Phase;
  players: PublicSailor[];
  claims?: { seat: string; name: string }[]; // new devices asking for a dropped berth; the server adds these for the host only
  game: null | {
    map: MapId; n: number; round: number; captain: string; lieutenant: string | null; navigator: string | null; barred: string[];
    ship: string; path: string[]; used: string[]; deck: number; discard: number; supply: number;
    rituals: { left: number; shown: Ritual[] };
    threshold: number;
    mutiny: null | { voted: string[]; doubled: string[]; until: number | null; overturned: boolean;
      result: null | { total: number; threshold: number; success: boolean; commits: Record<string, number> | null } };
    tie: Game['tie'];
    nav: null | { emergency: boolean; filed: ('captain' | 'lieutenant')[]; logbook: number; final: NavCard | null };
    pending: null | { k: Pending['k']; by: string | null; until: number | null; ritual: Ritual | null };
    awaiting: string[];
    hold: Game['hold'];
    log: Event[];
    result: Game['result'];
    reveal: null | { roles: Record<string, { role: Role; startRole: Role; convertedRound: number | null; character: string | null }>; voyages: Voyage[]; winners: string[] };
  };
  secret: null | {
    role: Role; startRole: Role; acked: boolean; character: string | null; charRevealed: boolean;
    pirates: string[]; cult: string[]; notes: NoteEntry[];
    hand: NavCard[] | null; filed: boolean; logbook: NavCard[] | null; commit: number | null;
    eligible: string[]; emergency: string[]; convertible: string[]; choice: unknown;
  };
}

export function view(room: Room, pid: string | null): View {
  const g = room.game;
  const players: PublicSailor[] = room.players.map(p => {
    const h = g?.ps[p.id];
    return {
      id: p.id, name: p.name, avatar: p.avatar, connected: p.connected, ready: p.ready,
      alive: h?.alive ?? true, fate: h?.fate ?? null, guns: h?.guns ?? START_GUNS, offDuty: h?.offDuty ?? false, tongueless: h?.tongueless ?? false,
      resume: h?.resume ?? [], notA: h?.notA ?? null, character: h?.charRevealed ? h.character : null,
      searched: !!g?.log.some(e => (e.k === 'cabin' || e.k === 'flog') && e.target === p.id),
    };
  });
  const base = { room: room.code, seq: room.seq, host: room.host, settings: room.settings, me: pid, phase: g?.phase ?? 'lobby' as Phase, players };
  if (!g) return { ...base, game: null, secret: null };
  const over = g.phase === 'over';
  const m = g.mutiny, revealed = m?.result && (g.phase === 'mutiny' || g.phase === 'tiebreak');
  const pend = g.pending;
  const pub: NonNullable<View['game']> = {
    map: g.map, n: g.n, round: g.round, captain: g.captain, lieutenant: g.lieutenant, navigator: g.navigator, barred: g.barred,
    ship: g.ship, path: g.path, used: g.used, deck: g.deck.length, discard: g.discard.length, supply: g.supply,
    rituals: { left: g.rituals.length, shown: g.ritualsShown }, threshold: mutinyThreshold(g.n),
    mutiny: m && {
      voted: Object.keys(m.commits), doubled: m.doubled, until: m.until, overturned: m.overturned,
      result: revealed ? { total: m.result!.total, threshold: m.result!.threshold, success: m.result!.success, commits: room.settings.secretBallot ? null : m.commits } : null,
    },
    tie: g.tie,
    nav: g.nav && { emergency: g.nav.emergency, filed: (['captain', 'lieutenant'] as const).filter(k => g.nav!.kept[k]), logbook: g.phase === 'navigate' ? 0 : g.nav.logbook.length, final: g.phase === 'resolve' || over ? g.nav.final : null },
    pending: pend && { k: pend.k, by: pend.k === 'ritual' ? null : pend.by, until: pend.k === 'ritual' ? pend.until : null, ritual: pend.k === 'ritual' ? pend.ritual : null },
    awaiting: g.hold ? [] : awaiting(g), hold: g.hold ?? null, log: g.log, result: g.result,
    reveal: over ? {
      roles: Object.fromEntries(g.order.map(id => [id, { role: g.ps[id].role, startRole: g.ps[id].startRole, convertedRound: g.ps[id].convertedRound, character: g.ps[id].character }])),
      voyages: g.voyages, winners: winners(g),
    } : null,
  };
  if (!pid || !g.ps[pid]) return { ...base, game: pub, secret: null };
  return { ...base, game: pub, secret: secretView(g, pid) };
}

function secretView(g: Game, pid: string): View['secret'] {
  const h = g.ps[pid], pend = g.pending, m = g.mutiny;
  const nav = g.nav;
  const isLeader = h.role === 'leader';
  const ritual = pend?.k === 'ritual' && pend.by === pid ? pend : null;
  return {
      role: h.role, startRole: h.startRole, acked: h.acked, character: h.character, charRevealed: h.charRevealed,
      pirates: h.startRole === 'pirate' ? g.order.filter(id => g.ps[id].startRole === 'pirate' && id !== pid) : [],
      // the Leader knows whom they converted; a convert knows their master; the starting Cultist knows nobody
      cult: isLeader ? g.notes[pid].filter(n => n.k === 'convert').map(n => (n as { target: string }).target)
        : g.notes[pid].filter(n => n.k === 'converted').map(n => (n as { leader: string }).leader),
      notes: g.notes[pid],
      hand: g.phase === 'navigate' && nav?.hands[pid] ? nav.hands[pid] : null,
      filed: !!nav && ((pid === g.captain && !!nav.kept.captain) || (pid === g.lieutenant && !!nav.kept.lieutenant)),
      logbook: g.phase === 'logbook' && pid === g.navigator ? nav!.logbook : null,
      commit: m?.commits[pid] ?? null,
      eligible: g.phase === 'appoint' && pid === g.captain ? eligible(g, 'lieutenant') : [],
      emergency: g.phase === 'emergency' && pid === g.captain ? eligible(g, 'emergency') : [],
      convertible: ritual?.ritual === 'conversion' ? convertible(g).filter(id => id !== pid) : [],
      choice: ritual ? ritual.choice : null,
  };
}

export { MAPS, CHARACTER, CHARACTERS };
export type { Color, Goal, MapId, NavCard, Role, Faction, Ritual, CardAction };
