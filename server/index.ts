import express from 'express';
import { createServer } from 'node:http';
import { randomUUID, randomInt } from 'node:crypto';
import { readFileSync, writeFileSync, renameSync, mkdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, extname } from 'node:path';
import { Server, type Socket } from 'socket.io';
import * as E from '../shared/engine';
import { clubRoutes, clubSub } from './club';
import { createClubSso } from './club-sso.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const DATA = process.env.ABYSS_DATA ?? join(root, 'data');
const FILE = join(DATA, 'rooms.json');
const PORT = Number(process.env.PORT ?? 4511);
const LOBBY_GRACE_MS = Number(process.env.LOBBY_GRACE_MS ?? 30_000);
const HOST_GRACE_MS = Number(process.env.HOST_GRACE_MS ?? 45_000);
const BREATHE_MS = Number(process.env.BREATHE_MS ?? 6_000);
const CLAIM_MS = Number(process.env.CLAIM_MS ?? 120_000);
const ROOM_TTL_MS = 12 * 3600_000;
// Secrets come from a CSPRNG so nobody can predict a deal from earlier ones.
const rng: E.Rng = () => randomInt(0, 2 ** 48 - 1) / (2 ** 48 - 1);

type Stored = E.Room & { touched: number };
const rooms = new Map<string, Stored>();
mkdirSync(DATA, { recursive: true });
if (existsSync(FILE)) {
  for (const r of JSON.parse(readFileSync(FILE, 'utf8')) as Stored[]) {
    r.players.forEach(p => (p.connected = false)); // sockets died with the old process
    rooms.set(r.code, r);
  }
}

let saveTimer: NodeJS.Timeout | null = null;
const save = () => {
  saveTimer ??= setTimeout(() => {
    saveTimer = null;
    const cutoff = Date.now() - ROOM_TTL_MS;
    for (const [k, r] of rooms) if (r.touched < cutoff) rooms.delete(k);
    writeFileSync(FILE + '.tmp', JSON.stringify([...rooms.values()]), { mode: 0o600 });
    renameSync(FILE + '.tmp', FILE);
  }, 250);
};

const app = express();
app.disable('x-powered-by');
// Set here so Caddy's shared `?Permissions-Policy` (camera=(), microphone=()) stands aside: Knock needs the mic, Scan the camera.
app.use((_q, s, next) => {
  s.setHeader('Permissions-Policy', 'camera=(self), microphone=(self), geolocation=(), payment=(), usb=()');
  // blob: in script-src: Knock loads its AudioWorklet from a Blob URL. data: images: the CSS paper textures.
  s.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self' blob: https://club.futile.studio; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self' https://club.futile.studio; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'");
  s.setHeader('X-Content-Type-Options', 'nosniff');
  s.setHeader('Referrer-Policy', 'same-origin'); // the room code is in the path
  next();
});
const server = createServer(app);
const io = new Server(server, { maxHttpBufferSize: 8_000, cors: process.env.NODE_ENV === 'production' ? undefined : { origin: true } });

app.get('/healthz', (_q, s) => { s.json({ ok: true }); }); // no room count: nothing to enumerate
// PUBLIC_URL is the origin the browser sees; in dev that is Vite, which proxies /auth/club here.
app.use(clubRoutes(createClubSso({ client: 'abyss', publicUrl: process.env.PUBLIC_URL ?? 'http://localhost:5190', clubUrl: process.env.CLUB_URL || undefined })));
const dist = join(root, 'dist');
if (existsSync(dist)) {
  app.use(express.static(dist, { maxAge: '1h', index: false }));
  app.get(/.*/, (q, s, next) => extname(q.path) ? next() : s.sendFile(join(dist, 'index.html')));
}

interface Seat { room: string; pid: string | null; hits: number[]; misses: number; ip: string | null }
const seat = (s: Socket) => s.data as Seat;

/** Every device gets only its own view: secrets never go out on a room-wide emit. */
async function broadcast(room: Stored) {
  room.touched = Date.now();
  room.seq++;
  save();
  arm(room);
  await send(room);
}

/** A new device asking for a dropped berth by name. It sees nothing of the ship until the host allows it. */
interface Claim { code: string; seat: string; asker: Socket; yes: (r: object) => void; no: (e: Error) => void; timer: NodeJS.Timeout }
const claims = new Map<string, Claim>(); // by seat id: one request per berth
function settle(c: Claim, answer: object | string) {
  if (claims.get(c.seat) !== c) return;
  claims.delete(c.seat); clearTimeout(c.timer);
  if (typeof answer === 'string') c.no(new E.RuleError(answer)); else c.yes(answer);
}

/** Views without a seq bump; the host's view carries the open requests, so a new host inherits them. */
async function send(room: Stored) {
  const open = [...claims.values()].filter(c => c.code === room.code);
  for (const c of open) {
    const p = room.players.find(p => p.id === c.seat);
    if (!p || p.connected) settle(c, 'That berth is no longer free.'); // back aboard, kicked or dropped
  }
  const asks = open.filter(c => claims.has(c.seat)).map(c => ({ seat: c.seat, name: room.players.find(p => p.id === c.seat)!.name }));
  for (const s of await io.in(room.code).fetchSockets()) {
    const pid = (s.data as Seat).pid, v = E.view(room, pid);
    s.emit('state', pid && pid === room.host && asks.length ? { ...v, claims: asks } : v);
  }
}

const timers = new Map<string, NodeJS.Timeout>();
function arm(room: Stored) {
  const at = E.deadline(room.game);
  clearTimeout(timers.get(room.code));
  if (at === null) return void timers.delete(room.code);
  timers.set(room.code, setTimeout(() => { if (E.tick(room, Date.now(), rng)) broadcast(room); }, Math.max(0, at - Date.now()) + 50));
}
rooms.forEach(arm);

const hostTimers = new Map<string, NodeJS.Timeout>();
function watchHost(room: Stored) {
  clearTimeout(hostTimers.get(room.code));
  hostTimers.set(room.code, setTimeout(() => { const h = room.host; E.rehost(room); if (room.host !== h) broadcast(room); }, HOST_GRACE_MS));
}

/** A lobby with nobody left in it is gone, so its code frees up and the harbour does not fill with ghosts. */
function sink(room: Stored) {
  if (room.game || room.players.length || rooms.get(room.code) !== room) return;
  rooms.delete(room.code);
  clearTimeout(timers.get(room.code)); clearTimeout(hostTimers.get(room.code));
  save();
}

function board(s: Socket, room: Stored, pid: string | null) {
  const prev = seat(s).room;
  if (prev && prev !== room.code) s.leave(prev);
  Object.assign(s.data, { room: room.code, pid });
  s.join(room.code);
}

const newCode = () => { let c; do c = E.roomCode(rng); while (rooms.has(c)); return c; };
const clean = (v: unknown) => String(v ?? '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
type Ack = (r: unknown) => void;
const RATE = { window: 10_000, max: 40 }, MAX_MISSES = 8;

/**
 * The caller's address. Compose runs on the host network, so Caddy arrives from loopback and Cloudflare's
 * header is trustworthy only then. A bare loopback (dev) says nothing, and grouping everyone under it would lock them all out.
 */
function clientIp(s: Socket) {
  const raw = s.handshake.address;
  if (raw === '127.0.0.1' || raw === '::1' || raw === '::ffff:127.0.0.1') return String(s.handshake.headers['cf-connecting-ip'] ?? '').trim() || null;
  return raw || null;
}

/** A sliding window of events per address, swept so idle addresses do not pile up. */
function perAddress(window: number, max: number) {
  const seen = new Map<string, number[]>();
  const recent = (ip: string) => (seen.get(ip) ?? []).filter(t => t > Date.now() - window);
  setInterval(() => { for (const ip of seen.keys()) { const a = recent(ip); if (a.length) seen.set(ip, a); else seen.delete(ip); } }, window).unref();
  return { add: (ip: string) => void seen.set(ip, [...recent(ip), Date.now()]), full: (ip: string) => recent(ip).length >= max };
}
// Wrong codes cost the address, across reconnects, generously: a whole party can share one public address.
const codeMisses = perAddress(10 * 60_000, 60);
// New ships too, so nobody can fill the harbour; a venue running a dozen tables stays well under it.
const creates = perAddress(10 * 60_000, 30), MAX_ROOMS = 10_000;
/** A blocked address still reaches a ship its own crew is already aboard, so the TV and late phones get in. */
async function gated(ip: string | null, room: Stored | undefined) {
  if (!ip || !codeMisses.full(ip)) return false;
  return !room || !(await io.in(room.code).fetchSockets()).some(s => (s.data as Seat).ip === ip);
}

io.on('connection', socket => {
  socket.data = { room: '', pid: null, hits: [], misses: 0, ip: clientIp(socket) } satisfies Seat;

  const handle = (fn: (p: any) => unknown) => async (payload: any, ack?: Ack) => {
    const reply = typeof ack === 'function' ? ack : () => {};
    const s = seat(socket), now = Date.now();
    s.hits = s.hits.filter(t => t > now - RATE.window);
    if (s.hits.push(now) > RATE.max) return reply({ error: 'Easy, sailor. Too many orders at once.' });
    try { reply({ ok: true, ...((await fn(payload && typeof payload === 'object' ? payload : {})) as object) }); }
    catch (e) {
      if (e instanceof E.RuleError) return reply({ error: e.message });
      console.error(e);
      reply({ error: 'The ship lurched. Try again.' });
    }
  };
  // guessing room codes or tokens costs a socket its connection
  const miss = (msg: string): never => {
    const { ip } = seat(socket);
    if (ip) codeMisses.add(ip);
    if (++seat(socket).misses > MAX_MISSES) setTimeout(() => socket.disconnect(true), 10);
    throw new E.RuleError(msg);
  };
  const find = async (code: unknown, msg: string) => {
    const room = rooms.get(clean(code));
    if (await gated(seat(socket).ip, room)) throw new E.RuleError('Too many wrong codes from this network. Wait a few minutes, then try again.');
    return room ?? miss(msg);
  };

  const enter = (room: Stored, pid: string | null) => { board(socket, room, pid); broadcast(room); };
  const current = () => rooms.get(seat(socket).room) ?? (() => { throw new E.RuleError('Not aboard any ship.'); })();

  socket.on('create', handle(({ name }) => {
    const { ip } = seat(socket);
    if (rooms.size >= MAX_ROOMS || (ip && creates.full(ip))) throw new E.RuleError('The harbour is full. Wait a few minutes, then try again.');
    if (ip) creates.add(ip);
    const room: Stored = { ...E.createRoom(newCode()), touched: Date.now() };
    const pid = randomUUID(), token = randomUUID();
    E.join(room, pid, token, name).club = clubSub(socket.handshake.headers.cookie) ?? undefined;
    rooms.set(room.code, room);
    enter(room, pid);
    return { room: room.code, token };
  }));

  socket.on('join', handle(async ({ room: code, name }) => {
    const room = await find(code, 'No ship is moored under that code.');
    const token = randomUUID(), sub = clubSub(socket.handshake.headers.cookie);
    // a Club account this server verified takes its own dark berth back without asking
    const mine = sub ? room.players.find(p => !p.connected && p.club === sub) : undefined;
    if (mine) { E.reseat(room, mine.id, token); enter(room, mine.id); return { room: room.code, token }; }
    const dark = E.claimable(room, name);
    if (dark) return ask(room, dark);
    const p = E.join(room, randomUUID(), token, name);
    if (sub) p.club = sub;
    enter(room, p.id);
    return { room: room.code, token };
  }));

  /** A name alone never takes a berth: the host decides, and the answer is this join's reply. */
  const ask = (room: Stored, p: E.Player) => {
    if (!room.players.some(q => q.connected)) throw new E.RuleError('Nobody aboard can let you back in. Use the device you boarded with.');
    if (claims.has(p.id)) throw new E.RuleError('Someone already asked for that berth. Wait for the host.');
    return new Promise<object>((yes, no) => {
      const c: Claim = { code: room.code, seat: p.id, asker: socket, yes, no, timer: setTimeout(() => { settle(c, 'Nobody answered. Ask again, or use the device you boarded with.'); send(room); }, CLAIM_MS) };
      claims.set(p.id, c);
      socket.emit('claiming');
      send(room);
    });
  };

  socket.on('resume', handle(async ({ room: code, token }) => {
    // a valid berth token is no guess, so it boards even from a gated address
    const known = rooms.get(clean(code));
    const room = known?.players.some(p => p.token === String(token)) ? known : await find(code, 'That ship has sailed beyond reach.');
    let p: E.Player;
    try { p = E.reconnect(room, String(token)); } catch (e) { return miss((e as Error).message); }
    enter(room, p.id);
    // the host may have gone while nobody was aboard to take over, e.g. across a restart
    if (!room.players.find(q => q.id === room.host)?.connected) watchHost(room);
    return { room: room.code };
  }));

  socket.on('watch', handle(async ({ room: code }) => {
    const room = await find(code, 'No ship is moored under that code.');
    enter(room, null);
    return { room: room.code };
  }));

  socket.on('act', handle(({ type, seq, ...a }) => {
    const room = current();
    const pid = seat(socket).pid ?? (() => { throw new E.RuleError('The chart table is read-only.'); })();
    // Continue is idempotent, so crewmates tapping together must not trip the stale-order check
    if (type === 'continue') { E.carryOn(room, pid); broadcast(room); return {}; }
    if (type === 'claim') {
      if (room.host !== pid) throw new E.RuleError('Only the host can do that.');
      const c = claims.get(String(a.seat));
      if (!c || c.code !== room.code) throw new E.RuleError('That request has gone.');
      if (a.allow !== true) { settle(c, 'The host kept that berth closed.'); send(room); return {}; }
      // a fresh token for the new device; the dropped device's token dies with it
      const token = randomUUID();
      E.reseat(room, c.seat, token);
      board(c.asker, room, c.seat);
      settle(c, { room: room.code, token });
      broadcast(room);
      return {};
    }
    // a stale or replayed order was meant for a table that has since moved on
    if (seq !== undefined && seq !== room.seq) throw new E.RuleError('The deck moved before your order arrived. Look again.');
    const now = Date.now();
    if (E.held(room.game, now) && type !== 'leave') throw new E.RuleError('Hold fast: the crew is still taking that in.');
    const before = { log: room.game?.log.length ?? 0, phase: room.game?.phase ?? 'lobby' as E.Phase };
    switch (type) {
      case 'ready': E.setReady(room, pid, a.ready); break;
      case 'avatar': E.setAvatar(room, pid, a.avatar); break;
      case 'settings': E.configure(room, pid, a.settings ?? {}); break;
      case 'kick': E.kick(room, pid, a.target); break;
      case 'start': E.start(room, pid, rng); break;
      case 'ack': E.ackRole(room, pid); break;
      case 'appoint': E.appoint(room, pid, a.lieutenant, a.navigator, rng); break;
      case 'commit': E.commit(room, pid, a.guns, now); break;
      case 'tie': E.dropFromTie(room, pid, a.target); break;
      case 'keep': E.keepCard(room, pid, a.discard, rng); break;
      case 'steer': E.steer(room, pid, a.discard); break;
      case 'jump': E.jump(room, pid, rng); break;
      case 'emergency': E.emergency(room, pid, a.target, rng); break;
      case 'reveal': E.reveal(room, pid, rng, now); break;
      case 'target': E.target(room, pid, a.target, rng, now); break;
      case 'look': E.lookDone(room, pid, a.sink, rng, now); break;
      case 'ritual': E.ritualChoice(room, pid, a.choice); return {}; // secret, and the table must not see a change
      case 'ability': E.ability(room, pid, a.target, a.choice, rng); break;
      case 'nudge': E.nudge(room, pid, rng, now); break;
      case 'rematch': E.rematch(room, pid); break;
      case 'leave':
        if (room.game) throw new E.RuleError('Nobody leaves mid-voyage.');
        E.drop(room, pid); socket.leave(room.code); Object.assign(socket.data, { room: '', pid: null }); sink(room); break;
      default: throw new E.RuleError('Unknown order.');
    }
    E.breathe(room, before, BREATHE_MS, now);
    broadcast(room);
    return {};
  }));

  socket.on('disconnect', async () => {
    for (const c of claims.values()) if (c.asker === socket) { settle(c, 'Gone.'); const r = rooms.get(c.code); if (r) send(r); }
    const { room: code, pid } = seat(socket);
    const room = rooms.get(code);
    if (!room || !pid) return;
    // another tab of the same device may still be attached
    if ((await io.in(code).fetchSockets()).some(s => (s.data as Seat).pid === pid)) return;
    E.disconnect(room, pid);
    broadcast(room);
    if (room.host === pid) watchHost(room);
    if (!room.game) setTimeout(() => { if (!room.players.find(p => p.id === pid)?.connected) { E.drop(room, pid); broadcast(room); sink(room); } }, LOBBY_GRACE_MS);
  });
});

server.listen(PORT, () => console.log(`ABYSS listening on :${PORT}`));
export { server, io };
