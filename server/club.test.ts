import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import express from 'express';
import type { Server } from 'node:http';
import { generateKeyPairSync, sign, randomUUID } from 'node:crypto';
import { createClubSso, STATE_COOKIE } from './club-sso.js';
import { clubRoutes, clubSub, signSub, CLUB_COOKIE, CLUB_ID_COOKIE } from './club';

const { publicKey, privateKey } = generateKeyPairSync('ed25519');
const CLUB = 'https://club.test';
let srv: Server;
let base = '';

beforeAll(async () => {
  const app = express();
  app.use(clubRoutes(createClubSso({
    client: 'abyss', publicUrl: 'http://localhost:1', clubUrl: CLUB,
    fetchKeys: async () => ({ keys: [{ ...publicKey.export({ format: 'jwk' }), kid: 'k1' }] }),
  })));
  srv = app.listen(0);
  await new Promise(r => srv.once('listening', r));
  base = `http://localhost:${(srv.address() as { port: number }).port}`;
});
afterAll(() => { srv.close(); });

const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
function token(claims: object) {
  const now = Math.floor(Date.now() / 1000);
  const body = `${b64({ alg: 'EdDSA', kid: 'k1' })}.${b64({ iss: CLUB, aud: 'abyss', sub: 'u-1', email: 'a@b.c', name: 'Anne', iat: now, exp: now + 120, jti: randomUUID(), ...claims })}`;
  return `${body}.${sign(null, Buffer.from(body), privateKey).toString('base64url')}`;
}
const get = (path: string, cookie = '') => fetch(base + path, { redirect: 'manual', headers: { cookie } });

async function start(ret = '') {
  const res = await get(`/auth/club/start${ret && `?return=${encodeURIComponent(ret)}`}`);
  expect(res.status).toBe(302);
  const url = new URL(res.headers.get('location')!);
  expect(url.origin + url.pathname).toBe(`${CLUB}/sso/authorize`);
  expect(url.searchParams.get('client')).toBe('abyss');
  const set = res.headers.getSetCookie();
  expect(set.every(c => /HttpOnly/.test(c) && /SameSite=Lax/.test(c) && /Path=\/auth\/club/.test(c))).toBe(true);
  return { state: url.searchParams.get('state')!, kept: set.find(c => c.startsWith('club_return='))!.split(';')[0] };
}

describe('club sign-in', () => {
  it('gives the page only the name; the sub goes in a signed httpOnly cookie', async () => {
    const { state } = await start();
    const res = await get(`/auth/club/callback?state=${state}&token=${token({ nonce: state })}`, `${STATE_COOKIE}=${state}`);
    expect(res.headers.get('location')).toBe('/?club=ok');
    const set = res.headers.getSetCookie();
    expect(set.some(c => c.startsWith(`${STATE_COOKIE}=;`))).toBe(true);
    const mine = set.find(c => c.startsWith(CLUB_COOKIE + '='))!;
    expect(JSON.parse(decodeURIComponent(mine.split(';')[0].slice(CLUB_COOKIE.length + 1)))).toEqual({ name: 'Anne' });
    expect(mine).not.toMatch(/HttpOnly/);
    const id = set.find(c => c.startsWith(CLUB_ID_COOKIE + '='))!;
    expect(id).toMatch(/HttpOnly/);
    expect(clubSub(id.split(';')[0])).toBe('u-1');
  });

  it('trusts no unsigned, forged or page-readable Club id', () => {
    const b = (s: string) => Buffer.from(s).toString('base64url');
    const good = signSub('u-1'), other = signSub('u-2');
    expect(clubSub(`${CLUB_ID_COOKIE}=${good}`)).toBe('u-1');
    for (const c of [
      `${CLUB_COOKIE}=${encodeURIComponent(JSON.stringify({ sub: 'u-1', name: 'Anne' }))}`,
      `${CLUB_ID_COOKIE}=${b('u-1')}`,
      `${CLUB_ID_COOKIE}=${encodeURIComponent(JSON.stringify({ sub: 'u-1' }))}`,
      `${CLUB_ID_COOKIE}=${b('u-1')}.${other.split('.')[1]}`,
      `${CLUB_ID_COOKIE}=${good.slice(0, -1)}${good.endsWith('A') ? 'B' : 'A'}`,
      `${CLUB_ID_COOKIE}=${good}.x`,
      `${CLUB_ID_COOKIE}=%E0%A4%A`,
      '',
    ]) expect(clubSub(c)).toBeNull();
  });

  it('returns to the ship link it started from, never off-site', async () => {
    for (const [ret, back] of [['/KRKN', '/KRKN'], ['//evil.test', '/'], ['https://evil.test/KRKN', '/']]) {
      const { state, kept } = await start(ret);
      const res = await get(`/auth/club/callback?state=${state}&token=${token({ nonce: state })}`, `${STATE_COOKIE}=${state}; ${kept}`);
      expect(res.headers.get('location')).toBe(`${back}?club=ok`);
    }
  });

  it('rejects a bad state, a forged token and an error without echoing it', async () => {
    const { state } = await start();
    const { state: other } = await start();
    for (const q of [
      `state=${other}&token=${token({ nonce: other })}`,
      `state=${state}&token=${token({ nonce: state }).slice(0, -4)}AAAA`,
      `state=${state}&token=${token({ nonce: state, aud: 'haggle' })}`,
      `error=<script>alert(1)</script>&state=${state}`,
    ]) {
      const res = await get(`/auth/club/callback?${q}`, `${STATE_COOKIE}=${state}`);
      expect(res.headers.get('location')).toBe('/?club=failed');
      expect(res.headers.getSetCookie().some(c => c.startsWith(CLUB_COOKIE))).toBe(false);
    }
  });
});
