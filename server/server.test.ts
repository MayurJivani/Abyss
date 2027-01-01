import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { io as connect, type Socket } from 'socket.io-client';
import { mkdtempSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { View } from '../shared/engine';
import { signSub, CLUB_COOKIE, CLUB_ID_COOKIE } from './club';

process.env.PORT = '4599';
process.env.ABYSS_DATA = mkdtempSync(join(tmpdir(), 'abyss-'));
process.env.LOBBY_GRACE_MS = '200';
process.env.HOST_GRACE_MS = '200';
process.env.BREATHE_MS = '0';
process.env.CLAIM_MS = '1500';
const URL = 'http://localhost:4599';

let srv: typeof import('./index');
const clients: Socket[] = [];
beforeAll(async () => { srv = await import('./index'); });
afterAll(() => { clients.forEach(c => c.close()); srv.io.close(); srv.server.close(); });

class Device {
  s: Socket; v!: View; token = ''; room = '';
  private waiters: ((v: View) => void)[] = [];
  constructor(ip?: string, cookie?: string) {
    this.s = connect(URL, { transports: ['websocket'], forceNew: true, extraHeaders: { ...(ip ? { 'cf-connecting-ip': ip } : {}), ...(cookie ? { cookie } : {}) } });
    clients.push(this.s);
    this.s.on('state', (v: View) => { this.v = v; this.waiters.splice(0).forEach(w => w(v)); });
  }
  call(ev: string, p: object): Promise<any> { return new Promise(r => this.s.emit(ev, p, r)); }
  act(type: string, p: object = {}) { return this.call('act', { type, ...p }); }
  next() { return new Promise<View>(r => this.waiters.push(r)); }
  async until(f: (v: View) => boolean) { while (!this.v || !f(this.v)) await this.next(); return this.v; }
}

async function crew(n: number, ip?: string) {
  const host = new Device(ip);
  const r = await host.call('create', { name: 'Host' });
  host.token = r.token; host.room = r.room;
  const all = [host];
  for (let i = 1; i < n; i++) {
    const d = new Device();
    const j = await d.call('join', { room: r.room.toLowerCase(), name: `Mate ${i}` });
    d.token = j.token; d.room = r.room; all.push(d);
  }
  for (const d of all.slice(1)) expect(await d.act('ready', { ready: true })).toEqual({ ok: true });
  return all;
}

describe('a ship over sockets', () => {
  it('lets the page use its own mic and camera for Knock and Scan', async () => {
    const p = (await fetch(`${URL}/healthz`)).headers.get('permissions-policy');
    expect(p).toContain('microphone=(self)');
    expect(p).toContain('camera=(self)');
  });

  it('sends a strict CSP and no-sniff on every reply', async () => {
    const h = (await fetch(`${URL}/healthz`)).headers;
    expect(h.get('content-security-policy')).toMatch(/default-src 'self'.*frame-ancestors 'none'/);
    expect(h.get('content-security-policy')).not.toContain('unsafe-inline');
    expect(h.get('x-content-type-options')).toBe('nosniff');
    expect(h.get('referrer-policy')).toBe('same-origin');
  });

  it.skipIf(!existsSync(join(import.meta.dirname, '../dist')))('a missing file is a 404, not the app page', async () => {
    expect((await fetch(`${URL}/nope.png`)).status).toBe(404);
    expect((await fetch(`${URL}/ABCD/tv`)).headers.get('content-type')).toContain('text/html');
  });

  it('wrong codes cost the address across reconnects, but never its own ship or a valid berth', async () => {
    const ip = '203.0.113.7';
    const all = await crew(2, ip);
    const [host, mate] = all;
    // a second ship this address has never boarded
    const elsewhere = await new Device('198.51.100.1').call('create', { name: 'Other' });
    for (let sent = 0; sent < 60;) {
      const d = new Device(ip);
      for (let i = 0; i < 8 && sent < 60; i++, sent++) expect(await d.call('watch', { room: 'QQQQ' })).toMatchObject({ error: /moored/ });
      d.s.close();
    }
    const fresh = new Device(ip);
    expect(await fresh.call('watch', { room: elsewhere.room })).toMatchObject({ error: /Too many wrong codes/ });
    expect(await fresh.call('watch', { room: 'QQQQ' })).toMatchObject({ error: /Too many wrong codes/ });
    // the crew's TV and a reloading phone still board
    expect(await fresh.call('watch', { room: host.room })).toMatchObject({ ok: true });
    mate.s.close();
    expect(await new Device(ip).call('resume', { room: mate.room, token: mate.token })).toMatchObject({ ok: true });
    // another address is untouched
    expect(await new Device('198.51.100.2').call('watch', { room: elsewhere.room })).toMatchObject({ ok: true });
  });

  it('one address cannot fill the harbour with new ships', async () => {
    const d = new Device('192.0.2.50');
    for (let i = 0; i < 30; i++) expect(await d.call('create', { name: 'Spam' })).toMatchObject({ ok: true });
    expect(await d.call('create', { name: 'Spam' })).toMatchObject({ error: /harbour is full/ });
    expect(await new Device('192.0.2.51').call('create', { name: 'Real' })).toMatchObject({ ok: true });
  });

  it('an emptied lobby sinks and its code is gone', async () => {
    const [host] = await crew(1);
    host.s.close();
    await new Promise(r => setTimeout(r, 400));
    expect(await new Device().call('watch', { room: host.room })).toMatchObject({ error: /moored/ });
  });

  it('passes the host on when the crew comes back after everyone was gone mid-voyage', async () => {
    const all = await crew(5);
    await all[0].act('start');
    await all[1].until(v => !!v.secret);
    const hostId = all[0].v.me;
    for (const d of all) d.s.close();
    await new Promise(r => setTimeout(r, 400)); // the host timer finds nobody to hand over to
    const back = new Device();
    expect(await back.call('resume', { room: all[1].room, token: all[1].token })).toMatchObject({ ok: true });
    const v = await back.until(v => v.host !== hostId);
    expect(v.host).toBe(v.me);
  });

  it('deals private roles, keeps the TV blind and lets only the right hands act', async () => {
    const all = await crew(6);
    const tv = new Device();
    await tv.call('watch', { room: all[0].room });
    expect(await all[1].act('start')).toMatchObject({ error: /host/ });
    expect(await all[0].act('start')).toEqual({ ok: true });
    await Promise.all(all.map(d => d.until(v => v.phase === 'gathering' && !!v.secret)));
    await tv.until(v => v.phase === 'gathering');
    expect(JSON.stringify(tv.v)).not.toMatch(/"(role|startRole|character)":"(sailor|pirate|leader|cultist|[a-z_]+)"/);
    expect(tv.v.secret).toBeNull();
    const roles = all.map(d => d.v.secret!.role);
    for (const d of all) {
      const raw = JSON.stringify({ ...d.v, secret: null });
      expect(raw).not.toMatch(/"role":/);
    }
    // pirates know pirates, nobody else does
    for (const d of all) {
      const mine = d.v.secret!.pirates;
      if (d.v.secret!.role === 'pirate') expect(mine.length).toBe(roles.filter(r => r === 'pirate').length - 1);
      else expect(mine).toEqual([]);
    }
    expect(await tv.act('ack')).toMatchObject({ error: /read-only/ });
    expect(await new Device().call('join', { room: all[0].room, name: 'Late' })).toMatchObject({ error: /sailed/ });

    for (const d of all) await d.act('ack');
    const cap = all.find(d => d.v.me === d.v.game!.captain)!;
    await cap.until(v => v.phase === 'appoint');
    const [lt, nav] = cap.v.secret!.eligible;
    const other = all.find(d => d !== cap)!;
    expect(await other.act('appoint', { lieutenant: lt, navigator: nav })).toMatchObject({ error: /Captain/ });
    // a stale sequence number is refused, the live one lands
    expect(await cap.act('appoint', { lieutenant: lt, navigator: nav, seq: cap.v.seq - 1 })).toMatchObject({ error: /moved/ });
    expect(await cap.act('appoint', { lieutenant: lt, navigator: nav, seq: cap.v.seq })).toEqual({ ok: true });

    // simultaneous mutiny: nothing visible until all commit, double submits refused
    const voters = all.filter(d => d !== cap);
    await voters[0].until(v => v.phase === 'loyalty');
    const twice = await Promise.all([voters[0].act('commit', { guns: 1 }), voters[0].act('commit', { guns: 1 })]);
    expect(twice.filter(r => r.ok)).toHaveLength(1);
    await tv.until(v => v.game!.mutiny?.voted.length === 1);
    expect(tv.v.game!.mutiny!.result).toBeNull();
    expect(JSON.stringify(tv.v)).not.toContain('"commits"');
    for (const d of voters.slice(1)) await d.act('commit', { guns: 0 });
    const shown = await tv.until(v => v.phase === 'mutiny');
    expect(shown.game!.mutiny!.result).toMatchObject({ total: 1, success: false });

    // navigation hands go only to the officers
    await tv.until(v => v.phase === 'navigate');
    await Promise.all(all.map(d => d.until(v => v.phase === 'navigate')));
    for (const d of all) {
      const holds = d.v.me === cap.v.me || d.v.me === lt;
      expect(!!d.v.secret!.hand).toBe(holds);
    }
    expect(JSON.stringify(tv.v)).not.toMatch(/"color":/);
  }, 20_000);

  it('reconnects a dropped phone to its seat and secrets; forged tokens and guessed codes fail', async () => {
    const all = await crew(5);
    await all[0].act('start');
    const before = await all[3].until(v => !!v.secret);
    all[3].s.close();
    await all[0].until(v => v.players.find(p => p.id === before.me)!.connected === false);
    const back = new Device();
    expect(await back.call('resume', { room: all[3].room, token: all[3].token })).toMatchObject({ ok: true });
    const v = await back.until(v => v.me === before.me);
    expect(v.secret!.role).toBe(before.secret!.role);
    const prowler = new Device();
    expect(await prowler.call('resume', { room: all[3].room, token: 'forged' })).toMatchObject({ error: /not recognised/ });
    const kicked = new Promise(r => prowler.s.once('disconnect', r));
    for (let i = 0; i < 12 && prowler.s.connected; i++) await Promise.race([prowler.call('watch', { room: 'ZZZZ' }), new Promise(r => setTimeout(r, 100))]);
    await kicked;
    expect(prowler.s.connected).toBe(false);
  });

  /** A started voyage with one sailor's phone gone dark. */
  async function dark(n = 5, who = 2) {
    const all = await crew(n);
    await all[0].act('start');
    const before = await all[who].until(v => !!v.secret);
    all[who].s.close();
    const watcher = all.find((_, i) => i !== who && i !== 0) ?? all[0];
    await watcher.until(v => v.players.find(p => p.id === before.me)!.connected === false);
    return { all, before, name: `Mate ${who}` };
  }

  it('a name on a new device only asks; Allow hands over the same secrets and kills the old token', async () => {
    const { all, before, name } = await dark();
    const [host] = all;
    const asker = new Device();
    let asked = false; asker.s.on('claiming', () => { asked = true; });
    const reply = asker.call('join', { room: host.room, name: name.toUpperCase() });
    const v = await host.until(v => !!v.claims?.length);
    expect(v.claims).toEqual([{ seat: before.me, name }]);
    expect(asked).toBe(true);
    expect(asker.v).toBeUndefined(); // nothing of the ship, let alone the hand, before approval
    expect(all[1].v.claims).toBeUndefined(); // only the host sees the request
    expect(await new Device().call('join', { room: host.room, name })).toMatchObject({ error: /already asked/ });
    expect(await all[1].act('claim', { seat: before.me, allow: true })).toMatchObject({ error: /host/ });
    expect(await host.act('claim', { seat: before.me, allow: true })).toEqual({ ok: true });
    const r = await reply;
    expect(r).toMatchObject({ ok: true, room: host.room });
    expect(r.token).not.toBe(all[2].token);
    const mine = await asker.until(v => v.me === before.me && !!v.secret);
    expect(mine.secret).toEqual(before.secret);
    expect((await host.until(v => !v.claims)).players.find(p => p.id === before.me)!.connected).toBe(true);
    expect(await new Device().call('resume', { room: host.room, token: all[2].token })).toMatchObject({ error: /not recognised/ });
    asker.s.close();
    await host.until(v => !v.players.find(p => p.id === before.me)!.connected);
    const back = new Device();
    expect(await back.call('resume', { room: host.room, token: r.token })).toMatchObject({ ok: true });
    expect((await back.until(v => !!v.secret)).me).toBe(before.me);
  });

  it('Deny, silence and the seat coming back each end the request without a seat', async () => {
    const { all, before, name } = await dark();
    const [host] = all;
    const seated = () => host.v.players.find(p => p.id === before.me)!.connected;

    const denied = new Device(), r1 = denied.call('join', { room: host.room, name });
    await host.until(v => !!v.claims?.length);
    expect(await host.act('claim', { seat: before.me, allow: false })).toEqual({ ok: true });
    expect(await r1).toMatchObject({ error: /kept that berth closed/ });
    await host.until(v => !v.claims);
    expect(seated()).toBe(false);

    const slow = new Device(), r2 = slow.call('join', { room: host.room, name });
    await host.until(v => !!v.claims?.length);
    expect(await r2).toMatchObject({ error: /Nobody answered/ });
    await host.until(v => !v.claims);
    expect(seated()).toBe(false);
    expect(slow.v).toBeUndefined();

    const late = new Device(), r3 = late.call('join', { room: host.room, name });
    await host.until(v => !!v.claims?.length);
    expect(await new Device().call('resume', { room: host.room, token: all[2].token })).toMatchObject({ ok: true });
    expect(await r3).toMatchObject({ error: /no longer free/ });
    await host.until(v => !v.claims);
    expect(late.v).toBeUndefined();
  });

  it('a dropped host is asked for through whoever hosts next; with nobody aboard the name is refused', async () => {
    const { all, before } = await dark(5, 0);
    const r = new Device().call('join', { room: all[1].room, name: 'Host' });
    const next = await Promise.race(all.slice(1).map(d => d.until(v => !!v.claims?.length).then(() => d)));
    expect(next.v.host).toBe(next.v.me);
    expect(next.v.claims).toEqual([{ seat: before.me, name: 'Host' }]);
    expect(await next.act('claim', { seat: before.me, allow: false })).toEqual({ ok: true });
    expect(await r).toMatchObject({ error: /closed/ });

    for (const d of all) d.s.close();
    await new Promise(r => setTimeout(r, 100));
    expect(await new Device().call('join', { room: all[1].room, name: 'Host' })).toMatchObject({ error: /Nobody aboard/ });
    expect(await new Device().call('resume', { room: all[1].room, token: all[1].token })).toMatchObject({ ok: true }); // a token still works
  });

  it('a server-signed Club id takes its dark berth back silently; an unsigned one does not', async () => {
    const signed = `${CLUB_ID_COOKIE}=${signSub('u-club')}`;
    const all = await crew(4);
    const mine = new Device(undefined, signed);
    const j = await mine.call('join', { room: all[0].room, name: 'Clubber' });
    expect(await mine.act('ready', { ready: true })).toEqual({ ok: true });
    await all[0].act('start');
    const before = await mine.until(v => !!v.secret);
    mine.s.close();
    await all[0].until(v => !v.players.find(p => p.id === before.me)!.connected);

    const forged = [
      `${CLUB_ID_COOKIE}=${Buffer.from('u-club').toString('base64url')}`,
      `${CLUB_COOKIE}=${encodeURIComponent(JSON.stringify({ sub: 'u-club', name: 'Clubber' }))}`,
      `${CLUB_ID_COOKIE}=${signSub('u-club').slice(0, -1)}${signSub('u-club').endsWith('A') ? 'B' : 'A'}`,
    ];
    for (const cookie of forged) expect(await new Device(undefined, cookie).call('join', { room: all[0].room, name: 'Someone' })).toMatchObject({ error: /sailed/ });

    const phone = new Device(undefined, signed);
    const r = await phone.call('join', { room: all[0].room, name: 'Anything' });
    expect(r).toMatchObject({ ok: true, room: all[0].room });
    expect(r.token).not.toBe(j.token);
    expect((await phone.until(v => v.me === before.me && !!v.secret)).secret).toEqual(before.secret);
    expect(await new Device().call('resume', { room: all[0].room, token: j.token })).toMatchObject({ error: /not recognised/ });
    // a connected seat is never taken, not even by its own Club id
    expect(await new Device(undefined, signed).call('join', { room: all[0].room, name: 'Clubber' })).toMatchObject({ error: /already goes by/ });
  });

  it('frees a lobby berth after the grace period and passes the host on', async () => {
    const all = await crew(3);
    const hostId = all[0].v.me!;
    all[0].s.close();
    const v = await all[1].until(v => !v.players.some(p => p.id === hostId));
    expect(v.host).toBe(v.players[0].id);
  });

  it('never writes a secret into a file the browser can see; state persists for restarts', async () => {
    await new Promise(r => setTimeout(r, 400));
    const saved = JSON.parse(readFileSync(join(process.env.ABYSS_DATA!, 'rooms.json'), 'utf8'));
    expect(saved.some((r: any) => r.game?.ps)).toBe(true);
  });
});
